import type { AppSettings } from "./settings";

export interface RoomMessage {
  id: string; room_id: string; user_id: string; nickname: string; body: string; created_at: string;
  message_type?: "text" | "voice" | string; audio_path?: string | null; audio_duration_s?: number | null;
  deliveryStatus?: "queued";
  localBlob?: Blob;
}

export function shouldNotifyMessage(message: RoomMessage, selfUserId: string | null, driving: boolean, settings: AppSettings) {
  if (message.user_id === selfUserId || !settings.notifyMessages) return false;
  return !driving || (message.message_type === "voice" ? settings.drivingNotifyVoice : settings.drivingNotifyText);
}

export const MAX_VOICE_SECONDS = 60;
export const MAX_VOICE_BYTES = 5 * 1024 * 1024;
export function validVoice(blob: Blob, duration: number) {
  return blob.size > 0 && blob.size <= MAX_VOICE_BYTES && Number.isFinite(duration) && duration >= 1 && duration <= MAX_VOICE_SECONDS;
}

export function mergeMessages(current: RoomMessage[], incoming: RoomMessage[]): RoomMessage[] {
  const unique = new Map(current.map(m => [m.id, m]));
  incoming.forEach(m => unique.set(m.id, m));
  return [...unique.values()].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 20);
}

export function messageBubbles(messages: RoomMessage[], now: number): Record<string, string> {
  const bubbles: Record<string, string> = {};
  for (const m of messages) {
    const age = now - Date.parse(m.created_at);
    if (age >= 0 && age < 12_000 && !(m.user_id in bubbles)) bubbles[m.user_id] = m.message_type === "voice" ? `🎙 Mesaj vocal · ${m.audio_duration_s ?? 0} s` : m.body;
  }
  return bubbles;
}