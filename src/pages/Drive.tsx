import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import type mapboxgl from "mapbox-gl";
import { ArrowLeft, Crosshair, Flag, LocateOff, MessageCircle, Share2, UserRound, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getDeviceId, getMapboxToken, getProfile, getPref, setPref, setPendingRoom } from "@/lib/device";
import { useGeolocation } from "@/hooks/useGeolocation";
import { useRoomMembers } from "@/hooks/useRoomMembers";
import { useRoom } from "@/hooks/useRoom";
import { useRoomMessages } from "@/hooks/useRoomMessages";
import { useAuth } from "@/hooks/useAuth";
import { useWakeLock } from "@/hooks/useWakeLock";
import { useOnline } from "@/hooks/useOnline";
import { useNow } from "@/hooks/useNow";
import { useCameraPadding } from "@/hooks/useCameraPadding";
import { useRoomNotifications } from "@/hooks/useRoomNotifications";
import { useTripRecorder } from "@/hooks/useTripRecorder";
import { useRouteEditing } from "@/hooks/useRouteEditing";
import { Button } from "@/components/ui/button";
import { MapboxTokenPrompt } from "@/components/MapboxTokenPrompt";
import { QuickChatDialog } from "@/components/QuickChatDialog";
import { TripSummaryDialog } from "@/components/TripSummaryDialog";
import { DriveDock } from "@/components/DriveDock";
import { DriveMenu } from "@/components/DriveMenu";
import { DriveMessageNotice } from "@/components/DriveMessageNotice";
import { DriveVoiceMessages } from "@/components/DriveVoiceMessages";
import { DriveMemberList } from "@/components/DriveMemberList";
import type { RouteInfo, MapStyleKey } from "@/components/LiveMap";
import { tripPresentation } from "@/lib/drive-view";
import { messageBubbles, shouldNotifyMessage } from "@/lib/room-chat";
import { positionFreshness } from "@/lib/geo";
import { useSettings, getSettings } from "@/lib/settings";
import { nextManeuver, externalNavUrl, isNightHour } from "@/lib/navigation";

const LiveMap = lazy(() => import("@/components/LiveMap").then((m) => ({ default: m.LiveMap })));
// Secondary panels load the first time they are opened.
const DestinationDialog = lazy(() => import("@/components/DestinationDialog").then((m) => ({ default: m.DestinationDialog })));
const StopsDialog = lazy(() => import("@/components/StopsDialog").then((m) => ({ default: m.StopsDialog })));
const OptimizeStopsDialog = lazy(() => import("@/components/OptimizeStopsDialog").then((m) => ({ default: m.OptimizeStopsDialog })));
const LeaderboardDialog = lazy(() => import("@/components/LeaderboardDialog").then((m) => ({ default: m.LeaderboardDialog })));
const ProfileDialog = lazy(() => import("@/components/ProfileDialog").then((m) => ({ default: m.ProfileDialog })));
const SettingsDialog = lazy(() => import("@/components/SettingsDialog").then((m) => ({ default: m.SettingsDialog })));
const InviteDialog = lazy(() => import("@/components/InviteDialog").then((m) => ({ default: m.InviteDialog })));

type Panel = "route" | "stops" | "chat" | "board" | "optimize" | "profile" | "settings" | "invite";
const LIVE_WINDOW_MS = 120_000;

export default function Drive() {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const profile = getProfile();
  const deviceId = getDeviceId();
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const { settings } = useSettings();
  const online = useOnline();
  const now = useNow(5000);

  const [token, setToken] = useState<string | null>(getMapboxToken());
  const { dockRef, headerRef, cameraPadding } = useCameraPadding(token);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [memberId, setMemberId] = useState<string | null>(null);
  const [followSelf, setFollowSelf] = useState(() => getSettings().followSelfDefault);
  const [routes, setRoutes] = useState<RouteInfo[]>([]);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const [mapStyle, setMapStyle] = useState<MapStyleKey>(getPref("mapStyle", "dark"));
  const [tilted, setTilted] = useState<boolean>(getPref("tilted", false));
  const [sheetOpen, setSheetOpen] = useState(false);
  const [hideSpeed, setHideSpeed] = useState<boolean>(getPref("hideSpeed", false));
  const [speedLimit, setSpeedLimit] = useState<number | null>(getPref("speedLimit", null));
  const [, setProfileTick] = useState(0);

  // One secondary panel at a time; each is mounted from its first opening on.
  const [panel, setPanel] = useState<Panel | null>(null);
  const openedRef = useRef(new Set<Panel>());
  if (panel) openedRef.current.add(panel);
  const panelProps = (key: Panel) => ({
    open: panel === key,
    onOpenChange: (open: boolean) => setPanel((current) => (open ? key : current === key ? null : current)),
  });
  const deferred = (key: Panel, node: ReactNode) => openedRef.current.has(key) ? <Suspense fallback={null}>{node}</Suspense> : null;

  const room = useRoom(roomId);
  const destination = room?.dest_lat != null && room?.dest_lng != null
    ? { lat: room.dest_lat, lng: room.dest_lng, label: room.dest_label }
    : null;
  const waypoints = room?.waypoints ?? [];
  const { members } = useRoomMembers(roomId);
  const me = useMemo(() => members.find((m) => m.device_id === deviceId), [members, deviceId]);
  const others = useMemo(() => members.filter((m) => m.device_id !== deviceId), [members, deviceId]);
  const sortedMembers = useMemo(() => [...members].sort((a, b) => (b.speed_kmh ?? 0) - (a.speed_kmh ?? 0)), [members]);
  const myRoute = routes.find((r) => r.memberId === me?.id);

  // Resolve room + ensure member row exists
  useEffect(() => {
    if (!code || !profile.nickname) {
      if (code) setPendingRoom(code);
      navigate("/", { replace: true });
      return;
    }
    (async () => {
      const { data: joined, error: joinError } = await supabase.rpc("join_room", {
        _code: code, _device_id: deviceId, _nickname: profile.nickname, _color: profile.color,
      });
      if (joinError?.code === "42501") {
        toast.error("Nu poți intra în această cameră. Organizatorul te-a scos.");
        navigate("/rooms", { replace: true });
        return;
      }
      const row = joined?.[0];
      if (!row) {
        toast.error("Camera nu mai există");
        navigate("/rooms", { replace: true });
        return;
      }
      setRoomId(row.room_id);
      setMemberId(row.member_id);
      // Clean up members idle for over an hour
      await supabase.rpc("cleanup_stale_members", { _room_id: row.room_id });
    })();
  }, [code, deviceId, navigate, profile.nickname, profile.color]);

  const trip = useTripRecorder({
    code, roomId, memberId, deviceId, nickname: profile.nickname, hideSpeed, speedLimit,
    roadLimitKmh: myRoute?.speedLimitKmh ?? null,
    countLiveOthers: () => others.filter((o) => o.is_driving && Date.now() - new Date(o.last_update).getTime() < LIVE_WINDOW_MS).length,
    onDrivingChange: (driving) => setSheetOpen(tripPresentation(driving).groupExpanded),
  });
  const { isDriving } = trip;

  useWakeLock(isDriving && settings.keepScreenOn);
  const { error: geoError } = useGeolocation({
    enabled: isDriving && !!memberId,
    onSample: trip.onSample,
    precisionMode: settings.precisionMode,
    maxAccuracyM: settings.maxAccuracyM,
    smoothing: settings.smoothing,
    stationaryKmh: settings.stationaryKmh,
    background: settings.backgroundTracking,
  });

  const { messages, sendMessage, sendVoice, sending, notification, dismissNotification } = useRoomMessages(roomId, userId, isDriving);
  const bubbles = useMemo(() => messageBubbles(isDriving ? messages.filter((m) => m.user_id === userId || shouldNotifyMessage(m, userId, true, settings)) : messages, now), [messages, now, isDriving, settings, userId]);
  const visibleNotification = notification && shouldNotifyMessage(notification, userId, isDriving, settings) ? notification : null;
  const hasQueuedMessage = messages.some((message) => message.deliveryStatus === "queued");

  const route = useRouteEditing(room, roomId, userId, profile.nickname);
  const setDestinationRef = useRef(route.setDestination);
  setDestinationRef.current = route.setDestination;
  const handleLongPress = useCallback((lat: number, lng: number) => {
    void setDestinationRef.current(lat, lng, `Punct (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
  }, []);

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

  useRoomNotifications(members, deviceId, destination, {
    arrivalRadiusM: settings.arrivalRadiusM,
    notifyArrivals: settings.notifyArrivals,
    notifyDriverStarted: settings.notifyDriverStarted,
    waypoints,
  });

  const openExternal = (app: "google" | "waze") => {
    if (!destination) return;
    window.open(externalNavUrl(app, destination, waypoints), "_blank", "noopener");
  };

  // Leaving, deleting, and noticing that this member is no longer in the room
  const leavingRef = useRef(false);
  const leaveRoom = async () => {
    if (trip.drivingRef.current) { toast.error("Oprește cursa înainte să ieși din cameră."); return; }
    if (!confirm("Ieși din această cameră? Prietenii nu te vor mai vedea pe hartă.")) return;
    leavingRef.current = true;
    if (memberId) await supabase.from("members").delete().eq("id", memberId);
    navigate("/rooms");
  };
  const deleteRoom = async () => {
    if (!roomId || !route.isOrganizer) return;
    if (trip.drivingRef.current) { toast.error("Oprește cursa înainte să ștergi camera."); return; }
    if (!confirm("Ștergi camera pentru toți? Membrii și mesajele ei dispar; cursele salvate rămân în istoric.")) return;
    leavingRef.current = true;
    const { error } = await supabase.from("rooms").delete().eq("id", roomId);
    if (error) { leavingRef.current = false; toast.error("Camera nu a putut fi ștearsă"); return; }
    toast.success("Cameră ștearsă");
    navigate("/rooms", { replace: true });
  };
  const wasMemberRef = useRef(false);
  useEffect(() => {
    if (!memberId) return;
    if (members.some((m) => m.id === memberId)) { wasMemberRef.current = true; return; }
    if (!wasMemberRef.current || leavingRef.current) return;
    let cancelled = false;
    // Confirm with the server before leaving the screen: the list can be briefly incomplete.
    supabase.from("members").select("id").eq("id", memberId).maybeSingle().then(({ data, error }) => {
      if (cancelled || error || data || leavingRef.current) return;
      wasMemberRef.current = false;
      toast.error("Nu mai ești în această cameră: ai fost scos sau camera a fost ștearsă.");
      navigate("/rooms", { replace: true });
    });
    return () => { cancelled = true; };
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

  const copyCode = () => {
    if (!code) return;
    navigator.clipboard.writeText(code);
    toast.success("Cod copiat");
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
    const points = members.flatMap((m) => (m.lat != null && m.lng != null ? [[m.lng, m.lat] as [number, number]] : []));
    if (points.length === 0) return;
    if (points.length === 1) { map.easeTo({ center: points[0], zoom: 14 }); return; }
    const lngs = points.map((p) => p[0]);
    const lats = points.map((p) => p[1]);
    map.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: cameraPadding, maxZoom: 15, duration: 600 });
    setFollowSelf(false);
  };

  const centerSelf = () => {
    setFollowSelf(true);
    const map = mapRef.current;
    if (!map || me?.lat == null || me?.lng == null) return;
    map.easeTo({ center: [me.lng, me.lat], zoom: 15 });
  };

  const startDistRef = useRef<Record<string, { key: string; d: number }>>({});
  const progressFor = (id: string, dist: number | null) => {
    if (dist == null || !destination) return null;
    const key = `${destination.lat},${destination.lng}`;
    const s0 = startDistRef.current[id];
    if (!s0 || s0.key !== key || dist > s0.d) startDistRef.current[id] = { key, d: Math.max(dist, 1) };
    return Math.min(1, Math.max(0, 1 - dist / startDistRef.current[id].d));
  };

  if (!token) return <MapboxTokenPrompt onSaved={() => setToken(getMapboxToken())} />;

  const voiceControls = <DriveVoiceMessages messages={messages} selfUserId={userId} disabled={!roomId} sending={sending} onSend={(blob, duration) => sendVoice(blob, duration, profile.nickname)} />;
  const selfStale = !me || positionFreshness(me.last_update, me.lat != null && me.lng != null, now).stale;

  return (
    <div className="relative h-dvh w-full overflow-hidden">
      <Suspense fallback={<div className="absolute inset-0 bg-background" />}>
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
      </Suspense>

      <div ref={headerRef} className="pointer-events-none absolute inset-x-0 top-0 safe-top">
        <div className="pointer-events-auto mx-auto flex max-w-3xl items-center justify-between gap-3 px-3 py-3">
          <div className="map-header flex min-w-0 items-center gap-2 px-2 py-1">
            <Button size="icon" variant="ghost" onClick={() => navigate("/rooms")} aria-label="Înapoi la camere" title="Înapoi la camere"><ArrowLeft /></Button>
            <div className="min-w-0 pr-2"><p className="text-xs font-bold">Drive Together</p><p className="text-[10px] text-muted-foreground">{isDriving ? "Cursă în desfășurare" : "Pregătit de plecare"}</p></div>
          </div>
          <div className="map-header flex items-center gap-1 p-1">
            {!isDriving && <Button size="icon" variant="ghost" onClick={() => setPanel("profile")} aria-label="Profilul tău" title="Profilul tău"><UserRound /></Button>}
            <DriveMenu
              hasDestination={!!destination} tilted={tilted} isOrganizer={route.isOrganizer} routeLocked={!!room?.route_locked}
              removable={others}
              onRoute={() => setPanel("route")} onExternal={openExternal} onFitAll={fitAll} onCycleStyle={cycleStyle} onToggleTilt={toggleTilt}
              onToggleLock={route.toggleRouteLock} onRemoveMember={route.removeMember} onDeleteRoom={deleteRoom}
              onStops={() => setPanel("stops")} onBoard={() => setPanel("board")} onSettings={() => setPanel("settings")}
              onInvite={() => setPanel("invite")} onCopy={copyCode} onShare={shareRoom} onProfile={() => setPanel("profile")} onLeave={leaveRoom}
            />
          </div>
        </div>
        {(!online || geoError) && <div role="status" className="pointer-events-auto mx-3 mb-2 flex items-center gap-2 rounded-lg border border-destructive/40 bg-background/95 px-3 py-2 text-xs text-destructive">
          {!online ? <WifiOff className="h-4 w-4 shrink-0" /> : <LocateOff className="h-4 w-4 shrink-0" />}
          <span>{!online ? "Fără conexiune — reîncercăm automat" : geoError === "DENIED" ? "Locația e blocată. Activeaz-o din setările browserului / telefonului." : "Semnal GPS slab"}</span>
        </div>}
      </div>

      {!isDriving && <div className="absolute right-3 flex flex-col gap-2" style={{ top: cameraPadding.top + 8 }}>
        <Button size="icon" variant="map" onClick={centerSelf} aria-label="Centrează pe mine" title="Centrează pe mine" className="h-12 w-12"><Crosshair /></Button>
        <Button size="icon" variant={destination ? "default" : "map"} onClick={() => setPanel("route")} aria-label="Traseu" title="Traseu" className="h-12 w-12"><Flag /></Button>
        <Button size="icon" variant="map" onClick={() => setPanel("chat")} aria-label="Mesaj rapid" title="Mesaj rapid" className="h-12 w-12"><MessageCircle /></Button>
      </div>}

      <div ref={dockRef} className="absolute inset-x-0 bottom-0">
        <DriveDock driving={isDriving} speed={me?.speed_kmh ?? 0} hideSpeed={hideSpeed || (isDriving && selfStale)} units={settings.units} startDisabled={!memberId}
          destination={destination ? destination.label ?? "Punct ales" : null} nextStop={isDriving ? waypoints[0]?.label : undefined}
          route={myRoute} maneuver={maneuver} speedLimitKmh={settings.showSpeedLimit ? myRoute?.speedLimitKmh ?? null : null} code={code} count={members.length}
          liveCount={members.filter((m) => m.is_driving && !positionFreshness(m.last_update, m.lat != null && m.lng != null, now).stale).length}
          expanded={sheetOpen} onExpand={() => setSheetOpen(!sheetOpen)} onStart={trip.startDrive} onStop={trip.stopDrive}
          onCenter={centerSelf} onChat={() => setPanel("chat")} onRoute={() => setPanel("route")} onCopy={copyCode} onShare={shareRoom}
          messageNotice={visibleNotification || hasQueuedMessage ? <DriveMessageNotice notification={visibleNotification} queued={hasQueuedMessage} onDismiss={dismissNotification} /> : null}
          voiceControls={voiceControls}>
          {others.length === 0 && <div className="flex items-center justify-between gap-3 py-2">
            <p className="text-xs text-muted-foreground">Ești singur în cameră.</p><Button size="sm" variant="secondary" onClick={shareRoom}><Share2 />Invită prieteni</Button>
          </div>}
          <DriveMemberList members={sortedMembers} routes={routes} deviceId={deviceId} now={now} units={settings.units} progressFor={progressFor} onFocus={focusMember} />
        </DriveDock>
      </div>

      <TripSummaryDialog summary={trip.summary} units={settings.units} onClose={trip.clearSummary} />

      <QuickChatDialog {...panelProps("chat")} messages={messages} driving={isDriving}
        selfUserId={userId} sending={sending} disabled={!roomId}
        onSend={(body) => sendMessage(body, profile.nickname)}
        voiceControls={voiceControls} />

      {deferred("route", <DestinationDialog
        {...panelProps("route")}
        token={token}
        proximity={me?.lat != null && me?.lng != null ? { lat: me.lat, lng: me.lng } : null}
        currentLabel={destination?.label}
        onPick={(lat, lng, label) => route.setDestination(lat, lng, label)}
        onClear={route.clearDestination}
        waypoints={waypoints}
        onAddWaypoint={async (lat, lng, label) => {
          if (await route.saveWaypoints([...waypoints, { lat, lng, label }], "waypoint_add")) {
            toast.success("Oprire adăugată");
            window.__lovableEvents?.track?.("project.waypoint_added", { waypoint_count: waypoints.length + 1 });
          }
        }}
        onRemoveWaypoint={(i) => route.saveWaypoints(waypoints.filter((_, j) => j !== i), "waypoint_remove")}
        onOptimize={() => setPanel("optimize")}
        onRecommend={() => setPanel("stops")}
        onReorder={(from, to) => {
          const next = [...waypoints];
          const [it] = next.splice(from, 1);
          next.splice(to, 0, it);
          route.saveWaypoints(next, "reorder");
        }}
      />)}
      {deferred("optimize", <OptimizeStopsDialog
        {...panelProps("optimize")}
        destination={destination ? { lat: destination.lat, lng: destination.lng, label: destination.label ?? "Destinație" } : null}
        stops={waypoints}
        origin={me?.lat != null && me?.lng != null ? { lat: me.lat, lng: me.lng } : null}
        onApply={async (ordered) => {
          if (await route.saveWaypoints(ordered, "reorder")) {
            toast.success("Ordinea opririlor a fost actualizată");
            window.__lovableEvents?.track?.("project.stop_order_applied", { stop_count: ordered.length });
          }
        }}
      />)}
      {deferred("profile", <ProfileDialog {...panelProps("profile")} email={session?.user.email} memberId={memberId} onSaved={() => setProfileTick((t) => t + 1)} />)}
      {deferred("board", <LeaderboardDialog {...panelProps("board")} roomId={roomId} />)}
      {deferred("stops", <StopsDialog
        {...panelProps("stops")}
        defaultDestination={destination?.label ?? undefined}
        origin={me?.lat != null && me?.lng != null ? `${me.lat.toFixed(4)}, ${me.lng.toFixed(4)}` : undefined}
      />)}
      {code && deferred("invite", <InviteDialog {...panelProps("invite")} code={code} onShare={shareRoom} onCopy={copyCode} />)}
      {deferred("settings", <SettingsDialog
        {...panelProps("settings")}
        hideSpeed={hideSpeed}
        onHideSpeedChange={(v) => { setHideSpeed(v); setPref("hideSpeed", v); }}
        speedLimit={speedLimit}
        onSpeedLimitChange={(v) => { setSpeedLimit(v); setPref("speedLimit", v); }}
        mapStyle={mapStyle}
        onMapStyleChange={(v) => { setMapStyle(v); setPref("mapStyle", v); }}
        tilted={tilted}
        onTiltedChange={(v) => { setTilted(v); setPref("tilted", v); }}
      />)}
    </div>
  );
}
