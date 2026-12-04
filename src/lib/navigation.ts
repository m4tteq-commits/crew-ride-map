// Pure helpers for turn-by-turn hints, off-route detection, external navigation, night mode and GPX export.
import { haversineMeters } from "@/lib/geo";

export interface RouteStep { instruction: string; lat: number; lng: number }
export interface LatLng { lat: number; lng: number }

/** Distance at which a maneuver is considered passed. */
export const STEP_PASSED_M = 25;
/** Distance from the route line above which the driver is off route. */
export const OFF_ROUTE_M = 60;

/** Next maneuver ahead of the driver and the distance to it. Steps start at the driver's position. */
export function nextManeuver(steps: RouteStep[], pos: LatLng): { instruction: string; distanceM: number } | null {
  if (!steps.length) return null;
  let nearest = 0;
  let best = Infinity;
  steps.forEach((s, i) => {
    const d = haversineMeters(pos.lat, pos.lng, s.lat, s.lng);
    if (d < best) { best = d; nearest = i; }
  });
  // Step 0 is the departure; the maneuver to announce is the first one not yet reached.
  let idx = Math.max(1, nearest);
  if (idx === nearest && best < STEP_PASSED_M) idx += 1;
  const step = steps[idx];
  if (!step) return null;
  return { instruction: step.instruction, distanceM: haversineMeters(pos.lat, pos.lng, step.lat, step.lng) };
}

/** Shortest distance in metres from a point to a polyline of [lng, lat] coordinates. */
export function distanceToLineM(pos: LatLng, coords: [number, number][]): number {
  if (coords.length === 0) return Infinity;
  if (coords.length === 1) return haversineMeters(pos.lat, pos.lng, coords[0][1], coords[0][0]);
  const kx = 111320 * Math.cos((pos.lat * Math.PI) / 180);
  const ky = 110540;
  let min = Infinity;
  for (let i = 0; i < coords.length - 1; i++) {
    const ax = (coords[i][0] - pos.lng) * kx, ay = (coords[i][1] - pos.lat) * ky;
    const bx = (coords[i + 1][0] - pos.lng) * kx, by = (coords[i + 1][1] - pos.lat) * ky;
    const dx = bx - ax, dy = by - ay;
    const len = dx * dx + dy * dy;
    const t = len === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len));
    const px = ax + t * dx, py = ay + t * dy;
    min = Math.min(min, Math.hypot(px, py));
  }
  return min;
}

export function isOffRoute(pos: LatLng, coords: [number, number][], thresholdM = OFF_ROUTE_M): boolean {
  return coords.length > 1 && distanceToLineM(pos, coords) > thresholdM;
}

export function formatManeuverDistance(m: number, units: "kmh" | "mph"): string {
  if (units === "mph") {
    const ft = m * 3.28084;
    return ft < 1000 ? `${Math.max(50, Math.round(ft / 50) * 50)} ft` : `${(m / 1609.344).toFixed(1)} mi`;
  }
  return m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1)} km`;
}

/** Speed limit in km/h from a Mapbox maxspeed annotation entry, or null when unknown. */
export function speedLimitKmh(entry: { speed?: number; unit?: string; unknown?: boolean; none?: boolean } | undefined): number | null {
  if (!entry || entry.unknown || entry.none || typeof entry.speed !== "number") return null;
  return entry.unit === "mph" ? Math.round(entry.speed * 1.609344) : entry.speed;
}

export function externalNavUrl(app: "google" | "waze", dest: LatLng, waypoints: LatLng[] = []): string {
  if (app === "waze") return `https://waze.com/ul?ll=${dest.lat},${dest.lng}&navigate=yes`;
  const wp = waypoints.length ? `&waypoints=${encodeURIComponent(waypoints.map((w) => `${w.lat},${w.lng}`).join("|"))}` : "";
  return `https://www.google.com/maps/dir/?api=1&destination=${dest.lat},${dest.lng}${wp}&travelmode=driving`;
}

/** Night is 20:00–06:59 local time. */
export function isNightHour(date: Date): boolean {
  const h = date.getHours();
  return h >= 20 || h < 7;
}

function xml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c] ?? c));
}

export function tripToGpx(name: string, points: { lat: number; lng: number; recorded_at?: string }[]): string {
  const pts = points.map((p) => `      <trkpt lat="${p.lat}" lon="${p.lng}">${p.recorded_at ? `<time>${new Date(p.recorded_at).toISOString()}</time>` : ""}</trkpt>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Drive Together" xmlns="http://www.topografix.com/GPX/1/1">\n  <trk>\n    <name>${xml(name)}</name>\n    <trkseg>\n${pts}\n    </trkseg>\n  </trk>\n</gpx>\n`;
}

// ---------- Trip resume after an accidental close ----------
export interface ActiveTrip {
  code: string; tripId: string | null; startedAt: number; savedAt: number;
  distanceM: number; maxKmh: number; speedSum: number; samples: number;
}
/** A saved trip can be resumed only in the same room and within 2 hours of its last save. */
export const RESUME_WINDOW_MS = 2 * 60 * 60 * 1000;
export function canResumeTrip(t: ActiveTrip | null, code: string, now: number): boolean {
  return !!t && t.code === code && now - t.savedAt < RESUME_WINDOW_MS;
}
