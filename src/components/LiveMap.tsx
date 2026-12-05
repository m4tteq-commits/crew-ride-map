import { useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { Member } from "@/hooks/useRoomMembers";
import { isOffRoute, speedLimitKmh, type RouteStep } from "@/lib/navigation";
import { positionFreshness, shouldRefetchRoute, speedLevel, convertSpeed, speedUnitLabel, type SpeedUnit } from "@/lib/geo";

export type MapStyleKey = "dark" | "satellite" | "navigation" | "day";
const STYLES: Record<MapStyleKey, string> = {
  dark: "mapbox://styles/mapbox/dark-v11",
  satellite: "mapbox://styles/mapbox/satellite-streets-v12",
  navigation: "mapbox://styles/mapbox/navigation-night-v1",
  day: "mapbox://styles/mapbox/navigation-day-v1",
};

interface Destination {
  lat: number;
  lng: number;
  label?: string | null;
}

export interface RouteInfo {
  memberId: string;
  distanceM: number;
  durationS: number;
  /** Turn-by-turn steps, only for the signed-in driver's own route. */
  steps?: RouteStep[];
  /** Route line as [lng, lat] pairs, only for the own route. */
  coords?: [number, number][];
  /** Speed limit at the start of the route (current road), km/h. */
  speedLimitKmh?: number | null;
}

interface RouteFeature {
  type: "Feature";
  properties: { color: string; self: boolean };
  geometry: { type: "LineString"; coordinates: [number, number][] };
}

interface DirectionsResponse {
  routes?: {
    distance: number;
    duration: number;
    geometry: RouteFeature["geometry"];
    legs?: {
      steps?: {
        maneuver?: { instruction?: string; location?: [number, number] };
      }[];
      annotation?: { maxspeed?: { speed?: number; unit?: string; unknown?: boolean; none?: boolean }[] };
    }[];
  }[];
}

interface Props {
  token: string;
  now: number;
  cameraPadding?: { top: number; bottom: number; left: number; right: number };
  members: Member[];
  selfDeviceId: string;
  followSelf: boolean;
  destination?: Destination | null;
  waypoints?: { lat: number; lng: number; label: string }[];
  /** Short messages to show above pins, keyed by member user_id */
  bubbles?: Record<string, string>;
  onMapReady?: (map: mapboxgl.Map) => void;
  onLongPress?: (lat: number, lng: number) => void;
  onRoutesUpdate?: (routes: RouteInfo[]) => void;
  mapStyle?: MapStyleKey;
  tilted?: boolean;
  units?: SpeedUnit;
  rotateWithHeading?: boolean;
  showOthersRoutes?: boolean;
}

export function LiveMap({ token, now, cameraPadding, members, selfDeviceId, followSelf, destination, waypoints = [], bubbles = {}, onMapReady, onLongPress, onRoutesUpdate, mapStyle = "dark", tilted = false, units = "kmh", rotateWithHeading = false, showOthersRoutes = true }: Props) {
  const onRoutesUpdateRef = useRef(onRoutesUpdate);
  onRoutesUpdateRef.current = onRoutesUpdate;
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<Record<string, mapboxgl.Marker>>({});
  const destMarkerRef = useRef<mapboxgl.Marker | null>(null);
  const animRef = useRef<Record<string, { from: [number, number]; to: [number, number]; start: number }>>({});
  const rafRef = useRef<number | null>(null);
  const routeCacheRef = useRef<Record<string, { lat: number; lng: number; at: number; feature: RouteFeature; info: RouteInfo; destKey: string }>>({});
  const [styleTick, setStyleTick] = useState(0);
  const onLongPressRef = useRef(onLongPress);
  onLongPressRef.current = onLongPress;

  // Init map
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    mapboxgl.accessToken = token;
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: STYLES[mapStyle],
      center: [26.1025, 44.4268],
      zoom: 12,
      attributionControl: false,
    });
    mapRef.current = map;

    map.on("style.load", () => {
      if (map.getSource("routes")) return;
      map.addSource("routes", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      const outline = getComputedStyle(document.documentElement).getPropertyValue("--route-outline").trim();
      map.addLayer({
        id: "routes-outline", type: "line", source: "routes",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": `hsl(${outline})`, "line-width": ["case", ["==", ["get", "self"], true], 9, 4], "line-opacity": ["case", ["==", ["get", "self"], true], 0.9, 0.25] },
      });
      map.addLayer({
        id: "routes-line",
        type: "line",
        source: "routes",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["get", "color"],
          "line-width": ["case", ["==", ["get", "self"], true], 5, 3],
          "line-opacity": ["case", ["==", ["get", "self"], true], 1, 0.4],
        },
      });
      setStyleTick((t) => t + 1);
    });
    map.on("load", () => onMapReady?.(map));

    // Long-press detection (touch + mouse)
    let pressTimer: number | null = null;
    let pressLngLat: mapboxgl.LngLat | null = null;
    let moved = false;
    const startPress = (lngLat: mapboxgl.LngLat) => {
      moved = false;
      pressLngLat = lngLat;
      pressTimer = window.setTimeout(() => {
        if (!moved && pressLngLat && onLongPressRef.current) {
          onLongPressRef.current(pressLngLat.lat, pressLngLat.lng);
        }
      }, 600);
    };
    const cancelPress = () => {
      if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
    };
    map.on("mousedown", (e) => startPress(e.lngLat));
    map.on("touchstart", (e) => startPress(e.lngLat));
    map.on("mousemove", () => { moved = true; cancelPress(); });
    map.on("touchmove", () => { moved = true; cancelPress(); });
    map.on("mouseup", cancelPress);
    map.on("touchend", cancelPress);
    map.on("dragstart", cancelPress);

    return () => {
      cancelPress();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      Object.values(markersRef.current).forEach((m) => m.remove());
      markersRef.current = {};
      destMarkerRef.current?.remove();
      destMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !cameraPadding) return;
    map.setPadding(cameraPadding);
    map.resize();
  }, [cameraPadding, token]);

  // Sync member markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const seen = new Set<string>();
    members.forEach((m) => {
      if (m.lat == null || m.lng == null) return;
      seen.add(m.id);

      let marker = markersRef.current[m.id];
      if (!marker) {
        const el = document.createElement("div");
        el.className = "driver-pin";
        el.innerHTML = `
          ${m.device_id === selfDeviceId ? '<div class="driver-pin-pulse" style="background:' + safeColor(m.color) + '"></div>' : ""}
          <div class="driver-pin-arrow" data-arrow style="border-bottom-color:${safeColor(m.color)}"></div>
          <div class="driver-pin-dot" data-dot style="color:${safeColor(m.color)};background:${safeColor(m.color)}"></div>
          <div class="driver-pin-bubble" data-bubble hidden></div>
          <div class="driver-pin-label">
            <span class="driver-pin-name">${escapeHtml(m.nickname)}</span>
            <span class="driver-pin-speed" data-speed-wrap> · <span data-speed>0</span> <span data-unit>km/h</span></span>
          </div>
          <div class="driver-pin-freshness" data-freshness></div>
        `;
        marker = new mapboxgl.Marker({ element: el, anchor: "bottom" })
          .setLngLat([m.lng, m.lat])
          .addTo(map);
        markersRef.current[m.id] = marker;
      } else {
        const cur = marker.getLngLat();
        if (cur.lng !== m.lng || cur.lat !== m.lat) {
          animRef.current[m.id] = { from: [cur.lng, cur.lat], to: [m.lng, m.lat], start: performance.now() };
        }
      }

      const el = marker.getElement();
      const speedEl = el.querySelector("[data-speed]");
      if (speedEl) speedEl.textContent = m.hide_speed ? "—" : String(Math.round(convertSpeed(m.speed_kmh ?? 0, units)));
      const unitEl = el.querySelector("[data-unit]");
      if (unitEl) unitEl.textContent = speedUnitLabel(units);
      const wrap = el.querySelector<HTMLElement>("[data-speed-wrap]");
      if (wrap) wrap.dataset.level = m.hide_speed ? "idle" : speedLevel(m.speed_kmh);
      const arrow = el.querySelector<HTMLElement>("[data-arrow]");
      if (arrow) {
        const moving = m.is_driving && m.heading != null && (m.speed_kmh ?? 0) >= 3;
        arrow.style.visibility = moving ? "visible" : "hidden";
        if (moving) arrow.style.transform = `rotate(${m.heading}deg)`;
      }
      el.style.opacity = m.is_driving ? "1" : "0.45";
      const bubble = el.querySelector<HTMLElement>("[data-bubble]");
      const userId = (m as { user_id?: string | null }).user_id;
      const text = userId ? bubbles[userId] : undefined;
      if (bubble) {
        if (text) { bubble.textContent = text; bubble.hidden = false; el.style.opacity = "1"; }
        else bubble.hidden = true;
      }
    });

    Object.keys(markersRef.current).forEach((id) => {
      if (!seen.has(id)) {
        markersRef.current[id].remove();
        delete markersRef.current[id];
      }
    });

    // Smoothly animate markers to new positions
    if (!rafRef.current && Object.keys(animRef.current).length) {
      const step = (t: number) => {
        let active = false;
        for (const [id, a] of Object.entries(animRef.current)) {
          const mk = markersRef.current[id];
          const k = Math.min(1, (t - a.start) / 1200);
          if (mk) mk.setLngLat([a.from[0] + (a.to[0] - a.from[0]) * k, a.from[1] + (a.to[1] - a.from[1]) * k]);
          if (k >= 1) delete animRef.current[id]; else active = true;
        }
        rafRef.current = active ? requestAnimationFrame(step) : null;
      };
      rafRef.current = requestAnimationFrame(step);
    }

    if (followSelf) {
      const me = members.find((m) => m.device_id === selfDeviceId);
      if (me?.lat != null && me?.lng != null) {
        const rotate = rotateWithHeading && me.heading != null && (me.speed_kmh ?? 0) >= 5;
        map.easeTo({ center: [me.lng, me.lat], duration: 600, ...(rotate && me.heading != null ? { bearing: me.heading } : {}) });
      }
    }
  }, [members, followSelf, selfDeviceId, bubbles, units, rotateWithHeading, cameraPadding]);

  // Refresh ages without moving the camera or making network requests.
  useEffect(() => {
    members.forEach((member) => {
      const el = markersRef.current[member.id]?.getElement();
      if (!el) return;
      const freshness = positionFreshness(member.last_update, member.lat != null && member.lng != null, now);
      el.dataset.stale = String(freshness.stale);
      const label = el.querySelector("[data-freshness]");
      if (label) label.textContent = freshness.label;
      el.setAttribute("aria-label", `${member.nickname} · ${freshness.label}`);
    });
  }, [members, now, token]);

  // Reset north-up when rotation is turned off
  useEffect(() => {
    if (!rotateWithHeading) mapRef.current?.easeTo({ bearing: 0, duration: 600 });
  }, [rotateWithHeading]);

  // Map style switch
  const firstStyle = useRef(true);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (firstStyle.current) { firstStyle.current = false; return; }
    map.setStyle(STYLES[mapStyle]);
  }, [mapStyle]);

  // 3D tilt while driving
  useEffect(() => {
    mapRef.current?.easeTo({ pitch: tilted ? 55 : 0, duration: 800 });
  }, [tilted]);

  // Destination marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!destination) {
      destMarkerRef.current?.remove();
      destMarkerRef.current = null;
      return;
    }
    if (!destMarkerRef.current) {
      const el = document.createElement("div");
      el.className = "dest-pin";
      el.innerHTML = `
        <div class="dest-pin-flag">📍</div>
        <div class="dest-pin-label" data-label></div>
      `;
      destMarkerRef.current = new mapboxgl.Marker({ element: el, anchor: "bottom" })
        .setLngLat([destination.lng, destination.lat])
        .addTo(map);
    } else {
      destMarkerRef.current.setLngLat([destination.lng, destination.lat]);
    }
    const labelEl = destMarkerRef.current.getElement().querySelector("[data-label]");
    if (labelEl) labelEl.textContent = destination.label ?? "Destinație";
  }, [destination]);

  // Waypoint markers
  const wpMarkersRef = useRef<mapboxgl.Marker[]>([]);
  useEffect(() => {
    const map = mapRef.current;
    wpMarkersRef.current.forEach((m) => m.remove());
    wpMarkersRef.current = [];
    if (!map) return;
    wpMarkersRef.current = waypoints.map((w, i) => {
      const el = document.createElement("div");
      el.className = "waypoint-pin";
      el.textContent = String(i + 1);
      el.title = w.label;
      return new mapboxgl.Marker({ element: el }).setLngLat([w.lng, w.lat]).addTo(map);
    });
  }, [waypoints.map((w) => `${w.lat},${w.lng}`).join(";"), styleTick]);

  // Fetch + draw routes from each driving member to destination
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    let cancelled = false;

    const updateRoutes = async () => {
      const source = map.getSource("routes") as mapboxgl.GeoJSONSource | undefined;
      if (!source) return;
      if (!destination) {
        source.setData({ type: "FeatureCollection", features: [] });
        onRoutesUpdateRef.current?.([]);
        return;
      }

      const drivers = members.filter(
        (m) => m.is_driving && m.lat != null && m.lng != null
      );
      const shown = new Set(drivers.filter((m) => showOthersRoutes || m.device_id === selfDeviceId).map((m) => m.id));

      const wpPath = waypoints.map((w) => `${w.lng},${w.lat}`).join(";");
      const destKey = `${destination.lat},${destination.lng}|${wpPath}`;
      const now = Date.now();
      const results = await Promise.all(
        drivers.map(async (m) => {
          if (m.lat == null || m.lng == null) return null;
          const cached = routeCacheRef.current[m.id];
          if (cached && cached.destKey === destKey &&
              !shouldRefetchRoute(cached, { lat: m.lat, lng: m.lng, at: now }) &&
              !(cached.info.coords && isOffRoute({ lat: m.lat, lng: m.lng }, cached.info.coords))) {
            return { feature: cached.feature, info: cached.info };
          }
          try {
            const url = `https://api.mapbox.com/directions/v5/mapbox/driving/${m.lng},${m.lat};${wpPath ? wpPath + ";" : ""}${destination.lng},${destination.lat}?geometries=geojson&overview=full${m.device_id === selfDeviceId ? "&steps=true&language=ro&annotations=maxspeed" : ""}&access_token=${token}`;
            const res = await fetch(url);
            const data = await res.json() as DirectionsResponse;
            const route = data.routes?.[0];
            if (!route) return null;
            const feature = { type: "Feature" as const, properties: { color: m.color, self: m.device_id === selfDeviceId }, geometry: route.geometry };
            const info: RouteInfo = { memberId: m.id, distanceM: route.distance, durationS: route.duration };
            if (m.device_id === selfDeviceId) {
              info.coords = route.geometry?.coordinates;
              info.steps = (route.legs ?? []).flatMap((l) => (l.steps ?? []).map((st) => ({
                instruction: st.maneuver?.instruction ?? "", lng: st.maneuver?.location?.[0], lat: st.maneuver?.location?.[1],
              }))).filter((st: RouteStep) => st.instruction && st.lat != null);
              info.speedLimitKmh = speedLimitKmh(route.legs?.[0]?.annotation?.maxspeed?.[0]);
            }
            routeCacheRef.current[m.id] = { lat: m.lat, lng: m.lng, at: now, feature, info, destKey };
            return { feature, info };
          } catch {
            return cached ? { feature: cached.feature, info: cached.info } : null;
          }
        })
      );

      if (cancelled) return;
      const valid = results.filter((r): r is { feature: RouteFeature; info: RouteInfo } => r !== null);
      source.setData({
        type: "FeatureCollection",
        features: valid.filter((r) => shown.has(r.info.memberId)).map((r) => r.feature),
      });
      onRoutesUpdateRef.current?.(valid.map((r) => r.info));
    };

    if (map.getSource("routes")) updateRoutes();

    return () => { cancelled = true; };
    // Re-fetch when destination changes or driver positions change meaningfully (every ~10s via members updates)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    destination?.lat,
    destination?.lng,
    waypoints.map((w) => `${w.lat},${w.lng}`).join(";"),
    styleTick,
    showOthersRoutes,
    // Include a coarse signature of driver positions to avoid spamming Directions API
    members
      .filter((m) => m.is_driving)
      .map((m) => `${m.id}:${m.lat?.toFixed(3)}:${m.lng?.toFixed(3)}`)
      .concat(String(Math.floor(Date.now() / 30000)))
      .join("|"),
  ]);

  return <div ref={containerRef} className="absolute inset-0" />;
}

function safeColor(c: string) {
  return /^#[0-9a-fA-F]{6}$/.test(c) ? c : "#888888";
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] ?? c));
}
