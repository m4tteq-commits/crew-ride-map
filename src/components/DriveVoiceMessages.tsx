import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, Mic, Send, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useVoiceRecorder } from "@/hooks/useVoiceRecorder";
import { VoiceMessagePlayer } from "./VoiceMessagePlayer";
import type { RoomMessage } from "@/lib/room-chat";

export function DriveVoiceMessages({ messages, selfUserId, disabled, sending, onSend }: {
  messages: RoomMessage[]; selfUserId: string | null; disabled: boolean; sending: boolean;
  onSend: (blob: Blob, duration: number) => Promise<boolean>;
}) {
  const voice = useVoiceRecorder();
  const [index, setIndex] = useState(0);
  const received = messages.filter(m => m.message_type === "voice");
  const current = received[Math.min(index, Math.max(0, received.length - 1))];
  const latestId = received[0]?.id;
  useEffect(() => { setIndex(0); }, [latestId]);
  const send = async () => {
    if (!voice.recording || sending || disabled) return;
    if (await onSend(voice.recording.blob, voice.recording.duration)) voice.cancel();
  };
  return <div className="mb-3 border-t border-border pt-3" aria-label="Mesaje vocale">
    {voice.status === "idle" ? <div className="flex min-w-0 items-center gap-2">
      <Button variant="secondary" disabled={disabled || sending} onClick={voice.start} aria-label="Înregistrează mesaj vocal" title="Înregistrează mesaj vocal" className="h-14 shrink-0 gap-2 px-3"><Mic className="!h-5 !w-5 text-primary" /><span className="text-xs">Voce</span></Button>
      {current ? <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium">{current.user_id === selfUserId ? "Tu" : current.nickname}</p>
          <VoiceMessagePlayer key={current.id} message={current} blob={current.localBlob} />
          {current.deliveryStatus === "queued" && <p className="text-[10px] text-muted-foreground">În așteptare · se trimite la reconectare</p>}
        </div>
        {received.length > 1 && <div className="flex shrink-0 flex-col">
          <Button variant="ghost" size="icon" className="h-7 w-7" disabled={index >= received.length - 1} onClick={() => setIndex(i => i + 1)} aria-label="Mesaj vocal anterior" title="Anterior"><ChevronLeft /></Button>
          <Button variant="ghost" size="icon" className="h-7 w-7" disabled={index === 0} onClick={() => setIndex(i => i - 1)} aria-label="Mesaj vocal mai nou" title="Mai nou"><ChevronRight /></Button>
        </div>}
      </div> : <p className="text-xs text-muted-foreground">Niciun mesaj vocal</p>}
    </div> : <div className="space-y-2">
      <div role="status" className="flex items-center justify-between gap-2 text-xs">
        <span className={voice.status === "recording" ? "font-semibold text-destructive" : "text-muted-foreground"}>{voice.status === "requesting" ? "Se deschide microfonul…" : voice.status === "recording" ? "● Înregistrare" : "Mesaj vocal pregătit"}</span>
        <span className="shrink-0 tabular-nums">{voice.seconds} / 60 s</span>
      </div>
      <div className="flex items-center gap-2">
        <Button variant="secondary" size="icon" className="h-14 w-14 shrink-0" disabled={sending} onClick={voice.cancel} aria-label="Anulează înregistrarea" title="Anulează"><X /></Button>
        {voice.status === "recording" ? <Button variant="destructive" onClick={voice.stop} className="h-14 flex-1"><Square />Oprește înregistrarea</Button>
          : voice.status === "ready" && voice.recording ? <>
            <VoiceMessagePlayer blob={voice.recording.blob} disabled={sending} />
            <Button onClick={send} disabled={sending || disabled} className="h-14 min-w-0 flex-1 px-2" aria-label="Trimite mesaj vocal">{sending ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <Send />}<span className="text-xs">Trimite</span></Button>
          </> : <Loader2 className="animate-spin text-primary motion-reduce:animate-none" />}
      </div>
    </div>}
  </div>;
}