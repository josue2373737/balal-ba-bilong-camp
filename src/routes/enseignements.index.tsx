import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, Heart } from "lucide-react";
import { excerpt, listPublished, type Teaching } from "@/lib/teachings";

export const Route = createFileRoute("/enseignements/")({
  head: () => ({
    meta: [
      { title: "Enseignements | Camp Biblique Balal ba Bilong" },
      { name: "description", content: "Les enseignements du camp biblique : méditations, versets et explications des encadreurs, jour après jour." },
      { property: "og:title", content: "Enseignements du camp | Balal ba Bilong" },
    ],
  }),
  component: TeachingsPage,
});

function TeachingsPage() {
  const q = useQuery({ queryKey: ["teachings"], queryFn: listPublished });
  const byEdition = new Map<number, Teaching[]>();
  q.data?.forEach((t) => byEdition.set(t.edition_year, [...(byEdition.get(t.edition_year) ?? []), t]));

  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <p className="text-sm font-medium uppercase tracking-wide text-muted-foreground"><Link to="/" className="underline underline-offset-4">← Camp Balal ba Bilong</Link></p>
      <h1 className="mt-4 text-4xl text-foreground sm:text-5xl">Les enseignements du camp</h1>
      <p className="mt-3 max-w-prose text-lg text-foreground/80">Chaque jour, les encadreurs partagent la Parole. Retrouvez ici leurs explications, lisez-les, aimez-les et partagez votre méditation.</p>

      {q.isPending && <p className="mt-10 text-muted-foreground">Chargement…</p>}
      {q.isError && <p role="alert" className="mt-10 text-destructive">Les enseignements n’ont pas pu être chargés. Réessayez dans un instant.</p>}
      {q.data && !q.data.length && <p className="mt-10 text-muted-foreground">Les premiers enseignements seront publiés bientôt.</p>}

      {[...byEdition.entries()].map(([year, items]) => (
        <section key={year} className="mt-12">
          <h2 className="text-2xl text-foreground">Édition {year}</h2>
          <ul className="mt-4 space-y-4">
            {items.map((t) => (
              <li key={t.id}>
                <Link to="/enseignements/$id" params={{ id: t.id }} className="lift block rounded-md border border-border bg-card p-5 shadow-soft transition hover:border-primary">
                  <div className="flex items-center gap-3 text-sm text-muted-foreground">
                    <span className="inline-flex items-center gap-1 rounded-full bg-accent px-3 py-1 font-medium text-accent-foreground"><BookOpen className="size-4" /> Jour {t.day_number}</span>
                    {t.verse_ref && <span>{t.verse_ref}</span>}
                    <span className="ml-auto inline-flex items-center gap-1"><Heart className="size-4" /> {t.likes_count}</span>
                  </div>
                  <h3 className="mt-3 text-2xl text-foreground">{t.title}</h3>
                  {t.body && <p className="mt-2 text-foreground/80">{excerpt(t.body)}</p>}
                  {t.author_name && <p className="mt-3 text-sm text-muted-foreground">Par {t.author_name}</p>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
