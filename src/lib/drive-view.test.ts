import { describe, expect, it } from "vitest";
import { tripPresentation } from "./drive-view";

describe("trip presentation", () => {
  it("collapses the group when a trip starts", () => {
    expect(tripPresentation(true).groupExpanded).toBe(false);
    expect(tripPresentation(true).showDrivingControls).toBe(true);
  });
  it("restores the group when a trip stops", () => {
    expect(tripPresentation(false).groupExpanded).toBe(true);
    expect(tripPresentation(false).showDrivingControls).toBe(false);
  });
});