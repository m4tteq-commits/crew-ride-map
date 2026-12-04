import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { getSettings } from "@/lib/settings";
import { supabase } from "@/integrations/supabase/client";
import { mergeMessages, shouldNotifyMessage, validVoice, type RoomMessage } from "@/lib/room-chat";
export type { RoomMessage } from "@/lib/room-chat";

export function useRoomMessages(roomId: string | null, selfUserId: string | null, driving = false) {
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);
  const [notification, setNotification] = useState<RoomMessage | null>(null);
  const drivingRef = useRef(driving);
  drivingRef.current = driving;
  useEffect(() => {
    if (!notification) return;
    const timer = window.setTimeout(() => setNotification(null), 6000);
    return () => window.clearTimeout(timer);
  }, [notification]);
  useEffect(() => {
    setMessages([]);
    setNotification(null);
    if (!roomId) return;
    let cancelled = false;
    const load = () => supabase.from("room_messages").select("*").eq("room_id", roomId)
      .order("created_at", { ascending: false }).limit(20)
      .then(({ data }) => { if (!cancelled && data) setMessages(prev => mergeMessages(prev, data as RoomMessage[])); });
    load();
    const resync = () => { if (document.visibilityState === "visible" && navigator.onLine) load(); };
    window.addEventListener("online", resync);
    document.addEventListener("visibilitychange", resync);
    const ch = supabase.channel(`room-msgs-${roomId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "room_messages", filter: `room_id=eq.${roomId}` },
        (p) => {
          const m = p.new as RoomMessage;
          if (cancelled) return;
          setMessages((prev) => mergeMessages(prev, [m]));
          const cfg = getSettings();
          if (shouldNotifyMessage(m, selfUserId, drivingRef.current, cfg)) {
            if (drivingRef.current) setNotification(m);
            else toast(m.message_type === "voice" ? "Mesaj vocal nou" : m.body, { id: `room-message-${roomId}`, description: `${m.nickname} · mesaj pentru grup`, duration: 6000 });
            if (cfg.alertVibrate) navigator.vibrate?.(80);
          }
        })
      .subscribe((status) => { if (status === "SUBSCRIBED") load(); });
    return () => {
      cancelled = true;
      window.removeEventListener("online", resync);
      document.removeEventListener("visibilitychange", resync);
      supabase.removeChannel(ch);
    };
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
  const sendVoice = async (blob: Blob, duration: number, nickname: string): Promise<boolean> => {
    if (!roomId || !selfUserId || sendingRef.current || !validVoice(blob, duration)) return false;
    if (!navigator.onLine) { toast.error("Fără conexiune. Înregistrarea nu a fost trimisă."); return false; }
    const mime = blob.type.split(";")[0];
    const ext = mime === "audio/mp4" ? "m4a" : mime === "audio/ogg" ? "ogg" : "webm";
    const path = `${roomId}/${selfUserId}/${crypto.randomUUID()}.${ext}`;
    sendingRef.current = true;
    setSending(true);
    let uploaded = false;
    try {
      const { error: uploadError } = await supabase.storage.from("voice-messages").upload(path, blob, { contentType: mime, upsert: false });
      if (uploadError) throw uploadError;
      uploaded = true;
      const { data, error } = await supabase.from("room_messages").insert({ room_id: roomId, nickname, body: "🎙 Mesaj vocal", message_type: "voice", audio_path: path, audio_duration_s: Math.ceil(duration) }).select("*").single();
      if (error || !data) throw error ?? new Error("Missing message");
      setMessages(prev => mergeMessages(prev, [data as RoomMessage]));
      toast.success("Mesaj vocal trimis grupului", { duration: 2500 });
      return true;
    } catch {
      if (uploaded) await supabase.storage.from("voice-messages").remove([path]);
      toast.error("Înregistrarea nu a fost trimisă. Poți încerca din nou.");
      return false;
    } finally { sendingRef.current = false; setSending(false); }
  };
  return { messages, sendMessage, sendVoice, sending, notification, dismissNotification: () => setNotification(null) };
}
