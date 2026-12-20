import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getPref, setPref } from "@/lib/device";
import type { GeoSample } from "@/hooks/useGeolocation";
import type { CompletedTrip } from "@/components/TripSummaryDialog";
import { convertSpeed, speedUnitLabel, writeIntervalMs } from "@/lib/geo";
import { getSettings } from "@/lib/settings";
import { canResumeTrip, type ActiveTrip } from "@/lib/navigation";
import { addTripSample, createTripProgress, restoreTripProgress, summarizeTripProgress } from "@/lib/trip-session";
import { memberPositionUpdate } from "@/lib/member-position";
import { beep } from "@/lib/beep";

const ACTIVE_TRIP_KEY = "activeTrip";

interface Args {
  code: string | undefined;
  roomId: string | null;
  memberId: string | null;
  deviceId: string;
  nickname: string;
  hideSpeed: boolean;
  /** The driver's own speed alert, in km/h. */
  speedLimit: number | null;
  /** Speed limit of the current road, when known. */
  roadLimitKmh: number | null;
  /** How many other members are live right now (for the shared-ride event). */
  countLiveOthers: () => number;
  onDrivingChange: (driving: boolean) => void;
}

/** Owns one trip: start/stop, live position writes, buffered trip points, speed alerts, auto-stop, resume and the final summary. */
export function useTripRecorder(args: Args) {
  const { code, roomId, memberId, deviceId, nickname } = args;
  const [isDriving, setIsDriving] = useState(false);
  const [summary, setSummary] = useState<CompletedTrip | null>(null);
  const drivingRef = useRef(false);
  const transitionRef = useRef(false);
  const tripIdRef = useRef<string | null>(null);
  const tripProgressRef = useRef(createTripProgress(0));
  const lastWriteRef = useRef(0);
  const pointBufferRef = useRef<{ trip_id: string; lat: number; lng: number; speed_kmh: number }[]>([]);
  const lastMoveRef = useRef(Date.now());
  const overLimitRef = useRef(false);
  const activeSavedRef = useRef(0);
  const latest = useRef(args);
  latest.current = args;

  const saveActiveTrip = useCallback(() => {
    if (!code) return;
    const progress = tripProgressRef.current;
    const t: ActiveTrip = { code, tripId: tripIdRef.current, startedAt: progress.startedAt, savedAt: Date.now(),
      distanceM: progress.distanceM, maxKmh: progress.maxSpeedKmh, speedSum: progress.speedSum, samples: progress.samples };
    setPref(ACTIVE_TRIP_KEY, t);
  }, [code]);

  const flushPoints = useCallback(async () => {
    const batch = pointBufferRef.current;
    if (batch.length === 0) return;
    pointBufferRef.current = [];
    const { error } = await supabase.from("trip_points").insert(batch);
    if (error) pointBufferRef.current = [...batch, ...pointBufferRef.current]; // retry later
  }, []);

  const onSample = useCallback(async (s: GeoSample) => {
    if (!memberId || !drivingRef.current) return;
    const cfg = getSettings();
    if (s.speedKmh >= cfg.stationaryKmh) lastMoveRef.current = Date.now();

    // Speed alert: the stricter of the driver's own limit and the road's limit.
    const own = latest.current.speedLimit;
    const road = cfg.speedLimitAlert ? latest.current.roadLimitKmh : null;
    const limit = own != null && road != null ? Math.min(own, road) : own ?? road;
    if (limit) {
      if (s.speedKmh > limit && !overLimitRef.current) {
        overLimitRef.current = true;
        toast.warning(`Ai depășit ${Math.round(convertSpeed(limit, cfg.units))} ${speedUnitLabel(cfg.units)}`);
        if (cfg.alertVibrate) navigator.vibrate?.([200, 100, 200]);
        if (cfg.alertSound) beep();
      } else if (s.speedKmh < limit - 5) overLimitRef.current = false;
    }

    tripProgressRef.current = addTripSample(tripProgressRef.current, s);
    if (tripIdRef.current) pointBufferRef.current.push({ trip_id: tripIdRef.current, lat: s.lat, lng: s.lng, speed_kmh: s.speedKmh });
    if (Date.now() - activeSavedRef.current > 5000) { activeSavedRef.current = Date.now(); saveActiveTrip(); }

    // Adaptive write interval: rarer when stopped
    const now = Date.now();
    if (now - lastWriteRef.current < writeIntervalMs(s.speedKmh, cfg.writeIntervalS ? cfg.writeIntervalS * 1000 : null, cfg.stationaryKmh)) return;
    if (!navigator.onLine) return;
    lastWriteRef.current = now;
    await supabase.from("members").update(memberPositionUpdate(s, cfg, latest.current.hideSpeed)).eq("id", memberId);
  }, [memberId, saveActiveTrip]);

  // Flush trip points every 10s while driving
  useEffect(() => {
    if (!isDriving) return;
    const id = window.setInterval(flushPoints, 10000);
    return () => window.clearInterval(id);
  }, [isDriving, flushPoints]);

  // Persist buffered trip data before mobile browsers suspend or close the page.
  useEffect(() => {
    if (!isDriving) return;
    const persist = () => { saveActiveTrip(); void flushPoints(); };
    const onVisibility = () => { if (document.visibilityState === "hidden") persist(); };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", persist);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", persist);
    };
  }, [isDriving, saveActiveTrip, flushPoints]);

  // Mark inactive on unmount
  useEffect(() => () => {
    if (memberId) supabase.from("members").update({ is_driving: false }).eq("id", memberId);
  }, [memberId]);

  const setDriving = (driving: boolean) => {
    setIsDriving(driving);
    latest.current.onDrivingChange(driving);
  };

  const startDrive = async () => {
    if (!memberId || drivingRef.current || transitionRef.current) return;
    transitionRef.current = true;
    setSummary(null);
    tripProgressRef.current = createTripProgress(Date.now());
    lastMoveRef.current = Date.now();
    pointBufferRef.current = [];
    const { data } = getSettings().saveHistory
      ? await supabase.from("trips").insert({ device_id: deviceId, nickname, room_id: roomId }).select("id").single()
      : { data: null };
    if (data) tripIdRef.current = data.id;
    else if (getSettings().saveHistory) toast.error("Istoricul nu a putut fi pornit; vei primi totuși rezumatul cursei.");
    tripProgressRef.current.startedAt = Date.now();
    drivingRef.current = true;
    transitionRef.current = false;
    saveActiveTrip();
    setDriving(true);
    toast.success("Cursă pornită");
    // Shared ride: this driver went live while others in the room were already live.
    const liveOthers = latest.current.countLiveOthers();
    if (liveOthers >= 1) window.__lovableEvents?.track?.("project.shared_ride_started", { live_members: liveOthers + 1 });
  };

  const stopDrive = async () => {
    if (!drivingRef.current || transitionRef.current) return;
    transitionRef.current = true;
    drivingRef.current = false;
    setPref(ACTIVE_TRIP_KEY, null);
    const endedAt = Date.now();
    const totals = summarizeTripProgress(tripProgressRef.current, endedAt);
    const tripId = tripIdRef.current;
    tripIdRef.current = null;
    setDriving(false);
    let saved = false;
    let saveFailed = getSettings().saveHistory && !tripId;
    try {
      await flushPoints();
      if (memberId) {
        const { error } = await supabase.from("members").update(
          getSettings().hideWhenStopped ? { is_driving: false, lat: null, lng: null, speed_kmh: null } : { is_driving: false },
        ).eq("id", memberId);
        if (error) toast.error("Oprirea nu a putut fi transmisă prietenilor. Poziția ta va fi marcată ca învechită.");
      }
      if (tripId) {
        const { error } = await supabase.from("trips").update({
          ended_at: new Date(endedAt).toISOString(),
          distance_m: totals.distanceM,
          max_speed_kmh: totals.maxSpeedKmh,
          avg_speed_kmh: totals.avgSpeedKmh,
          duration_s: totals.durationS,
        }).eq("id", tripId);
        saved = !error;
        saveFailed = !!error || pointBufferRef.current.length > 0;
      }
    } catch {
      saveFailed = !!tripId || getSettings().saveHistory;
    } finally {
      setSummary({ ...totals, saved, saveFailed });
      transitionRef.current = false;
    }
  };
  const stopDriveRef = useRef(stopDrive);
  stopDriveRef.current = stopDrive;

  // Auto-stop after a while without movement
  useEffect(() => {
    if (!isDriving) return;
    const id = window.setInterval(() => {
      const min = getSettings().autoStopMin;
      if (min != null && Date.now() - lastMoveRef.current > min * 60_000) {
        toast.info(`Cursa s-a oprit automat după ${min} minute fără mișcare`);
        void stopDriveRef.current();
      }
    }, 30000);
    return () => window.clearInterval(id);
  }, [isDriving]);

  // Offer to continue a trip that was interrupted by closing the app.
  const resumeOfferedRef = useRef(false);
  useEffect(() => {
    if (!memberId || !code || resumeOfferedRef.current) return;
    resumeOfferedRef.current = true;
    const saved = getPref<ActiveTrip | null>(ACTIVE_TRIP_KEY, null);
    if (!saved) return;
    if (!canResumeTrip(saved, code, Date.now())) { if (saved.code === code) setPref(ACTIVE_TRIP_KEY, null); return; }
    toast("Ai o cursă întreruptă", {
      description: "Aplicația s-a închis în timpul cursei.",
      duration: 20000,
      action: { label: "Continuă cursa", onClick: () => {
        if (drivingRef.current) return;
        tripIdRef.current = saved.tripId;
        tripProgressRef.current = restoreTripProgress(saved);
        lastMoveRef.current = Date.now();
        pointBufferRef.current = [];
        drivingRef.current = true;
        setIsDriving(true);
        latest.current.onDrivingChange(true);
        toast.success("Cursa continuă");
      } },
      cancel: { label: "Renunță", onClick: () => setPref(ACTIVE_TRIP_KEY, null) },
    });
  }, [memberId, code]);

  return { isDriving, drivingRef, summary, clearSummary: () => setSummary(null), startDrive, stopDrive, onSample };
}
