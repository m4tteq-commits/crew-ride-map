import { useEffect, useRef } from "react";
import { toast } from "sonner";
import type { Member } from "@/hooks/useRoomMembers";
import { haversineMeters, ARRIVED_RADIUS_M } from "@/lib/geo";

const SIGNAL_LOST_MS = 60_000;

/** Shows in-app toasts when friends start driving, arrive or lose signal. */
export function useRoomNotifications(
  members: Member[],
  selfDeviceId: string,
  destination: { lat: number; lng: number } | null,
  opts: { arrivalRadiusM?: number; notifyArrivals?: boolean; notifyDriverStarted?: boolean; waypoints?: { lat: number; lng: number; label: string }[] } = {},
) {
  const waypoints = opts.waypoints ?? [];
  const wpKey = waypoints.map((w) => `${w.lat},${w.lng}`).join(";");
  const { arrivalRadiusM = ARRIVED_RADIUS_M, notifyArrivals = true, notifyDriverStarted = true } = opts;
  const prevDriving = useRef<Record<string, boolean>>({});
  const arrived = useRef<Set<string>>(new Set());
  const lost = useRef<Set<string>>(new Set());
  const initialized = useRef(false);
  const membersRef = useRef(members);
  membersRef.current = members;

  useEffect(() => { arrived.current = new Set(); }, [destination?.lat, destination?.lng, wpKey]);

  useEffect(() => {
    const others = members.filter((m) => m.device_id !== selfDeviceId);
    if (!initialized.current) {
      if (members.length === 0) return;
      others.forEach((m) => { prevDriving.current[m.id] = m.is_driving; });
      initialized.current = true;
      return;
    }
    others.forEach((m) => {
      if (m.is_driving && !prevDriving.current[m.id] && notifyDriverStarted) toast(`🚗 ${m.nickname} a pornit la drum`);
      prevDriving.current[m.id] = m.is_driving;
      if (m.is_driving) lost.current.delete(m.id);
      if (destination && m.lat != null && m.lng != null && !arrived.current.has(m.id)) {
        if (haversineMeters(m.lat, m.lng, destination.lat, destination.lng) <= arrivalRadiusM) {
          arrived.current.add(m.id);
          if (notifyArrivals) toast.success(`🏁 ${m.nickname} a ajuns la destinație`);
        }
      }
      if (m.is_driving && m.lat != null && m.lng != null) waypoints.forEach((w, i) => {
        const key = `${m.id}:wp${i}`;
        if (arrived.current.has(key) || haversineMeters(m.lat!, m.lng!, w.lat, w.lng) > arrivalRadiusM) return;
        arrived.current.add(key);
        if (notifyArrivals) toast(`📍 ${m.nickname} a ajuns la oprirea ${i + 1}: ${w.label}`);
      });
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [members, selfDeviceId, destination, arrivalRadiusM, notifyArrivals, notifyDriverStarted, wpKey]);

  // Signal-lost check
  useEffect(() => {
    const id = window.setInterval(() => {
      membersRef.current.forEach((m) => {
        if (m.device_id === selfDeviceId || !m.is_driving || lost.current.has(m.id)) return;
        if (Date.now() - new Date(m.last_update).getTime() > SIGNAL_LOST_MS) {
          lost.current.add(m.id);
          toast.warning(`📡 ${m.nickname} a pierdut semnalul`);
        }
      });
    }, 15000);
    return () => window.clearInterval(id);
  }, [selfDeviceId]);
}
