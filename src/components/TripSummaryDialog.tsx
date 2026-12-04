import { Check, Gauge, MapPin, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { convertSpeed, formatDistanceUnit, formatDuration, speedUnitLabel, type SpeedUnit, tripSummary } from "@/lib/geo";

export type CompletedTrip = ReturnType<typeof tripSummary> & { saved: boolean; saveFailed: boolean };

export function TripSummaryDialog({ summary, units, onClose }: { summary: CompletedTrip | null; units: SpeedUnit; onClose: () => void }) {
  return <Dialog open={summary !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent className="max-w-sm">
      <DialogHeader>
        <DialogTitle>Cursă încheiată</DialogTitle>
        <DialogDescription>{summary?.saveFailed ? "Cursa s-a încheiat, dar istoricul nu a putut fi salvat complet." : summary?.saved ? "Cursa a fost salvată în istoricul tău." : "Istoricul este dezactivat. Rezumatul nu este salvat."}</DialogDescription>
      </DialogHeader>
      {summary && <dl className="divide-y divide-border">
        <div className="flex items-center justify-between gap-3 py-4"><dt className="flex items-center gap-2 text-sm text-muted-foreground"><MapPin className="h-4 w-4" />Distanță parcursă</dt><dd className="text-xl font-semibold tabular-nums">{formatDistanceUnit(summary.distanceM, units)}</dd></div>
        <div className="flex items-center justify-between gap-3 py-4"><dt className="flex items-center gap-2 text-sm text-muted-foreground"><Timer className="h-4 w-4" />Durată</dt><dd className="text-xl font-semibold tabular-nums">{formatDuration(summary.durationS)}</dd></div>
        <div className="flex items-center justify-between gap-3 py-4"><dt className="flex items-center gap-2 text-sm text-muted-foreground"><Gauge className="h-4 w-4" />Viteză maximă</dt><dd className="text-xl font-semibold tabular-nums">{Math.round(convertSpeed(summary.maxSpeedKmh, units))} <span className="text-xs text-muted-foreground">{speedUnitLabel(units)}</span></dd></div>
      </dl>}
      <Button onClick={onClose}><Check />Gata</Button>
    </DialogContent>
  </Dialog>;
}