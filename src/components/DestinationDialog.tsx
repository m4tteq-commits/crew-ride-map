import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { MapPin, Loader2, X, Plus, Sparkles, ArrowUp, ArrowDown, Lightbulb } from "lucide-react";
import type { Waypoint } from "@/hooks/useRoom";
import { toast } from "sonner";

interface GeocodeResult {
  id: string;
  place_name: string;
  center: [number, number]; // [lng, lat]
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  token: string;
  proximity?: { lng: number; lat: number } | null;
  currentLabel?: string | null;
  onPick: (lat: number, lng: number, label: string) => void;
  onClear: () => void;
  waypoints?: Waypoint[];
  onAddWaypoint?: (lat: number, lng: number, label: string) => void;
  onRemoveWaypoint?: (index: number) => void;
  onOptimize?: () => void;
  onReorder?: (from: number, to: number) => void;
  onRecommend?: () => void;
}

export function DestinationDialog({ open, onOpenChange, token, proximity, currentLabel, onPick, onClear, waypoints = [], onAddWaypoint, onRemoveWaypoint, onOptimize, onReorder, onRecommend }: Props) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) { setQuery(""); setResults([]); }
  }, [open]);

  useEffect(() => {
    if (!query.trim() || query.length < 3) { setResults([]); return; }
    const handle = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          access_token: token,
          autocomplete: "true",
          limit: "6",
        });
        if (proximity) params.set("proximity", `${proximity.lng},${proximity.lat}`);
        const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json?${params}`;
        const res = await fetch(url);
        const data = await res.json();
        setResults((data.features ?? []).map((f: { id: string; place_name: string; center: [number, number] }) => ({
          id: f.id, place_name: f.place_name, center: f.center,
        })));
      } catch {
        toast.error("Eroare la căutare");
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(handle);
  }, [query, token, proximity]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Traseu</DialogTitle>
          <DialogDescription>
            Caută o adresă sau apasă lung pe hartă. După ce ai destinația, poți adăuga până la 5 opriri pe traseu.
          </DialogDescription>
        </DialogHeader>

        {currentLabel && (
          <div className="flex items-center justify-between gap-2 rounded-lg bg-secondary/50 px-3 py-2 text-sm">
            <div className="flex min-w-0 items-center gap-2">
              <MapPin className="h-4 w-4 shrink-0 text-primary" />
              <span className="truncate">{currentLabel}</span>
            </div>
            <Button size="sm" variant="ghost" onClick={() => { onClear(); onOpenChange(false); }}>
              <X className="h-4 w-4" /> Șterge
            </Button>
          </div>
        )}

        {waypoints.length > 0 && (
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">Opriri pe traseu</p>
            {waypoints.map((w, i) => (
              <div key={i} className="flex items-center justify-between gap-2 rounded-lg bg-secondary/30 px-3 py-1.5 text-sm">
                <span className="min-w-0 flex-1 truncate">{i + 1}. {w.label}</span>
                {onReorder && (
                  <>
                    <Button size="icon" variant="ghost" className="h-8 w-8" disabled={i === 0} onClick={() => onReorder(i, i - 1)} aria-label="Mută mai sus"><ArrowUp className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8" disabled={i === waypoints.length - 1} onClick={() => onReorder(i, i + 1)} aria-label="Mută mai jos"><ArrowDown className="h-4 w-4" /></Button>
                  </>
                )}
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => onRemoveWaypoint?.(i)} aria-label="Șterge oprirea"><X className="h-4 w-4" /></Button>
              </div>
            ))}
            {onOptimize && waypoints.length >= 2 && (
              <Button size="sm" variant="secondary" className="w-full" onClick={onOptimize}>
                <Sparkles className="h-4 w-4" /> Ordine optimă cu AI
              </Button>
            )}
          </div>
        )}

        {onRecommend && (
          <Button size="sm" variant="outline" className="w-full" onClick={onRecommend}>
            <Lightbulb className="h-4 w-4" /> Idei de opriri cu AI
          </Button>
        )}

        <div className="relative">
          <Input
            autoFocus
            placeholder="ex: Aeroport Otopeni, București"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {loading && (
            <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
          )}
        </div>

        <div className="max-h-72 space-y-1 overflow-y-auto">
          {results.map((r) => (
            <div key={r.id} className="flex items-start gap-1">
              <button
                onClick={() => {
                  onPick(r.center[1], r.center[0], r.place_name);
                  onOpenChange(false);
                }}
                className="flex flex-1 items-start gap-2 rounded-lg p-2 text-left text-sm hover:bg-secondary/60"
              >
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>{r.place_name}</span>
              </button>
              {onAddWaypoint && currentLabel && waypoints.length < 5 && (
                <Button size="sm" variant="outline" className="mt-1 shrink-0" onClick={() => { onAddWaypoint(r.center[1], r.center[0], r.place_name); setQuery(""); }}>
                  <Plus className="h-3 w-3" /> Oprire
                </Button>
              )}
            </div>
          ))}
          {!loading && query.length >= 3 && results.length === 0 && (
            <p className="py-4 text-center text-sm text-muted-foreground">Niciun rezultat</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
