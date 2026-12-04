import { describe, expect, it } from "vitest";
import { isTransientSendError } from "./message-outbox";

describe("outbox retry classification", () => {
  it("retries network and server failures but not rejected requests", () => {
    expect(isTransientSendError(new TypeError("Failed to fetch"))).toBe(true);
    expect(isTransientSendError({ status: 503, message: "Unavailable" })).toBe(true);
    expect(isTransientSendError({ status: 403, message: "Not a member" })).toBe(false);
  });
});
