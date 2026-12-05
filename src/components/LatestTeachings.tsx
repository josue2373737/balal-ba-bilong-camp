import type { CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { excerpt, listPublished } from "@/lib/teachings";
import { cn } from "@/lib/utils";

const tilts = [-1.6, 1.2, -0.6];

export function LatestTeachings() {
  const q = useQuery({ queryKey: ["teachings"], queryFn: listPublished });
  const latest = [...(q.data ?? [])]
    .sort((a, b) => (b.published_at ?? "").localeCompare(a.published_at ?? ""))
    .slice(0, 3);

  return (
    <section className="relative overflow-hidden bg-secondary py-24 md:py-32">
      {/* lumière d'aube sur la page */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-40 -top-40 size-[36rem] rounded-full bg-accent/25 blur-3xl"
      />
      <div
        className={cn(
          "relative mx-auto grid max-w-7xl gap-14 px-5 sm:px-8 lg:gap-20",
          latest.length > 0 && "lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]",
        )}
      >
        <div className="lg:sticky lg:top-24 lg:self-start">
          <h2 className="max-w-md text-4xl leading-[1.02] text-foreground sm:text-5xl">
            Les enseignements, jour après jour
          </h2>
          <p className="scripture mt-6 max-w-md border-l-2 border-accent pl-5 text-xl text-foreground/85">
            « Ta parole est une lampe à mes pieds, et une lumière sur mon sentier. »
            <span className="mt-1 block font-sans text-sm not-italic text-muted-foreground">
              Psaume 119.105
            </span>
          </p>
          <p className="mt-6 max-w-md text-lg text-foreground/75">
            Les encadreurs partagent la Parole chaque jour, à la voix et par écrit. Lisez, aimez et
            partagez votre méditation.
          </p>
          <Link
            to="/enseignements"
            className="press mt-8 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3.5 font-semibold text-primary-foreground shadow-[0_14px_30px_-12px_var(--color-primary)] hover:bg-primary/90"
          >
            Lire les enseignements <ArrowRight className="size-4" />
          </Link>
        </div>

        {latest.length > 0 && (
          <ul className="space-y-6">
            {latest.map((t, i) => (
              <li
                key={t.id}
                className="reveal"
                style={{ "--r": `${tilts[i]}deg` } as CSSProperties}
              >
                <Link
                  to="/enseignements/$id"
                  params={{ id: t.id }}
                  className="group relative block rounded-[1.25rem] bg-card p-7 shadow-[0_1px_0_oklch(1_0_0)_inset,0_30px_50px_-34px_var(--color-primary)] transition-[rotate,transform,box-shadow] duration-500 [rotate:var(--r)] hover:-translate-y-1 hover:[rotate:0deg] motion-reduce:transition-none sm:p-9"
                >
                  <span className="flex items-baseline justify-between gap-4">
                    <span className="font-display text-sm font-bold text-primary">
                      {t.context === "camp" ? `Jour ${t.day_number}` : "Hors camp"}
                    </span>
                    {t.verse_ref && (
                      <span className="scripture text-right text-primary">{t.verse_ref}</span>
                    )}
                  </span>
                  <h3 className="mt-3 text-2xl leading-tight text-foreground sm:text-3xl">
                    {t.title}
                  </h3>
                  {t.body && <p className="mt-3 text-foreground/75">{excerpt(t.body, 160)}</p>}
                  <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
                    <span className="gold-underline">Lire la méditation</span>
                    <ArrowRight className="size-4 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
