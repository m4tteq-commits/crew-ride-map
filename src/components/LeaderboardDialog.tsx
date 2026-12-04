import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { formatDistance } from "@/lib/geo";
import { SharedRidesPanel } from "@/components/SharedRidesPanel";

type Row = { nickname: string; distance_m: number; max_speed_kmh: number; trips: number };

export function LeaderboardDialog({ open, onOpenChange, roomId }: { open: boolean; onOpenChange: (v: boolean) => void; roomId: string | null }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [by, setBy] = useState<"distance" | "speed">("distance");
  const [tab, setTab] = useState<"board" | "shared">("board");
  useEffect(() => {
    if (!open || !roomId) return;
    setRows(null);
    supabase.rpc("weekly_leaderboard", { _room_id: roomId }).then(({ data }) => setRows((data ?? []) as Row[]));
  }, [open, roomId]);
  const sorted = [...(rows ?? [])].sort((a, b) => by === "distance" ? b.distance_m - a.distance_m : b.max_speed_kmh - a.max_speed_kmh);
  const medal = ["🥇", "🥈", "🥉"];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tab === "board" ? "Clasament săptămânal" : "Curse comune"}</DialogTitle>
          <DialogDescription>{tab === "board" ? "Ultimele 7 zile, membrii acestei camere" : "Evoluția pe ultimele 8 săptămâni"}</DialogDescription>
        </DialogHeader>
        <div className="flex gap-1 rounded-lg bg-secondary/50 p-1">
          {(["board", "shared"] as const).map((k) => (
            <button key={k} onClick={() => setTab(k)}
              className={`flex-1 rounded-md px-3 py-1.5 text-sm ${tab === k ? "bg-background font-medium" : "text-muted-foreground"}`}>
              {k === "board" ? "Clasament" : "Curse comune"}
            </button>
          ))}
        </div>
        {tab === "shared" ? <SharedRidesPanel roomId={roomId} /> : <>
        <div className="flex gap-2">
          {(["distance", "speed"] as const).map((k) => (
            <button key={k} onClick={() => setBy(k)}
              className={`flex-1 rounded-full border px-3 py-1 text-sm ${by === k ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground"}`}>
              {k === "distance" ? "Distanță" : "Viteză maximă"}
            </button>
          ))}
        </div>
        {!rows ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : sorted.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">Nicio cursă săptămâna aceasta</p>
        ) : (
          <ol className="space-y-2">
            {sorted.map((r, i) => (
              <li key={r.nickname + i} className="flex items-center justify-between rounded-lg border border-border p-3">
                <span className="font-medium">{medal[i] ?? `${i + 1}.`} {r.nickname}</span>
                <span className="text-sm text-muted-foreground">
                  {by === "distance" ? `${formatDistance(r.distance_m)} · ${r.trips} curse` : `${Math.round(r.max_speed_kmh)} km/h`}
                </span>
              </li>
            ))}
          </ol>
        )}
        </>}
      </DialogContent>
    </Dialog>
  );
}
