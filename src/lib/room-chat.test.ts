import { describe, expect, it } from "vitest";
import { mergeMessages, messageBubbles, type RoomMessage } from "./room-chat";

const now = Date.parse("2026-12-04T22:12:00Z");
const message = (id: string, user_id: string, age: number): RoomMessage => ({
  id, user_id, room_id: "room", nickname: user_id, body: id, created_at: new Date(now - age).toISOString(),
});

describe("room messages", () => {
  it("keeps confirmed sends when history arrives and deduplicates realtime", () => {
    const sent = message("sent", "a", 0);
    expect(mergeMessages([sent], [message("old", "b", 1000), sent]).map(m => m.id)).toEqual(["sent", "old"]);
  });
  it("expires each member's bubble independently even when another message arrives", () => {
    const messages = [message("new", "b", 1000), message("old", "a", 11_000)];
    expect(messageBubbles(messages, now)).toEqual({ a: "old", b: "new" });
    expect(messageBubbles(messages, now + 1000)).toEqual({ b: "new" });
  });
  it("shows only the latest message per member and never shows stale or future messages", () => {
    expect(messageBubbles([message("latest", "a", 0), message("older", "a", 1000), message("stale", "b", 12_000), message("future", "c", -1000)], now)).toEqual({ a: "latest" });
  });
});