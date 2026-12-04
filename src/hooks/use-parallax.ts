import { useEffect, type RefObject } from "react";
import { canAnimatePointer, prefersReducedMotion } from "./use-motion-ok";

/**
 * Pose sur l'élément les variables CSS --px / --py (position du pointeur, de -1 à 1, lissée)
 * et --sp (progression du défilement à travers l'élément, de 0 à 1).
 * Une seule boucle requestAnimationFrame, active uniquement quand l'élément est visible.
 */
export function useParallax(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;
    const pointer = canAnimatePointer();
    let tx = 0,
      ty = 0,
      x = 0,
      y = 0,
      raf = 0,
      visible = true;

    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width) * 2 - 1;
      ty = ((e.clientY - r.top) / r.height) * 2 - 1;
    };
    const onLeave = () => {
      tx = 0;
      ty = 0;
    };

    const tick = () => {
      raf = 0;
      if (!visible) return;
      x += (tx - x) * 0.06;
      y += (ty - y) * 0.06;
      const r = el.getBoundingClientRect();
      const sp = Math.min(1, Math.max(0, -r.top / r.height));
      el.style.setProperty("--px", x.toFixed(4));
      el.style.setProperty("--py", y.toFixed(4));
      el.style.setProperty("--sp", sp.toFixed(4));
      raf = requestAnimationFrame(tick);
    };

    const io = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
      if (visible && !raf) raf = requestAnimationFrame(tick);
    });
    io.observe(el);
    if (pointer) {
      el.addEventListener("pointermove", onMove);
      el.addEventListener("pointerleave", onLeave);
    }
    raf = requestAnimationFrame(tick);
    return () => {
      io.disconnect();
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      cancelAnimationFrame(raf);
    };
  }, [ref]);
}
