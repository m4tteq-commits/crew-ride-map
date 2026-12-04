import { useEffect, useRef, useState } from "react";
import { Geolocation } from "@capacitor/geolocation";
import { Capacitor } from "@capacitor/core";
import { haversineMeters, isPlausibleFix, smoothSpeed, RawFix } from "@/lib/geo";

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
}

/**
 * Watches device location. Uses Capacitor Geolocation on native, falls back to
 * the browser's Geolocation API on web. Computes a fallback speed from
 * position deltas when GPS doesn't return one.
 */
export function useGeolocation({ enabled, onSample }: Options) {
  const [sample, setSample] = useState<GeoSample | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastRef = useRef<GeoSample | null>(null);
  const watchIdRef = useRef<string | number | null>(null);
  const lastFixRef = useRef<RawFix | null>(null);
  const speedHistRef = useRef<number[]>([]);
  const isNative = Capacitor.isNativePlatform();

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;

    const handle = (lat: number, lng: number, gpsSpeed: number | null, heading: number | null, accuracy: number | null) => {
      const now = Date.now();
      const fix: RawFix = { lat, lng, accuracy, timestamp: now };
      // Drop imprecise readings and impossible jumps
      if (!isPlausibleFix(fix, lastFixRef.current)) return;

      let raw = 0;
      if (gpsSpeed != null && gpsSpeed >= 0 && Number.isFinite(gpsSpeed)) {
        raw = gpsSpeed * 3.6;
      } else if (lastRef.current) {
        const dt = (now - lastRef.current.timestamp) / 1000;
        if (dt > 0.1) raw = (haversineMeters(lastRef.current.lat, lastRef.current.lng, lat, lng) / dt) * 3.6;
      }
      if (!Number.isFinite(raw) || raw < 0) raw = 0;
      const sm = smoothSpeed(speedHistRef.current, raw);
      speedHistRef.current = sm.history;
      lastFixRef.current = fix;

      const next: GeoSample = { lat, lng, speedKmh: sm.value, heading, accuracy, timestamp: now };
      lastRef.current = next;
      setError(null);
      setSample(next);
      onSample?.(next);
    };

    const start = async () => {
      try {
        if (isNative) {
          const perm = await Geolocation.requestPermissions();
          if (perm.location !== "granted") {
            setError("DENIED");
            return;
          }
          const id = await Geolocation.watchPosition(
            { enableHighAccuracy: true, timeout: 10000 },
            (pos, err) => {
              if (cancelled) return;
              if (err) { setError(err.message); return; }
              if (!pos) return;
              handle(pos.coords.latitude, pos.coords.longitude, pos.coords.speed ?? null, pos.coords.heading ?? null, pos.coords.accuracy ?? null);
            }
          );
          watchIdRef.current = id;
        } else {
          if (!navigator.geolocation) {
            setError("Geolocația nu este disponibilă în acest browser.");
            return;
          }
          const id = navigator.geolocation.watchPosition(
            (pos) => {
              if (cancelled) return;
              handle(pos.coords.latitude, pos.coords.longitude, pos.coords.speed ?? null, pos.coords.heading ?? null, pos.coords.accuracy ?? null);
            },
            (err) => setError(err.code === 1 ? "DENIED" : err.message),
            { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 }
          );
          watchIdRef.current = id;
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Eroare locație");
      }
    };

    start();

    return () => {
      cancelled = true;
      const id = watchIdRef.current;
      if (id != null) {
        if (isNative) Geolocation.clearWatch({ id: id as string });
        else navigator.geolocation.clearWatch(id as number);
      }
      watchIdRef.current = null;
      lastRef.current = null;
      lastFixRef.current = null;
      speedHistRef.current = [];
    };
  }, [enabled, isNative, onSample]);

  return { sample, error };
}
