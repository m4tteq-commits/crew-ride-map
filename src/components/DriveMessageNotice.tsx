import { Button } from "@/components/ui/button";
import { MessageCircle, Mic, WifiOff, X } from "lucide-react";
import type { RoomMessage } from "@/lib/room-chat";

/** One inline notice in the driving dock: the newest incoming message, or a note that a message waits for signal. */
export function DriveMessageNotice({ notification, queued, onDismiss }: { notification: RoomMessage | null; queued: boolean; onDismiss: () => void }) {
  if (notification) return (
    <div className="mb-3 flex items-center gap-3 border-l-2 border-primary bg-primary/10 px-3 py-2" role="status" aria-live="polite">
      {notification.message_type === "voice" ? <Mic className="h-4 w-4 shrink-0 text-primary" /> : <MessageCircle className="h-4 w-4 shrink-0 text-primary" />}
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold">{notification.nickname}</p>
        <p className="line-clamp-2 break-words text-xs text-muted-foreground">{notification.message_type === "voice" ? `Mesaj vocal nou · ${notification.audio_duration_s} s` : notification.body}</p>
      </div>
      <Button variant="ghost" size="icon" onClick={onDismiss} aria-label="Ascunde notificarea" title="Ascunde notificarea"><X /></Button>
    </div>
  );
  if (queued) return (
    <div className="mb-3 flex items-center gap-3 border-l-2 border-muted-foreground bg-muted/50 px-3 py-2" role="status" aria-live="polite">
      <WifiOff className="h-4 w-4 shrink-0 text-muted-foreground" />
      <p className="text-xs text-muted-foreground">Mesaj salvat local · se trimite la reconectare</p>
    </div>
  );
  return null;
}
