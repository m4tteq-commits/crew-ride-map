import { describe, expect, it } from "vitest";
import { mergeMessages, messageBubbles, shouldNotifyMessage, validVoice, type RoomMessage } from "./room-chat";
import { DEFAULT_SETTINGS } from "./settings";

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
  it("can mute text alerts during a trip without muting voice or stopped alerts", () => {
    const text = message("text", "friend", 0);
    const cfg = { ...DEFAULT_SETTINGS, drivingNotifyText: false };
    expect(shouldNotifyMessage(text, "self", true, cfg)).toBe(false);
    expect(shouldNotifyMessage({ ...text, message_type: "voice" }, "self", true, cfg)).toBe(true);
    expect(shouldNotifyMessage(text, "self", false, cfg)).toBe(true);
  });
  it("can mute voice alerts during a trip independently of text", () => {
    const text = message("text", "friend", 0);
    const cfg = { ...DEFAULT_SETTINGS, drivingNotifyVoice: false };
    expect(shouldNotifyMessage({ ...text, message_type: "voice" }, "self", true, cfg)).toBe(false);
    expect(shouldNotifyMessage(text, "self", true, cfg)).toBe(true);
  });
  it("never signals own messages or messages when the master notification switch is off", () => {
    expect(shouldNotifyMessage(message("own", "self", 0), "self", true, DEFAULT_SETTINGS)).toBe(false);
    expect(shouldNotifyMessage(message("text", "friend", 0), "self", true, { ...DEFAULT_SETTINGS, notifyMessages: false })).toBe(false);
    expect(shouldNotifyMessage({ ...message("voice", "friend", 0), message_type: "voice" }, "self", false, { ...DEFAULT_SETTINGS, notifyMessages: false })).toBe(false);
  });
  it("accepts nonempty voice clips up to 60 seconds and rejects empty or oversized recordings", () => {
    expect(validVoice(new Blob(["voice"]), 60)).toBe(true);
    expect(validVoice(new Blob(["voice"]), 61)).toBe(false);
    expect(validVoice(new Blob([]), 1)).toBe(false);
    expect(validVoice(new Blob([new Uint8Array(5 * 1024 * 1024 + 1)]), 1)).toBe(false);
  });
});