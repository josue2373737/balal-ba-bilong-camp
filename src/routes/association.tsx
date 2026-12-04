import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";
import { ArrowRight, CalendarHeart, FolderKanban, Lock, Mic, Wallet } from "lucide-react";

import { FloatingPrints, type FloatingPrint } from "@/components/immersive/FloatingPrints";
import { MeditationSpace } from "@/components/association/MeditationSpace";
import { MembersWord } from "@/components/association/MembersDialog";
import { FinancesPanel } from "@/components/association/FinancesPanel";
import { ProjectsPanel } from "@/components/association/ProjectsPanel";
import { RencontresPanel } from "@/components/association/RencontresPanel";
import { SiteFooter } from "@/components/SiteFooter";
import { MemberLoginForm } from "@/components/EntryGate";
import { ReceptionsAdmin } from "@/components/ReceptionsAdmin";
import { FinanceAdmin } from "@/components/association/AssociationAdmin";
import { useAccess } from "@/lib/access";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useParallax } from "@/hooks/use-parallax";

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
  const { ready, isMember } = useAccess();
  if (!ready) return <div className="min-h-screen bg-background" />;
  return isMember ? <AssociationContent /> : <MembersOnly />;
}

/** La famille connectée avec le code familial voit cet écran à la place de l'Association. */
function MembersOnly() {
  return (
    <div className="night-stage grain flex min-h-[calc(100svh-3.5rem)] items-center justify-center px-5 py-16 lg:min-h-screen">
      <div className="w-full max-w-md rounded-[1.75rem] bg-card p-7 text-center text-foreground shadow-[0_40px_90px_-40px_var(--color-primary)] sm:p-9">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-primary text-primary-foreground">
          <Lock className="size-6" />
        </span>
        <h1 className="mt-4 text-3xl">Réservé aux membres</h1>
        <p className="mt-2 text-foreground/75">
          Les rencontres, les finances et les projets de Mahol Ma Ndap sont réservés aux membres de
          l'association.
        </p>
        <div className="mt-6">
          <MemberLoginForm hint="Vous êtes membre ? Connectez-vous avec l'identifiant et le PIN reçus de l'administrateur." />
        </div>
      </div>
    </div>
  );
}

/** Outils réservés au bureau, sous chaque rubrique. */
function BureauTools({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group mt-14 rounded-[1.5rem] border border-dashed border-primary/30 bg-secondary/40 p-5 sm:p-6">
      <summary className="cursor-pointer list-none font-display text-lg font-bold text-primary">
        {title}{" "}
        <span className="font-sans text-sm font-normal text-muted-foreground group-open:hidden">
          · ouvrir
        </span>
      </summary>
      <div className="mt-5">{children}</div>
    </details>
  );
}

function AssociationContent() {
  const { can } = useAccess();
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
      {can("encadreur") && (
        <p className="mx-auto mt-4 max-w-6xl px-5 sm:px-8">
          <Link
            to="/enseignant"
            className="inline-flex items-center gap-2 text-sm font-medium text-primary underline underline-offset-4"
          >
            <Mic className="size-4" /> Publier le verset du jour
          </Link>
        </p>
      )}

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
            <RencontresPanel />
            {can("secretaire") && (
              <BureauTools title="Secrétariat : gérer les rencontres, bilans et souvenirs">
                <ReceptionsAdmin />
              </BureauTools>
            )}
          </TabsContent>
          <TabsContent value="finances" className="mt-10">
            <h2 className="sr-only">Finances</h2>
            <FinancesPanel />
            {can("tresorier") && (
              <BureauTools title="Trésorerie : saisir les comptes, intérêts et dettes">
                <FinanceAdmin />
              </BureauTools>
            )}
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
