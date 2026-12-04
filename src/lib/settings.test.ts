import { describe, it, expect } from "vitest";
import { DEFAULT_SETTINGS, applyPreset, activePreset } from "./settings";

describe("presets", () => {
  it("battery preset uses battery GPS and 10 s position updates", () => {
    const s = applyPreset(DEFAULT_SETTINGS, "battery");
    expect(s.precisionMode).toBe("battery");
    expect(s.writeIntervalS).toBe(10);
    expect(activePreset(s)).toBe("battery");
  });
  it("highway preset uses strong smoothing and keeps other settings", () => {
    const s = applyPreset({ ...DEFAULT_SETTINGS, units: "mph" }, "highway");
    expect(s.smoothing).toBe("strong");
    expect(s.units).toBe("mph");
  });
  it("defaults match no preset", () => {
    expect(activePreset(DEFAULT_SETTINGS)).toBeNull();
  });
});
