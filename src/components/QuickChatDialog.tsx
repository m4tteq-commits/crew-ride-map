import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { RoomMessage } from "@/hooks/useRoomMessages";

export const PRESETS = ["⛽ Opresc la benzinărie", "☕ Facem o pauză?", "🍔 Mi-e foame", "🚦 Sunt blocat în trafic", "⏳ Întârzii puțin", "✅ Am ajuns", "👋 Plec acum", "🐢 Mergeți mai încet"];

export function QuickChatDialog({ open, onOpenChange, roomId, nickname, messages, driving = false }: {
  open: boolean; onOpenChange: (v: boolean) => void; roomId: string | null; nickname: string; messages: RoomMessage[]; driving?: boolean;
}) {
  const [text, setText] = useState("");
  const send = async (body: string) => {
    const b = body.trim().slice(0, 120);
    if (!roomId || !b) return;
    const { error } = await supabase.from("room_messages").insert({ room_id: roomId, nickname, body: b });
    if (error) { toast.error("Mesajul nu a fost trimis"); return; }
    setText("");
    onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Mesaj rapid</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-2">
          {PRESETS.map((p) => (
            <Button key={p} variant="secondary" className="min-h-14 h-auto whitespace-normal px-3 py-3 text-sm" onClick={() => send(p)}>{p}</Button>
          ))}
        </div>
        {!driving && <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send(text); }}>
          <Input placeholder="Scrie un mesaj scurt" value={text} maxLength={120} onChange={(e) => setText(e.target.value)} />
          <Button type="submit" disabled={!text.trim()}>Trimite</Button>
        </form>}
        {!driving && messages.length > 0 && (
          <div className="space-y-1 border-t border-border pt-3">
            {messages.slice(0, 10).map((m) => (
              <p key={m.id} className="text-sm"><span className="font-medium">{m.nickname}:</span> <span className="text-muted-foreground">{m.body}</span></p>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
