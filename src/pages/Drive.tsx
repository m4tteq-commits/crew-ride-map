import type { Json } from "@/integrations/supabase/types";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { getDeviceId, getMapboxToken, getProfile, getPref, setPref, setPendingRoom } from "@/lib/device";
import { useGeolocation, GeoSample } from "@/hooks/useGeolocation";
import { useRoomMembers } from "@/hooks/useRoomMembers";
import { useRoom } from "@/hooks/useRoom";
import { LiveMap } from "@/components/LiveMap";
import { MapboxTokenPrompt } from "@/components/MapboxTokenPrompt";
import { DestinationDialog } from "@/components/DestinationDialog";
import { StopsDialog } from "@/components/StopsDialog";
import { QuickChatDialog } from "@/components/QuickChatDialog";
import { LeaderboardDialog } from "@/components/LeaderboardDialog";
import { OptimizeStopsDialog } from "@/components/OptimizeStopsDialog";
import { useRoomMessages } from "@/hooks/useRoomMessages";
import { useAuth } from "@/hooks/useAuth";
import { ProfileDialog } from "@/components/ProfileDialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { TripSummaryDialog, type CompletedTrip } from "@/components/TripSummaryDialog";
import { DriveDock } from "@/components/DriveDock";
import { DriveVoiceMessages } from "@/components/DriveVoiceMessages";
import { tripPresentation } from "@/lib/drive-view";
import { messageBubbles, shouldNotifyMessage } from "@/lib/room-chat";
import { ArrowLeft, Crosshair, Users, Copy, Flag, Share2, Layers, WifiOff, Bell, LocateOff, Box, Sparkles, MessageCircle, Trophy, MoreHorizontal, UserRound, X, Mic } from "lucide-react";
import { toast } from "sonner";
import { positionFreshness, tripSummary, haversineMeters, formatEta, writeIntervalMs, formatDistanceUnit, convertSpeed, speedUnitLabel, approximateCoord } from "@/lib/geo";
import { useSettings, getSettings } from "@/lib/settings";
import type { RouteInfo, MapStyleKey } from "@/components/LiveMap";
import { useWakeLock } from "@/hooks/useWakeLock";
import { useOnline } from "@/hooks/useOnline";
import { useRoomNotifications } from "@/hooks/useRoomNotifications";
import { SettingsDialog } from "@/components/SettingsDialog";
import mapboxgl from "mapbox-gl";
import { InviteDialog } from "@/components/InviteDialog";
import { nextManeuver, externalNavUrl, isNightHour, canResumeTrip, type ActiveTrip } from "@/lib/navigation";
import { QrCode, Navigation, LogOut, Lock, Unlock, UserMinus } from "lucide-react";

const ACTIVE_TRIP_KEY = "activeTrip";

export default function Drive() {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const profile = getProfile();
  const deviceId = getDeviceId();

  const [token, setToken] = useState<string | null>(getMapboxToken());
  const dockRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const [cameraPadding, setCameraPadding] = useState({ top: 88, bottom: 220, left: 24, right: 24 });
  useEffect(() => {
    const measure = () => setCameraPadding({ top: (headerRef.current?.offsetHeight ?? 72) + 12, bottom: (dockRef.current?.offsetHeight ?? 204) + 16, left: 24, right: 24 });
    const observer = new ResizeObserver(measure);
    if (dockRef.current) observer.observe(dockRef.current);
    if (headerRef.current) observer.observe(headerRef.current);
    window.addEventListener("resize", measure);
    measure();
    return () => { observer.disconnect(); window.removeEventListener("resize", measure); };
  }, [token]);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [memberId, setMemberId] = useState<string | null>(null);
  const [isDriving, setIsDriving] = useState(false);
  const drivingRef = useRef(false);
  const transitionRef = useRef(false);
  const [summary, setSummary] = useState<CompletedTrip | null>(null);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 5000);
    const refresh = () => setNow(Date.now());
    document.addEventListener("visibilitychange", refresh);
    return () => { clearInterval(tick); document.removeEventListener("visibilitychange", refresh); };
  }, []);
  const { settings } = useSettings();
  const [followSelf, setFollowSelf] = useState(() => getSettings().followSelfDefault);
  const [destDialogOpen, setDestDialogOpen] = useState(false);
  const [routes, setRoutes] = useState<RouteInfo[]>([]);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const [mapStyle, setMapStyle] = useState<MapStyleKey>(getPref("mapStyle", "dark"));
  const [tilted, setTilted] = useState<boolean>(getPref("tilted", false));
  const [sheetOpen, setSheetOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [hideSpeed, setHideSpeed] = useState<boolean>(getPref("hideSpeed", false));
  const [speedLimit, setSpeedLimit] = useState<number | null>(getPref("speedLimit", null));
  const online = useOnline();

  const room = useRoom(roomId);
  const destination = room?.dest_lat != null && room?.dest_lng != null
    ? { lat: room.dest_lat, lng: room.dest_lng, label: room.dest_label }
    : null;

  // Trip recording state
  const tripIdRef = useRef<string | null>(null);
  const tripStartRef = useRef<number>(0);
  const tripDistanceRef = useRef<number>(0);
  const tripMaxRef = useRef<number>(0);
  const tripSumRef = useRef<number>(0);
  const tripCountRef = useRef<number>(0);
  const lastPointRef = useRef<{ lat: number; lng: number } | null>(null);

  const { members } = useRoomMembers(roomId);

  // Resolve room + ensure member row exists
  useEffect(() => {
    if (!code || !profile.nickname) {
      if (code) setPendingRoom(code);
      navigate("/", { replace: true });
      return;
    }
    (async () => {
      const { data: room } = await supabase.from("rooms").select("id").eq("code", code).maybeSingle();
      if (!room) {
        toast.error("Camera nu mai există");
        navigate("/rooms", { replace: true });
        return;
      }
      setRoomId(room.id);
      // Clean up members idle for over an hour
      await supabase.rpc("cleanup_stale_members", { _room_id: room.id });
      // Upsert member
      const { data: existing } = await supabase
        .from("members")
        .select("id")
        .eq("room_id", room.id)
        .eq("device_id", deviceId)
        .maybeSingle();
      if (existing) {
        setMemberId(existing.id);
        await supabase.from("members").update({
          nickname: profile.nickname,
          color: profile.color,
        }).eq("id", existing.id);
      } else {
        const { data: created } = await supabase.from("members").insert({
          room_id: room.id,
          device_id: deviceId,
          nickname: profile.nickname,
          color: profile.color,
        }).select("id").single();
        if (created) setMemberId(created.id);
        else {
          toast.error("Nu poți intra în această cameră. Organizatorul te-a scos.");
          navigate("/rooms", { replace: true });
        }
      }
    })();
  }, [code, deviceId, navigate, profile.nickname, profile.color]);

  // Receive geolocation samples; throttle DB writes
  const lastWriteRef = useRef<number>(0);
  const pointBufferRef = useRef<{ trip_id: string; lat: number; lng: number; speed_kmh: number }[]>([]);
  const lastMoveRef = useRef<number>(Date.now());
  const overLimitRef = useRef(false);
  const hideSpeedRef = useRef(hideSpeed);
  hideSpeedRef.current = hideSpeed;
  const speedLimitRef = useRef(speedLimit);
  speedLimitRef.current = speedLimit;
  const roadLimitRef = useRef<number | null>(null);
  const activeSavedRef = useRef(0);

  const saveActiveTrip = () => {
    if (!code) return;
    const t: ActiveTrip = { code, tripId: tripIdRef.current, startedAt: tripStartRef.current, savedAt: Date.now(),
      distanceM: tripDistanceRef.current, maxKmh: tripMaxRef.current, speedSum: tripSumRef.current, samples: tripCountRef.current };
    setPref(ACTIVE_TRIP_KEY, t);
  };

  const flushPoints = useCallback(async () => {
    const batch = pointBufferRef.current;
    if (batch.length === 0) return;
    pointBufferRef.current = [];
    const { error } = await supabase.from("trip_points").insert(batch);
    if (error) pointBufferRef.current = [...batch, ...pointBufferRef.current]; // retry later
  }, []);

  const onSample = useCallback(async (s: GeoSample) => {
    if (!memberId || !drivingRef.current) return;

    const cfg = getSettings();
    if (s.speedKmh >= cfg.stationaryKmh) lastMoveRef.current = Date.now();

    // Speed alert
    const road = cfg.speedLimitAlert ? roadLimitRef.current : null;
    const limit = speedLimitRef.current != null && road != null ? Math.min(speedLimitRef.current, road) : speedLimitRef.current ?? road;
    if (limit) {
      if (s.speedKmh > limit && !overLimitRef.current) {
        overLimitRef.current = true;
        toast.warning(`Ai depășit ${Math.round(convertSpeed(limit, cfg.units))} ${speedUnitLabel(cfg.units)}`);
        if (cfg.alertVibrate) navigator.vibrate?.([200, 100, 200]);
        if (cfg.alertSound) beep();
      } else if (s.speedKmh < limit - 5) overLimitRef.current = false;
    }

    // Trip tracking
    if (drivingRef.current) {
      if (lastPointRef.current) {
        tripDistanceRef.current += haversineMeters(
          lastPointRef.current.lat, lastPointRef.current.lng, s.lat, s.lng
        );
      }
      lastPointRef.current = { lat: s.lat, lng: s.lng };
      if (s.speedKmh > tripMaxRef.current) tripMaxRef.current = s.speedKmh;
      tripSumRef.current += s.speedKmh;
      tripCountRef.current += 1;
      if (tripIdRef.current) pointBufferRef.current.push({ trip_id: tripIdRef.current, lat: s.lat, lng: s.lng, speed_kmh: s.speedKmh });
      if (Date.now() - activeSavedRef.current > 5000) { activeSavedRef.current = Date.now(); saveActiveTrip(); }
    }

    // Adaptive write interval: rarer when stopped
    const now = Date.now();
    if (now - lastWriteRef.current < writeIntervalMs(s.speedKmh, cfg.writeIntervalS ? cfg.writeIntervalS * 1000 : null, cfg.stationaryKmh)) return;
    if (!navigator.onLine) return;
    lastWriteRef.current = now;

    await supabase.from("members").update({
      lat: cfg.approxLocation ? approximateCoord(s.lat) : s.lat,
      lng: cfg.approxLocation ? approximateCoord(s.lng) : s.lng,
      accuracy_m: cfg.approxLocation ? 500 : s.accuracy,
      speed_kmh: hideSpeedRef.current ? null : s.speedKmh,
      hide_speed: hideSpeedRef.current,
      heading: cfg.approxLocation ? null : s.heading,
      is_driving: true,
      last_update: new Date(s.timestamp).toISOString(),
    }).eq("id", memberId);
  }, [memberId]);

  // Flush trip points every 10s while driving
  useEffect(() => {
    if (!isDriving) return;
    const id = window.setInterval(flushPoints, 10000);
    return () => window.clearInterval(id);
  }, [isDriving, flushPoints]);

  useWakeLock(isDriving && settings.keepScreenOn);

  const { error: geoError } = useGeolocation({
    enabled: isDriving && !!memberId,
    onSample,
    precisionMode: settings.precisionMode,
    maxAccuracyM: settings.maxAccuracyM,
    smoothing: settings.smoothing,
    stationaryKmh: settings.stationaryKmh,
  });

  // Mark inactive on stop / unmount
  useEffect(() => {
    return () => {
      if (memberId) {
        supabase.from("members").update({ is_driving: false }).eq("id", memberId);
      }
    };
  }, [memberId]);

  const [stopsOpen, setStopsOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [boardOpen, setBoardOpen] = useState(false);
  const [optimizeOpen, setOptimizeOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [, setProfileTick] = useState(0);
  const { session } = useAuth();
  const { messages, sendMessage, sendVoice, sending, notification, dismissNotification } = useRoomMessages(roomId, session?.user.id ?? null, isDriving);
  const bubbles = useMemo(() => messageBubbles(isDriving ? messages.filter(m => m.user_id === session?.user.id || shouldNotifyMessage(m, session?.user.id ?? null, true, settings)) : messages, now), [messages, now, isDriving, settings, session?.user.id]);
  const visibleNotification = notification && shouldNotifyMessage(notification, session?.user.id ?? null, isDriving, settings) ? notification : null;
  const waypoints = room?.waypoints ?? [];
  const changedBy = () => ({ route_changed_by: session?.user.id ?? null, route_changed_by_name: profile.nickname });
  const isOrganizer = !!room?.created_by && room.created_by === session?.user.id;
  const routeBlocked = () => {
    if (room?.route_locked && !isOrganizer) { toast.error("Traseul este blocat de organizator"); return true; }
    return false;
  };
  const toggleRouteLock = async () => {
    if (!roomId || !isOrganizer) return;
    const next = !room?.route_locked;
    const { error } = await supabase.from("rooms").update({ route_locked: next }).eq("id", roomId);
    if (error) toast.error("Nu s-a putut schimba blocarea");
    else toast.success(next ? "Traseu blocat — doar tu îl poți schimba" : "Traseu deblocat pentru toți");
  };
  const removeMember = async (id: string, name: string) => {
    if (!confirm(`Scoți pe ${name} din cameră? Nu va mai putea reintra.`)) return;
    const { error } = await supabase.rpc("remove_room_member", { _member_id: id });
    if (error) toast.error("Nu s-a putut scoate membrul");
    else toast.success(`${name} a fost scos din cameră`);
  };
  const saveWaypoints = async (next: typeof waypoints, kind: string) => {
    if (!roomId || routeBlocked()) return false;
    const { error } = await supabase.from("rooms").update({
      waypoints: next as unknown as Json, ...changedBy(), route_change_kind: kind,
    }).eq("id", roomId);
    if (error) { toast.error("Nu s-a putut salva oprirea"); return false; }
    return true;
  };

  // Notify when someone else changes the route
  const routeSigRef = useRef<string | null>(null);
  useEffect(() => {
    if (!room) return;
    const sig = JSON.stringify([room.dest_lat, room.dest_lng, room.waypoints]);
    const prev = routeSigRef.current;
    routeSigRef.current = sig;
    if (prev === null || prev === sig) return;
    if (!room.route_changed_by || room.route_changed_by === session?.user.id) return;
    if (!getSettings().notifyRouteChanges) return;
    const who = room.route_changed_by_name ?? "Cineva";
    const msg: Record<string, string> = {
      reorder: `${who} a aplicat o ordine nouă a opririlor`,
      waypoint_add: `${who} a adăugat o oprire pe traseu`,
      waypoint_remove: `${who} a eliminat o oprire de pe traseu`,
      destination: `${who} a schimbat destinația: ${room.dest_label ?? ""}`,
      destination_clear: `${who} a șters destinația`,
    };
    toast(`🗺️ ${msg[room.route_change_kind ?? ""] ?? `${who} a modificat traseul`}`);
    navigator.vibrate?.(150);
  }, [room, session?.user.id]);
  const me = useMemo(() => members.find((m) => m.device_id === deviceId), [members, deviceId]);
  const others = useMemo(() => members.filter((m) => m.device_id !== deviceId), [members, deviceId]);
  const sortedMembers = useMemo(() => {
    return [...members].sort((a, b) => (b.speed_kmh ?? 0) - (a.speed_kmh ?? 0));
  }, [members]);

  const startDrive = async () => {
    if (!memberId || drivingRef.current || transitionRef.current) return;
    transitionRef.current = true;
    setSummary(null);
    tripStartRef.current = Date.now();
    tripDistanceRef.current = 0;
    tripMaxRef.current = 0;
    tripSumRef.current = 0;
    tripCountRef.current = 0;
    lastPointRef.current = null;
    lastMoveRef.current = Date.now();
    pointBufferRef.current = [];
    const { data } = getSettings().saveHistory
      ? await supabase.from("trips").insert({
          device_id: deviceId,
          nickname: profile.nickname,
          room_id: roomId,
        }).select("id").single()
      : { data: null };
    if (data) tripIdRef.current = data.id;
    else if (getSettings().saveHistory) toast.error("Istoricul nu a putut fi pornit; vei primi totuși rezumatul cursei.");
    tripStartRef.current = Date.now();
    drivingRef.current = true;
    transitionRef.current = false;
    saveActiveTrip();
    setIsDriving(true);
    setSheetOpen(tripPresentation(true).groupExpanded);
    toast.success("Cursă pornită");
    const liveNow = others.filter((o) => o.is_driving && Date.now() - new Date(o.last_update).getTime() < 120_000).length;
    if (!data && liveNow >= 1) window.__lovableEvents?.track?.("project.shared_ride_started", { live_members: liveNow + 1 });
    // Shared ride: this driver went live while others in the room were already live (they are the 2nd+ member)
    const liveOthers = others.filter((o) => o.is_driving && Date.now() - new Date(o.last_update).getTime() < 120_000).length;
    if (data && liveOthers >= 1) {
      window.__lovableEvents?.track?.("project.shared_ride_started", { live_members: liveOthers + 1 });
    }
  };

  const stopDrive = async () => {
    if (!drivingRef.current || transitionRef.current) return;
    transitionRef.current = true;
    drivingRef.current = false;
    setPref(ACTIVE_TRIP_KEY, null);
    const endedAt = Date.now();
    const totals = tripSummary(tripDistanceRef.current, tripStartRef.current, endedAt, tripMaxRef.current);
    const tripId = tripIdRef.current;
    tripIdRef.current = null;
    setIsDriving(false);
    setSheetOpen(tripPresentation(false).groupExpanded);
    let saved = false;
    let saveFailed = getSettings().saveHistory && !tripId;
    try {
      await flushPoints();
      if (memberId) {
        const { error } = await supabase.from("members").update(
          getSettings().hideWhenStopped ? { is_driving: false, lat: null, lng: null, speed_kmh: null } : { is_driving: false },
        ).eq("id", memberId);
        if (error) toast.error("Oprirea nu a putut fi transmisă prietenilor. Poziția ta va fi marcată ca învechită.");
      }
      if (tripId) {
        const avg = tripCountRef.current > 0 ? tripSumRef.current / tripCountRef.current : 0;
        const { error } = await supabase.from("trips").update({
          ended_at: new Date(endedAt).toISOString(),
          distance_m: totals.distanceM,
          max_speed_kmh: totals.maxSpeedKmh,
          avg_speed_kmh: avg,
          duration_s: totals.durationS,
        }).eq("id", tripId);
        saved = !error;
        saveFailed = !!error || pointBufferRef.current.length > 0;
      }
    } catch {
      saveFailed = !!tripId || getSettings().saveHistory;
    } finally {
      setSummary({ ...totals, saved, saveFailed });
      transitionRef.current = false;
    }
  };

  // Auto-stop after 10 minutes without movement
  useEffect(() => {
    if (!isDriving) return;
    const id = window.setInterval(() => {
      const min = getSettings().autoStopMin;
      if (min != null && Date.now() - lastMoveRef.current > min * 60_000) {
        toast.info(`Cursa s-a oprit automat după ${min} minute fără mișcare`);
        stopDriveRef.current?.();
      }
    }, 30000);
    return () => window.clearInterval(id);
  }, [isDriving]);
  const stopDriveRef = useRef<() => void>();
  stopDriveRef.current = stopDrive;

  // Offer to continue a trip that was interrupted by closing the app.
  const resumeOfferedRef = useRef(false);
  useEffect(() => {
    if (!memberId || !code || resumeOfferedRef.current) return;
    resumeOfferedRef.current = true;
    const saved = getPref<ActiveTrip | null>(ACTIVE_TRIP_KEY, null);
    if (!saved) return;
    if (!canResumeTrip(saved, code, Date.now())) { if (saved.code === code) setPref(ACTIVE_TRIP_KEY, null); return; }
    toast("Ai o cursă întreruptă", {
      description: "Aplicația s-a închis în timpul cursei.",
      duration: 20000,
      action: { label: "Continuă cursa", onClick: () => {
        if (drivingRef.current) return;
        tripIdRef.current = saved.tripId;
        tripStartRef.current = saved.startedAt;
        tripDistanceRef.current = saved.distanceM;
        tripMaxRef.current = saved.maxKmh;
        tripSumRef.current = saved.speedSum;
        tripCountRef.current = saved.samples;
        lastPointRef.current = null;
        lastMoveRef.current = Date.now();
        pointBufferRef.current = [];
        drivingRef.current = true;
        setIsDriving(true);
        setSheetOpen(tripPresentation(true).groupExpanded);
        toast.success("Cursa continuă");
      } },
      cancel: { label: "Renunță", onClick: () => setPref(ACTIVE_TRIP_KEY, null) },
    });
  }, [memberId, code]);

  const myRoute = routes.find((r) => r.memberId === me?.id);
  roadLimitRef.current = myRoute?.speedLimitKmh ?? null;
  const maneuver = isDriving && settings.showDirections && myRoute?.steps && me?.lat != null && me?.lng != null
    ? nextManeuver(myRoute.steps, { lat: me.lat, lng: me.lng }) : null;
  const effectiveStyle: MapStyleKey = settings.autoNightMap && mapStyle === "navigation" && !isNightHour(new Date(now)) ? "day" : mapStyle;

  // Read incoming text messages aloud while driving, when enabled.
  const spokenRef = useRef<string | null>(null);
  useEffect(() => {
    if (!visibleNotification || !isDriving || !settings.speakMessages || visibleNotification.message_type === "voice") return;
    if (spokenRef.current === visibleNotification.id || !("speechSynthesis" in window)) return;
    spokenRef.current = visibleNotification.id;
    const u = new SpeechSynthesisUtterance(`${visibleNotification.nickname}: ${visibleNotification.body}`);
    u.lang = "ro-RO";
    window.speechSynthesis.speak(u);
  }, [visibleNotification, isDriving, settings.speakMessages]);

  const [inviteOpen, setInviteOpen] = useState(false);
  const openExternal = (app: "google" | "waze") => {
    if (!destination) return;
    window.open(externalNavUrl(app, destination, waypoints), "_blank", "noopener");
  };
  const leaveRoom = async () => {
    if (drivingRef.current) { toast.error("Oprește cursa înainte să ieși din cameră."); return; }
    if (!confirm("Ieși din această cameră? Prietenii nu te vor mai vedea pe hartă.")) return;
    if (memberId) await supabase.from("members").delete().eq("id", memberId);
    navigate("/rooms");
  };

  useRoomNotifications(members, deviceId, destination, {
    arrivalRadiusM: settings.arrivalRadiusM,
    notifyArrivals: settings.notifyArrivals,
    notifyDriverStarted: settings.notifyDriverStarted,
    waypoints,
  });

  // Detect being removed by the organizer
  const wasMemberRef = useRef(false);
  useEffect(() => {
    if (!memberId) return;
    const present = members.some((m) => m.id === memberId);
    if (present) wasMemberRef.current = true;
    else if (wasMemberRef.current && members.length > 0) {
      wasMemberRef.current = false;
      toast.error("Organizatorul te-a scos din cameră");
      navigate("/rooms", { replace: true });
    }
  }, [members, memberId, navigate]);

  const focusMember = (m: typeof members[number]) => {
    const map = mapRef.current;
    if (!map || m.lat == null || m.lng == null) return;
    setFollowSelf(m.device_id === deviceId);
    map.flyTo({ center: [m.lng, m.lat], zoom: 15, duration: 800 });
  };

  const shareRoom = async () => {
    if (!code) return;
    const url = `${window.location.origin}/drive/${code}`;
    if (navigator.share) {
      try { await navigator.share({ title: "Drive Together", text: `Intră în camera ${code}`, url }); return; } catch { /* cancelled */ }
    }
    await navigator.clipboard.writeText(url);
    toast.success("Link copiat");
  };

  const cycleStyle = () => {
    const order: MapStyleKey[] = ["dark", "navigation", "satellite"];
    const next = order[(order.indexOf(mapStyle) + 1) % order.length];
    setMapStyle(next); setPref("mapStyle", next);
    toast(next === "dark" ? "Hartă întunecată" : next === "navigation" ? "Hartă navigație" : "Hartă satelit");
  };

  const toggleTilt = () => { setTilted(!tilted); setPref("tilted", !tilted); };

  const fitAll = () => {
    const map = mapRef.current;
    if (!map) return;
    const valid = members.filter((m) => m.lat != null && m.lng != null);
    if (valid.length === 0) return;
    if (valid.length === 1) {
      const first = valid[0];
      if (first.lng != null && first.lat != null) map.easeTo({ center: [first.lng, first.lat], zoom: 14 });
      return;
    }
    const bounds = new mapboxgl.LngLatBounds();
    valid.forEach((m) => { if (m.lng != null && m.lat != null) bounds.extend([m.lng, m.lat]); });
    map.fitBounds(bounds, { padding: cameraPadding, maxZoom: 15, duration: 600 });
    setFollowSelf(false);
  };

  const centerSelf = () => {
    setFollowSelf(true);
    const map = mapRef.current;
    if (!map || me?.lat == null || me?.lng == null) return;
    map.easeTo({ center: [me.lng, me.lat], zoom: 15 });
  };

  const copyCode = () => {
    if (!code) return;
    navigator.clipboard.writeText(code);
    toast.success("Cod copiat");
  };

  const setDestination = async (lat: number, lng: number, label: string) => {
    if (!roomId || routeBlocked()) return;
    const { error } = await supabase.from("rooms").update({
      dest_lat: lat,
      dest_lng: lng,
      dest_label: label,
      dest_set_by: profile.nickname,
      ...changedBy(), route_change_kind: "destination",
      dest_updated_at: new Date().toISOString(),
    }).eq("id", roomId);
    if (error) toast.error("Nu s-a putut salva destinația");
    else toast.success("Destinație setată");
  };

  const clearDestination = async () => {
    if (!roomId || routeBlocked()) return;
    await supabase.from("rooms").update({
      dest_lat: null, dest_lng: null, dest_label: null,
      dest_set_by: null, dest_updated_at: new Date().toISOString(),
      waypoints: [], ...changedBy(), route_change_kind: "destination_clear",
    }).eq("id", roomId);
    toast.success("Destinație ștearsă");
  };

  const handleLongPress = useCallback((lat: number, lng: number) => {
    setDestination(lat, lng, `Punct (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, profile.nickname, room?.route_locked, isOrganizer]);

  const startDistRef = useRef<Record<string, { key: string; d: number }>>({});
  const progressFor = (memberId: string, dist: number | null) => {
    if (dist == null || !destination) return null;
    const key = `${destination.lat},${destination.lng}`;
    const s0 = startDistRef.current[memberId];
    if (!s0 || s0.key !== key || dist > s0.d) startDistRef.current[memberId] = { key, d: Math.max(dist, 1) };
    const d0 = startDistRef.current[memberId].d;
    return Math.min(1, Math.max(0, 1 - dist / d0));
  };

  if (!token) return <MapboxTokenPrompt onSaved={() => setToken(getMapboxToken())} />;

  return (
    <div className="relative h-dvh w-full overflow-hidden">
      <LiveMap
        token={token}
        now={now}
        cameraPadding={cameraPadding}
        members={members}
        selfDeviceId={deviceId}
        followSelf={followSelf}
        destination={destination}
        waypoints={waypoints}
        bubbles={bubbles}
        onMapReady={(m) => { mapRef.current = m; }}
        onLongPress={handleLongPress}
        onRoutesUpdate={setRoutes}
        mapStyle={effectiveStyle}
        tilted={tilted && isDriving}
        units={settings.units}
        rotateWithHeading={settings.rotateWithHeading && isDriving}
        showOthersRoutes={settings.showOthersRoutes}
      />

      <div ref={headerRef} className="pointer-events-none absolute inset-x-0 top-0 safe-top">
        <div className="pointer-events-auto mx-auto flex max-w-3xl items-center justify-between gap-3 px-3 py-3">
          <div className="map-header flex min-w-0 items-center gap-2 px-2 py-1">
            <Button size="icon" variant="ghost" onClick={() => navigate("/rooms")} aria-label="Înapoi la camere" title="Înapoi la camere"><ArrowLeft /></Button>
            <div className="min-w-0 pr-2"><p className="text-xs font-bold">Drive Together</p><p className="text-[10px] text-muted-foreground">{isDriving ? "Cursă în desfășurare" : "Pregătit de plecare"}</p></div>
          </div>
          <div className="map-header flex items-center gap-1 p-1">
            {!isDriving && <Button size="icon" variant="ghost" onClick={() => setProfileOpen(true)} aria-label="Profilul tău" title="Profilul tău"><UserRound /></Button>}
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" aria-label="Mai mult" title="Mai mult"><MoreHorizontal /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuItem onClick={() => setDestDialogOpen(true)}><Flag /> Traseu</DropdownMenuItem>
                {destination && <DropdownMenuItem onClick={() => openExternal("google")}><Navigation /> Deschide în Google Maps</DropdownMenuItem>}
                {destination && <DropdownMenuItem onClick={() => openExternal("waze")}><Navigation /> Deschide în Waze</DropdownMenuItem>}
                <DropdownMenuItem onClick={fitAll}><Users /> Vezi tot grupul</DropdownMenuItem>
                <DropdownMenuItem onClick={cycleStyle}><Layers /> Schimbă stilul hărții</DropdownMenuItem>
                <DropdownMenuItem onClick={toggleTilt}><Box /> Vedere 3D {tilted ? "· pornită" : "· oprită"}</DropdownMenuItem>
                {isOrganizer && <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="text-xs text-muted-foreground">Organizator</DropdownMenuLabel>
                  <DropdownMenuItem onClick={toggleRouteLock}>{room?.route_locked ? <Unlock /> : <Lock />} {room?.route_locked ? "Deblochează traseul" : "Blochează traseul"}</DropdownMenuItem>
                  {others.length > 0 && <DropdownMenuSub>
                    <DropdownMenuSubTrigger><UserMinus /> Scoate un membru</DropdownMenuSubTrigger>
                    <DropdownMenuSubContent>
                      {others.map((m) => <DropdownMenuItem key={m.id} onClick={() => removeMember(m.id, m.nickname)}>{m.nickname}</DropdownMenuItem>)}
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>}
                </>}
                {!isOrganizer && room?.route_locked && <DropdownMenuLabel className="flex items-center gap-2 text-xs font-normal text-muted-foreground"><Lock className="h-3 w-3" /> Traseu blocat de organizator</DropdownMenuLabel>}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setStopsOpen(true)}><Sparkles /> Idei de opriri cu AI</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setBoardOpen(true)}><Trophy /> Clasament și curse comune</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setSettingsOpen(true)}><Bell /> Setări</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setInviteOpen(true)}><QrCode /> Invită cu cod QR</DropdownMenuItem>
                <DropdownMenuItem onClick={copyCode}><Copy /> Copiază codul camerei</DropdownMenuItem>
                <DropdownMenuItem onClick={shareRoom}><Share2 /> Trimite link</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setProfileOpen(true)}><UserRound /> Profil și deconectare</DropdownMenuItem>
                <DropdownMenuItem onClick={leaveRoom} className="text-destructive focus:text-destructive"><LogOut /> Ieși din cameră</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        {(!online || geoError) && <div role="status" className="pointer-events-auto mx-3 mb-2 flex items-center gap-2 rounded-lg border border-destructive/40 bg-background/95 px-3 py-2 text-xs text-destructive">
          {!online ? <WifiOff className="h-4 w-4 shrink-0" /> : <LocateOff className="h-4 w-4 shrink-0" />}
          <span>{!online ? "Fără conexiune — reîncercăm automat" : geoError === "DENIED" ? "Locația e blocată. Activeaz-o din setările browserului / telefonului." : "Semnal GPS slab"}</span>
        </div>}
      </div>

      {!isDriving && <div className="absolute right-3 flex flex-col gap-2" style={{ top: cameraPadding.top + 8 }}>
        <Button size="icon" variant="map" onClick={centerSelf} aria-label="Centrează pe mine" title="Centrează pe mine" className="h-12 w-12"><Crosshair /></Button>
        <Button size="icon" variant={destination ? "default" : "map"} onClick={() => setDestDialogOpen(true)} aria-label="Traseu" title="Traseu" className="h-12 w-12"><Flag /></Button>
        <Button size="icon" variant="map" onClick={() => setChatOpen(true)} aria-label="Mesaj rapid" title="Mesaj rapid" className="h-12 w-12"><MessageCircle /></Button>
      </div>}

      <div ref={dockRef} className="absolute inset-x-0 bottom-0">
        <DriveDock driving={isDriving} speed={me?.speed_kmh ?? 0} hideSpeed={hideSpeed || (isDriving && (!me || positionFreshness(me.last_update, me.lat != null && me.lng != null, now).stale))} units={settings.units} startDisabled={!memberId}
          destination={destination ? destination.label ?? "Punct ales" : null} nextStop={isDriving ? waypoints[0]?.label : undefined}
          route={myRoute} maneuver={maneuver} speedLimitKmh={settings.showSpeedLimit ? myRoute?.speedLimitKmh ?? null : null} code={code} count={members.length}
          liveCount={members.filter(m => m.is_driving && !positionFreshness(m.last_update, m.lat != null && m.lng != null, now).stale).length}
          expanded={sheetOpen} onExpand={() => setSheetOpen(!sheetOpen)} onStart={startDrive} onStop={stopDrive}
          onCenter={centerSelf} onChat={() => setChatOpen(true)} onRoute={() => setDestDialogOpen(true)} onCopy={copyCode} onShare={shareRoom}
          messageNotice={visibleNotification && <div className="mb-3 flex items-center gap-3 border-l-2 border-primary bg-primary/10 px-3 py-2" role="status" aria-live="polite">
            {visibleNotification.message_type === "voice" ? <Mic className="h-4 w-4 shrink-0 text-primary" /> : <MessageCircle className="h-4 w-4 shrink-0 text-primary" />}
            <div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold">{visibleNotification.nickname}</p><p className="line-clamp-2 break-words text-xs text-muted-foreground">{visibleNotification.message_type === "voice" ? `Mesaj vocal nou · ${visibleNotification.audio_duration_s} s` : visibleNotification.body}</p></div>
            <Button variant="ghost" size="icon" onClick={dismissNotification} aria-label="Ascunde notificarea" title="Ascunde notificarea"><X /></Button>
          </div>}
          voiceControls={<DriveVoiceMessages messages={messages} selfUserId={session?.user.id ?? null} disabled={!roomId || !online} sending={sending} onSend={(blob, duration) => sendVoice(blob, duration, profile.nickname)} />}>
          {others.length === 0 && <div className="flex items-center justify-between gap-3 py-2">
            <p className="text-xs text-muted-foreground">Ești singur în cameră.</p><Button size="sm" variant="secondary" onClick={shareRoom}><Share2 />Invită prieteni</Button>
          </div>}
          {sortedMembers.map((m) => {
            const route = routes.find((r) => r.memberId === m.id);
            const progress = progressFor(m.id, route?.distanceM ?? null);
            const freshness = positionFreshness(m.last_update, m.lat != null && m.lng != null, now);
            const live = m.is_driving && !freshness.stale;
            return <Button key={m.id} variant="ghost" onClick={() => focusMember(m)} className="relative flex h-auto min-h-16 w-full justify-between gap-3 overflow-hidden rounded-none border-b border-border px-1 py-3 text-left">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border text-xs font-semibold" style={{ color: m.color }}>{m.nickname.slice(0, 1).toUpperCase()}</span>
                <div className="min-w-0"><div className="flex items-center gap-2"><span className="truncate text-sm font-semibold">{m.nickname}{m.device_id === deviceId ? " (tu)" : ""}</span><span className={live ? "text-[10px] text-speed-low" : "text-[10px] text-muted-foreground"}>{live ? "live" : m.is_driving ? "GPS în așteptare" : "oprit"}</span></div>
                <p className="mt-1 truncate text-[11px] text-muted-foreground">{route ? `${formatDistanceUnit(route.distanceM, settings.units)} · ETA ${formatEta(route.durationS)}` : ""}</p>
                <p className={freshness.stale ? "mt-1 text-[10px] text-speed-mid" : "mt-1 text-[10px] text-speed-low"}>{freshness.label}</p></div>
              </div>
              <div className="shrink-0 text-right"><span className="text-lg font-semibold tabular-nums">{m.hide_speed || freshness.stale ? "—" : Math.round(convertSpeed(m.speed_kmh ?? 0, settings.units))}</span><span className="ml-1 text-[10px] text-muted-foreground">{m.hide_speed ? "" : speedUnitLabel(settings.units)}</span></div>
              {progress != null && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-border"><span className="block h-full bg-primary" style={{ width: `${Math.round(progress * 100)}%` }} /></span>}
            </Button>;
          })}
        </DriveDock>
      </div>

      <TripSummaryDialog summary={summary} units={settings.units} onClose={() => setSummary(null)} />

      <DestinationDialog
        open={destDialogOpen}
        onOpenChange={setDestDialogOpen}
        token={token}
        proximity={me?.lat != null && me?.lng != null ? { lat: me.lat, lng: me.lng } : null}
        currentLabel={destination?.label}
        onPick={(lat, lng, label) => setDestination(lat, lng, label)}
        onClear={clearDestination}
        waypoints={waypoints}
        onAddWaypoint={async (lat, lng, label) => {
          if (await saveWaypoints([...waypoints, { lat, lng, label }], "waypoint_add")) {
            toast.success("Oprire adăugată");
            window.__lovableEvents?.track?.("project.waypoint_added", { waypoint_count: waypoints.length + 1 });
          }
        }}
        onRemoveWaypoint={(i) => saveWaypoints(waypoints.filter((_, j) => j !== i), "waypoint_remove")}
        onOptimize={() => { setDestDialogOpen(false); setOptimizeOpen(true); }}
        onRecommend={() => { setDestDialogOpen(false); setStopsOpen(true); }}
        onReorder={(from, to) => {
          const next = [...waypoints];
          const [it] = next.splice(from, 1);
          next.splice(to, 0, it);
          saveWaypoints(next, "reorder");
        }}
      />

      <QuickChatDialog open={chatOpen} onOpenChange={setChatOpen} messages={messages} driving={isDriving}
        selfUserId={session?.user.id ?? null} sending={sending} disabled={!roomId || !online}
        onSend={(body) => sendMessage(body, profile.nickname)}
        voiceControls={<DriveVoiceMessages messages={messages} selfUserId={session?.user.id ?? null} disabled={!roomId || !online} sending={sending} onSend={(blob, duration) => sendVoice(blob, duration, profile.nickname)} />} />
      <OptimizeStopsDialog
        open={optimizeOpen}
        onOpenChange={setOptimizeOpen}
        destination={destination ? { lat: destination.lat, lng: destination.lng, label: destination.label ?? "Destinație" } : null}
        stops={waypoints}
        origin={me?.lat != null && me?.lng != null ? { lat: me.lat, lng: me.lng } : null}
        onApply={async (ordered) => {
          if (await saveWaypoints(ordered, "reorder")) {
            toast.success("Ordinea opririlor a fost actualizată");
            window.__lovableEvents?.track?.("project.stop_order_applied", { stop_count: ordered.length });
          }
        }}
      />
      <ProfileDialog
        open={profileOpen}
        onOpenChange={setProfileOpen}
        email={session?.user.email}
        memberId={memberId}
        onSaved={() => setProfileTick((t) => t + 1)}
      />
      <LeaderboardDialog open={boardOpen} onOpenChange={setBoardOpen} roomId={roomId} />

      <StopsDialog
        open={stopsOpen}
        onOpenChange={setStopsOpen}
        defaultDestination={destination?.label ?? undefined}
        origin={me?.lat != null && me?.lng != null ? `${me.lat.toFixed(4)}, ${me.lng.toFixed(4)}` : undefined}
      />

      {code && <InviteDialog open={inviteOpen} onOpenChange={setInviteOpen} code={code} onShare={shareRoom} onCopy={copyCode} />}
      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        hideSpeed={hideSpeed}
        onHideSpeedChange={(v) => { setHideSpeed(v); setPref("hideSpeed", v); }}
        speedLimit={speedLimit}
        onSpeedLimitChange={(v) => { setSpeedLimit(v); setPref("speedLimit", v); }}
        mapStyle={mapStyle}
        onMapStyleChange={(v) => { setMapStyle(v); setPref("mapStyle", v); }}
        tilted={tilted}
        onTiltedChange={(v) => { setTilted(v); setPref("tilted", v); }}
      />
    </div>
  );
}

function beep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = 880;
    g.gain.value = 0.2;
    o.connect(g); g.connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + 0.35);
    o.onended = () => ctx.close();
  } catch { /* audio not available */ }
}
