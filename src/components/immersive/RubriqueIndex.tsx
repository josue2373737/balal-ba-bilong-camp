import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { canAnimatePointer } from "@/hooks/use-motion-ok";
import { cn } from "@/lib/utils";

const rubriques = [
  {
    to: "/association",
    title: "L'association",
    text: "Qui reçoit, quand et où : le calendrier des réceptions de l'année.",
    photo: "/photos/p8.jpg",
  },
  {
    to: "/camp",
    title: "Camp biblique",
    text: "Balal ba Bilong, une semaine de communion chaque mois d'août.",
    photo: "/photos/p4.jpg",
  },
  {
    to: "/enseignements",
    title: "Enseignements",
    text: "La Parole expliquée par les encadreurs, à écouter et à lire.",
    photo: "/photos/p1.jpg",
  },
  {
    to: "/photos",
    title: "Photos et souvenirs",
    text: "Les moments partagés, et votre album personnel.",
    photo: "/photos/p7.jpg",
  },
] as const;

/**
 * Sommaire éditorial : de grandes lignes de titre plutôt que des cartes.
 * À la souris, un tirage photo suit le curseur et change selon la rubrique survolée.
 * Sur mobile, la photo est posée dans la ligne.
 */
export function RubriqueIndex() {
  const section = useRef<HTMLElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const [follow, setFollow] = useState(false);

  useEffect(() => {
    const el = section.current;
    const pv = preview.current;
    if (!el || !pv || !canAnimatePointer()) return;
    setFollow(true);
    let tx = 0,
      ty = 0,
      x = 0,
      y = 0,
      vx = 0,
      raf = 0;
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      tx = e.clientX - r.left;
      ty = e.clientY - r.top;
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const tick = () => {
      const nx = x + (tx - x) * 0.14;
      vx = nx - x;
      x = nx;
      y += (ty - y) * 0.14;
      // le tirage s'incline dans le sens du mouvement, comme tenu à la main
      const tilt = Math.max(-12, Math.min(12, vx * 0.6));
      pv.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) rotate(${tilt - 3}deg)`;
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.5 ? requestAnimationFrame(tick) : 0;
    };
    el.addEventListener("pointermove", onMove);
    return () => {
      el.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <section
      ref={section}
      aria-labelledby="rubriques-titre"
      className="relative mx-auto max-w-7xl px-5 py-24 sm:px-8 md:py-32"
      onPointerLeave={() => setActive(null)}
    >
      <h2
        id="rubriques-titre"
        className="max-w-xl text-4xl leading-[1.02] text-foreground sm:text-5xl"
      >
        Tout Mahol, au même endroit
      </h2>

      <ul className="mt-12 border-t border-foreground/15">
        {rubriques.map(({ to, title, text, photo }, i) => (
          <li key={to} className="border-b border-foreground/15">
            <Link
              to={to}
              onPointerEnter={() => setActive(i)}
              className="group grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-2 py-7 outline-none md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] md:py-9"
            >
              <span
                className={cn(
                  "col-start-1 row-start-1 font-display text-[clamp(2.1rem,6.5vw,4.75rem)] font-bold leading-none tracking-[-0.035em] text-foreground transition-[color,transform] duration-500 motion-reduce:transition-none",
                  follow && active !== null && active !== i && "md:text-foreground/30",
                  "md:group-hover:translate-x-3",
                )}
              >
                <span className="gold-underline pb-1">{title}</span>
              </span>
              <span className="col-span-2 row-start-2 max-w-sm text-foreground/70 md:col-span-1 md:col-start-2 md:row-start-1">
                {text}
              </span>
              <span className="col-start-2 row-start-1 flex items-center gap-4 md:col-start-3">
                <span className={cn("print relative w-24 rotate-3", follow && "md:hidden")}>
                  <img src={photo} alt="" loading="lazy" className="aspect-[4/3]" />
                </span>
                <span className="hidden size-14 items-center justify-center rounded-full border border-foreground/20 text-foreground transition-all duration-500 group-hover:rotate-45 group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground group-focus-visible:bg-primary group-focus-visible:text-primary-foreground motion-reduce:transition-none md:flex">
                  <ArrowUpRight className="size-6" />
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      {/* Tirage qui suit la souris (grands écrans uniquement) */}
      <div
        ref={preview}
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute left-0 top-0 z-10 hidden w-72",
          follow && "md:block",
        )}
      >
        <div
          className={cn(
            "print relative transition-[opacity,scale] duration-500 ease-out",
            active === null ? "scale-75 opacity-0" : "scale-100 opacity-100",
          )}
        >
          <div className="relative aspect-[4/3] overflow-hidden">
            {rubriques.map((r, i) => (
              <img
                key={r.to}
                src={r.photo}
                alt=""
                loading="lazy"
                className={cn(
                  "absolute inset-0 transition-[opacity,scale] duration-500",
                  active === i ? "scale-100 opacity-100" : "scale-110 opacity-0",
                )}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
