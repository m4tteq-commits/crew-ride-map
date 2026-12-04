import { describe, it, expect } from "vitest";
import { isPlausibleFix, smoothSpeed, writeIntervalMs, shouldRefetchRoute, positionFreshness, tripSummary } from "./geo";

const base = { lat: 44.4268, lng: 26.1025, accuracy: 5, timestamp: 0 };

describe("position freshness", () => {
  const lastUpdate = "2026-12-04T22:00:00Z";
  const start = Date.parse(lastUpdate);
  it("marks GPS stale after 30 seconds without another fix", () => {
    expect(positionFreshness(lastUpdate, true, start + 29_999).stale).toBe(false);
    expect(positionFreshness(lastUpdate, true, start + 30_000).stale).toBe(true);
  });
  it("reports age from the last position, not the current driving state", () => {
    expect(positionFreshness(lastUpdate, true, start + 75_000).ageSeconds).toBe(75);
  });
  it("does not treat missing or invalid GPS data as recent", () => {
    expect(positionFreshness(lastUpdate, false, start).ageSeconds).toBeNull();
    expect(positionFreshness("invalid", true, start).stale).toBe(true);
  });
});

describe("end-of-trip summary", () => {
  it("retains distance, elapsed duration and maximum speed", () => {
    expect(tripSummary(1234.6, 1000, 126000, 87.5)).toEqual({ distanceM: 1235, durationS: 125, maxSpeedKmh: 87.5 });
  });
  it("supports a trip without GPS samples", () => {
    expect(tripSummary(0, 1000, 31000, 0)).toEqual({ distanceM: 0, durationS: 30, maxSpeedKmh: 0 });
  });
});

describe("isPlausibleFix", () => {
  it("rejects readings less precise than 30 m", () => {
    expect(isPlausibleFix({ ...base, accuracy: 45 }, null)).toBe(false);
  });
  it("rejects impossible jumps", () => {
    // ~1.1 km in 1 s
    expect(isPlausibleFix({ ...base, lat: base.lat + 0.01, timestamp: 1000 }, base)).toBe(false);
  });
  it("accepts normal driving", () => {
    // ~111 m in 5 s ≈ 80 km/h
    expect(isPlausibleFix({ ...base, lat: base.lat + 0.001, timestamp: 5000 }, base)).toBe(true);
  });
});

describe("smoothSpeed", () => {
  it("shows 0 under 3 km/h", () => {
    expect(smoothSpeed([], 2).value).toBe(0);
  });
  it("averages the last readings", () => {
    expect(smoothSpeed([40, 40, 40], 60).value).toBe(45);
  });
});

describe("writeIntervalMs", () => {
  it("sends less often when stopped", () => {
    expect(writeIntervalMs(0)).toBeGreaterThan(writeIntervalMs(90));
  });
});

describe("shouldRefetchRoute", () => {
  const last = { lat: 44.4268, lng: 26.1025, at: 0 };
  it("skips when barely moved and recent", () => {
    expect(shouldRefetchRoute(last, { ...last, lat: last.lat + 0.0005, at: 10000 })).toBe(false);
  });
  it("refetches after 200 m", () => {
    expect(shouldRefetchRoute(last, { ...last, lat: last.lat + 0.003, at: 10000 })).toBe(true);
  });
  it("refetches after 30 s", () => {
    expect(shouldRefetchRoute(last, { ...last, at: 31000 })).toBe(true);
  });
});

import { convertSpeed, formatDistanceUnit, approximateCoord } from "./geo";

describe("configurable precision", () => {
  it("accepts a 45 m reading when the limit is raised to 50 m", () => {
    expect(isPlausibleFix({ ...base, accuracy: 45 }, null, 50)).toBe(true);
  });
  it("uses a custom stationary threshold", () => {
    expect(smoothSpeed([], 4, 1, 5).value).toBe(0);
    expect(smoothSpeed([], 6, 1, 5).value).toBe(6);
  });
  it("smoothing off uses only the latest reading", () => {
    expect(smoothSpeed([100, 100], 50, 1).value).toBe(50);
  });
  it("fixed write interval overrides the adaptive one", () => {
    expect(writeIntervalMs(100, 10000)).toBe(10000);
  });
});

describe("units & privacy", () => {
  it("converts km/h to mph", () => {
    expect(Math.round(convertSpeed(100, "mph"))).toBe(62);
  });
  it("formats miles", () => {
    expect(formatDistanceUnit(1609.344, "mph")).toBe("1.00 mi");
  });
  it("approximates coordinates to ~500 m", () => {
    expect(approximateCoord(44.4268)).toBeCloseTo(44.425, 6);
  });
});
