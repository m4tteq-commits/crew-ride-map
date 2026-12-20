import { useEffect, useRef } from "react";
import { toast } from "sonner";
import type { Json } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { getSettings } from "@/lib/settings";
import type { Room, Waypoint } from "@/hooks/useRoom";

/** Destination, stops and organizer actions for a room, plus the notice shown when someone else changes the route. */
export function useRouteEditing(room: Room | null, roomId: string | null, userId: string | null, nickname: string) {
  const isOrganizer = !!room?.created_by && room.created_by === userId;
  const changedBy = () => ({ route_changed_by: userId, route_changed_by_name: nickname });
  const routeBlocked = () => {
    if (room?.route_locked && !isOrganizer) { toast.error("Traseul este blocat de organizator"); return true; }
    return false;
  };

  const toggleRouteLock = async () => {
    if (!roomId || !isOrganizer) return;
    const next = !room?.route_locked;
    const { error } = await supabase.from("rooms").update({ route_locked: next }).eq("id", roomId);
    if (error) toast.error("Nu s-a putut schimba blocarea");
    else toast.success(next ? "Traseu blocat — doar tu îl poți schimba" : "Traseu deblocat pentru toți");
  };

  const removeMember = async (id: string, name: string) => {
    if (!confirm(`Scoți pe ${name} din cameră? Nu va mai putea reintra.`)) return;
    const { error } = await supabase.rpc("remove_room_member", { _member_id: id });
    if (error) toast.error("Nu s-a putut scoate membrul");
    else toast.success(`${name} a fost scos din cameră`);
  };

  const saveWaypoints = async (next: Waypoint[], kind: string) => {
    if (!roomId || routeBlocked()) return false;
    const { error } = await supabase.from("rooms").update({
      waypoints: next as unknown as Json, ...changedBy(), route_change_kind: kind,
    }).eq("id", roomId);
    if (error) { toast.error("Nu s-a putut salva oprirea"); return false; }
    return true;
  };

  const setDestination = async (lat: number, lng: number, label: string) => {
    if (!roomId || routeBlocked()) return;
    const { error } = await supabase.from("rooms").update({
      dest_lat: lat, dest_lng: lng, dest_label: label, dest_set_by: nickname,
      ...changedBy(), route_change_kind: "destination",
      dest_updated_at: new Date().toISOString(),
    }).eq("id", roomId);
    if (error) toast.error("Nu s-a putut salva destinația");
    else toast.success("Destinație setată");
  };

  const clearDestination = async () => {
    if (!roomId || routeBlocked()) return;
    const { error } = await supabase.from("rooms").update({
      dest_lat: null, dest_lng: null, dest_label: null,
      dest_set_by: null, dest_updated_at: new Date().toISOString(),
      waypoints: [], ...changedBy(), route_change_kind: "destination_clear",
    }).eq("id", roomId);
    if (error) toast.error("Nu s-a putut șterge destinația");
    else toast.success("Destinație ștearsă");
  };

  // Notify when someone else changes the route
  const routeSigRef = useRef<string | null>(null);
  useEffect(() => {
    if (!room) return;
    const sig = JSON.stringify([room.dest_lat, room.dest_lng, room.waypoints]);
    const prev = routeSigRef.current;
    routeSigRef.current = sig;
    if (prev === null || prev === sig) return;
    if (!room.route_changed_by || room.route_changed_by === userId) return;
    if (!getSettings().notifyRouteChanges) return;
    const who = room.route_changed_by_name ?? "Cineva";
    const msg: Record<string, string> = {
      reorder: `${who} a aplicat o ordine nouă a opririlor`,
      waypoint_add: `${who} a adăugat o oprire pe traseu`,
      waypoint_remove: `${who} a eliminat o oprire de pe traseu`,
      destination: `${who} a schimbat destinația: ${room.dest_label ?? ""}`,
      destination_clear: `${who} a șters destinația`,
    };
    toast(`🗺️ ${msg[room.route_change_kind ?? ""] ?? `${who} a modificat traseul`}`);
    navigator.vibrate?.(150);
  }, [room, userId]);

  return { isOrganizer, toggleRouteLock, removeMember, saveWaypoints, setDestination, clearDestination };
}
