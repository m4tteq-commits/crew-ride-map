import { useEffect, useRef, useState } from "react";
import { Loader2, Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import type { RoomMessage } from "@/lib/room-chat";

export function VoiceMessagePlayer({ message, blob, disabled = false }: { message?: RoomMessage; blob?: Blob; disabled?: boolean }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const request = useRef(0);
  const objectUrl = useRef<string | null>(null);
  useEffect(() => {
    const pauseOthers = (e: Event) => {
      if ((e as CustomEvent).detail !== audio.current) audio.current?.pause();
    };
    document.addEventListener("voice-playback-start", pauseOthers);
    return () => {
      document.removeEventListener("voice-playback-start", pauseOthers);
      request.current++;
      audio.current?.pause();
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    };
  }, [message?.id, blob]);
  const toggle = async () => {
    const element = audio.current;
    if (!element || loading || disabled) return;
    if (!element.paused) { element.pause(); return; }
    const attempt = ++request.current;
    setLoading(true);
    try {
      if (element.src && element.currentTime > 0 && !element.ended) {
        // Resume the existing source rather than restarting a paused message.
      } else if (blob) {
        if (!objectUrl.current) objectUrl.current = URL.createObjectURL(blob);
        element.src = objectUrl.current;
      } else if (message?.audio_path) {
        // Download with the current session so room membership is checked on every playback (no reusable link).
        const { data, error } = await supabase.storage.from("voice-messages").download(message.audio_path);
        if (attempt !== request.current) return;
        if (error || !data) throw error ?? new Error("Missing audio");
        if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
        objectUrl.current = URL.createObjectURL(data);
        element.src = objectUrl.current;
      } else return;
      document.dispatchEvent(new CustomEvent("voice-playback-start", { detail: element }));
      await element.play();
    } catch {
      if (attempt === request.current) toast.error("Mesajul vocal nu poate fi ascultat. Încearcă din nou.");
    } finally { if (attempt === request.current) setLoading(false); }
  };
  return <div className="flex min-w-0 items-center gap-2">
    <Button size="icon" variant="secondary" className="h-12 w-12 shrink-0" onClick={toggle} disabled={disabled || loading}
      aria-label={playing ? "Pauză mesaj vocal" : "Ascultă mesaj vocal"} title={playing ? "Pauză" : "Ascultă"}>
      {loading ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : playing ? <Pause /> : <Play />}
    </Button>
    <span className="text-xs tabular-nums text-muted-foreground">{message?.audio_duration_s ? `${playing ? `${Math.floor(progress)} / ` : ""}${message.audio_duration_s} s` : "Ascultă"}</span>
    <audio ref={audio} preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
      onEnded={() => { setPlaying(false); setProgress(0); }} onTimeUpdate={e => setProgress(e.currentTarget.currentTime)}
      onError={() => { setPlaying(false); toast.error("Înregistrarea nu poate fi redată în acest browser."); }} />
  </div>;
}