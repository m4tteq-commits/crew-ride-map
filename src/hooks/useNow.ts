import { useEffect, useState } from "react";

/** A clock that ticks every `intervalMs` and when the page becomes visible again. */
export function useNow(intervalMs = 5000) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const tick = window.setInterval(refresh, intervalMs);
    document.addEventListener("visibilitychange", refresh);
    return () => { clearInterval(tick); document.removeEventListener("visibilitychange", refresh); };
  }, [intervalMs]);
  return now;
}
