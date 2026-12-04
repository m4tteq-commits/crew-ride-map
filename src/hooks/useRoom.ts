import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface Room {
  id: string;
  code: string;
  dest_lat: number | null;
  dest_lng: number | null;
  dest_label: string | null;
  dest_set_by: string | null;
  dest_updated_at: string | null;
  waypoints: Waypoint[];
  route_changed_by: string | null;
  route_changed_by_name: string | null;
  route_change_kind: string | null;
  route_locked: boolean;
  created_by: string | null;
}

export interface Waypoint { lat: number; lng: number; label: string }

export function useRoom(roomId: string | null) {
  const [room, setRoom] = useState<Room | null>(null);

  useEffect(() => {
    if (!roomId) { setRoom(null); return; }
    let cancelled = false;

    const load = async () => {
      const { data } = await supabase.from("rooms").select("*").eq("id", roomId).maybeSingle();
      if (!cancelled && data) setRoom(data as unknown as Room);
    };
    load();

    const channel = supabase
      .channel(`room-meta-${roomId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "rooms", filter: `id=eq.${roomId}` },
        (payload) => setRoom(payload.new as unknown as Room)
      )
      .subscribe((status) => { if (status === "SUBSCRIBED") load(); });
    const resync = () => { if (document.visibilityState === "visible" && navigator.onLine) load(); };
    window.addEventListener("online", resync);
    document.addEventListener("visibilitychange", resync);

    return () => {
      cancelled = true;
      window.removeEventListener("online", resync);
      document.removeEventListener("visibilitychange", resync);
      supabase.removeChannel(channel);
    };
  }, [roomId]);

  return room;
}
