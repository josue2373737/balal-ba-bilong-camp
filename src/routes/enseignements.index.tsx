import { useState, type CSSProperties } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Heart } from "lucide-react";
import { SiteFooter } from "@/components/SiteFooter";
import { AnnouncementsFloat } from "@/components/Announcements";
import { LiveCard } from "@/components/LiveBanner";
import { MeditationSpace } from "@/components/association/MeditationSpace";
import {
  CONTEXT_LABEL,
  excerpt,
  formatDate,
  listPublished,
  type Teaching,
  type TeachingContext,
} from "@/lib/teachings";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/enseignements/")({
  head: () => ({
    meta: [
      { title: "Enseignements | Camp Biblique Balal ba Bilong" },
      {
        name: "description",
        content:
          "Les enseignements du camp biblique : méditations, versets et explications des encadreurs, jour après jour.",
      },
      { property: "og:title", content: "Enseignements du camp | Balal ba Bilong" },
    ],
  }),
  component: TeachingsPage,
});

function TeachingsPage() {
  const q = useQuery({ queryKey: ["teachings"], queryFn: listPublished });
  const [context, setContext] = useState<TeachingContext>("camp");
  const shown = (q.data ?? []).filter((t) => t.context === context);
  if (context === "hors_camp") {
    shown.sort((a, b) =>
      (b.published_at ?? b.created_at).localeCompare(a.published_at ?? a.created_at),
    );
  }
  const byEdition = new Map<number, Teaching[]>();
  shown.forEach((t) =>
    byEdition.set(t.edition_year, [...(byEdition.get(t.edition_year) ?? []), t]),
  );
  const countOf = (c: TeachingContext) => (q.data ?? []).filter((t) => t.context === c).length;

  return (
    <div className="min-h-screen bg-background">
      <header className="night-stage grain relative overflow-hidden">
        <div className="relative mx-auto max-w-4xl px-5 pb-16 pt-16 sm:px-8 md:pb-20 md:pt-24">
          <p className="soft-rise text-lg font-medium text-accent">Camp biblique · Enseignements</p>
          <h1
            className="soft-rise display-lit mt-3 text-[clamp(2.8rem,8vw,5.5rem)] font-extrabold leading-[0.9] tracking-[-0.04em]"
            style={{ "--d": "0.15s", "--lit-line": "0.9em" } as CSSProperties}
          >
            La Parole,
            <br />
            jour après jour
          </h1>
          <p
            className="soft-rise scripture mt-8 max-w-xl text-xl text-night-foreground/90"
            style={{ "--d": "0.35s" } as CSSProperties}
          >
            « Ta parole est une lampe à mes pieds, et une lumière sur mon sentier. »
            <span className="mt-1 block font-sans text-sm not-italic text-night-foreground/60">
              Psaume 119.105
            </span>
          </p>
          <p
            className="soft-rise mt-6 max-w-prose text-lg text-night-foreground/75"
            style={{ "--d": "0.45s" } as CSSProperties}
          >
            Chaque jour, les encadreurs partagent la Parole. Retrouvez ici leurs explications,
            lisez-les, aimez-les et partagez votre méditation.
          </p>
        </div>
      </header>

      <div className="-mt-8 relative z-10">
        <MeditationSpace kind="camp" />
      </div>

      <main className="mx-auto max-w-4xl px-5 pb-32 pt-12 sm:px-8">
        <LiveCard />
        <div
          role="tablist"
          aria-label="Type d'enseignements"
          className="mb-10 inline-grid grid-cols-2 gap-1 rounded-full bg-secondary p-1"
        >
          {(Object.keys(CONTEXT_LABEL) as TeachingContext[]).map((c) => (
            <button
              key={c}
              type="button"
              role="tab"
              aria-selected={context === c}
              onClick={() => setContext(c)}
              className={cn(
                "press rounded-full px-4 py-2 text-sm font-medium transition-colors sm:px-6",
                context === c
                  ? "bg-primary text-primary-foreground shadow-soft"
                  : "text-foreground/70 hover:text-foreground",
              )}
            >
              {CONTEXT_LABEL[c]}
              {q.data && <span className="ml-1.5 opacity-70">{countOf(c)}</span>}
            </button>
          ))}
        </div>

        {q.isPending && (
          <div className="space-y-5">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-40 animate-pulse rounded-[1.25rem] bg-secondary" />
            ))}
          </div>
        )}
        {q.isError && (
          <p role="alert" className="text-destructive">
            Les enseignements n’ont pas pu être chargés. Réessayez dans un instant.
          </p>
        )}
        {q.data && !shown.length && (
          <p className="rounded-[1.25rem] border border-dashed border-foreground/20 p-10 text-center text-muted-foreground">
            {context === "camp"
              ? "Les enseignements du camp seront publiés bientôt."
              : "Les enseignements de l'année, hors camp, seront publiés ici."}
          </p>
        )}

        {[...byEdition.entries()].map(([year, items]) => (
          <section key={year} className="mb-16" aria-labelledby={`edition-${year}`}>
            <h2
              id={`edition-${year}`}
              className="flex items-baseline gap-4 text-2xl text-foreground"
            >
              {context === "camp" ? `Édition ${year}` : year}
              <span className="h-px flex-1 bg-foreground/15" />
              <span className="text-base font-medium text-muted-foreground">
                {items.length} {context === "camp" ? "jour" : "enseignement"}
                {items.length > 1 ? "s" : ""}
              </span>
            </h2>
            <ol className="mt-6 space-y-5">
              {items.map((t, i) => (
                <li key={t.id} className="reveal">
                  <Link
                    to="/enseignements/$id"
                    params={{ id: t.id }}
                    className="group grid grid-cols-[auto_1fr] gap-x-6 rounded-[1.25rem] bg-card p-6 shadow-[0_1px_0_oklch(1_0_0)_inset,0_26px_44px_-34px_var(--color-primary)] transition-[transform,rotate] duration-500 hover:-translate-y-1 motion-reduce:transition-none sm:p-8"
                    style={{ rotate: `${i % 2 ? 0.4 : -0.4}deg` }}
                  >
                    <span className="row-span-3 flex size-16 flex-col items-center justify-center rounded-2xl bg-secondary font-display leading-none text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                      {context === "camp" ? (
                        <>
                          <span className="text-xs font-semibold">Jour</span>
                          <span className="text-2xl font-extrabold">{t.day_number}</span>
                        </>
                      ) : (
                        <DateBadge iso={t.published_at ?? t.created_at} />
                      )}
                    </span>
                    <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <span className="text-2xl font-display font-bold leading-tight text-foreground">
                        {t.title}
                      </span>
                      <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
                        <Heart className="size-4" /> {t.likes_count}
                      </span>
                    </span>
                    {t.verse_ref && (
                      <span className="scripture mt-1 text-primary">{t.verse_ref}</span>
                    )}
                    <span className="col-start-2">
                      {t.body && (
                        <span className="mt-3 block text-foreground/75">{excerpt(t.body)}</span>
                      )}
                      {t.author_name && (
                        <span className="mt-3 block text-sm text-muted-foreground">
                          Par {t.author_name}
                        </span>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </main>
      <SiteFooter />
      <AnnouncementsFloat />
    </div>
  );
}

function DateBadge({ iso }: { iso: string }) {
  const d = new Date(iso);
  return (
    <>
      <span className="text-2xl font-extrabold">{d.getDate()}</span>
      <span className="text-xs font-semibold">
        {d.toLocaleDateString("fr-FR", { month: "short" }).replace(".", "")}
      </span>
      <span className="sr-only">{formatDate(iso)}</span>
    </>
  );
}
