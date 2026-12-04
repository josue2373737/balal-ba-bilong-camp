import type { CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import { ScanFace } from "lucide-react";
import { useTilt } from "@/hooks/use-tilt";

const W = 960 / 432;
/** Tirages éparpillés sur la table, qui se posent un à un au défilement. */
const pile = [
  { src: "/photos/p6.jpg", ratio: W, left: "0%", top: "6%", w: "58%", r: -6 },
  { src: "/photos/p3.jpg", ratio: W, left: "40%", top: "0%", w: "56%", r: 4 },
  { src: "/photos/p5.jpg", ratio: 4 / 3, left: "8%", top: "34%", w: "44%", r: 3 },
  { src: "/photos/p2.jpg", ratio: W, left: "44%", top: "44%", w: "54%", r: -3 },
];

export function MemoryStrip() {
  const tilt = useTilt(5);
  return (
    <section aria-labelledby="souvenirs-titre" className="overflow-hidden py-24 md:py-32">
      <div className="mx-auto grid max-w-7xl items-center gap-16 px-5 sm:px-8 lg:grid-cols-[1.15fr_1fr]">
        <Link
          to="/photos"
          aria-label="Voir les photos de l'édition précédente"
          className="tilt group relative block aspect-[5/4] w-full"
          {...tilt}
        >
          {pile.map((p, i) => (
            <span
              key={p.src}
              className="absolute block"
              style={{ left: p.left, top: p.top, width: p.w, transform: `translateZ(${i * 18}px)` }}
            >
              <span className="reveal-print block" style={{ "--r": `${p.r}deg` } as CSSProperties}>
                <span
                  className="print relative block transition-transform duration-700 ease-out group-hover:[rotate:var(--hr)] motion-reduce:transition-none"
                  style={{ rotate: `${p.r}deg`, "--hr": `${p.r * 1.6}deg` } as CSSProperties}
                >
                  <img src={p.src} alt="" loading="lazy" style={{ aspectRatio: p.ratio }} />
                </span>
              </span>
            </span>
          ))}
        </Link>

        <div className="reveal">
          <h2 id="souvenirs-titre" className="text-4xl leading-[1.02] text-foreground sm:text-5xl">
            Retrouvez-vous en photo
          </h2>
          <p className="mt-5 max-w-md text-lg text-foreground/75">
            Chaque édition laisse ses souvenirs. Scannez votre visage une fois : toutes les photos
            où vous apparaissez se rangent dans votre album.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to="/albums"
              className="press inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3.5 font-semibold text-primary-foreground shadow-[0_14px_30px_-12px_var(--color-primary)] hover:bg-primary/90"
            >
              <ScanFace className="size-5" /> Créer mon album
            </Link>
            <Link
              to="/photos"
              className="press inline-flex items-center rounded-full border border-foreground/20 px-6 py-3.5 font-semibold text-foreground hover:border-primary hover:text-primary"
            >
              Voir les photos
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
