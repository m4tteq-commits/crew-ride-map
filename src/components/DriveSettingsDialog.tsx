import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  hideSpeed: boolean;
  onHideSpeedChange: (v: boolean) => void;
  speedLimit: number | null;
  onSpeedLimitChange: (v: number | null) => void;
}

export function DriveSettingsDialog({ open, onOpenChange, hideSpeed, onHideSpeedChange, speedLimit, onSpeedLimitChange }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Setări cursă</DialogTitle>
          <DialogDescription>Confidențialitate și alerte de viteză.</DialogDescription>
        </DialogHeader>
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <Label htmlFor="hide-speed">Ascunde viteza mea</Label>
              <p className="text-xs text-muted-foreground">Prietenii îți văd poziția, dar nu și viteza.</p>
            </div>
            <Switch id="hide-speed" checked={hideSpeed} onCheckedChange={onHideSpeedChange} />
          </div>
          <div className="flex items-center justify-between gap-4">
            <div>
              <Label htmlFor="speed-alert">Alertă de viteză</Label>
              <p className="text-xs text-muted-foreground">Te avertizăm când depășești limita.</p>
            </div>
            <Switch
              id="speed-alert"
              checked={speedLimit != null}
              onCheckedChange={(v) => onSpeedLimitChange(v ? 130 : null)}
            />
          </div>
          {speedLimit != null && (
            <div className="flex items-center gap-2">
              <Input
                type="number"
                min={20}
                max={250}
                value={speedLimit}
                onChange={(e) => onSpeedLimitChange(Math.max(20, Number(e.target.value) || 20))}
                aria-label="Limită viteză"
                className="w-24"
              />
              <span className="text-sm text-muted-foreground">km/h</span>
            </div>
          )}
          <p className="text-xs text-muted-foreground">Cursa se oprește automat după 10 minute fără mișcare.</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
