import { Button } from "@/components/ui/button";
import type { Member } from "@/hooks/useRoomMembers";
import { formatDistanceUnit, formatEta, positionFreshness, speedUnitLabel, convertSpeed } from "@/lib/geo";
import type { SpeedUnit } from "@/lib/geo";
import type { RouteInfo } from "@/components/LiveMap";

interface Props {
  members: Member[];
  routes: RouteInfo[];
  deviceId: string;
  now: number;
  units: SpeedUnit;
  progressFor: (memberId: string, distance: number | null) => number | null;
  onFocus: (member: Member) => void;
}

export function DriveMemberList({ members, routes, deviceId, now, units, progressFor, onFocus }: Props) {
  return <>{members.map((member) => {
    const route = routes.find((candidate) => candidate.memberId === member.id);
    const progress = progressFor(member.id, route?.distanceM ?? null);
    const freshness = positionFreshness(member.last_update, member.lat != null && member.lng != null, now);
    const live = member.is_driving && !freshness.stale;
    return <Button key={member.id} variant="ghost" onClick={() => onFocus(member)} className="relative flex h-auto min-h-16 w-full justify-between gap-3 overflow-hidden rounded-none border-b border-border px-1 py-3 text-left">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border text-xs font-semibold" style={{ color: member.color }}>{member.nickname.slice(0, 1).toUpperCase()}</span>
        <div className="min-w-0">
          <div className="flex items-center gap-2"><span className="truncate text-sm font-semibold">{member.nickname}{member.device_id === deviceId ? " (tu)" : ""}</span><span className={live ? "text-[10px] text-speed-low" : "text-[10px] text-muted-foreground"}>{live ? "live" : member.is_driving ? "GPS în așteptare" : "oprit"}</span></div>
          <p className="mt-1 truncate text-[11px] text-muted-foreground">{route ? `${formatDistanceUnit(route.distanceM, units)} · ETA ${formatEta(route.durationS)}` : ""}</p>
          <p className={freshness.stale ? "mt-1 text-[10px] text-speed-mid" : "mt-1 text-[10px] text-speed-low"}>{freshness.label}</p>
        </div>
      </div>
      <div className="shrink-0 text-right"><span className="text-lg font-semibold tabular-nums">{member.hide_speed || freshness.stale ? "—" : Math.round(convertSpeed(member.speed_kmh ?? 0, units))}</span><span className="ml-1 text-[10px] text-muted-foreground">{member.hide_speed ? "" : speedUnitLabel(units)}</span></div>
      {progress != null && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-border"><span className="block h-full bg-primary" style={{ width: `${Math.round(progress * 100)}%` }} /></span>}
    </Button>;
  })}</>;
}
