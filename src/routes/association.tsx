import { useRef, useState, type CSSProperties } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarHeart, FolderKanban, MessageCircle, Wallet } from "lucide-react";

import { FloatingPrints, type FloatingPrint } from "@/components/immersive/FloatingPrints";
import { MeditationSpace } from "@/components/association/MeditationSpace";
import { MembersWord } from "@/components/association/MembersDialog";
import { FinancesPanel } from "@/components/association/FinancesPanel";
import { ProjectsPanel } from "@/components/association/ProjectsPanel";
import { ReceptionCard } from "@/components/ReceptionCard";
import { SiteFooter } from "@/components/SiteFooter";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useParallax } from "@/hooks/use-parallax";
import { listReceptions, splitReceptions } from "@/lib/receptions";

export const Route = createFileRoute("/association")({
  head: () => ({
    meta: [
      { title: "Association Mahol Ma Ndap | Rencontres, projets et méditation" },
      {
        name: "description",
        content:
          "L'association Mahol Ma Ndap : ses objectifs, ses membres, le verset du jour partagé par les encadreurs, les rencontres, les finances et les projets.",
      },
    ],
  }),
  component: AssociationPage,
});

const W = 960 / 432;

/** Même mise en scène que l'accueil, avec un autre choix de photos. */
const heroPrints: FloatingPrint[] = [
  { src: "/photos/p3.jpg", ratio: W, x: 24, y: 10, w: 12, depth: 0.15, rot: 6 },
  { src: "/photos/p5.jpg", ratio: W, x: 41, y: 5, w: 11, depth: 0.3, rot: -4 },
  {
    src: "/photos/p6.jpg",
    ratio: W,
    x: 50,
    y: 17,
    w: 30,
    m: { x: 8, y: 12, w: 78 },
    depth: 0.55,
    rot: 2.5,
  },
  {
    src: "/photos/p8.jpg",
    ratio: W,
    x: 78,
    y: 8,
    w: 19,
    m: { x: 56, y: 2, w: 40 },
    depth: 0.75,
    rot: -4,
  },
  {
    src: "/photos/famille.jpg",
    ratio: 4 / 3,
    x: 79,
    y: 42,
    w: 19,
    m: { x: 3, y: 56, w: 44 },
    depth: 0.9,
    rot: 5,
  },
  {
    src: "/photos/p7.jpg",
    ratio: W,
    x: 55,
    y: 62,
    w: 18,
    m: { x: 53, y: 63, w: 43 },
    depth: 1,
    rot: -6,
  },
];

// Objectifs de l'association : texte à faire valider par le bureau.
const objectifs = [
  {
    titre: "Se retrouver",
    texte: "Se recevoir à tour de rôle dans les familles, pour que personne ne reste seul.",
  },
  {
    titre: "Grandir dans la Parole",
    texte:
      "Méditer ensemble chaque jour et organiser chaque mois d'août le camp biblique Balal ba Bilong.",
  },
  {
    titre: "S'entraider",
    texte: "Mettre nos moyens en commun pour soutenir chaque famille dans les moments importants.",
  },
  {
    titre: "Bâtir ensemble",
    texte: "Porter des projets utiles à l'association et à ceux qui nous entourent.",
  },
];

type Section = "rencontres" | "finances" | "projets";
const sections: { id: Section; label: string; icon: typeof CalendarHeart; hint: string }[] = [
  { id: "rencontres", label: "Rencontres", icon: CalendarHeart, hint: "Qui reçoit, quand et où" },
  { id: "finances", label: "Finances", icon: Wallet, hint: "Comptes, intérêts, dettes" },
  { id: "projets", label: "Projets", icon: FolderKanban, hint: "Ce que nous bâtissons" },
];

function AssociationPage() {
  const hero = useRef<HTMLElement>(null);
  useParallax(hero);
  const [section, setSection] = useState<Section>("rencontres");

  function goTo(s: Section) {
    setSection(s);
    document.getElementById("sous-parties")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="min-h-screen bg-background">
      <header
        ref={hero}
        className="night-stage grain relative isolate flex min-h-[92svh] flex-col justify-end overflow-hidden"
      >
        <FloatingPrints prints={heroPrints} className="max-md:bottom-auto max-md:h-[52svh]" />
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

        <div className="relative z-20 mx-auto grid w-full max-w-7xl gap-8 px-5 pb-10 pt-[46svh] sm:px-8 md:pb-16 md:pt-40 lg:grid-cols-[1fr_auto] lg:items-end">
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
              L'association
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
              Une famille qui se reçoit, qui médite la Parole et qui bâtit ensemble.
            </p>
          </div>

          <nav
            aria-label="Rubriques de l'association"
            className="soft-rise glass-night w-full rounded-[1.75rem] p-2 lg:w-[22rem]"
            style={{ "--d": "1.9s" } as CSSProperties}
          >
            {sections.map(({ id, label, icon: Icon, hint }, i) => (
              <div key={id}>
                {i > 0 && <div className="mx-4 border-t border-dashed border-white/15" />}
                <button
                  type="button"
                  onClick={() => goTo(id)}
                  className="press group flex w-full items-center justify-between gap-4 rounded-[1.35rem] p-4 text-left hover:bg-white/5"
                >
                  <span>
                    <span className="flex items-center gap-2 font-display text-xl font-bold">
                      <Icon className="size-4 text-accent" /> {label}
                    </span>
                    <span className="mt-0.5 block text-sm text-night-foreground/70">{hint}</span>
                  </span>
                  <ArrowRight className="size-5 shrink-0 text-night-foreground/60 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" />
                </button>
              </div>
            ))}
          </nav>
        </div>
      </header>

      {/* Présentation et objectifs */}
      <section
        aria-labelledby="presentation"
        className="mx-auto max-w-6xl px-5 pb-12 pt-20 sm:px-8 md:pt-28"
      >
        <div className="grid gap-12 md:grid-cols-[1fr_1.15fr] md:gap-16">
          <div>
            <p className="text-lg font-medium text-primary">Qui sommes-nous</p>
            <h2
              id="presentation"
              className="mt-2 text-[clamp(2.2rem,5vw,3.6rem)] leading-[0.95] text-foreground"
            >
              Une association, une famille
            </h2>
            <p className="mt-6 text-lg leading-relaxed text-foreground/80">
              Mahol Ma Ndap rassemble des familles unies par la foi et l'amitié. Tout au long de
              l'année, ses <MembersWord /> se reçoivent les uns chez les autres, partagent la Parole
              et portent ensemble les projets de l'association, dont le camp biblique Balal ba
              Bilong.
            </p>
          </div>
          <ol className="grid gap-x-8 gap-y-7 sm:grid-cols-2">
            {objectifs.map((o, i) => (
              <li key={o.titre} className="reveal border-t-2 border-accent pt-4">
                <span className="font-display text-sm font-bold tabular-nums text-primary">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <p className="mt-1 font-display text-xl font-bold text-foreground">{o.titre}</p>
                <p className="mt-1.5 text-foreground/75">{o.texte}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Espace de partage et de méditation */}
      <MeditationSpace />

      {/* Sous-parties */}
      <main id="sous-parties" className="mx-auto max-w-6xl scroll-mt-6 px-5 pb-24 pt-20 sm:px-8">
        <Tabs value={section} onValueChange={(v) => setSection(v as Section)}>
          <TabsList className="sticky top-[4.25rem] z-30 h-auto w-full justify-between gap-0.5 sm:top-4 sm:w-auto sm:justify-start sm:gap-1">
            {sections.map(({ id, label, icon: Icon }) => (
              <TabsTrigger key={id} value={id} className="gap-1.5 px-3.5 sm:gap-2 sm:px-6">
                <Icon className="size-4" /> {label}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="rencontres" className="mt-10">
            <Rencontres />
          </TabsContent>
          <TabsContent value="finances" className="mt-10">
            <h2 className="sr-only">Finances</h2>
            <FinancesPanel />
          </TabsContent>
          <TabsContent value="projets" className="mt-10">
            <h2 className="sr-only">Projets</h2>
            <ProjectsPanel />
          </TabsContent>
        </Tabs>
      </main>
      <SiteFooter />
    </div>
  );
}

function Rencontres() {
  const q = useQuery({ queryKey: ["receptions"], queryFn: listReceptions });
  const { upcoming, past } = splitReceptions(q.data ?? []);
  const [next, ...later] = upcoming;

  return (
    <>
      <section aria-labelledby="prochaine">
        <h2 id="prochaine" className="text-3xl text-foreground sm:text-4xl">
          Prochaine rencontre
        </h2>
        {q.isPending && (
          <div className="mt-6 h-44 max-w-2xl animate-pulse rounded-[1.25rem] bg-secondary" />
        )}
        {q.isError && (
          <p role="alert" className="mt-6 text-destructive">
            Le calendrier n'a pas pu être chargé. Réessayez dans un instant.
          </p>
        )}
        {q.data && !next && (
          <p className="mt-6 rounded-[1.25rem] border border-dashed border-foreground/20 p-8 text-muted-foreground">
            La prochaine rencontre sera annoncée ici très bientôt.
          </p>
        )}
        {next && (
          <div className="soft-rise mt-6 max-w-2xl">
            <ReceptionCard r={next} highlight />
          </div>
        )}
      </section>

      <div className="mt-16 grid gap-16 lg:grid-cols-2">
        {later.length > 0 && (
          <section aria-labelledby="ensuite">
            <h2 id="ensuite" className="text-2xl text-foreground">
              Ensuite
            </h2>
            <ol className="relative mt-6 space-y-4 before:absolute before:bottom-6 before:left-[52px] before:top-6 before:w-px before:bg-primary/20">
              {later.map((r) => (
                <li key={r.id} className="reveal relative">
                  <ReceptionCard r={r} />
                </li>
              ))}
            </ol>
          </section>
        )}
        {past.length > 0 && (
          <section aria-labelledby="passees">
            <h2 id="passees" className="text-2xl text-foreground">
              Rencontres passées
            </h2>
            <ul className="mt-6 divide-y divide-foreground/10">
              {past.map((r) => (
                <li key={r.id}>
                  <ReceptionCard r={r} past />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <section className="night-stage grain relative mt-20 overflow-hidden rounded-[2rem] p-8 sm:p-12">
        <div className="relative grid items-center gap-8 md:grid-cols-[1fr_auto]">
          <div>
            <h2 className="text-3xl sm:text-4xl">Vous souhaitez recevoir l'association ?</h2>
            <p className="mt-3 max-w-prose text-night-foreground/80">
              Écrivez-nous sur WhatsApp pour proposer une date : nous l'ajouterons au calendrier.
            </p>
          </div>
          <a
            href="https://wa.me/237678672027"
            className="press inline-flex w-fit items-center gap-2 rounded-full bg-accent px-6 py-3.5 font-semibold text-accent-foreground shadow-[0_16px_34px_-14px_var(--color-accent)]"
          >
            <MessageCircle className="size-5" /> Écrire sur WhatsApp
          </a>
        </div>
      </section>
    </>
  );
}
