import { useRef, type CSSProperties } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  BookOpen,
  HeartHandshake,
  Users,
  Sparkles,
  MapPin,
  CalendarDays,
  Images,
  ArrowRight,
  ScanFace,
} from "lucide-react";

import { LatestTeachings } from "@/components/LatestTeachings";
import { SiteFooter } from "@/components/SiteFooter";
import { FloatingPrints, type FloatingPrint } from "@/components/immersive/FloatingPrints";
import { useParallax } from "@/hooks/use-parallax";
import { useTilt } from "@/hooks/use-tilt";

export const Route = createFileRoute("/camp")({
  head: () => ({
    meta: [
      { title: "Camp biblique Balal ba Bilong | Mahol Ma Ndap" },
      {
        name: "description",
        content:
          "Camp Biblique Balal ba Bilong organisé par Mahol Ma Ndap — Mbalmayo, quartier Obeck, du 24 au 30 août. Communion, prière et édification spirituelle.",
      },
      { property: "og:title", content: "Camp Biblique Balal ba Bilong | Mahol Ma Ndap" },
      {
        property: "og:description",
        content:
          "Une semaine de communion, de prière et d'étude de la Bible à Mbalmayo, du 24 au 30 août.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CampPage,
});

const objectifs = [
  { icon: BookOpen, text: "Approfondir la foi par l'étude de la Bible" },
  { icon: Users, text: "Créer des liens fraternels durables" },
  { icon: Sparkles, text: "Former et affermir la jeunesse" },
  { icon: HeartHandshake, text: "Vivre des temps de prière et d'intercession" },
];

const W = 960 / 432;
const campPrints: FloatingPrint[] = [
  { src: "/photos/p3.jpg", ratio: W, x: 58, y: 6, w: 14, depth: 0.2, rot: 6 },
  {
    src: "/photos/p4.jpg",
    ratio: W,
    x: 47,
    y: 18,
    w: 30,
    m: { x: 6, y: 10, w: 70 },
    depth: 0.6,
    rot: -3,
  },
  {
    src: "/photos/p7.jpg",
    ratio: W,
    x: 74,
    y: 30,
    w: 22,
    m: { x: 50, y: 46, w: 46 },
    depth: 0.85,
    rot: 4,
  },
  { src: "/photos/p2.jpg", ratio: W, x: 26, y: 6, w: 12, depth: 0.15, rot: -6 },
];

function CampPage() {
  const hero = useRef<HTMLElement>(null);
  useParallax(hero);
  const tilt = useTilt(6);

  return (
    <div className="min-h-screen bg-background">
      <header
        ref={hero}
        className="night-stage grain relative isolate flex min-h-[92svh] flex-col justify-end overflow-hidden"
      >
        <FloatingPrints prints={campPrints} className="max-md:bottom-auto max-md:h-[50svh]" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 bg-[linear-gradient(to_top,var(--color-night)_20%,transparent_58%)] md:bg-[linear-gradient(to_right,var(--color-night)_24%,transparent_60%)]"
        />

        <div className="relative z-20 mx-auto flex w-full max-w-7xl flex-col gap-10 px-5 pb-12 pt-[46svh] sm:px-8 md:pt-32 lg:flex-row lg:items-end lg:justify-between lg:pb-16">
          <div
            style={{
              transform: "translate3d(calc(var(--px, 0) * 8px), calc(var(--sp, 0) * 80px), 0)",
            }}
          >
            <h1>
              <span
                className="soft-rise block text-xl font-medium text-accent sm:text-2xl"
                style={{ "--d": "0.5s" } as CSSProperties}
              >
                Camp biblique
              </span>
              <span
                className="soft-rise display-lit mt-2 block text-[clamp(3.4rem,13vw,9.5rem)] font-extrabold leading-[0.84] tracking-[-0.045em]"
                style={{ "--d": "0.8s", "--lit-line": "0.84em" } as CSSProperties}
              >
                Balal
                <br />
                ba Bilong
              </span>
            </h1>
            <p
              className="soft-rise scripture mt-7 max-w-md text-xl text-night-foreground/90"
              style={{ "--d": "1.3s" } as CSSProperties}
            >
              « Venez à l'écart et reposez-vous un peu. »
              <span className="mt-1 block font-sans text-sm not-italic text-night-foreground/60">
                Marc 6.31
              </span>
            </p>
            <p
              className="soft-rise mt-4 max-w-md text-lg text-night-foreground/75"
              style={{ "--d": "1.5s" } as CSSProperties}
            >
              Une semaine pour respirer, prier et grandir ensemble dans la Parole. Organisé par
              Mahol Ma Ndap.
            </p>
          </div>

          <div
            className="soft-rise w-full shrink-0 lg:w-80"
            style={{ "--d": "1.9s" } as CSSProperties}
          >
            <div className="ticket p-7 shadow-[0_30px_60px_-30px_var(--color-accent)]">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <CalendarDays className="size-4" /> Prochaine édition
              </p>
              <p className="mt-2 font-display text-5xl font-extrabold leading-none tracking-tight">
                24–30 août
              </p>
              <p className="mt-5 flex items-center gap-2 border-t border-dashed border-accent-foreground/30 pt-4 font-medium">
                <MapPin className="size-4 shrink-0" /> Mbalmayo, quartier Obeck
              </p>
            </div>
            <Link
              to="/photos"
              className="press glass-night mt-3 flex w-full items-center justify-center gap-2 rounded-full px-6 py-3.5 font-semibold text-night-foreground"
            >
              <Images className="size-4" /> Voir les souvenirs du camp
            </Link>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-5 py-24 sm:px-8 md:py-32">
        <h2 className="max-w-3xl text-4xl leading-[1.02] text-foreground sm:text-6xl">
          Un lieu de communion, de partage et d'édification
        </h2>

        <div className="mt-16 grid items-start gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-20">
          <figure
            className="reveal-print relative mx-auto w-full max-w-lg"
            style={{ "--r": "-4deg" } as CSSProperties}
          >
            <div className="tilt print relative rotate-[-2deg]" {...tilt}>
              <img
                src="/photos/p5.jpg"
                alt="Mama Adèle en plein sport pendant le camp"
                loading="lazy"
                className="aspect-[4/3]"
              />
              <span className="tilt-glare" />
            </div>
            <figcaption className="mt-4 text-center text-sm text-muted-foreground">
              Mama Adèle en plein sport
            </figcaption>
          </figure>

          <div className="space-y-12">
            <article className="reveal">
              <h3 className="text-2xl text-foreground sm:text-3xl">Ce que c'est</h3>
              <p className="mt-4 max-w-prose text-lg text-foreground/80">
                Balal ba Bilong est un rendez-vous annuel où enfants, jeunes et aînés se retrouvent
                hors du quotidien. Pendant une semaine, on vit ensemble : louange au lever du jour,
                enseignements, ateliers, jeux et veillées. Un esprit simple de communion, de partage
                et d'édification spirituelle.
              </p>
            </article>

            <article className="reveal">
              <h3 className="text-2xl text-foreground sm:text-3xl">Ses objectifs</h3>
              <ul className="mt-6 grid gap-3 sm:grid-cols-2">
                {objectifs.map(({ icon: Icon, text }) => (
                  <li key={text} className="flex items-start gap-3 rounded-2xl bg-secondary p-4">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
                      <Icon className="size-5" />
                    </span>
                    <span className="pt-2 font-medium leading-snug text-foreground">{text}</span>
                  </li>
                ))}
              </ul>
            </article>
          </div>
        </div>
      </section>

      <section className="night-stage grain relative overflow-hidden py-24 md:py-32">
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 sm:px-8 lg:grid-cols-[1.1fr_1fr]">
          <div className="reveal">
            <h2 className="text-4xl leading-[1.02] sm:text-5xl">Son rôle</h2>
            <p className="mt-6 max-w-prose text-lg text-night-foreground/85">
              Le camp est un souffle pour la communauté : il accompagne spirituellement les
              participants, révèle des dons, forme de nouveaux serviteurs et resserre les liens
              entre familles et générations.
            </p>
            <p className="mt-4 max-w-prose text-lg text-night-foreground/85">
              Chacun repart affermi, avec des amitiés nouvelles et une foi vivante à partager autour
              de lui.
            </p>
          </div>
          <div className="relative h-72 sm:h-96">
            <span
              className="reveal-print print absolute left-0 top-4 w-[62%]"
              style={{ "--r": "-5deg", rotate: "-5deg" } as CSSProperties}
            >
              <img src="/photos/p6.jpg" alt="" loading="lazy" style={{ aspectRatio: W }} />
            </span>
            <span
              className="reveal-print print absolute bottom-4 right-0 w-[62%]"
              style={{ "--r": "4deg", rotate: "4deg" } as CSSProperties}
            >
              <img src="/photos/p1.jpg" alt="" loading="lazy" style={{ aspectRatio: W }} />
            </span>
          </div>
        </div>
      </section>

      <LatestTeachings />

      <section className="mx-auto max-w-7xl px-5 py-24 sm:px-8 md:py-32">
        <h2 className="max-w-2xl text-4xl leading-[1.02] text-foreground sm:text-5xl">
          Chaque édition laisse des souvenirs
        </h2>
        <div className="mt-12 grid gap-6 md:grid-cols-[1.4fr_1fr]">
          <Link
            to="/photos"
            className="tilt group relative block min-h-80 overflow-hidden rounded-[1.75rem] shadow-[0_40px_70px_-40px_var(--color-primary)]"
            {...tilt}
          >
            <img
              src="/photos/famille.jpg"
              alt=""
              loading="lazy"
              className="absolute inset-0 size-full object-cover transition-transform duration-700 group-hover:scale-105 motion-reduce:transition-none"
            />
            <span className="absolute inset-0 bg-gradient-to-t from-night/90 via-night/30 to-transparent" />
            <span className="tilt-glare" />
            <span className="absolute inset-x-0 bottom-0 p-7 text-night-foreground">
              <span className="block font-display text-3xl font-bold">L'édition précédente</span>
              <span className="mt-2 flex items-center gap-2 font-medium text-night-foreground/85">
                Photos, anecdotes et messages vocaux{" "}
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
              </span>
            </span>
          </Link>
          <div className="flex flex-col justify-between gap-6 rounded-[1.75rem] bg-secondary p-8">
            <div>
              <h3 className="text-2xl text-foreground sm:text-3xl">Retrouvez-vous en photo</h3>
              <p className="mt-3 text-foreground/80">
                Scannez votre visage pour créer votre album : toutes les photos où vous apparaissez
                y sont rangées automatiquement.
              </p>
            </div>
            <Link
              to="/albums"
              className="press inline-flex w-fit items-center gap-2 rounded-full bg-primary px-6 py-3.5 font-semibold text-primary-foreground hover:bg-primary/90"
            >
              <ScanFace className="size-5" /> Voir les albums
            </Link>
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
