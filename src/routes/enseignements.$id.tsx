import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { TeachingInteractions } from "@/components/TeachingInteractions";
import { audioUrl, formatDate, getPublished, isTeacher } from "@/lib/teachings";

export const Route = createFileRoute("/enseignements/$id")({
  head: () => ({ meta: [{ title: "Enseignement | Camp Biblique Balal ba Bilong" }] }),
  component: TeachingPage,
});

function TeachingPage() {
  const { id } = Route.useParams();
  const q = useQuery({ queryKey: ["teaching", id], queryFn: () => getPublished(id) });
  const mod = useQuery({ queryKey: ["is-teacher"], queryFn: isTeacher });
  const t = q.data;
  const audio = audioUrl(t?.audio_path);

  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <p className="text-sm"><Link to="/enseignements" className="underline underline-offset-4">← Tous les enseignements</Link></p>
      {q.isPending && <p className="mt-10 text-muted-foreground">Chargement…</p>}
      {q.isError && <p role="alert" className="mt-10 text-destructive">Cet enseignement n’a pas pu être chargé.</p>}
      {q.data === null && <p className="mt-10 text-muted-foreground">Cet enseignement n’existe pas ou n’est plus publié.</p>}
      {t && (
        <article className="mt-6">
          <p className="text-sm font-medium uppercase tracking-wide text-muted-foreground">Édition {t.edition_year} · Jour {t.day_number}</p>
          <h1 className="mt-2 text-4xl text-foreground sm:text-5xl">{t.title}</h1>
          <p className="mt-3 text-sm text-muted-foreground">{t.author_name ? `Par ${t.author_name} · ` : ""}{formatDate(t.published_at)}</p>

          {(t.verse_ref || t.verse_text) && (
            <blockquote className="mt-8 border-l-4 border-accent pl-5">
              {t.verse_text && <p className="text-xl italic text-foreground">« {t.verse_text} »</p>}
              {t.verse_ref && <footer className="mt-2 font-medium text-primary">{t.verse_ref}</footer>}
            </blockquote>
          )}

          {audio && <audio controls src={audio} preload="none" className="mt-8 w-full" aria-label="Écouter l’enseignement" />}

          <div className="mt-8 space-y-5 text-lg leading-relaxed text-foreground/90">
            {t.body.split(/\n\s*\n/).filter((p) => p.trim()).map((p, i) => <p key={i} className="whitespace-pre-line break-words">{p.trim()}</p>)}
          </div>

          <TeachingInteractions teaching={t} canModerate={mod.data === true} />
        </article>
      )}
    </main>
  );
}
