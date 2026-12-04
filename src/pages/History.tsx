import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Gauge, MapPin, Timer, Trash2 } from "lucide-react";
import { formatDistance, formatDuration } from "@/lib/geo";
import { TripDetail } from "@/components/TripDetail";

interface Trip {
  id: string;
  started_at: string;
  ended_at: string | null;
  distance_m: number;
  max_speed_kmh: number;
  avg_speed_kmh: number;
  duration_s: number;
}

export default function History() {
  const navigate = useNavigate();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const range = (params.get("range") ?? "all") as "day" | "week" | "month" | "all";

  const visible = useMemo(() => {
    if (range === "all") return trips;
    const cutoff = Date.now() - (range === "day" ? 1 : range === "week" ? 7 : 30) * 86400_000;
    return trips.filter((t) => new Date(t.started_at).getTime() >= cutoff);
  }, [trips, range]);
  const totals = useMemo(() => ({
    km: visible.reduce((a, t) => a + t.distance_m, 0),
    sec: visible.reduce((a, t) => a + t.duration_s, 0),
    max: visible.reduce((a, t) => Math.max(a, t.max_speed_kmh), 0),
  }), [visible]);

  const remove = async (id: string) => {
    if (!confirm("Ștergi această cursă?")) return;
    const { error } = await supabase.from("trips").delete().eq("id", id);
    if (error) { toast.error("Nu s-a putut șterge"); return; }
    setTrips((p) => p.filter((t) => t.id !== id));
    toast.success("Cursă ștearsă");
  };

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("trips")
        .select("*")
        .not("ended_at", "is", null)
        .order("started_at", { ascending: false });
      setTrips((data ?? []) as Trip[]);
    })();
  }, []);

  if (selected) return <TripDetail tripId={selected} onBack={() => setSelected(null)} />;

  return (
    <div className="min-h-screen p-6 safe-top safe-bottom">
      <div className="mx-auto max-w-md">
        <Button variant="ghost" onClick={() => navigate("/rooms")} className="mb-4 -ml-3">
          <ArrowLeft className="h-4 w-4" /> Înapoi
        </Button>
        <h1 className="mb-4 text-2xl font-bold">Istoric trasee</h1>

        <div className="mb-4 flex gap-2">
          {([["day", "Azi"], ["week", "7 zile"], ["month", "30 zile"], ["all", "Tot"]] as const).map(([k, label]) => (
            <Button
              key={k}
              size="sm"
              variant={range === k ? "default" : "secondary"}
              className="rounded-full"
              onClick={() => setParams((p) => { p.set("range", k); return p; })}
            >
              {label}
            </Button>
          ))}
        </div>

        {visible.length > 0 && (
          <Card className="mb-4 grid grid-cols-3 gap-2 bg-gradient-card p-4 text-center shadow-card">
            <Stat icon={<MapPin className="h-3.5 w-3.5" />} label="Total" value={formatDistance(totals.km)} />
            <Stat icon={<Timer className="h-3.5 w-3.5" />} label="Timp" value={formatDuration(totals.sec)} />
            <Stat icon={<Gauge className="h-3.5 w-3.5" />} label="Record" value={`${Math.round(totals.max)} km/h`} />
          </Card>
        )}

        {visible.length === 0 && (
          <Card className="bg-gradient-card p-8 text-center shadow-card">
            <p className="text-sm text-muted-foreground">{trips.length === 0 ? "Nu ai nicio cursă încă. Pornește un drive pentru a începe." : "Nicio cursă în această perioadă."}</p>
            {trips.length === 0 && (
              <a href="/rooms" className="mt-3 inline-flex h-10 items-center rounded-full bg-gradient-primary px-5 text-sm font-semibold text-primary-foreground shadow-glow">Mergi la camere</a>
            )}
          </Card>
        )}

        <div className="space-y-3">
          {visible.map((t) => (
            <div key={t.id} role="button" tabIndex={0} onClick={() => setSelected(t.id)} className="block w-full cursor-pointer text-left">
              <Card className="bg-gradient-card p-4 shadow-card transition hover:scale-[1.01]">
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-sm font-semibold">
                    {new Date(t.started_at).toLocaleString("ro-RO", { dateStyle: "medium", timeStyle: "short" })}
                  </p>
                  <button
                    onClick={(e) => { e.stopPropagation(); remove(t.id); }}
                    className="rounded-full p-1.5 text-muted-foreground hover:bg-destructive/20 hover:text-destructive"
                    aria-label="Șterge cursa"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <Stat icon={<MapPin className="h-3.5 w-3.5" />} label="Distanță" value={formatDistance(t.distance_m)} />
                  <Stat icon={<Timer className="h-3.5 w-3.5" />} label="Durată" value={formatDuration(t.duration_s)} />
                  <Stat icon={<Gauge className="h-3.5 w-3.5" />} label="Max" value={`${Math.round(t.max_speed_kmh)} km/h`} />
                </div>
              </Card>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-lg bg-secondary/40 p-2">
      <div className="mb-1 flex items-center justify-center gap-1 text-muted-foreground">
        {icon}
        <span className="text-[10px] uppercase tracking-wider">{label}</span>
      </div>
      <p className="text-sm font-semibold">{value}</p>
    </div>
  );
}
