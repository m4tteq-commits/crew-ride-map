import { useEffect, useState } from "react";
import { Loader2, TrendingDown, TrendingUp, Minus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

type Week = { week_start: string; shared_rides: number; max_live_members: number; avg_live_members: number };

const fmtWeek = (d: string) => new Date(d + "T00:00:00").toLocaleDateString("ro-RO", { day: "numeric", month: "short" });

export function SharedRidesPanel({ roomId }: { roomId: string | null }) {
  const [weeks, setWeeks] = useState<Week[] | null>(null);
  useEffect(() => {
    if (!roomId) return;
    setWeeks(null);
    supabase.rpc("weekly_shared_rides", { _room_id: roomId, _weeks: 8 }).then(({ data }) => setWeeks((data ?? []) as Week[]));
  }, [roomId]);

  if (!weeks) return <Loader2 className="mx-auto h-5 w-5 animate-spin" />;
  const current = weeks[weeks.length - 1];
  const prev = weeks[weeks.length - 2];
  const past = weeks.slice(0, -1);
  const pastAvg = past.length ? past.reduce((s, w) => s + w.shared_rides, 0) / past.length : 0;
  const max = Math.max(1, ...weeks.map((w) => w.shared_rides));
  const diff = current && prev ? current.shared_rides - prev.shared_rides : 0;
  const Trend = diff > 0 ? TrendingUp : diff < 0 ? TrendingDown : Minus;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg border border-border p-2">
          <div className="text-2xl font-bold">{current?.shared_rides ?? 0}</div>
          <div className="text-xs text-muted-foreground">curse comune săpt. aceasta</div>
        </div>
        <div className="rounded-lg border border-border p-2">
          <div className={`flex items-center justify-center gap-1 text-2xl font-bold ${diff > 0 ? "text-speed-low" : diff < 0 ? "text-speed-high" : ""}`}>
            <Trend className="h-5 w-5" />{diff > 0 ? `+${diff}` : diff}
          </div>
          <div className="text-xs text-muted-foreground">față de săpt. trecută</div>
        </div>
        <div className="rounded-lg border border-border p-2">
          <div className="text-2xl font-bold">{current?.max_live_members ?? 0}</div>
          <div className="text-xs text-muted-foreground">max. membri live</div>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Media săptămânilor precedente: {pastAvg.toFixed(1)} curse comune
        {current && current.avg_live_members > 0 && ` · în medie ${current.avg_live_members.toFixed(1)} membri live săpt. aceasta`}
      </p>
      <div className="flex h-36 items-end gap-1.5">
        {weeks.map((w, i) => (
          <div key={w.week_start} className="flex flex-1 flex-col items-center gap-1">
            <span className="text-[10px] text-muted-foreground">{w.shared_rides || ""}</span>
            <div
              className={`w-full rounded-t ${i === weeks.length - 1 ? "bg-primary" : "bg-primary/40"}`}
              style={{ height: `${(w.shared_rides / max) * 100}%`, minHeight: 2 }}
              title={`${w.shared_rides} curse comune · max ${w.max_live_members} membri live`}
            />
            <span className="text-[9px] text-muted-foreground">{fmtWeek(w.week_start)}</span>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-muted-foreground">O cursă comună = o cursă pornită când alt membru al camerei conducea deja.</p>
    </div>
  );
}
