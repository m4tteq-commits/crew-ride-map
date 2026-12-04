import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useVoiceRecorder } from "./useVoiceRecorder";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

function setup() {
  const stopTrack = vi.fn();
  const media = { getTracks: () => [{ stop: stopTrack }] };
  const getUserMedia = vi.fn().mockResolvedValue(media);
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
  class Recorder {
    static isTypeSupported = () => true;
    state = "inactive";
    mimeType = "audio/webm";
    ondataavailable: ((event: { data: Blob }) => void) | null = null;
    onstop: (() => void) | null = null;
    onerror: (() => void) | null = null;
    start() { this.state = "recording"; }
    stop() { this.state = "inactive"; this.ondataavailable?.({ data: new Blob(["clip"]) }); this.onstop?.(); }
  }
  vi.stubGlobal("MediaRecorder", Recorder);
  return { stopTrack, getUserMedia, media };
}

describe("voice recorder lifecycle", () => {
  it("does not activate the microphone on mount and releases it after stopping", async () => {
    const { getUserMedia, stopTrack } = setup();
    const { result } = renderHook(useVoiceRecorder);
    expect(getUserMedia).not.toHaveBeenCalled();
    await act(async () => { await result.current.start(); });
    expect(result.current.status).toBe("recording");
    act(() => result.current.stop());
    expect(result.current.status).toBe("ready");
    expect(stopTrack).toHaveBeenCalledOnce();
    expect(result.current.recording?.blob.size).toBeGreaterThan(0);
  });
  it("stops automatically at 60 seconds without sending the clip", async () => {
    setup(); vi.useFakeTimers();
    const { result } = renderHook(useVoiceRecorder);
    await act(async () => { await result.current.start(); });
    act(() => vi.advanceTimersByTime(60000));
    expect(result.current.status).toBe("ready");
    expect(result.current.recording?.duration).toBe(60);
  });
  it("discards a cancelled recording and releases tracks on unmount", async () => {
    const { stopTrack } = setup();
    const { result, unmount } = renderHook(useVoiceRecorder);
    await act(async () => { await result.current.start(); });
    act(() => result.current.cancel());
    expect(result.current.recording).toBeNull();
    expect(stopTrack).toHaveBeenCalledOnce();
    await act(async () => { await result.current.start(); });
    unmount();
    expect(stopTrack).toHaveBeenCalledTimes(2);
  });
  it("does not record when permission resolves after cancellation", async () => {
    const { getUserMedia, stopTrack, media } = setup();
    let grant: ((value: typeof media) => void) | undefined;
    getUserMedia.mockReturnValue(new Promise(resolve => { grant = resolve; }));
    const { result } = renderHook(useVoiceRecorder);
    let start: Promise<void> | undefined;
    act(() => { start = result.current.start(); });
    act(() => result.current.cancel());
    await act(async () => { grant?.(media); await start; });
    expect(result.current.status).toBe("idle");
    expect(stopTrack).toHaveBeenCalledOnce();
  });
});