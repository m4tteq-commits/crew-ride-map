import { useEffect, useRef, useState } from "react";
import { MAX_VOICE_SECONDS } from "@/lib/room-chat";
import { toast } from "sonner";

export function useVoiceRecorder() {
  const [status, setStatus] = useState<"idle" | "requesting" | "recording" | "ready">("idle");
  const [seconds, setSeconds] = useState(0);
  const [recording, setRecording] = useState<{ blob: Blob; duration: number } | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const started = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const generation = useRef(0);
  const stopTracks = () => {
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };
  const cancel = () => {
    generation.current++;
    if (recorder.current) {
      recorder.current.onstop = null;
      if (recorder.current.state !== "inactive") recorder.current.stop();
    }
    recorder.current = null;
    stopTracks();
    setRecording(null); setSeconds(0); setStatus("idle");
  };
  const stop = () => {
    if (recorder.current?.state === "recording") recorder.current.stop();
  };
  useEffect(() => {
    const hide = () => { if (document.hidden) cancel(); };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      generation.current++;
      if (recorder.current) {
        recorder.current.onstop = null;
        if (recorder.current.state !== "inactive") recorder.current.stop();
      }
      stopTracks();
    };
  }, []);
  const start = async () => {
    if (recorder.current?.state === "recording" || status === "requesting") return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      toast.error("Înregistrarea vocală nu este disponibilă în acest browser."); return;
    }
    const attempt = ++generation.current;
    document.dispatchEvent(new CustomEvent("voice-playback-start", { detail: null }));
    setStatus("requesting");
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false });
      if (attempt !== generation.current) { media.getTracks().forEach(track => track.stop()); return; }
      stream.current = media;
      const mimeType = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find(mime => MediaRecorder.isTypeSupported(mime));
      const rec = new MediaRecorder(media, mimeType ? { mimeType, audioBitsPerSecond: 32000 } : undefined);
      recorder.current = rec;
      const chunks: Blob[] = [];
      rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      rec.onstop = () => {
        const duration = Math.min(MAX_VOICE_SECONDS, Math.max(1, Math.ceil((Date.now() - started.current) / 1000)));
        const blob = new Blob(chunks, { type: rec.mimeType });
        stopTracks(); recorder.current = null;
        if (attempt !== generation.current) return;
        if (!blob.size) { setStatus("idle"); toast.error("Înregistrarea este goală. Încearcă din nou."); return; }
        setRecording({ blob, duration }); setSeconds(duration); setStatus("ready");
      };
      rec.onerror = () => { cancel(); toast.error("Microfonul a fost întrerupt. Încearcă din nou."); };
      started.current = Date.now();
      rec.start(250); setSeconds(0); setStatus("recording");
      timer.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - started.current) / 1000);
        setSeconds(Math.min(elapsed, MAX_VOICE_SECONDS));
        if (elapsed >= MAX_VOICE_SECONDS) stop();
      }, 250);
    } catch (e) {
      if (attempt !== generation.current) return;
      stopTracks(); recorder.current = null; setStatus("idle");
      toast.error(e instanceof DOMException && e.name === "NotAllowedError" ? "Permite accesul la microfon pentru mesaje vocale." : "Microfonul nu este disponibil. Încearcă din nou.");
    }
  };
  return { status, seconds, recording, start, stop, cancel };
}