import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getPref, setPref } from "@/lib/device";
import { cn } from "@/lib/utils";

const PREFS = ["Carburant", "Mâncare", "Cafea", "Pauze scurte", "Peisaje", "Atracții", "Prietenos cu copiii", "Buget redus"];

type Stop = { name: string; category: string; reason: string; km_from_start: number };

export function StopsDialog({ open, onOpenChange, defaultDestination, origin }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  defaultDestination?: string;
  origin?: string;
}) {
  const [destination, setDestination] = useState("");
  const [prefs, setPrefs] = useState<string[]>(() => getPref<string[]>("stopPrefs", []));
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ summary: string; stops: Stop[] } | null>(null);

  useEffect(() => { if (open && defaultDestination && !destination) setDestination(defaultDestination); }, [open, defaultDestination]);

  const toggle = (p: string) => {
    const next = prefs.includes(p) ? prefs.filter((x) => x !== p) : [...prefs, p];
    setPrefs(next);
    setPref("stopPrefs", next);
  };

  const run = async () => {
    setLoading(true); setError(null); setResult(null);
    const { data, error } = await supabase.functions.invoke("recommend-stops", {
      body: { destination, origin: origin ?? "", preferences: prefs, notes },
    });
    setLoading(false);
    if (error || data?.error) {
      let msg = data?.error;
      try {
        const context = (error as unknown as { context?: { json: () => Promise<{ error?: string }> } }).context;
        msg = msg ?? (await context?.json())?.error;
      } catch { /* ignore */ }
      setError(msg ?? "Nu s-au putut genera recomandări");
      return;
    }
    setResult(data);
    window.__lovableEvents?.track?.("project.stop_recommendations_requested", { preference_count: prefs.length });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Opriri recomandate</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <Input placeholder="Destinația (ex. Brașov)" value={destination} onChange={(e) => setDestination(e.target.value)} maxLength={200} />
          <div className="flex flex-wrap gap-2">
            {PREFS.map((p) => (
              <button key={p} type="button" onClick={() => toggle(p)}
                className={cn("rounded-full border px-3 py-1 text-xs", prefs.includes(p) ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground")}>
                {p}
              </button>
            ))}
          </div>
          <Textarea placeholder="Alte preferințe (opțional)" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} rows={2} />
          <Button className="w-full" onClick={run} disabled={loading || !destination.trim()}>
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
            {loading ? "Se generează…" : "Generează recomandări"}
          </Button>
          {error && <p className="text-sm text-destructive">{error}</p>}
          {result && (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">{result.summary}</p>
              {result.stops.map((s, i) => (
                <div key={i} className="rounded-lg border border-border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{s.name}</span>
                    <span className="text-xs text-muted-foreground">~{Math.round(s.km_from_start)} km · {s.category}</span>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{s.reason}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
