import { useState } from "react";
import type { ReactNode } from "react";
import { VoiceMessagePlayer } from "./VoiceMessagePlayer";
import { Check, Coffee, Fuel, Gauge, Hourglass, Loader2, MapPin, MessageCircle, Send, TrafficCone, Utensils, Hand } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { RoomMessage } from "@/lib/room-chat";

const presets = [
  { label: "Benzinărie", body: "⛽ Opresc la benzinărie", icon: Fuel, driving: true },
  { label: "Pauză", body: "☕ Facem o pauză?", icon: Coffee, driving: true },
  { label: "Trafic", body: "🚦 Sunt blocat în trafic", icon: TrafficCone, driving: true },
  { label: "Mai încet", body: "🐢 Mergeți mai încet", icon: Gauge, driving: true },
  { label: "Am ajuns", body: "✅ Am ajuns", icon: MapPin, driving: true },
  { label: "Am înțeles", body: "👍 Am înțeles", icon: Check, driving: true },
  { label: "Mâncare", body: "🍔 Mi-e foame", icon: Utensils, driving: false },
  { label: "Întârzii", body: "⏳ Întârzii puțin", icon: Hourglass, driving: false },
  { label: "Plec acum", body: "👋 Plec acum", icon: Hand, driving: false },
];

export function QuickChatDialog({ open, onOpenChange, messages, driving = false, selfUserId, sending, disabled, onSend, voiceControls }: {
  open: boolean; onOpenChange: (v: boolean) => void; messages: RoomMessage[]; driving?: boolean;
  selfUserId: string | null; sending: boolean; disabled: boolean; onSend: (body: string) => Promise<boolean>;
  voiceControls?: ReactNode;
}) {
  const [text, setText] = useState("");
  const [pendingBody, setPendingBody] = useState<string | null>(null);
  const [view, setView] = useState<"quick" | "history">("quick");
  const send = async (body: string) => {
    if (sending || disabled) return;
    setPendingBody(body);
    const sent = await onSend(body);
    setPendingBody(null);
    if (sent) { setText(""); onOpenChange(false); }
  };
  const latestReceived = messages.find(m => m.user_id !== selfUserId);
  const showQuick = driving || view === "quick";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-3 p-4 sm:p-6" onOpenAutoFocus={e => e.preventDefault()}>
        <DialogHeader className="text-left">
          <DialogTitle className="flex items-center gap-2"><MessageCircle className="h-5 w-5 text-primary" />Mesaje pentru grup</DialogTitle>
          <DialogDescription>{sending ? "Se trimite…" : disabled ? "Fără conexiune la cameră" : driving ? "Cursă în desfășurare" : "Conversația camerei"}</DialogDescription>
        </DialogHeader>
        {!driving && <div className="grid grid-cols-2 gap-1 border-b border-border pb-2">
          <Button variant={view === "quick" ? "secondary" : "ghost"} onClick={() => setView("quick")} aria-pressed={view === "quick"}>Mesaje rapide</Button>
          <Button variant={view === "history" ? "secondary" : "ghost"} onClick={() => setView("history")} aria-pressed={view === "history"}>Conversație</Button>
        </div>}
        {driving && latestReceived && <div className="border-l-2 border-primary bg-muted/50 px-3 py-2">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground"><span className="truncate font-medium">{latestReceived.nickname}</span><time className="shrink-0" dateTime={latestReceived.created_at}>{timeLabel(latestReceived.created_at)}</time></div>
          {latestReceived.message_type === "voice" ? <VoiceMessagePlayer message={latestReceived} /> : <p className="mt-1 line-clamp-2 break-words text-sm font-medium">{latestReceived.body}</p>}
        </div>}
        {showQuick ? <div className="grid grid-cols-2 gap-2">
          {presets.filter(p => !driving || p.driving).map(p => {
            const Icon = sending && pendingBody === p.body ? Loader2 : p.icon;
            return <Button key={p.body} variant="secondary" disabled={sending || disabled}
              aria-label={p.body.replace(/^\S+\s/, "")} aria-busy={sending && pendingBody === p.body}
              className="h-20 flex-col gap-2 whitespace-normal px-2 text-sm font-semibold" onClick={() => send(p.body)}>
              <Icon className={`!h-6 !w-6 text-primary ${sending && pendingBody === p.body ? "animate-spin motion-reduce:animate-none" : ""}`} />{p.label}
            </Button>;
          })}
        </div> : <div className="max-h-72 space-y-4 overflow-y-auto overscroll-contain py-1" aria-label="Conversația camerei">
          {messages.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">Niciun mesaj încă.</p> : messages.map(m => {
            const mine = m.user_id === selfUserId;
            return <div key={m.id} className={mine ? "ml-8 text-right" : "mr-8"}>
              <div className="mb-1 flex items-center justify-between gap-2 text-xs text-muted-foreground"><span className="truncate">{mine ? "Tu" : m.nickname}</span><time className="shrink-0" dateTime={m.created_at}>{timeLabel(m.created_at)}</time></div>
              {m.message_type === "voice" ? <VoiceMessagePlayer message={m} blob={m.localBlob} /> : <p className={`rounded-lg px-3 py-2 text-left text-sm [overflow-wrap:anywhere] ${mine ? "bg-primary/15" : "bg-secondary"}`}>{m.body}</p>}
              {mine && <span className="mt-1 inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                {m.deliveryStatus === "queued" ? <><Hourglass className="h-3 w-3" />În așteptare · se trimite la reconectare</> : <><Check className="h-3 w-3" />Trimis</>}
              </span>}
            </div>;
          })}
        </div>}
        {!driving && voiceControls}
        {!driving && <form className="flex gap-2 border-t border-border pt-3" onSubmit={e => { e.preventDefault(); send(text); }}>
          <Input aria-label="Mesaj pentru grup" placeholder="Mesaj pentru grup…" value={text} disabled={sending || disabled} maxLength={120} onChange={e => setText(e.target.value)} />
          <Button type="submit" size="icon" aria-label="Trimite mesaj" title="Trimite mesaj" disabled={!text.trim() || sending || disabled} className="shrink-0">
            {sending ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <Send />}
          </Button>
        </form>}
      </DialogContent>
    </Dialog>
  );
}

function timeLabel(value: string) {
  return new Date(value).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" });
}
