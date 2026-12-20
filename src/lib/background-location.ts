// Location updates that keep arriving with the screen locked, in the installed phone app only.
import { registerPlugin } from "@capacitor/core";

interface BackgroundLocation {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  speed: number | null;
  bearing: number | null;
  time: number | null;
}

interface BackgroundGeolocationPlugin {
  addWatcher(
    options: { backgroundTitle: string; backgroundMessage: string; requestPermissions: boolean; stale: boolean; distanceFilter: number },
    callback: (location?: BackgroundLocation, error?: { code?: string; message?: string }) => void,
  ): Promise<string>;
  removeWatcher(options: { id: string }): Promise<void>;
}

const BackgroundGeolocation = registerPlugin<BackgroundGeolocationPlugin>("BackgroundGeolocation");

export type BackgroundFix = { lat: number; lng: number; speedMs: number | null; heading: number | null; accuracy: number | null; timestamp: number };

export function toBackgroundFix(l: BackgroundLocation, now = Date.now()): BackgroundFix {
  return { lat: l.latitude, lng: l.longitude, speedMs: l.speed, heading: l.bearing, accuracy: l.accuracy, timestamp: l.time ?? now };
}

/** Starts a background watcher; rejects when the phone app was built without the add-on. Resolves to a stop function. */
export async function watchBackgroundLocation(onFix: (fix: BackgroundFix) => void, onError: (code: string) => void): Promise<() => void> {
  const id = await BackgroundGeolocation.addWatcher(
    { backgroundTitle: "Drive Together", backgroundMessage: "Cursă în desfășurare — poziția ta e trimisă grupului.", requestPermissions: true, stale: false, distanceFilter: 0 },
    (location, error) => {
      if (error) { onError(error.code === "NOT_AUTHORIZED" ? "DENIED" : error.message ?? "Eroare locație"); return; }
      if (location) onFix(toBackgroundFix(location));
    },
  );
  return () => { void BackgroundGeolocation.removeWatcher({ id }).catch(() => {}); };
}
