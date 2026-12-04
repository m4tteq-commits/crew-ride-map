import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { getSettings } from "@/lib/settings";
import { supabase } from "@/integrations/supabase/client";
import { mergeMessages, shouldNotifyMessage, validVoice, type RoomMessage } from "@/lib/room-chat";
import { deleteQueuedMessage, isTransientSendError, listQueuedMessages, storeQueuedMessage, type QueuedMessage } from "@/lib/message-outbox";
export type { RoomMessage } from "@/lib/room-chat";

function asRoomMessage(item: QueuedMessage): RoomMessage {
  return {
    id: item.id,
    room_id: item.roomId,
    user_id: item.userId,
    nickname: item.nickname,
    body: item.body,
    created_at: item.createdAt,
    message_type: item.messageType,
    audio_path: null,
    audio_duration_s: item.audioDurationS ?? null,
    deliveryStatus: "queued",
    localBlob: item.audioBlob,
  };
}

async function deliver(item: QueuedMessage): Promise<RoomMessage> {
  let audioPath: string | null = null;
  if (item.messageType === "voice") {
    if (!item.audioBlob) throw new Error("Queued voice message has no audio data");
    const mime = item.audioBlob.type.split(";")[0];
    const ext = mime === "audio/mp4" ? "m4a" : mime === "audio/ogg" ? "ogg" : "webm";
    audioPath = `${item.roomId}/${item.userId}/${item.id}.${ext}`;
    const { error: uploadError } = await supabase.storage.from("voice-messages").upload(audioPath, item.audioBlob, { contentType: mime, upsert: true });
    if (uploadError) throw uploadError;
  }

  try {
    const { data, error } = await supabase.from("room_messages").insert({
      id: item.id,
      room_id: item.roomId,
      nickname: item.nickname,
      body: item.body,
      message_type: item.messageType,
      audio_path: audioPath,
      audio_duration_s: item.audioDurationS ?? null,
    }).select("*").single();
    if (!error && data) return data as RoomMessage;

    const { data: existing } = await supabase.from("room_messages").select("*").eq("id", item.id).maybeSingle();
    if (existing) return existing as RoomMessage;
    throw error ?? new Error("Missing message");
  } catch (error) {
    if (audioPath && !isTransientSendError(error)) {
      await supabase.storage.from("voice-messages").remove([audioPath]);
    }
    throw error;
  }
}

export function useRoomMessages(roomId: string | null, selfUserId: string | null, driving = false) {
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);
  const queueRef = useRef<QueuedMessage[]>([]);
  const queueFlushRef = useRef(false);
  const [notification, setNotification] = useState<RoomMessage | null>(null);
  const drivingRef = useRef(driving);
  drivingRef.current = driving;
  useEffect(() => {
    if (!notification) return;
    const timer = window.setTimeout(() => setNotification(null), 6000);
    return () => window.clearTimeout(timer);
  }, [notification]);

  const rememberQueued = async (item: QueuedMessage) => {
    await storeQueuedMessage(item);
    queueRef.current = [...queueRef.current.filter(existing => existing.id !== item.id), item];
    setMessages(prev => mergeMessages(prev, [asRoomMessage(item)]));
    toast.info("Mesaj salvat local; se va trimite la reconectare.");
  };

  const flushOutbox = useCallback(async () => {
    if (!roomId || !selfUserId || !navigator.onLine || queueFlushRef.current) return;
    queueFlushRef.current = true;
    try {
      for (const item of [...queueRef.current]) {
        try {
          const sent = await deliver(item);
          await deleteQueuedMessage(item.id);
          queueRef.current = queueRef.current.filter(queued => queued.id !== item.id);
          setMessages(prev => mergeMessages(prev.filter(message => message.id !== item.id), [sent]));
          toast.success("Mesajul în așteptare a fost trimis");
        } catch (error) {
          if (!isTransientSendError(error)) toast.error("Un mesaj salvat offline nu a putut fi trimis. Va rămâne în așteptare.");
          break;
        }
      }
    } finally {
      queueFlushRef.current = false;
    }
  }, [roomId, selfUserId]);

  useEffect(() => {
    setMessages([]);
    setNotification(null);
    queueRef.current = [];
    if (!roomId) return;
    let cancelled = false;
    const load = () => supabase.from("room_messages").select("*").eq("room_id", roomId)
      .order("created_at", { ascending: false }).limit(20)
      .then(({ data }) => { if (!cancelled && data) setMessages(prev => mergeMessages(prev, data as RoomMessage[])); });
    load();
    if (selfUserId) {
      listQueuedMessages(roomId, selfUserId).then(items => {
        if (cancelled) return;
        const byId = new Map([...queueRef.current, ...items].map(item => [item.id, item]));
        queueRef.current = [...byId.values()];
        setMessages(prev => mergeMessages(prev, items.map(asRoomMessage)));
        void flushOutbox();
      }).catch(() => {
        if (!cancelled) toast.error("Mesajele offline nu au putut fi citite de pe acest dispozitiv.");
      });
    }
    const resync = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        load();
        void flushOutbox();
      }
    };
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
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          load();
          void flushOutbox();
        }
      });
    return () => {
      cancelled = true;
      window.removeEventListener("online", resync);
      document.removeEventListener("visibilitychange", resync);
      supabase.removeChannel(ch);
    };
  }, [roomId, selfUserId, flushOutbox]);
  const sendMessage = async (body: string, nickname: string): Promise<boolean> => {
    const text = body.trim().slice(0, 120);
    if (!roomId || !selfUserId || !text || sendingRef.current) return false;
    const item: QueuedMessage = {
      id: crypto.randomUUID(), roomId, userId: selfUserId, nickname, body: text,
      messageType: "text", createdAt: new Date().toISOString(),
    };
    sendingRef.current = true;
    setSending(true);
    try {
      if (!navigator.onLine) {
        await rememberQueued(item);
        return true;
      }
      const data = await deliver(item);
      setMessages(prev => mergeMessages(prev, [data]));
      toast.success("Mesaj trimis grupului", { description: text, duration: 2500 });
      return true;
    } catch (error) {
      if (!navigator.onLine || isTransientSendError(error)) {
        try {
          await rememberQueued(item);
          return true;
        } catch {
          toast.error("Mesajul nu a putut fi salvat offline. Încearcă din nou când ai conexiune.");
          return false;
        }
      }
      toast.error("Mesajul nu a fost trimis. Încearcă din nou.");
      return false;
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };
  const sendVoice = async (blob: Blob, duration: number, nickname: string): Promise<boolean> => {
    if (!roomId || !selfUserId || sendingRef.current || !validVoice(blob, duration)) return false;
    const item: QueuedMessage = {
      id: crypto.randomUUID(), roomId, userId: selfUserId, nickname, body: "🎙 Mesaj vocal",
      messageType: "voice", createdAt: new Date().toISOString(), audioBlob: blob, audioDurationS: Math.ceil(duration),
    };
    sendingRef.current = true;
    setSending(true);
    try {
      if (!navigator.onLine) {
        await rememberQueued(item);
        return true;
      }
      const data = await deliver(item);
      setMessages(prev => mergeMessages(prev, [data]));
      toast.success("Mesaj vocal trimis grupului", { duration: 2500 });
      return true;
    } catch (error) {
      if (!navigator.onLine || isTransientSendError(error)) {
        try {
          await rememberQueued(item);
          return true;
        } catch {
          toast.error("Înregistrarea nu a putut fi salvată offline. Încearcă din nou când ai conexiune.");
          return false;
        }
      }
      toast.error("Înregistrarea nu a fost trimisă. Poți încerca din nou.");
      return false;
    } finally { sendingRef.current = false; setSending(false); }
  };
  return { messages, sendMessage, sendVoice, sending, notification, dismissNotification: () => setNotification(null) };
}
