import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useRoomMessages } from "./useRoomMessages";

const mocks = vi.hoisted(() => ({
  insert: vi.fn(), single: vi.fn(), success: vi.fn(), error: vi.fn(), info: vi.fn(),
  upload: vi.fn(), remove: vi.fn(), queue: [] as unknown[], store: vi.fn(), delete: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { success: mocks.success, error: mocks.error, info: mocks.info } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  from: () => ({
    select: () => ({ eq: () => ({
      order: () => ({ limit: () => Promise.resolve({ data: [] }) }),
      maybeSingle: () => Promise.resolve({ data: null, error: null }),
    }) }),
    insert: mocks.insert,
  }),
  channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
  removeChannel: vi.fn(),
  storage: { from: () => ({ upload: mocks.upload, remove: mocks.remove }) },
} }));
vi.mock("@/lib/message-outbox", () => ({
  deleteQueuedMessage: mocks.delete,
  isTransientSendError: (error: unknown) => error instanceof TypeError || (!!error && typeof error === "object" && "status" in error && Number((error as { status: number }).status) >= 500),
  listQueuedMessages: () => Promise.resolve(mocks.queue),
  storeQueuedMessage: mocks.store,
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.queue = [];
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
  it("stores an offline send locally and shows it as queued", async () => {
    Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
    const { result } = renderHook(() => useRoomMessages("room", "self"));
    await act(async () => { expect(await result.current.sendMessage("Salut", "Test")).toBe(true); });
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(mocks.success).not.toHaveBeenCalled();
    expect(mocks.store).toHaveBeenCalledWith(expect.objectContaining({ roomId: "room", userId: "self", body: "Salut" }));
    expect(result.current.messages[0]).toMatchObject({ body: "Salut", deliveryStatus: "queued" });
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

  it("queues a voice clip locally while offline instead of dropping the recording", async () => {
    Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
    const blob = new Blob(["clip"], { type: "audio/webm" });
    const { result } = renderHook(() => useRoomMessages("room", "self", true));
    await act(async () => { expect(await result.current.sendVoice(blob, 3, "Test")).toBe(true); });
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(mocks.store).toHaveBeenCalledWith(expect.objectContaining({ messageType: "voice", audioBlob: blob }));
    expect(result.current.messages[0]).toMatchObject({ message_type: "voice", deliveryStatus: "queued", localBlob: blob });
  });

  it("retries persisted messages with the same id after the room reconnects", async () => {
    const queued = {
      id: "stable-id", roomId: "room", userId: "self", nickname: "Test", body: "Salut",
      messageType: "text" as const, createdAt: new Date().toISOString(),
    };
    mocks.queue = [queued];
    mocks.single.mockResolvedValue({
      data: { id: queued.id, room_id: "room", user_id: "self", nickname: "Test", body: "Salut", created_at: queued.createdAt },
      error: null,
    });
    const { result } = renderHook(() => useRoomMessages("room", "self"));
    await waitFor(() => expect(mocks.delete).toHaveBeenCalledWith(queued.id));
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ id: queued.id, room_id: "room" }));
    await waitFor(() => expect(result.current.messages[0]).toMatchObject({ id: queued.id, body: "Salut" }));
    expect(result.current.messages[0]?.deliveryStatus).toBeUndefined();
  });
});