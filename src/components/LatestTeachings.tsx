import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { excerpt, listPublished } from "@/lib/teachings";

export function LatestTeachings() {
  const q = useQuery({ queryKey: ["teachings"], queryFn: listPublished });
  const latest = [...(q.data ?? [])].sort((a, b) => (b.published_at ?? "").localeCompare(a.published_at ?? "")).slice(0, 3);

  return (
    <section className="bg-secondary/40 py-24">
      <div className="mx-auto max-w-6xl px-6">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-sm font-medium uppercase tracking-wide text-muted-foreground">La Parole au cœur du camp</p>
            <h2 className="mt-2 max-w-2xl text-4xl leading-[1.05] text-foreground sm:text-5xl">Les enseignements, jour après jour</h2>
            <p className="mt-4 max-w-prose text-lg text-foreground/80">Les encadreurs partagent la Parole chaque jour. Retrouvez leurs explications à la voix et par écrit, aimez-les et partagez votre méditation.</p>
          </div>
          <Button asChild size="lg"><Link to="/enseignements">Lire les enseignements <ArrowRight /></Link></Button>
        </div>

        {latest.length > 0 && (
          <ul className="mt-12 grid gap-5 md:grid-cols-3">
            {latest.map((t) => (
              <li key={t.id}>
                <Link to="/enseignements/$id" params={{ id: t.id }} className="lift flex h-full flex-col rounded-md border border-border bg-card p-6 shadow-soft transition hover:border-primary">
                  <span className="inline-flex w-fit items-center gap-1 rounded-full bg-accent px-3 py-1 text-sm font-medium text-accent-foreground"><BookOpen className="size-4" /> Jour {t.day_number}</span>
                  <h3 className="mt-4 text-2xl text-foreground">{t.title}</h3>
                  {t.verse_ref && <p className="mt-1 text-sm font-medium text-primary">{t.verse_ref}</p>}
                  {t.body && <p className="mt-3 text-foreground/80">{excerpt(t.body, 140)}</p>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
