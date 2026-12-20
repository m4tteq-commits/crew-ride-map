// App-wide settings, stored per device in localStorage.
import { useEffect, useState } from "react";
import { getPref, setPref } from "@/lib/device";

export type PrecisionMode = "battery" | "balanced" | "max";
export type Smoothing = "off" | "light" | "strong";

export interface AppSettings {
  // Precision
  precisionMode: PrecisionMode;
  maxAccuracyM: number;
  smoothing: Smoothing;
  stationaryKmh: number;
  writeIntervalS: number | null; // null = automatic by speed
  // Map
  units: "kmh" | "mph";
  rotateWithHeading: boolean;
  followSelfDefault: boolean;
  showOthersRoutes: boolean;
  autoNightMap: boolean;
  showDirections: boolean;
  showSpeedLimit: boolean;
  largeText: boolean;
  // Trip
  autoStopMin: number | null; // null = never
  arrivalRadiusM: number;
  keepScreenOn: boolean;
  backgroundTracking: boolean;
  saveHistory: boolean;
  // Alerts
  alertSound: boolean;
  alertVibrate: boolean;
  notifyMessages: boolean;
  drivingNotifyText: boolean;
  drivingNotifyVoice: boolean;
  notifyRouteChanges: boolean;
  notifyArrivals: boolean;
  notifyDriverStarted: boolean;
  speakMessages: boolean;
  speedLimitAlert: boolean;
  // Privacy
  approxLocation: boolean;
  hideWhenStopped: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  precisionMode: "balanced",
  maxAccuracyM: 30,
  smoothing: "light",
  stationaryKmh: 3,
  writeIntervalS: null,
  units: "kmh",
  rotateWithHeading: false,
  followSelfDefault: true,
  showOthersRoutes: true,
  autoNightMap: true,
  showDirections: true,
  showSpeedLimit: true,
  largeText: false,
  autoStopMin: 10,
  arrivalRadiusM: 100,
  keepScreenOn: true,
  backgroundTracking: true,
  saveHistory: true,
  alertSound: false,
  alertVibrate: true,
  notifyMessages: true,
  drivingNotifyText: true,
  drivingNotifyVoice: true,
  notifyRouteChanges: true,
  notifyArrivals: true,
  notifyDriverStarted: true,
  speakMessages: false,
  speedLimitAlert: false,
  approxLocation: false,
  hideWhenStopped: false,
};

const EVT = "dt-settings-change";

export function getSettings(): AppSettings {
  return { ...DEFAULT_SETTINGS, ...getPref<Partial<AppSettings>>("settings", {}) };
}

export function saveSettings(s: AppSettings) {
  setPref("settings", s);
  window.dispatchEvent(new Event(EVT));
}

export function smoothingWindow(s: Smoothing): number {
  return s === "off" ? 1 : s === "strong" ? 8 : 4;
}

export function geoOptions(mode: PrecisionMode): { enableHighAccuracy: boolean; maximumAge: number } {
  if (mode === "battery") return { enableHighAccuracy: false, maximumAge: 10000 };
  if (mode === "max") return { enableHighAccuracy: true, maximumAge: 0 };
  return { enableHighAccuracy: true, maximumAge: 1000 };
}

export function useSettings() {
  const [settings, setSettings] = useState<AppSettings>(getSettings);
  useEffect(() => {
    const on = () => setSettings(getSettings());
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  const update = (patch: Partial<AppSettings>) => saveSettings({ ...getSettings(), ...patch });
  const reset = () => saveSettings(DEFAULT_SETTINGS);
  return { settings, update, reset };
}

export type PresetKey = "urban" | "highway" | "battery";

/** Quick combinations of GPS and map settings. */
export const PRESETS: Record<PresetKey, { label: string; hint: string; values: Partial<AppSettings> }> = {
  urban: {
    label: "Oraș",
    hint: "Precizie mare, reacție rapidă la opriri",
    values: { precisionMode: "max", maxAccuracyM: 20, smoothing: "light", stationaryKmh: 3, writeIntervalS: 2, rotateWithHeading: true, followSelfDefault: true },
  },
  highway: {
    label: "Autostradă",
    hint: "Viteză stabilă, puncte mai tolerante",
    values: { precisionMode: "balanced", maxAccuracyM: 40, smoothing: "strong", stationaryKmh: 5, writeIntervalS: null, rotateWithHeading: false, followSelfDefault: true },
  },
  battery: {
    label: "Baterie",
    hint: "GPS economic, trimitere rară",
    values: { precisionMode: "battery", maxAccuracyM: 60, smoothing: "strong", stationaryKmh: 5, writeIntervalS: 10, rotateWithHeading: false, keepScreenOn: false },
  },
};

export function applyPreset(s: AppSettings, key: PresetKey): AppSettings {
  return { ...s, ...PRESETS[key].values };
}

export function activePreset(s: AppSettings): PresetKey | null {
  return (Object.keys(PRESETS) as PresetKey[]).find((k) =>
    Object.entries(PRESETS[k].values).every(([f, v]) => s[f as keyof AppSettings] === v)) ?? null;
}
