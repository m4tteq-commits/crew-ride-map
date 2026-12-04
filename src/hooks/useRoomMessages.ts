import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { getSettings } from "@/lib/settings";
import { supabase } from "@/integrations/supabase/client";
import { mergeMessages, type RoomMessage } from "@/lib/room-chat";
export type { RoomMessage } from "@/lib/room-chat";

export function useRoomMessages(roomId: string | null, selfUserId: string | null) {
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);
  useEffect(() => {
    setMessages([]);
    if (!roomId) return;
    let cancelled = false;
    supabase.from("room_messages").select("*").eq("room_id", roomId)
      .order("created_at", { ascending: false }).limit(20)
      .then(({ data }) => { if (!cancelled && data) setMessages(prev => mergeMessages(prev, data as RoomMessage[])); });
    const ch = supabase.channel(`room-msgs-${roomId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "room_messages", filter: `room_id=eq.${roomId}` },
        (p) => {
          const m = p.new as RoomMessage;
          if (cancelled) return;
          setMessages((prev) => mergeMessages(prev, [m]));
          if (m.user_id !== selfUserId) {
            if (getSettings().notifyMessages) {
              toast(m.body, { id: `room-message-${roomId}`, description: `${m.nickname} · mesaj pentru grup`, duration: 6000 });
              navigator.vibrate?.(100);
            }
          }
        })
      .subscribe();
    return () => { cancelled = true; supabase.removeChannel(ch); };
  }, [roomId, selfUserId]);
  const sendMessage = async (body: string, nickname: string): Promise<boolean> => {
    const text = body.trim().slice(0, 120);
    if (!roomId || !text || sendingRef.current) return false;
    if (!navigator.onLine) { toast.error("Fără conexiune. Mesajul nu a fost trimis."); return false; }
    sendingRef.current = true;
    setSending(true);
    try {
      const { data, error } = await supabase.from("room_messages").insert({ room_id: roomId, nickname, body: text }).select("*").single();
      if (error || !data) throw error ?? new Error("Missing message");
      setMessages(prev => mergeMessages(prev, [data as RoomMessage]));
      toast.success("Mesaj trimis grupului", { description: text, duration: 2500 });
      return true;
    } catch {
      toast.error("Mesajul nu a fost trimis. Încearcă din nou.");
      return false;
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };
  return { messages, sendMessage, sending };
}
