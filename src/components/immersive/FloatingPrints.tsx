import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

export type FloatingPrint = {
  src: string;
  /** largeur / hauteur de l'image */
  ratio: number;
  /** position et largeur sur grand écran (en % de la scène) */
  x: number;
  y: number;
  w: number;
  /** position et largeur sur mobile ; absent = tirage masqué sur mobile */
  m?: { x: number; y: number; w: number };
  /** 0 = lointain (flou, lent), 1 = tout près (net, réagit fort à la souris) */
  depth: number;
  rot: number;
};

/**
 * Tirages photo suspendus à différentes profondeurs.
 * Trois couches de transformation pour ne jamais se gêner :
 * parallaxe (souris + défilement) → arrivée (une fois) → dérive (en boucle).
 */
export function FloatingPrints({
  prints,
  className,
}: {
  prints: FloatingPrint[];
  className?: string;
}) {
  return (
    <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0", className)}>
      {prints.map((p, i) => {
        const far = p.depth < 0.35;
        const style = {
          "--x": `${p.x}%`,
          "--y": `${p.y}%`,
          "--w": `${p.w}%`,
          "--mx": `${p.m?.x ?? 0}%`,
          "--my": `${p.m?.y ?? 0}%`,
          "--mw": `${p.m?.w ?? 0}%`,
          "--depth": p.depth,
          "--r": `${p.rot}deg`,
          "--d": `${0.25 + i * 0.12}s`,
          "--dur": `${11 + (1 - p.depth) * 9 + i}s`,
          "--delay": `${-i * 2.3}s`,
          "--amp": `${6 + (1 - p.depth) * 8}px`,
          zIndex: Math.round(p.depth * 10),
        } as CSSProperties;
        return (
          <div
            key={p.src + i}
            style={style}
            className={cn(
              "absolute left-[var(--mx)] top-[var(--my)] w-[var(--mw)] md:left-[var(--x)] md:top-[var(--y)] md:w-[var(--w)]",
              !p.m && "max-md:hidden",
            )}
          >
            <div
              className="will-change-transform"
              style={{
                transform:
                  "translate3d(calc(var(--px, 0) * var(--depth) * -38px), calc(var(--py, 0) * var(--depth) * -26px + var(--sp, 0) * (var(--depth) - 0.4) * -260px), 0)",
              }}
            >
              <div className="settle">
                <div className="drift">
                  <figure
                    className="print relative"
                    style={{
                      rotate: "var(--r)",
                      filter: far ? "blur(1.6px) saturate(0.8)" : undefined,
                      opacity: far ? 0.7 : 1,
                      scale: `${0.85 + p.depth * 0.2}`,
                    }}
                  >
                    <img
                      src={p.src}
                      alt=""
                      style={{ aspectRatio: p.ratio }}
                      decoding="async"
                      fetchPriority={p.depth > 0.6 ? "high" : "low"}
                    />
                  </figure>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
