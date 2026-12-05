import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getPref, setPref } from "@/lib/device";
import { cn } from "@/lib/utils";
import type { Waypoint } from "@/hooks/useRoom";

const PREFS = ["Alimentare devreme", "Masă la prânz", "Pauze dese", "Cât mai rapid", "Peisaje", "Avem copii", "Evită ocolișuri"];

type Result = { order: number[]; summary: string; explanations: { index: number; reason: string }[] };

export function OptimizeStopsDialog({ open, onOpenChange, destination, stops, origin, onApply }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  destination: Waypoint | null;
  stops: Waypoint[];
  origin: { lat: number; lng: number } | null;
  onApply: (ordered: Waypoint[]) => void;
}) {
  const [prefs, setPrefs] = useState<string[]>(() => getPref<string[]>("groupPrefs", []));
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  const toggle = (p: string) => {
    const next = prefs.includes(p) ? prefs.filter((x) => x !== p) : [...prefs, p];
    setPrefs(next); setPref("groupPrefs", next);
  };

  const run = async () => {
    if (!destination) return;
    setLoading(true); setError(null); setResult(null);
    const { data, error } = await supabase.functions.invoke("optimize-stops", {
      body: { origin, destination, stops, preferences: prefs, notes },
    });
    setLoading(false);
    if (error || data?.error) {
      let msg = data?.error;
      try {
        const context = (error as unknown as { context?: { json: () => Promise<{ error?: string }> } }).context;
        msg = msg ?? (await context?.json())?.error;
      } catch { /* ignore */ }
      setError(msg ?? "Nu s-a putut calcula ordinea");
      return;
    }
    setResult(data);
    window.__lovableEvents?.track?.("project.stop_order_requested", { stop_count: stops.length, preference_count: prefs.length });
  };

  const reasonFor = (i: number) => result?.explanations.find((e) => e.index === i)?.reason;

  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) { setResult(null); setError(null); } }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Ordine optimă a opririlor</DialogTitle>
          <DialogDescription>
            {destination ? `Spre ${destination.label} · ${stops.length} opriri` : "Setează mai întâi o destinație"}
          </DialogDescription>
        </DialogHeader>
        {stops.length < 2 ? (
          <p className="text-sm text-muted-foreground">Adaugă cel puțin 2 opriri pe traseu din ecranul de destinație.</p>
        ) : (
          <div className="space-y-3">
            <p className="text-xs font-medium text-muted-foreground">Preferințele grupului</p>
            <div className="flex flex-wrap gap-2">
              {PREFS.map((p) => (
                <button key={p} type="button" onClick={() => toggle(p)}
                  className={cn("rounded-full border px-3 py-1 text-xs", prefs.includes(p) ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground")}>
                  {p}
                </button>
              ))}
            </div>
            <Textarea placeholder="Alte preferințe (ex. vrem să mâncăm pe la 13:00)" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} rows={2} />
            <Button className="w-full" onClick={run} disabled={loading || !destination}>
              {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
              {loading ? "Se calculează…" : "Recomandă ordinea"}
            </Button>
            {error && <p className="text-sm text-destructive">{error}</p>}
            {result && (
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">{result.summary}</p>
                <ol className="space-y-2">
                  {result.order.map((idx, pos) => (
                    <li key={idx} className="rounded-lg border border-border p-3">
                      <div className="font-medium">{pos + 1}. {stops[idx].label}</div>
                      {reasonFor(idx) && <p className="mt-1 text-sm text-muted-foreground">{reasonFor(idx)}</p>}
                    </li>
                  ))}
                  <li className="rounded-lg bg-secondary/40 p-3 text-sm">🏁 {destination?.label}</li>
                </ol>
                <Button className="w-full" variant="secondary" onClick={() => { onApply(result.order.map((i) => stops[i])); onOpenChange(false); }}>
                  Aplică această ordine pentru grup
                </Button>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
