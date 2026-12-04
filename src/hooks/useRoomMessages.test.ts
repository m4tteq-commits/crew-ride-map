import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useRoomMessages } from "./useRoomMessages";

const mocks = vi.hoisted(() => ({ insert: vi.fn(), single: vi.fn(), success: vi.fn(), error: vi.fn(), upload: vi.fn(), remove: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: mocks.success, error: mocks.error } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  from: () => ({
    select: () => ({ eq: () => ({ order: () => ({ limit: () => Promise.resolve({ data: [] }) }) }) }),
    insert: mocks.insert,
  }),
  channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
  removeChannel: vi.fn(),
  storage: { from: () => ({ upload: mocks.upload, remove: mocks.remove }) },
} }));

beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
  mocks.insert.mockReturnValue({ select: () => ({ single: mocks.single }) });
  mocks.upload.mockResolvedValue({ error: null });
  mocks.remove.mockResolvedValue({ error: null });
});

describe("confirmed message sending", () => {
  it("reads a successful send back immediately without waiting for realtime", async () => {
    mocks.single.mockResolvedValue({ data: { id: "sent", room_id: "room", user_id: "self", nickname: "Test", body: "Salut", created_at: new Date().toISOString() }, error: null });
    const { result } = renderHook(() => useRoomMessages("room", "self"));
    await act(async () => { expect(await result.current.sendMessage("Salut", "Test")).toBe(true); });
    await waitFor(() => expect(result.current.messages.map(m => m.id)).toEqual(["sent"]));
    expect(mocks.success).toHaveBeenCalledOnce();
  });
  it("does not insert or confirm offline sends", async () => {
    Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
    const { result } = renderHook(() => useRoomMessages("room", "self"));
    await act(async () => { expect(await result.current.sendMessage("Salut", "Test")).toBe(false); });
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(mocks.success).not.toHaveBeenCalled();
  });
  it("blocks repeated taps while a send is pending and allows retry after failure", async () => {
    let finish: ((value: { data: null; error: Error }) => void) | undefined;
    mocks.single.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    const { result } = renderHook(() => useRoomMessages("room", "self"));
    await act(async () => {
      const first = result.current.sendMessage("Salut", "Test");
      expect(await result.current.sendMessage("Salut", "Test")).toBe(false);
      finish?.({ data: null, error: new Error("Network") });
      expect(await first).toBe(false);
    });
    expect(mocks.insert).toHaveBeenCalledOnce();
    expect(result.current.sending).toBe(false);
    expect(mocks.success).not.toHaveBeenCalled();
    mocks.single.mockResolvedValue({ data: null, error: new Error("Network") });
    await act(async () => { await result.current.sendMessage("Salut", "Test"); });
    expect(mocks.insert).toHaveBeenCalledTimes(2);
  });
  it("links a confirmed private clip to its room and owner", async () => {
    mocks.single.mockResolvedValue({ data: { id: "voice", room_id: "room", user_id: "self", nickname: "Test", body: "🎙 Mesaj vocal", message_type: "voice", audio_duration_s: 3, created_at: new Date().toISOString() }, error: null });
    const { result } = renderHook(() => useRoomMessages("room", "self", true));
    await act(async () => { expect(await result.current.sendVoice(new Blob(["clip"], { type: "audio/webm;codecs=opus" }), 3, "Test")).toBe(true); });
    expect(mocks.upload.mock.calls[0][0]).toMatch(/^room\/self\/.+\.webm$/);
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ room_id: "room", message_type: "voice", audio_duration_s: 3 }));
    expect(result.current.messages[0]?.id).toBe("voice");
  });
  it("removes an uploaded clip if saving the message fails and allows retry", async () => {
    mocks.single.mockResolvedValue({ data: null, error: new Error("Database") });
    const { result } = renderHook(() => useRoomMessages("room", "self", true));
    await act(async () => { expect(await result.current.sendVoice(new Blob(["clip"], { type: "audio/webm" }), 3, "Test")).toBe(false); });
    expect(mocks.remove).toHaveBeenCalledWith([mocks.upload.mock.calls[0][0]]);
    expect(result.current.sending).toBe(false);
    expect(mocks.success).not.toHaveBeenCalled();
  });
});