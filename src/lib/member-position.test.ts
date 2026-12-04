import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { memberPositionUpdate } from "./member-position";

const sample = {
  lat: 44.4268,
  lng: 26.1025,
  speedKmh: 42,
  heading: 90,
  accuracy: 8,
  timestamp: 1_000,
};

describe("member position updates", () => {
  it("keeps precise coordinates and timestamp when approximation is disabled", () => {
    expect(memberPositionUpdate(sample, { ...DEFAULT_SETTINGS, approxLocation: false }, false)).toMatchObject({
      lat: sample.lat,
      lng: sample.lng,
      accuracy_m: sample.accuracy,
      heading: sample.heading,
      speed_kmh: sample.speedKmh,
      last_update: new Date(sample.timestamp).toISOString(),
    });
  });

  it("coarsens location and suppresses speed and heading when privacy is enabled", () => {
    const update = memberPositionUpdate(sample, { ...DEFAULT_SETTINGS, approxLocation: true }, true);
    expect(update.lat).not.toBe(sample.lat);
    expect(update.lng).not.toBe(sample.lng);
    expect(update).toMatchObject({ accuracy_m: 500, speed_kmh: null, hide_speed: true, heading: null });
  });
});
