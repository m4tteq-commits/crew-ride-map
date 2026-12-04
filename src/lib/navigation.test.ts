import { describe, expect, it } from "vitest";
import { nextManeuver, distanceToLineM, isOffRoute, externalNavUrl, isNightHour, tripToGpx, speedLimitKmh, canResumeTrip, formatManeuverDistance } from "./navigation";

const steps = [
  { instruction: "Pornește spre nord", lat: 44.4, lng: 26.1 },
  { instruction: "Virează la dreapta", lat: 44.41, lng: 26.1 },
  { instruction: "Ai ajuns", lat: 44.41, lng: 26.12 },
];

describe("nextManeuver", () => {
  it("announces the first maneuver after departure", () => {
    const n = nextManeuver(steps, { lat: 44.402, lng: 26.1 });
    expect(n?.instruction).toBe("Virează la dreapta");
    expect(n!.distanceM).toBeGreaterThan(800);
  });
  it("moves on once a maneuver is reached", () => {
    expect(nextManeuver(steps, { lat: 44.41, lng: 26.1001 })?.instruction).toBe("Ai ajuns");
  });
  it("returns null without steps", () => expect(nextManeuver([], { lat: 0, lng: 0 })).toBeNull());
});

describe("off route", () => {
  const line: [number, number][] = [[26.1, 44.4], [26.1, 44.41]];
  it("is on route close to the line", () => {
    expect(distanceToLineM({ lat: 44.405, lng: 26.1002 }, line)).toBeLessThan(20);
    expect(isOffRoute({ lat: 44.405, lng: 26.1002 }, line)).toBe(false);
  });
  it("is off route more than 60 m away", () => expect(isOffRoute({ lat: 44.405, lng: 26.102 }, line)).toBe(true));
});

describe("helpers", () => {
  it("builds navigation links", () => {
    expect(externalNavUrl("waze", { lat: 1, lng: 2 })).toBe("https://waze.com/ul?ll=1,2&navigate=yes");
    expect(externalNavUrl("google", { lat: 1, lng: 2 }, [{ lat: 3, lng: 4 }])).toContain("destination=1,2&waypoints=3%2C4");
  });
  it("detects night between 20:00 and 07:00", () => {
    expect(isNightHour(new Date(2026, 0, 1, 21))).toBe(true);
    expect(isNightHour(new Date(2026, 0, 1, 6))).toBe(true);
    expect(isNightHour(new Date(2026, 0, 1, 12))).toBe(false);
  });
  it("converts speed limits", () => {
    expect(speedLimitKmh({ speed: 50, unit: "km/h" })).toBe(50);
    expect(speedLimitKmh({ speed: 30, unit: "mph" })).toBe(48);
    expect(speedLimitKmh({ unknown: true })).toBeNull();
  });
  it("exports GPX with escaped name", () => {
    const g = tripToGpx("A & B", [{ lat: 1, lng: 2 }]);
    expect(g).toContain("<name>A &amp; B</name>");
    expect(g).toContain('<trkpt lat="1" lon="2">');
  });
  it("rounds maneuver distances", () => {
    expect(formatManeuverDistance(287, "kmh")).toBe("290 m");
    expect(formatManeuverDistance(1520, "kmh")).toBe("1.5 km");
  });
  it("resumes only same room within 2 hours", () => {
    const t = { code: "A", tripId: null, startedAt: 0, savedAt: 1000, distanceM: 0, maxKmh: 0, speedSum: 0, samples: 0 };
    expect(canResumeTrip(t, "A", 1000 + 60_000)).toBe(true);
    expect(canResumeTrip(t, "B", 2000)).toBe(false);
    expect(canResumeTrip(t, "A", 1000 + 3 * 3600_000)).toBe(false);
  });
});
