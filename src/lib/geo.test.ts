import { describe, it, expect } from "vitest";
import { isPlausibleFix, smoothSpeed, writeIntervalMs, shouldRefetchRoute } from "./geo";

const base = { lat: 44.4268, lng: 26.1025, accuracy: 5, timestamp: 0 };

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
