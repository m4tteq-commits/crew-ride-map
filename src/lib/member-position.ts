import { approximateCoord } from "@/lib/geo";
import type { AppSettings } from "@/lib/settings";
import type { GeoSample } from "@/hooks/useGeolocation";

export function memberPositionUpdate(sample: GeoSample, settings: AppSettings, hideSpeed: boolean) {
  return {
    lat: settings.approxLocation ? approximateCoord(sample.lat) : sample.lat,
    lng: settings.approxLocation ? approximateCoord(sample.lng) : sample.lng,
    accuracy_m: settings.approxLocation ? 500 : sample.accuracy,
    speed_kmh: hideSpeed ? null : sample.speedKmh,
    hide_speed: hideSpeed,
    heading: settings.approxLocation ? null : sample.heading,
    is_driving: true,
    last_update: new Date(sample.timestamp).toISOString(),
  };
}
