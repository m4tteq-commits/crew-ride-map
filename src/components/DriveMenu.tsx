import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Bell, Box, Copy, Flag, Layers, Lock, LogOut, MoreHorizontal, Navigation, QrCode, Share2, Sparkles, Trash2, Trophy, Unlock, UserMinus, UserRound, Users } from "lucide-react";

interface Props {
  hasDestination: boolean;
  tilted: boolean;
  isOrganizer: boolean;
  routeLocked: boolean;
  removable: { id: string; nickname: string }[];
  onRoute: () => void;
  onExternal: (app: "google" | "waze") => void;
  onFitAll: () => void;
  onCycleStyle: () => void;
  onToggleTilt: () => void;
  onToggleLock: () => void;
  onRemoveMember: (id: string, nickname: string) => void;
  onDeleteRoom: () => void;
  onStops: () => void;
  onBoard: () => void;
  onSettings: () => void;
  onInvite: () => void;
  onCopy: () => void;
  onShare: () => void;
  onProfile: () => void;
  onLeave: () => void;
}

/** The "Mai mult" menu of the drive screen. */
export function DriveMenu(p: Props) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" aria-label="Mai mult" title="Mai mult"><MoreHorizontal /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuItem onClick={p.onRoute}><Flag /> Traseu</DropdownMenuItem>
        {p.hasDestination && <DropdownMenuItem onClick={() => p.onExternal("google")}><Navigation /> Deschide în Google Maps</DropdownMenuItem>}
        {p.hasDestination && <DropdownMenuItem onClick={() => p.onExternal("waze")}><Navigation /> Deschide în Waze</DropdownMenuItem>}
        <DropdownMenuItem onClick={p.onFitAll}><Users /> Vezi tot grupul</DropdownMenuItem>
        <DropdownMenuItem onClick={p.onCycleStyle}><Layers /> Schimbă stilul hărții</DropdownMenuItem>
        <DropdownMenuItem onClick={p.onToggleTilt}><Box /> Vedere 3D {p.tilted ? "· pornită" : "· oprită"}</DropdownMenuItem>
        {p.isOrganizer && <>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs text-muted-foreground">Organizator</DropdownMenuLabel>
          <DropdownMenuItem onClick={p.onToggleLock}>{p.routeLocked ? <Unlock /> : <Lock />} {p.routeLocked ? "Deblochează traseul" : "Blochează traseul"}</DropdownMenuItem>
          {p.removable.length > 0 && <DropdownMenuSub>
            <DropdownMenuSubTrigger><UserMinus /> Scoate un membru</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              {p.removable.map((m) => <DropdownMenuItem key={m.id} onClick={() => p.onRemoveMember(m.id, m.nickname)}>{m.nickname}</DropdownMenuItem>)}
            </DropdownMenuSubContent>
          </DropdownMenuSub>}
          <DropdownMenuItem onClick={p.onDeleteRoom} className="text-destructive focus:text-destructive"><Trash2 /> Șterge camera</DropdownMenuItem>
        </>}
        {!p.isOrganizer && p.routeLocked && <DropdownMenuLabel className="flex items-center gap-2 text-xs font-normal text-muted-foreground"><Lock className="h-3 w-3" /> Traseu blocat de organizator</DropdownMenuLabel>}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={p.onStops}><Sparkles /> Idei de opriri cu AI</DropdownMenuItem>
        <DropdownMenuItem onClick={p.onBoard}><Trophy /> Clasament și curse comune</DropdownMenuItem>
        <DropdownMenuItem onClick={p.onSettings}><Bell /> Setări</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={p.onInvite}><QrCode /> Invită cu cod QR</DropdownMenuItem>
        <DropdownMenuItem onClick={p.onCopy}><Copy /> Copiază codul camerei</DropdownMenuItem>
        <DropdownMenuItem onClick={p.onShare}><Share2 /> Trimite link</DropdownMenuItem>
        <DropdownMenuItem onClick={p.onProfile}><UserRound /> Profil și deconectare</DropdownMenuItem>
        <DropdownMenuItem onClick={p.onLeave} className="text-destructive focus:text-destructive"><LogOut /> Ieși din cameră</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
