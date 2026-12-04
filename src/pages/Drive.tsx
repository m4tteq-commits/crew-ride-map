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
import { SpeedBadge } from "@/components/SpeedBadge";
import { DestinationDialog } from "@/components/DestinationDialog";
import { StopsDialog } from "@/components/StopsDialog";
import { QuickChatDialog } from "@/components/QuickChatDialog";
import { LeaderboardDialog } from "@/components/LeaderboardDialog";
import { OptimizeStopsDialog } from "@/components/OptimizeStopsDialog";
import { useRoomMessages } from "@/hooks/useRoomMessages";
import { useAuth } from "@/hooks/useAuth";
import { ProfileDialog } from "@/components/ProfileDialog";
import { PRESETS } from "@/components/QuickChatDialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ArrowLeft, Crosshair, Users, Play, Square, Copy, MapPin, Flag, Share2, Layers, WifiOff, ChevronDown, ChevronUp, EyeOff, Eye, Bell, LocateOff, Box, Sparkles, MessageCircle, Trophy, MoreHorizontal, UserRound } from "lucide-react";
import { toast } from "sonner";
import { haversineMeters, formatEta, writeIntervalMs, formatDistanceUnit, convertSpeed, speedUnitLabel, approximateCoord } from "@/lib/geo";
import { useSettings, getSettings } from "@/lib/settings";
import type { RouteInfo, MapStyleKey } from "@/components/LiveMap";
import { useWakeLock } from "@/hooks/useWakeLock";
import { useOnline } from "@/hooks/useOnline";
import { useRoomNotifications } from "@/hooks/useRoomNotifications";
import { SettingsDialog } from "@/components/SettingsDialog";
import mapboxgl from "mapbox-gl";

export default function Drive() {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const profile = getProfile();
  const deviceId = getDeviceId();

  const [token, setToken] = useState<string | null>(getMapboxToken());
  const [roomId, setRoomId] = useState<string | null>(null);
  const [memberId, setMemberId] = useState<string | null>(null);
  const [isDriving, setIsDriving] = useState(false);
  const { settings } = useSettings();
  const [followSelf, setFollowSelf] = useState(() => getSettings().followSelfDefault);
  const [destDialogOpen, setDestDialogOpen] = useState(false);
  const [routes, setRoutes] = useState<RouteInfo[]>([]);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const [mapStyle, setMapStyle] = useState<MapStyleKey>(getPref("mapStyle", "dark"));
  const [tilted, setTilted] = useState<boolean>(getPref("tilted", false));
  const [sheetOpen, setSheetOpen] = useState(true);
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
          last_update: new Date().toISOString(),
        }).eq("id", existing.id);
      } else {
        const { data: created } = await supabase.from("members").insert({
          room_id: room.id,
          device_id: deviceId,
          nickname: profile.nickname,
          color: profile.color,
        }).select("id").single();
        if (created) setMemberId(created.id);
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

  const flushPoints = useCallback(async () => {
    const batch = pointBufferRef.current;
    if (batch.length === 0) return;
    pointBufferRef.current = [];
    const { error } = await supabase.from("trip_points").insert(batch);
    if (error) pointBufferRef.current = [...batch, ...pointBufferRef.current]; // retry later
  }, []);

  const onSample = useCallback(async (s: GeoSample) => {
    if (!memberId) return;

    const cfg = getSettings();
    if (s.speedKmh >= cfg.stationaryKmh) lastMoveRef.current = Date.now();

    // Speed alert
    const limit = speedLimitRef.current;
    if (limit) {
      if (s.speedKmh > limit && !overLimitRef.current) {
        overLimitRef.current = true;
        toast.warning(`Ai depășit ${Math.round(convertSpeed(limit, cfg.units))} ${speedUnitLabel(cfg.units)}`);
        if (cfg.alertVibrate) navigator.vibrate?.([200, 100, 200]);
        if (cfg.alertSound) beep();
      } else if (s.speedKmh < limit - 5) overLimitRef.current = false;
    }

    // Trip tracking
    if (tripIdRef.current) {
      if (lastPointRef.current) {
        tripDistanceRef.current += haversineMeters(
          lastPointRef.current.lat, lastPointRef.current.lng, s.lat, s.lng
        );
      }
      lastPointRef.current = { lat: s.lat, lng: s.lng };
      if (s.speedKmh > tripMaxRef.current) tripMaxRef.current = s.speedKmh;
      tripSumRef.current += s.speedKmh;
      tripCountRef.current += 1;
      pointBufferRef.current.push({ trip_id: tripIdRef.current, lat: s.lat, lng: s.lng, speed_kmh: s.speedKmh });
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
      last_update: new Date().toISOString(),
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
  // Bubbles: latest message per user, visible for 8s
  const [bubbles, setBubbles] = useState<Record<string, string>>({});
  const lastBubbleIdRef = useRef<string | null>(null);
  const { session } = useAuth();
  const messages = useRoomMessages(roomId, session?.user.id ?? null);
  const waypoints = room?.waypoints ?? [];
  useEffect(() => {
    const m = messages[0];
    if (!m || m.id === lastBubbleIdRef.current) return;
    const first = lastBubbleIdRef.current === null;
    lastBubbleIdRef.current = m.id;
    if (first || Date.now() - new Date(m.created_at).getTime() > 15_000) return;
    setBubbles((b) => ({ ...b, [m.user_id]: m.body }));
    const t = setTimeout(() => setBubbles((b) => { const n = { ...b }; if (n[m.user_id] === m.body) delete n[m.user_id]; return n; }), 8000);
    return () => clearTimeout(t);
  }, [messages]);
  const quickSend = async (body: string) => {
    if (!roomId) return;
    const { error } = await supabase.from("room_messages").insert({ room_id: roomId, nickname: profile.nickname, body });
    if (error) toast.error("Mesajul nu a fost trimis"); else toast.success("Trimis");
  };
  const changedBy = () => ({ route_changed_by: session?.user.id ?? null, route_changed_by_name: profile.nickname });
  const saveWaypoints = async (next: typeof waypoints, kind: string) => {
    if (!roomId) return false;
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
    setIsDriving(true);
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
    setIsDriving(false);
    await flushPoints();
    if (memberId) {
      await supabase.from("members").update(
        getSettings().hideWhenStopped ? { is_driving: false, lat: null, lng: null, speed_kmh: null } : { is_driving: false },
      ).eq("id", memberId);
    }
    if (tripIdRef.current) {
      const duration = Math.round((Date.now() - tripStartRef.current) / 1000);
      const avg = tripCountRef.current > 0 ? tripSumRef.current / tripCountRef.current : 0;
      await supabase.from("trips").update({
        ended_at: new Date().toISOString(),
        distance_m: Math.round(tripDistanceRef.current),
        max_speed_kmh: tripMaxRef.current,
        avg_speed_kmh: avg,
        duration_s: duration,
      }).eq("id", tripIdRef.current);
      tripIdRef.current = null;
    }
    toast.success(getSettings().saveHistory ? "Cursă oprită și salvată" : "Cursă oprită");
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

  useRoomNotifications(members, deviceId, destination, {
    arrivalRadiusM: settings.arrivalRadiusM,
    notifyArrivals: settings.notifyArrivals,
    notifyDriverStarted: settings.notifyDriverStarted,
  });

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
      map.easeTo({ center: [valid[0].lng!, valid[0].lat!], zoom: 14 });
      return;
    }
    const bounds = new mapboxgl.LngLatBounds();
    valid.forEach((m) => bounds.extend([m.lng!, m.lat!]));
    map.fitBounds(bounds, { padding: 80, maxZoom: 15, duration: 600 });
    setFollowSelf(false);
  };

  const centerSelf = () => {
    setFollowSelf(true);
    const map = mapRef.current;
    if (!map || !me?.lat || !me?.lng) return;
    map.easeTo({ center: [me.lng, me.lat], zoom: 15 });
  };

  const copyCode = () => {
    if (!code) return;
    navigator.clipboard.writeText(code);
    toast.success("Cod copiat");
  };

  const setDestination = async (lat: number, lng: number, label: string) => {
    if (!roomId) return;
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
    if (!roomId) return;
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
  }, [roomId, profile.nickname]);

  const startDistRef = useRef<Record<string, { key: string; d: number }>>({});
  const progressFor = (memberId: string, dist: number | null) => {
    if (dist == null || !destination) return null;
    const key = `${destination.lat},${destination.lng}`;
    const s0 = startDistRef.current[memberId];
    if (!s0 || s0.key !== key || dist > s0.d) startDistRef.current[memberId] = { key, d: Math.max(dist, 1) };
    const d0 = startDistRef.current[memberId].d;
    return Math.min(1, Math.max(0, 1 - dist / d0));
  };

  const distanceToDest = (m: typeof members[number]) => {
    if (!destination || m.lat == null || m.lng == null) return null;
    return haversineMeters(m.lat, m.lng, destination.lat, destination.lng);
  };

  if (!token) return <MapboxTokenPrompt onSaved={() => setToken(getMapboxToken())} />;

  return (
    <div className="relative h-screen w-screen overflow-hidden">
      <LiveMap
        token={token}
        members={members}
        selfDeviceId={deviceId}
        followSelf={followSelf}
        destination={destination}
        waypoints={waypoints}
        bubbles={bubbles}
        onMapReady={(m) => { mapRef.current = m; }}
        onLongPress={handleLongPress}
        onRoutesUpdate={setRoutes}
        mapStyle={mapStyle}
        tilted={tilted && isDriving}
        units={settings.units}
        rotateWithHeading={settings.rotateWithHeading && isDriving}
        showOthersRoutes={settings.showOthersRoutes}
      />

      {(!online || geoError) && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center safe-top">
          <div className="mt-3 flex max-w-[70%] items-center gap-2 rounded-full bg-destructive px-3 py-1.5 text-xs font-semibold text-destructive-foreground shadow-card">
            {!online ? <WifiOff className="h-3.5 w-3.5 shrink-0" /> : <LocateOff className="h-3.5 w-3.5 shrink-0" />}
            <span>
              {!online
                ? "Fără conexiune — reîncercăm automat"
                : geoError === "DENIED"
                  ? "Locația e blocată. Activeaz-o din setările browserului / telefonului."
                  : "Semnal GPS slab"}
            </span>
          </div>
        </div>
      )}

      {/* Top bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 safe-top">
        <div className="pointer-events-auto flex items-start justify-between gap-2 p-3">
          <div className="flex gap-2">
            <Button size="icon" variant="secondary" onClick={() => navigate("/rooms")} className="h-11 w-11 rounded-full shadow-card" aria-label="Înapoi la camere">
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <Button size="icon" variant="secondary" onClick={() => setProfileOpen(true)} className="h-11 w-11 rounded-full shadow-card" aria-label="Profilul tău">
              <span className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-background" style={{ backgroundColor: profile.color }}>
                {profile.nickname.slice(0, 1).toUpperCase() || <UserRound className="h-4 w-4" />}
              </span>
            </Button>
          </div>
          <div className="flex flex-col gap-2">
            <Button size="icon" variant="secondary" onClick={centerSelf} className="h-11 w-11 rounded-full shadow-card" aria-label="Centrează pe mine">
              <Crosshair className="h-5 w-5" />
            </Button>
            <Button size="icon" variant={destination ? "default" : "secondary"} onClick={() => setDestDialogOpen(true)} className="h-11 w-11 rounded-full shadow-card" aria-label="Traseu">
              <Flag className="h-5 w-5" />
            </Button>
            <Button size="icon" variant="secondary" onClick={() => setChatOpen(true)} className="h-11 w-11 rounded-full shadow-card" aria-label="Mesaj rapid">
              <MessageCircle className="h-5 w-5" />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon" variant="secondary" className="h-11 w-11 rounded-full shadow-card" aria-label="Mai mult">
                  <MoreHorizontal className="h-5 w-5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem onClick={fitAll}><Users className="h-4 w-4" /> Vezi tot grupul</DropdownMenuItem>
                <DropdownMenuItem onClick={cycleStyle}><Layers className="h-4 w-4" /> Schimbă stilul hărții</DropdownMenuItem>
                <DropdownMenuItem onClick={toggleTilt}><Box className="h-4 w-4" /> Vedere 3D {tilted ? "· pornită" : "· oprită"}</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setStopsOpen(true)}><Sparkles className="h-4 w-4" /> Idei de opriri cu AI</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setBoardOpen(true)}><Trophy className="h-4 w-4" /> Clasament și curse comune</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setSettingsOpen(true)}><Bell className="h-4 w-4" /> Setări</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setProfileOpen(true)}><UserRound className="h-4 w-4" /> Profil și deconectare</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>

      {/* Bottom card */}
      <div className="absolute inset-x-0 bottom-0 safe-bottom">
        <Card className="mx-3 mb-3 bg-card/95 p-4 shadow-card backdrop-blur animate-in slide-in-from-bottom-4">
          <button
            onClick={() => setSheetOpen(!sheetOpen)}
            className="-mt-2 mb-2 flex w-full justify-center text-muted-foreground"
            aria-label={sheetOpen ? "Restrânge lista" : "Extinde lista"}
          >
            {sheetOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
          {isDriving && (
            <div className="mb-3 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-5xl font-black tabular-nums leading-none">{hideSpeed ? "—" : Math.round(convertSpeed(me?.speed_kmh ?? 0, settings.units))}</div>
                  <div className="text-xs text-muted-foreground">{speedUnitLabel(settings.units)}{destination && routes.find((r) => r.memberId === me?.id) ? ` · ETA ${formatEta(routes.find((r) => r.memberId === me?.id)!.durationS)}` : ""}</div>
                </div>
                <Button onClick={stopDrive} variant="destructive" className="h-16 w-16 shrink-0 rounded-full text-base" aria-label="Oprește cursa">
                  <Square className="h-6 w-6" />
                </Button>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {PRESETS.slice(0, 4).map((p) => (
                  <Button key={p} variant="secondary" className="h-11 shrink-0 rounded-full px-4 text-sm" onClick={() => quickSend(p)}>{p}</Button>
                ))}
              </div>
            </div>
          )}
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <button
                onClick={copyCode}
                className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-secondary/60 px-2.5 py-1 text-xs font-mono font-semibold hover:bg-secondary"
                aria-label="Copiază codul camerei"
              >
                {code}
                <Copy className="h-3 w-3 opacity-60" />
              </button>
              <button
                onClick={shareRoom}
                className="mb-1 ml-1.5 inline-flex items-center gap-1 rounded-full bg-secondary/60 px-2.5 py-1 text-xs font-semibold hover:bg-secondary"
                aria-label="Trimite link"
              >
                <Share2 className="h-3 w-3" /> Link
              </button>
              {hideSpeed && <EyeOff className="mb-1 ml-1.5 inline h-3.5 w-3.5 text-muted-foreground" aria-label="Viteza ta e ascunsă" />}
              <p className="truncate text-sm font-semibold">
                {members.length} în cameră · {others.filter(o => o.is_driving).length + (isDriving ? 1 : 0)} conduc
              </p>
            </div>
            {isDriving ? null : (
              <Button onClick={startDrive} size="lg" className="shrink-0 rounded-full bg-gradient-primary shadow-glow">
                <Play className="h-4 w-4" /> Start drive
              </Button>
            )}
          </div>

          {sheetOpen && destination && (
            <button
              onClick={() => setDestDialogOpen(true)}
              className="mb-3 flex w-full items-center gap-2 rounded-lg bg-primary/15 px-3 py-2 text-left text-sm"
            >
              <MapPin className="h-4 w-4 shrink-0 text-primary" />
              <span className="truncate">
                <span className="font-semibold">Destinație:</span>{" "}
                <span className="text-muted-foreground">{destination.label ?? "Punct ales"}</span>
              </span>
            </button>
          )}

          {sheetOpen && !destination && (
            <button
              onClick={() => setDestDialogOpen(true)}
              className="mb-3 flex w-full items-center gap-2 rounded-lg border border-dashed border-border px-3 py-2 text-left text-sm text-muted-foreground"
            >
              <Flag className="h-4 w-4 shrink-0" /> Nicio destinație — apasă ca să alegi una pentru grup
            </button>
          )}

          {sheetOpen && <div className="max-h-48 space-y-2 overflow-y-auto">
            {others.length === 0 && (
              <div className="rounded-lg bg-secondary/30 p-3 text-center">
                <p className="text-sm text-muted-foreground">Ești singur în cameră. Invită-ți prietenii.</p>
                <Button size="sm" variant="secondary" className="mt-2" onClick={shareRoom}><Share2 className="h-4 w-4" /> Trimite link</Button>
              </div>
            )}
            {sortedMembers.map((m) => {
              const route = routes.find((r) => r.memberId === m.id);
              const dist = route ? route.distanceM : distanceToDest(m);
              const eta = route?.durationS;
              const progress = progressFor(m.id, dist);
              const live = m.is_driving && Date.now() - new Date(m.last_update).getTime() < 120_000;
              return (
                <button key={m.id} onClick={() => focusMember(m)} className="relative flex w-full items-center justify-between gap-3 overflow-hidden rounded-lg bg-secondary/40 px-3 py-2 text-left transition hover:bg-secondary/70">
                  {progress != null && (
                    <span className="absolute inset-x-0 bottom-0 h-1 bg-border">
                      <span className="block h-full bg-primary transition-all" style={{ width: `${Math.round(progress * 100)}%` }} />
                    </span>
                  )}
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: m.color, opacity: m.is_driving ? 1 : 0.4 }}
                    />
                    <span className="truncate text-sm font-medium">
                      {m.nickname}{m.device_id === deviceId ? " (tu)" : ""}
                    </span>
                    <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase ${live ? "bg-speed-low/20 text-speed-low" : "bg-muted text-muted-foreground"}`}>
                      {live ? "live" : "oprit"}
                    </span>
                    {dist != null && (
                      <span className="shrink-0 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">
                        {formatDistanceUnit(dist, settings.units)}
                      </span>
                    )}
                    {eta != null && (
                      <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-[10px] font-semibold text-accent-foreground">
                        ETA {formatEta(eta)}
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col items-end">
                    {m.hide_speed ? (
                      <span className="text-sm text-muted-foreground">—</span>
                    ) : (
                      <SpeedBadge kmh={m.speed_kmh ?? 0} size="sm" />
                    )}
                    <span className="text-[10px] text-muted-foreground">{ago(m.last_update)}</span>
                  </div>
                </button>
              );
            })}
          </div>}
        </Card>
      </div>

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

      <QuickChatDialog open={chatOpen} onOpenChange={setChatOpen} roomId={roomId} nickname={profile.nickname} messages={messages} />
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

function ago(iso: string) {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 10) return "acum";
  if (s < 60) return `acum ${s}s`;
  if (s < 3600) return `acum ${Math.floor(s / 60)} min`;
  return `acum ${Math.floor(s / 3600)} h`;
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
