import { useEffect } from "react";

interface WakeLockNavigator extends Navigator {
  wakeLock: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> };
}

/** Keeps the screen on while `active` (Screen Wake Lock API, where supported). */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: { release: () => Promise<void> } | null = null;
    let cancelled = false;
    const request = async () => {
      try {
        const l = await (navigator as WakeLockNavigator).wakeLock.request("screen");
        if (cancelled) l.release(); else lock = l;
      } catch { /* not allowed, ignore */ }
    };
    request();
    const onVisible = () => { if (document.visibilityState === "visible") request(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      lock?.release().catch(() => {});
    };
  }, [active]);
}
