import { useEffect, useRef, useState } from "react";

/** Measures the header and dock so the map camera keeps pins in the unobscured area. */
export function useCameraPadding(remeasureKey: unknown) {
  const dockRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const [cameraPadding, setCameraPadding] = useState({ top: 88, bottom: 220, left: 24, right: 24 });
  useEffect(() => {
    const measure = () => setCameraPadding({ top: (headerRef.current?.offsetHeight ?? 72) + 12, bottom: (dockRef.current?.offsetHeight ?? 204) + 16, left: 24, right: 24 });
    const observer = new ResizeObserver(measure);
    if (dockRef.current) observer.observe(dockRef.current);
    if (headerRef.current) observer.observe(headerRef.current);
    window.addEventListener("resize", measure);
    measure();
    return () => { observer.disconnect(); window.removeEventListener("resize", measure); };
  }, [remeasureKey]);
  return { dockRef, headerRef, cameraPadding };
}
