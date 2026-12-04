import { Button } from "@/components/ui/button";
import { ChevronDown, ChevronUp, Copy, Crosshair, Flag, MessageCircle, Play, Share2, Square, Users } from "lucide-react";
import type { ReactNode } from "react";
import { convertSpeed, formatDistanceUnit, formatEta, speedUnitLabel, type SpeedUnit } from "@/lib/geo";
import type { RouteInfo } from "./LiveMap";
import { formatManeuverDistance } from "@/lib/navigation";

interface Props {
  driving: boolean; speed: number; hideSpeed: boolean; units: SpeedUnit;
  destination: string | null; nextStop?: string; route?: RouteInfo;
  code?: string; count: number; liveCount: number; expanded: boolean;
  onExpand: () => void; onStart: () => void; onStop: () => void;
  onCenter: () => void; onChat: () => void; onRoute: () => void;
  onCopy: () => void; onShare: () => void; children: ReactNode;
  startDisabled?: boolean;
  voiceControls?: ReactNode;
  messageNotice?: ReactNode;
  maneuver?: { instruction: string; distanceM: number } | null;
  speedLimitKmh?: number | null;
}

export function DriveDock(p: Props) {
  return <section className="drive-dock" aria-label={p.driving ? "Cursă în desfășurare" : "Pregătirea cursei"}>
    <div className="mx-auto max-w-3xl px-4 pb-3 pt-3 sm:px-6">
      {p.driving && p.maneuver && <div className="mb-3 flex items-center gap-3 rounded-lg bg-primary px-3 py-2 text-primary-foreground" role="status" aria-live="polite" aria-label="Următoarea manevră">
        <span className="shrink-0 text-2xl font-bold tabular-nums">{formatManeuverDistance(p.maneuver.distanceM, p.units)}</span>
        <span className="min-w-0 text-sm font-semibold leading-tight line-clamp-2">{p.maneuver.instruction}</span>
      </div>}
      {p.driving ? <div className="mb-3 grid grid-cols-[104px_minmax(0,1fr)] items-center gap-4">
        <div className="relative border-r border-border pr-3">
          <div className="text-[52px] font-bold leading-none tabular-nums" aria-label="Viteza ta">{p.hideSpeed ? "—" : Math.round(convertSpeed(p.speed, p.units))}</div>
          <div className="mt-1 text-xs font-medium text-muted-foreground">{speedUnitLabel(p.units)}</div>
          {p.speedLimitKmh != null && <div className={`absolute -top-1 right-1 flex h-9 w-9 items-center justify-center rounded-full border-[3px] border-destructive bg-background text-xs font-bold tabular-nums ${!p.hideSpeed && p.speed > p.speedLimitKmh + 3 ? "animate-pulse text-destructive" : ""}`} aria-label={`Limita de viteză ${Math.round(convertSpeed(p.speedLimitKmh, p.units))}`}>{Math.round(convertSpeed(p.speedLimitKmh, p.units))}</div>}
        </div>
        <div className="min-w-0">
          <p className="mb-1 text-[10px] font-semibold uppercase text-primary">{p.nextStop ? "Următoarea oprire" : "Destinație"}</p>
          <p className="truncate text-sm font-semibold">{p.nextStop ?? p.destination ?? "Fără destinație"}</p>
          {p.nextStop && <p className="mt-1 truncate text-xs text-muted-foreground">Spre {p.destination}</p>}
          {p.route && <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-xl font-semibold tabular-nums">{formatEta(p.route.durationS)}</span>
            <span className="text-xs text-muted-foreground">{formatDistanceUnit(p.route.distanceM, p.units)} · total rămas</span>
          </div>}
        </div>
      </div> : <Button variant="ghost" onClick={p.onRoute} className="mb-3 h-auto w-full justify-start whitespace-normal px-0 py-1 text-left">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary"><Flag /></span>
        <span className="min-w-0"><span className="block text-[10px] font-semibold uppercase text-muted-foreground">Traseul grupului</span><span className="block truncate text-base font-semibold">{p.destination ?? "Alege destinația"}</span>
          {p.route && <span className="block text-xs text-muted-foreground">{formatEta(p.route.durationS)} · {formatDistanceUnit(p.route.distanceM, p.units)}</span>}
        </span>
      </Button>}

      <div className="mb-3 flex min-w-0 items-center justify-between gap-2 border-t border-border pt-2">
        <Button variant="ghost" onClick={p.onExpand} aria-expanded={p.expanded} aria-label={p.expanded ? "Restrânge lista" : "Extinde lista"} className="h-9 min-w-0 gap-2 px-0 text-xs">
          <Users className="text-muted-foreground" /><span>{p.count} membri</span><span className="flex items-center gap-1 text-speed-low"><span className="h-1.5 w-1.5 rounded-full bg-speed-low" />{p.liveCount} live</span>{p.expanded ? <ChevronDown /> : <ChevronUp />}
        </Button>
        {!p.driving && <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={p.onCopy} aria-label="Copiază codul camerei" className="h-9 px-1 font-mono text-[10px] text-muted-foreground">{p.code}<Copy className="!h-3 !w-3" /></Button>
          <Button variant="ghost" size="icon" onClick={p.onShare} aria-label="Trimite link" title="Trimite link"><Share2 /></Button>
        </div>}
      </div>

      {p.expanded && <div className="drive-members mb-3 max-h-40 overflow-y-auto overscroll-contain">{p.children}</div>}

      {p.driving && p.messageNotice}
      {p.driving && p.voiceControls}

      {p.driving ? <div className="grid grid-cols-[56px_minmax(0,1fr)_minmax(0,1fr)] gap-2">
        <Button variant="secondary" onClick={p.onCenter} className="h-14 px-0" aria-label="Centrează pe mine" title="Centrează pe mine"><Crosshair className="!h-6 !w-6" /></Button>
        <Button variant="secondary" onClick={p.onChat} className="h-14 px-2"><MessageCircle />Mesaj</Button>
        <Button variant="destructive" onClick={p.onStop} className="h-14 px-2" aria-label="Oprește cursa"><Square />Oprește</Button>
      </div> : <Button onClick={p.onStart} disabled={p.startDisabled} className="h-12 w-full text-base font-semibold"><Play />Pornește cursa</Button>}
    </div>
  </section>;
}