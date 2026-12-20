import { useEffect, useRef, useState } from "react";
import { Geolocation } from "@capacitor/geolocation";
import { Capacitor } from "@capacitor/core";
import { haversineMeters, isPlausibleFix, smoothSpeed, RawFix } from "@/lib/geo";
import { watchBackgroundLocation } from "@/lib/background-location";
import { geoOptions, smoothingWindow, type PrecisionMode, type Smoothing } from "@/lib/settings";

export interface GeoSample {
  lat: number;
  lng: number;
  speedKmh: number;
  heading: number | null;
  accuracy: number | null;
  timestamp: number;
}

interface Options {
  enabled: boolean;
  onSample?: (sample: GeoSample) => void;
  precisionMode?: PrecisionMode;
  maxAccuracyM?: number;
  smoothing?: Smoothing;
  stationaryKmh?: number;
  /** Keep tracking with the screen locked (installed phone app only). */
  background?: boolean;
}

/**
 * Watches device location. Uses Capacitor Geolocation on native, falls back to
 * the browser's Geolocation API on web. Computes a fallback speed from
 * position deltas when GPS doesn't return one.
 */
export function useGeolocation({ enabled, onSample, precisionMode = "balanced", maxAccuracyM = 30, smoothing = "light", stationaryKmh = 3, background = false }: Options) {
  const [sample, setSample] = useState<GeoSample | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastRef = useRef<GeoSample | null>(null);
  const lastFixRef = useRef<RawFix | null>(null);
  const speedHistRef = useRef<number[]>([]);
  const isNative = Capacitor.isNativePlatform();

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;

    const handle = (lat: number, lng: number, gpsSpeed: number | null, heading: number | null, accuracy: number | null, timestamp: number) => {
      const now = timestamp;
      const fix: RawFix = { lat, lng, accuracy, timestamp: now };
      // Drop imprecise readings and impossible jumps
      if (!isPlausibleFix(fix, lastFixRef.current, maxAccuracyM)) return;

      let raw = 0;
      if (gpsSpeed != null && gpsSpeed >= 0 && Number.isFinite(gpsSpeed)) {
        raw = gpsSpeed * 3.6;
      } else if (lastRef.current) {
        const dt = (now - lastRef.current.timestamp) / 1000;
        if (dt > 0.1) raw = (haversineMeters(lastRef.current.lat, lastRef.current.lng, lat, lng) / dt) * 3.6;
      }
      if (!Number.isFinite(raw) || raw < 0) raw = 0;
      const sm = smoothSpeed(speedHistRef.current, raw, smoothingWindow(smoothing), stationaryKmh);
      speedHistRef.current = sm.history;
      lastFixRef.current = fix;

      const next: GeoSample = { lat, lng, speedKmh: sm.value, heading, accuracy, timestamp: now };
      lastRef.current = next;
      setError(null);
      setSample(next);
      onSample?.(next);
    };

    let stop: (() => void) | null = null;
    const keep = (fn: () => void) => { if (cancelled) fn(); else stop = fn; };

    const start = async () => {
      try {
        if (isNative && background) {
          try {
            keep(await watchBackgroundLocation(
              (f) => { if (!cancelled) handle(f.lat, f.lng, f.speedMs, f.heading, f.accuracy, f.timestamp); },
              (code) => { if (!cancelled) setError(code); },
            ));
            return;
          } catch { /* app built without background tracking: use the regular watcher */ }
          if (cancelled) return;
        }
        if (isNative) {
          const perm = await Geolocation.requestPermissions();
          if (perm.location !== "granted") {
            setError("DENIED");
            return;
          }
          const id = await Geolocation.watchPosition(
            { ...geoOptions(precisionMode), timeout: 10000 },
            (pos, err) => {
              if (cancelled) return;
              if (err) { setError(err.message); return; }
              if (!pos) return;
              handle(pos.coords.latitude, pos.coords.longitude, pos.coords.speed ?? null, pos.coords.heading ?? null, pos.coords.accuracy ?? null, pos.timestamp);
            }
          );
          keep(() => { void Geolocation.clearWatch({ id }); });
        } else {
          if (!navigator.geolocation) {
            setError("Geolocația nu este disponibilă în acest browser.");
            return;
          }
          const id = navigator.geolocation.watchPosition(
            (pos) => {
              if (cancelled) return;
              handle(pos.coords.latitude, pos.coords.longitude, pos.coords.speed ?? null, pos.coords.heading ?? null, pos.coords.accuracy ?? null, pos.timestamp);
            },
            (err) => setError(err.code === 1 ? "DENIED" : err.message),
            { ...geoOptions(precisionMode), timeout: 10000 }
          );
          keep(() => navigator.geolocation.clearWatch(id));
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Eroare locație");
      }
    };

    start();

    return () => {
      cancelled = true;
      stop?.();
      lastRef.current = null;
      lastFixRef.current = null;
      speedHistRef.current = [];
    };
  }, [enabled, isNative, background, onSample, precisionMode, maxAccuracyM, smoothing, stationaryKmh]);

  return { sample, error };
}
