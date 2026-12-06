import { useRef, type CSSProperties } from "react";
import { LivePill } from "@/components/LiveBanner";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarHeart, MapPin, Tent } from "lucide-react";

import { FloatingPrints, type FloatingPrint } from "@/components/immersive/FloatingPrints";
import { RubriqueIndex } from "@/components/immersive/RubriqueIndex";
import { MemoryStrip } from "@/components/immersive/MemoryStrip";
import { LatestTeachings } from "@/components/LatestTeachings";
import { SiteFooter } from "@/components/SiteFooter";
import { useParallax } from "@/hooks/use-parallax";
import { formatReceptionDate, formatTime, listReceptions, splitReceptions } from "@/lib/receptions";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Mahol Ma Ndap | Association et camp biblique Balal ba Bilong" },
      {
        name: "description",
        content:
          "L'association Mahol Ma Ndap : calendrier des réceptions, camp biblique Balal ba Bilong, enseignements quotidiens et souvenirs en photos.",
      },
      { property: "og:title", content: "Mahol Ma Ndap" },
      {
        property: "og:description",
        content:
          "Réceptions, camp biblique Balal ba Bilong, enseignements et souvenirs de l'association.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

const W = 960 / 432;

/** Les vraies photos de la famille, suspendues à différentes profondeurs. */
const heroPrints: FloatingPrint[] = [
  { src: "/photos/p7.jpg", ratio: W, x: 22, y: 12, w: 13, depth: 0.15, rot: -7 },
  { src: "/photos/p6.jpg", ratio: W, x: 40, y: 4, w: 11, depth: 0.3, rot: 5 },
  {
    src: "/photos/famille.jpg",
    ratio: 4 / 3,
    x: 49,
    y: 15,
    w: 33,
    m: { x: 9, y: 13, w: 80 },
    depth: 0.55,
    rot: -2.5,
  },
  {
    src: "/photos/p4.jpg",
    ratio: W,
    x: 77,
    y: 9,
    w: 19,
    m: { x: 58, y: 3, w: 38 },
    depth: 0.75,
    rot: 4,
  },
  {
    src: "/photos/p8.jpg",
    ratio: W,
    x: 80,
    y: 43,
    w: 18,
    m: { x: 2, y: 58, w: 44 },
    depth: 0.9,
    rot: -5,
  },
  {
    src: "/photos/p1.jpg",
    ratio: W,
    x: 56,
    y: 62,
    w: 18,
    m: { x: 54, y: 64, w: 42 },
    depth: 1,
    rot: 6,
  },
];

function Home() {
  const hero = useRef<HTMLElement>(null);
  useParallax(hero);
  const receptions = useQuery({ queryKey: ["receptions"], queryFn: listReceptions });
  const next = splitReceptions(receptions.data ?? []).upcoming[0];

  return (
    <div className="min-h-screen bg-background">
      <LivePill />
      <header
        ref={hero}
        className="night-stage grain relative isolate flex min-h-[100svh] flex-col justify-end overflow-hidden"
      >
        <FloatingPrints prints={heroPrints} className="max-md:bottom-auto max-md:h-[56svh]" />
        {/* voile qui assure la lisibilité du titre au-dessus des photos */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 bg-[linear-gradient(to_top,var(--color-night)_18%,transparent_55%)] md:bg-[linear-gradient(to_right,var(--color-night)_22%,transparent_58%)]"
        />

        <div className="absolute left-5 top-5 z-30 sm:left-8 sm:top-7">
          <img
            src="/photos/logo.jpg"
            alt="Logo Mahol Ma Ndap"
            className="h-11 w-auto rounded-xl bg-background px-3 py-2 shadow-soft sm:h-14"
          />
        </div>

        <div className="relative z-20 mx-auto grid w-full max-w-7xl gap-8 px-5 pb-10 pt-[50svh] sm:px-8 md:pb-16 md:pt-40 lg:grid-cols-[1fr_auto] lg:items-end">
          <div
            style={{
              transform:
                "translate3d(calc(var(--px, 0) * 8px), calc(var(--py, 0) * 6px + var(--sp, 0) * 90px), 0)",
            }}
          >
            <p
              className="soft-rise text-lg font-medium text-accent sm:text-xl"
              style={{ "--d": "0.9s" } as CSSProperties}
            >
              Une famille, toute l'année
            </p>
            <h1
              className="soft-rise display-lit mt-3 text-[clamp(3.6rem,14vw,10rem)] font-extrabold leading-[0.82] tracking-[-0.045em]"
              style={{ "--d": "1.1s" } as CSSProperties}
            >
              Mahol
              <br />
              Ma Ndap
            </h1>
            <p
              className="soft-rise mt-6 max-w-md text-lg leading-relaxed text-night-foreground/80"
              style={{ "--d": "1.5s" } as CSSProperties}
            >
              On se reçoit chez les uns et les autres, on part au camp chaque mois d'août, et la
              Parole se partage au quotidien.
            </p>
          </div>

          <aside
            aria-label="Nos prochains rendez-vous"
            className="soft-rise glass-night w-full rounded-[1.75rem] p-2 lg:w-[22rem]"
            style={{ "--d": "1.9s" } as CSSProperties}
          >
            <Link
              to="/association"
              className="press group block rounded-[1.35rem] p-4 hover:bg-white/5"
            >
              <span className="flex items-center gap-2 text-sm text-night-foreground/70">
                <CalendarHeart className="size-4 text-accent" /> Prochaine réception
              </span>
              {next ? (
                <>
                  <span className="mt-1.5 block font-display text-2xl font-bold leading-tight">
                    Chez {next.host_name}
                  </span>
                  <span className="mt-1 block text-sm text-night-foreground/75">
                    {formatReceptionDate(next.reception_date)}
                    {next.start_time ? `, ${formatTime(next.start_time)}` : ""}
                    {next.place ? ` à ${next.place}` : ""}
                  </span>
                </>
              ) : (
                <span className="mt-1.5 block font-display text-2xl font-bold leading-tight">
                  {receptions.isPending ? "Chargement…" : "Bientôt annoncée"}
                </span>
              )}
            </Link>
            <div className="mx-4 border-t border-dashed border-white/15" />
            <Link
              to="/camp"
              className="press group flex items-end justify-between gap-4 rounded-[1.35rem] p-4 hover:bg-white/5"
            >
              <span>
                <span className="flex items-center gap-2 text-sm text-night-foreground/70">
                  <Tent className="size-4 text-accent" /> Camp Balal ba Bilong
                </span>
                <span className="mt-1.5 block font-display text-3xl font-extrabold leading-none tracking-tight text-accent">
                  24–30 août
                </span>
                <span className="mt-2 flex items-center gap-1.5 text-sm text-night-foreground/75">
                  <MapPin className="size-3.5" /> Mbalmayo, quartier Obeck
                </span>
              </span>
              <ArrowRight className="mb-1 size-5 shrink-0 text-night-foreground/60 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" />
            </Link>
          </aside>
        </div>
      </header>

      <RubriqueIndex />

      <LatestTeachings />

      <MemoryStrip />

      <SiteFooter />
    </div>
  );
}
