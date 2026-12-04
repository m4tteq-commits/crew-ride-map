import { useEffect, useState } from "react";
import { toast } from "sonner";
import { getSettings } from "@/lib/settings";
import { supabase } from "@/integrations/supabase/client";

export interface RoomMessage { id: string; room_id: string; user_id: string; nickname: string; body: string; created_at: string }

export function useRoomMessages(roomId: string | null, selfUserId: string | null) {
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  useEffect(() => {
    if (!roomId) return;
    let cancelled = false;
    supabase.from("room_messages").select("*").eq("room_id", roomId)
      .order("created_at", { ascending: false }).limit(20)
      .then(({ data }) => { if (!cancelled && data) setMessages(data as RoomMessage[]); });
    const ch = supabase.channel(`room-msgs-${roomId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "room_messages", filter: `room_id=eq.${roomId}` },
        (p) => {
          const m = p.new as RoomMessage;
          setMessages((prev) => [m, ...prev.filter((x) => x.id !== m.id)].slice(0, 20));
          if (m.user_id !== selfUserId) {
            if (getSettings().notifyMessages) toast(`💬 ${m.nickname}: ${m.body}`);
            if (getSettings().notifyMessages) navigator.vibrate?.(100);
          }
        })
      .subscribe();
    return () => { cancelled = true; supabase.removeChannel(ch); };
  }, [roomId, selfUserId]);
  return messages;
}
