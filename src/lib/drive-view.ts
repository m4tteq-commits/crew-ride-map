/** Presentation only: trip state must never change saved map/GPS preferences. */
export function tripPresentation(driving: boolean) {
  return { groupExpanded: !driving, showDrivingControls: driving };
}