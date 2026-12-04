// Geo helpers — haversine distance, speed bucket.

export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export type SpeedLevel = "idle" | "low" | "mid" | "high";

export function speedLevel(kmh: number | null | undefined): SpeedLevel {
  if (kmh == null || kmh < 5) return "idle";
  if (kmh < 60) return "low";
  if (kmh < 110) return "mid";
  return "high";
}

export function speedColorClass(level: SpeedLevel): string {
  switch (level) {
    case "low": return "text-speed-low";
    case "mid": return "text-speed-mid";
    case "high": return "text-speed-high";
    default: return "text-speed-idle";
  }
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function formatEta(seconds: number): string {
  if (!isFinite(seconds) || seconds <= 0) return "—";
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${Math.max(1, m)} min`;
}

// ---------- GPS precision helpers ----------

/** Readings with worse accuracy than this (metres) are ignored. */
export const MAX_ACCURACY_M = 30;
/** Below this speed we show 0 (GPS jitter while parked). */
export const STATIONARY_KMH = 3;
/** Fastest plausible speed between two points; faster = GPS jump. */
export const MAX_PLAUSIBLE_KMH = 300;

export interface RawFix {
  lat: number;
  lng: number;
  accuracy: number | null;
  timestamp: number;
}

/** True when a fix is good enough to use, given the last accepted fix. */
export function isPlausibleFix(fix: RawFix, prev: RawFix | null, maxAccuracyM = MAX_ACCURACY_M): boolean {
  if (fix.accuracy != null && fix.accuracy > maxAccuracyM) return false;
  if (!prev) return true;
  const dt = (fix.timestamp - prev.timestamp) / 1000;
  if (dt <= 0) return false;
  const kmh = (haversineMeters(prev.lat, prev.lng, fix.lat, fix.lng) / dt) * 3.6;
  return kmh <= MAX_PLAUSIBLE_KMH;
}

/** Moving average over the last readings, clamped to 0 when stationary. */
export function smoothSpeed(history: number[], next: number, window = 4, stationaryKmh = STATIONARY_KMH): { value: number; history: number[] } {
  const h = [...history, next].slice(-Math.max(1, window));
  const avg = h.reduce((a, b) => a + b, 0) / h.length;
  return { value: avg < stationaryKmh ? 0 : avg, history: h };
}

/** How often (ms) to push our position: rarer when stopped, often when fast. */
export function writeIntervalMs(kmh: number, fixedMs: number | null = null, stationaryKmh = STATIONARY_KMH): number {
  if (fixedMs) return fixedMs;
  if (kmh < stationaryKmh) return 5000;
  if (kmh < 50) return 2000;
  return 1500;
}

/** Whether a route should be refetched: moved ≥ 200 m or 30 s passed. */
export function shouldRefetchRoute(
  last: { lat: number; lng: number; at: number } | undefined,
  now: { lat: number; lng: number; at: number },
): boolean {
  if (!last) return true;
  if (now.at - last.at >= 30000) return true;
  return haversineMeters(last.lat, last.lng, now.lat, now.lng) >= 200;
}

export const ARRIVED_RADIUS_M = 100;
export const AUTO_STOP_IDLE_MS = 10 * 60 * 1000;

// ---------- Units & privacy ----------

export type SpeedUnit = "kmh" | "mph";
const MI = 1609.344;

export function convertSpeed(kmh: number, unit: SpeedUnit): number {
  return unit === "mph" ? kmh / 1.609344 : kmh;
}
export function speedUnitLabel(unit: SpeedUnit): string {
  return unit === "mph" ? "mph" : "km/h";
}
export function formatDistanceUnit(meters: number, unit: SpeedUnit): string {
  if (unit === "kmh") return formatDistance(meters);
  const mi = meters / MI;
  if (mi < 0.1) return `${Math.round(meters * 3.28084)} ft`;
  return `${mi.toFixed(2)} mi`;
}

/** Rounds coordinates to a ~500 m grid so friends see only an approximate position. */
export function approximateCoord(v: number): number {
  return Math.round(v / 0.005) * 0.005;
}

/** Allow three missed updates even with the 10-second battery preset. */
export const GPS_STALE_MS = 30_000;
export function positionFreshness(lastUpdate: string, hasPosition: boolean, now = Date.now()) {
  const timestamp = Date.parse(lastUpdate);
  if (!hasPosition || !Number.isFinite(timestamp)) {
    return { stale: true, ageSeconds: null, label: "Fără poziție GPS" };
  }
  const ageMs = Math.max(0, now - timestamp);
  const ageSeconds = Math.floor(ageMs / 1000);
  const age = ageSeconds < 60 ? `${ageSeconds} s` : ageSeconds < 3600 ? `${Math.floor(ageSeconds / 60)} min` : `${Math.floor(ageSeconds / 3600)} h`;
  const stale = ageMs >= GPS_STALE_MS;
  return { stale, ageSeconds, label: stale ? `GPS învechit · ${age}` : `GPS · ${age}` };
}

export function tripSummary(distanceM: number, startedAt: number, endedAt: number, maxSpeedKmh: number) {
  return {
    distanceM: Math.max(0, Math.round(distanceM)),
    durationS: Math.max(0, Math.round((endedAt - startedAt) / 1000)),
    maxSpeedKmh: Math.max(0, maxSpeedKmh),
  };
}
