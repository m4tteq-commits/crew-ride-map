import { describe, expect, it } from "vitest";
import { toBackgroundFix } from "./background-location";

describe("background location fixes", () => {
  it("keeps the phone's reading and falls back to the current time when none is given", () => {
    expect(toBackgroundFix({ latitude: 44.4, longitude: 26.1, accuracy: 8, speed: 20, bearing: 90, time: 1000 }, 5000))
      .toEqual({ lat: 44.4, lng: 26.1, speedMs: 20, heading: 90, accuracy: 8, timestamp: 1000 });
    expect(toBackgroundFix({ latitude: 1, longitude: 2, accuracy: null, speed: null, bearing: null, time: null }, 5000).timestamp).toBe(5000);
  });
});
