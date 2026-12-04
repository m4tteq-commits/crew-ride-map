import { haversineMeters, tripSummary } from "@/lib/geo";

export interface TripProgress {
  startedAt: number;
  distanceM: number;
  maxSpeedKmh: number;
  speedSum: number;
  samples: number;
  lastPoint: { lat: number; lng: number } | null;
}

export interface TripSample {
  lat: number;
  lng: number;
  speedKmh: number;
}

export interface SavedTripProgress {
  startedAt: number;
  distanceM: number;
  maxKmh: number;
  speedSum: number;
  samples: number;
}

export function createTripProgress(startedAt: number): TripProgress {
  return { startedAt, distanceM: 0, maxSpeedKmh: 0, speedSum: 0, samples: 0, lastPoint: null };
}

export function addTripSample(progress: TripProgress, sample: TripSample): TripProgress {
  const distanceM = progress.lastPoint
    ? progress.distanceM + haversineMeters(progress.lastPoint.lat, progress.lastPoint.lng, sample.lat, sample.lng)
    : progress.distanceM;
  return {
    ...progress,
    distanceM,
    maxSpeedKmh: Math.max(progress.maxSpeedKmh, sample.speedKmh),
    speedSum: progress.speedSum + sample.speedKmh,
    samples: progress.samples + 1,
    lastPoint: { lat: sample.lat, lng: sample.lng },
  };
}

export function restoreTripProgress(saved: SavedTripProgress): TripProgress {
  return {
    startedAt: saved.startedAt,
    distanceM: saved.distanceM,
    maxSpeedKmh: saved.maxKmh,
    speedSum: saved.speedSum,
    samples: saved.samples,
    lastPoint: null,
  };
}

export function summarizeTripProgress(progress: TripProgress, endedAt: number) {
  return {
    ...tripSummary(progress.distanceM, progress.startedAt, endedAt, progress.maxSpeedKmh),
    avgSpeedKmh: progress.samples > 0 ? progress.speedSum / progress.samples : 0,
  };
}
