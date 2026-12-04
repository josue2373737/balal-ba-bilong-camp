import type { CSSProperties } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CalendarHeart,
  Images,
  MapPin,
  Tent,
} from "lucide-react";

import { LatestTeachings } from "@/components/LatestTeachings";
import { ReceptionCard } from "@/components/ReceptionCard";
import { SiteFooter } from "@/components/SiteFooter";
import { listReceptions, splitReceptions } from "@/lib/receptions";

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

const rubriques = [
  {
    to: "/association",
    icon: CalendarHeart,
    title: "L'association",
    text: "Qui reçoit, quand et où : le calendrier des réceptions de l'année.",
  },
  {
    to: "/camp",
    icon: Tent,
    title: "Camp biblique",
    text: "Balal ba Bilong, une semaine de communion chaque mois d'août.",
  },
  {
    to: "/enseignements",
    icon: BookOpen,
    title: "Enseignements",
    text: "La Parole expliquée par les encadreurs, à écouter et à lire.",
  },
  {
    to: "/photos",
    icon: Images,
    title: "Photos et souvenirs",
    text: "Les moments partagés, et votre album personnel.",
  },
] as const;

function Home() {
  const receptions = useQuery({ queryKey: ["receptions"], queryFn: listReceptions });
  const next = splitReceptions(receptions.data ?? []).upcoming[0];

  return (
    <div className="min-h-screen bg-background">
      <header className="relative flex min-h-[88svh] items-end overflow-hidden">
        <img
          src="/photos/famille.jpg"
          alt="Photo de famille des membres de Mahol Ma Ndap"
          className="dawn-photo absolute inset-0 size-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-foreground/95 via-foreground/55 to-foreground/10" />
        <div aria-hidden="true" className="dawn-glow pointer-events-none absolute inset-0" />
        <div className="absolute left-6 top-6 z-10 rounded-xl bg-background px-4 py-3 shadow-soft">
          <img src="/photos/logo.jpg" alt="Logo Mahol Ma Ndap" className="h-10 w-auto sm:h-12" />
        </div>

        <div className="relative mx-auto w-full max-w-6xl px-6 pb-14 pt-32 lg:pb-20">
          <p
            className="soft-rise text-2xl font-semibold text-accent sm:text-3xl"
            style={{ "--d": "0.5s" } as CSSProperties}
          >
            Association
          </p>
          <h1
            className="soft-rise mt-2 text-[clamp(3.25rem,13vw,8.5rem)] font-extrabold leading-[0.9] text-background"
            style={{ "--d": "0.9s" } as CSSProperties}
          >
            Mahol
            <br />
            Ma Ndap
          </h1>
          <p
            className="soft-rise mt-6 max-w-lg text-lg text-background/90"
            style={{ "--d": "1.4s" } as CSSProperties}
          >
            Une famille qui se retrouve toute l'année : réceptions chez les uns et les autres, camp
            biblique chaque été, et la Parole partagée au quotidien.
          </p>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-6 py-20">
        <h2 className="text-sm font-medium uppercase tracking-wide text-muted-foreground">
          Nos prochains rendez-vous
        </h2>
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <div>
            {next ? (
              <ReceptionCard r={next} highlight />
            ) : (
              <article className="h-full rounded-md rounded-tl-[2.5rem] bg-accent p-6 text-accent-foreground shadow-soft">
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <CalendarHeart className="size-4" /> Prochaine réception
                </p>
                <p className="mt-3 font-display text-2xl font-bold leading-tight">
                  {receptions.isPending ? "Chargement…" : "Bientôt annoncée"}
                </p>
              </article>
            )}
            <Link
              to="/association"
              className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              Tout le calendrier <ArrowRight className="size-4" />
            </Link>
          </div>
          <div>
            <article className="rounded-md border border-border bg-card p-6 shadow-soft">
              <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <CalendarDays className="size-4" /> Camp biblique Balal ba Bilong
              </p>
              <p className="mt-3 font-display text-4xl font-extrabold leading-none tracking-tight text-foreground">
                24–30 août
              </p>
              <p className="mt-3 flex items-center gap-2 font-medium text-foreground/80">
                <MapPin className="size-4 shrink-0" /> Mbalmayo, quartier Obeck
              </p>
            </article>
            <Link
              to="/camp"
              className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              Découvrir le camp <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-24">
        <h2 className="max-w-3xl text-4xl leading-[1.05] text-foreground sm:text-5xl">
          Tout Mahol, au même endroit
        </h2>
        <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {rubriques.map(({ to, icon: Icon, title, text }) => (
            <li key={to}>
              <Link
                to={to}
                className="lift group flex h-full flex-col rounded-md border border-border bg-card p-6 shadow-soft transition hover:border-primary"
              >
                <span className="flex size-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
                  <Icon className="size-6" />
                </span>
                <span className="mt-5 font-display text-2xl font-bold text-foreground">
                  {title}
                </span>
                <span className="mt-2 flex-1 text-foreground/75">{text}</span>
                <ArrowRight className="mt-5 size-5 text-primary transition-transform group-hover:translate-x-1 motion-reduce:transition-none" />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <LatestTeachings />

      <SiteFooter />
    </div>
  );
}
