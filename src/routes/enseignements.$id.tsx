import type { CSSProperties } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { SiteFooter } from "@/components/SiteFooter";
import { TeachingChat } from "@/components/TeachingChat";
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
    <div className="min-h-screen bg-background">
      <header className="night-stage grain relative overflow-hidden">
        <div className="relative mx-auto max-w-3xl px-5 pb-14 pt-10 sm:px-8 md:pb-20">
          <Link
            to="/enseignements"
            className="press inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm text-night-foreground/75 hover:bg-white/10 hover:text-night-foreground"
          >
            <ArrowLeft className="size-4" /> Tous les enseignements
          </Link>
          {q.isPending && (
            <div className="mt-10 h-40 animate-pulse rounded-[1.25rem] bg-white/10" />
          )}
          {q.isError && (
            <p role="alert" className="mt-10 text-night-foreground">
              Cet enseignement n’a pas pu être chargé.
            </p>
          )}
          {q.data === null && (
            <p className="mt-10 text-night-foreground/80">
              Cet enseignement n’existe pas ou n’est plus publié.
            </p>
          )}
          {t && (
            <>
              <p className="soft-rise mt-10 font-medium text-accent">
                {t.context === "camp"
                  ? `Édition ${t.edition_year}, jour ${t.day_number}`
                  : "Hors camp biblique"}
              </p>
              <h1
                className="soft-rise mt-3 text-4xl leading-[1.02] sm:text-6xl"
                style={{ "--d": "0.1s" } as CSSProperties}
              >
                {t.title}
              </h1>
              <p
                className="soft-rise mt-4 text-sm text-night-foreground/65"
                style={{ "--d": "0.2s" } as CSSProperties}
              >
                {t.author_name ? `Par ${t.author_name}, ` : ""}
                {formatDate(t.published_at)}
              </p>
              {(t.verse_ref || t.verse_text) && (
                <blockquote
                  className="soft-rise glass-night mt-10 rounded-[1.5rem] p-7 sm:p-9"
                  style={{ "--d": "0.35s" } as CSSProperties}
                >
                  {t.verse_text && (
                    <p className="scripture text-2xl text-night-foreground sm:text-3xl">
                      « {t.verse_text} »
                    </p>
                  )}
                  {t.verse_ref && (
                    <footer className="mt-4 font-semibold text-accent">{t.verse_ref}</footer>
                  )}
                </blockquote>
              )}
            </>
          )}
        </div>
      </header>

      {t && (
        <main className="mx-auto max-w-3xl px-5 py-14 sm:px-8">
          <article>
            {audio && (
              <div className="glass -mt-24 mb-12 rounded-[1.5rem] p-5 sm:p-6">
                <p className="mb-3 text-sm font-semibold text-foreground">Écouter l’enseignement</p>
                <audio
                  controls
                  src={audio}
                  preload="none"
                  className="w-full"
                  aria-label="Écouter l’enseignement"
                />
              </div>
            )}

            <div className="space-y-6 text-[1.15rem] leading-[1.75] text-foreground/90">
              {t.body
                .split(/\n\s*\n/)
                .filter((p) => p.trim())
                .map((p, i) => (
                  <p key={i} className="whitespace-pre-line break-words">
                    {p.trim()}
                  </p>
                ))}
            </div>

            <TeachingInteractions teaching={t} canModerate={mod.data === true} />
            <TeachingChat teachingId={t.id} />
          </article>
        </main>
      )}
      <SiteFooter />
    </div>
  );
}
