export interface RoomMessage {
  id: string; room_id: string; user_id: string; nickname: string; body: string; created_at: string;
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
    if (age >= 0 && age < 12_000 && !(m.user_id in bubbles)) bubbles[m.user_id] = m.body;
  }
  return bubbles;
}