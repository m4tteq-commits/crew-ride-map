import { useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { supabase } from "@/integrations/supabase/client";
import { getMapboxToken } from "@/lib/device";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ArrowLeft, Download, Gauge, MapPin, Timer } from "lucide-react";
import { tripToGpx } from "@/lib/navigation";
import { formatDistance, formatDuration } from "@/lib/geo";
import { MapboxTokenPrompt } from "./MapboxTokenPrompt";
import type { Tables } from "@/integrations/supabase/types";

interface Props {
  tripId: string;
  onBack: () => void;
}

export function TripDetail({ tripId, onBack }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [token, setToken] = useState<string | null>(getMapboxToken());
  const [trip, setTrip] = useState<Tables<"trips"> | null>(null);
  const [points, setPoints] = useState<{ lat: number; lng: number; speed_kmh: number | null; recorded_at: string }[]>([]);

  useEffect(() => {
    (async () => {
      const [{ data: t }, { data: p }] = await Promise.all([
        supabase.from("trips").select("*").eq("id", tripId).maybeSingle(),
        supabase.from("trip_points").select("lat,lng,speed_kmh,recorded_at").eq("trip_id", tripId).order("recorded_at"),
      ]);
      setTrip(t);
      setPoints((p ?? []) as Tables<"trip_points">[]);
    })();
  }, [tripId]);

  useEffect(() => {
    if (!token || !containerRef.current || points.length === 0) return;
    mapboxgl.accessToken = token;
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: "mapbox://styles/mapbox/dark-v11",
      attributionControl: false,
    });
    map.on("load", () => {
      const coords = points.map((p) => [p.lng, p.lat] as [number, number]);
      // One segment per pair of points, coloured by speed.
      map.addSource("route", {
        type: "geojson",
        data: { type: "FeatureCollection", features: coords.slice(1).map((c, i) => ({
          type: "Feature" as const, properties: { speed: points[i + 1].speed_kmh ?? 0 },
          geometry: { type: "LineString" as const, coordinates: [coords[i], c] },
        })) },
      });
      map.addLayer({
        id: "route",
        type: "line",
        source: "route",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": ["interpolate", ["linear"], ["get", "speed"], 0, "#34d399", 50, "#fbbf24", 90, "#fb923c", 130, "#f87171"], "line-width": 5, "line-opacity": 0.9 },
      });
      const bounds = new mapboxgl.LngLatBounds();
      coords.forEach((c) => bounds.extend(c));
      map.fitBounds(bounds, { padding: 60, duration: 0 });

      new mapboxgl.Marker({ color: "#22d3ee" }).setLngLat(coords[0]).addTo(map);
      new mapboxgl.Marker({ color: "#f87171" }).setLngLat(coords[coords.length - 1]).addTo(map);
    });
    return () => map.remove();
  }, [token, points]);

  const exportGpx = () => {
    const name = trip ? `Cursă ${new Date(trip.started_at).toLocaleString("ro-RO")}` : "Cursă";
    const blob = new Blob([tripToGpx(name, points)], { type: "application/gpx+xml" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `cursa-${(trip?.started_at ?? "").slice(0, 10) || tripId}.gpx`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  if (!token) return <MapboxTokenPrompt onSaved={() => setToken(getMapboxToken())} />;

  return (
    <div className="relative h-screen w-screen overflow-hidden">
      <div ref={containerRef} className="absolute inset-0" />

      <div className="absolute inset-x-0 top-0 safe-top">
        <div className="p-3">
          <div className="flex items-center justify-between">
            <Button size="icon" variant="secondary" onClick={onBack} className="rounded-full shadow-card" aria-label="Înapoi la istoric">
              <ArrowLeft className="h-4 w-4" />
            </Button>
            {points.length > 1 && <Button variant="secondary" onClick={exportGpx} className="rounded-full shadow-card"><Download className="h-4 w-4" /> Export GPX</Button>}
          </div>
        </div>
      </div>

      {trip && (
        <div className="absolute inset-x-0 bottom-0 safe-bottom">
          <Card className="mx-3 mb-3 bg-card/95 p-4 shadow-card backdrop-blur">
            <p className="mb-3 text-sm font-semibold">
              {new Date(trip.started_at).toLocaleString("ro-RO", { dateStyle: "medium", timeStyle: "short" })}
            </p>
            <div className="mb-3 flex items-center gap-2 text-[10px] text-muted-foreground" aria-hidden>
              <span>lent</span><span className="h-1.5 flex-1 rounded-full" style={{ background: "linear-gradient(90deg,#34d399,#fbbf24,#fb923c,#f87171)" }} /><span>rapid</span>
            </div>
            <div className="grid grid-cols-4 gap-2 text-center">
              <Stat icon={<MapPin className="h-3.5 w-3.5" />} label="Distanță" value={formatDistance(trip.distance_m)} />
              <Stat icon={<Timer className="h-3.5 w-3.5" />} label="Durată" value={formatDuration(trip.duration_s)} />
              <Stat icon={<Gauge className="h-3.5 w-3.5" />} label="Max" value={`${Math.round(trip.max_speed_kmh)}`} />
              <Stat icon={<Gauge className="h-3.5 w-3.5" />} label="Medie" value={`${Math.round(trip.avg_speed_kmh)}`} />
            </div>
          </Card>
        </div>
      )}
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
