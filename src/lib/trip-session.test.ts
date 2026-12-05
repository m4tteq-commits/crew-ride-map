import { describe, expect, it } from "vitest";
import { addTripSample, createTripProgress, restoreTripProgress, summarizeTripProgress } from "./trip-session";
import { canResumeTrip, type ActiveTrip } from "./navigation";

describe("trip progress", () => {
  it("accumulates distance and speed totals and summarizes a completed trip", () => {
    let progress = createTripProgress(1_000);
    progress = addTripSample(progress, { lat: 44.4268, lng: 26.1025, speedKmh: 20 });
    progress = addTripSample(progress, { lat: 44.4278, lng: 26.1025, speedKmh: 40 });

    expect(progress.distanceM).toBeGreaterThan(100);
    expect(summarizeTripProgress(progress, 61_000)).toMatchObject({
      durationS: 60,
      maxSpeedKmh: 40,
      avgSpeedKmh: 30,
    });
  });

  it("restores saved totals without connecting the resumed route to an old GPS fix", () => {
    const progress = restoreTripProgress({
      startedAt: 1_000,
      distanceM: 500,
      maxKmh: 80,
      speedSum: 90,
      samples: 2,
    });

    expect(progress).toMatchObject({ distanceM: 500, maxSpeedKmh: 80, speedSum: 90, samples: 2, lastPoint: null });
    expect(summarizeTripProgress(progress, 31_000).avgSpeedKmh).toBe(45);
  });

  it("requires an interrupted trip to match the room and remain within the resume window", () => {
    const saved: ActiveTrip = {
      code: "BLUE-FOX-42",
      tripId: "trip-1",
      startedAt: 1_000,
      savedAt: 10_000,
      distanceM: 500,
      maxKmh: 80,
      speedSum: 160,
      samples: 4,
    };

    expect(canResumeTrip(saved, "BLUE-FOX-42", 11_000)).toBe(true);
    expect(canResumeTrip(saved, "RED-WOLF-9", 11_000)).toBe(false);
    expect(canResumeTrip(saved, "BLUE-FOX-42", 10_000 + 2 * 60 * 60 * 1000 + 1)).toBe(false);
  });
});
