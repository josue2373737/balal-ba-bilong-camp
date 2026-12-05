import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AudioLines, BookOpenText, ChevronDown, X } from "lucide-react";
import {
  listMeditations,
  meditationDay,
  type Meditation,
  type MeditationKind,
} from "@/lib/association";
import { audioUrl } from "@/lib/teachings";
import { cn } from "@/lib/utils";

/**
 * Petit cadran « Partage et méditation » : le verset du jour d'un encadreur.
 * Au clic, il s'agrandit et la voix de l'encadreur apparaît.
 */
export function MeditationSpace({ kind = "association" }: { kind?: MeditationKind }) {
  const q = useQuery({
    queryKey: ["meditations", kind],
    queryFn: () => listMeditations(kind === "camp" ? 10 : 8, kind),
  });
  const [open, setOpen] = useState(false);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const panelId = useId();

  const items = q.data ?? [];
  const current: Meditation | undefined = items.find((m) => m.id === pickedId) ?? items[0];
  // Page Enseignements : les méditations des 7 derniers jours ; Association : les dernières.
  const weekAgo = Date.now() - 7 * 86400000;
  const others = items.filter(
    (m) => m.id !== current?.id && (kind !== "camp" || new Date(m.created_at).getTime() >= weekAgo),
  );
  const titleId = `meditation-titre-${kind}`;

  return (
    <section aria-labelledby={titleId} className="mx-auto max-w-6xl px-5 sm:px-8">
      <div
        className={cn(
          "night-stage grain relative overflow-hidden rounded-[1.75rem] transition-[max-width,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
          open
            ? "max-w-4xl shadow-[0_40px_90px_-40px_var(--color-primary)]"
            : "max-w-md shadow-[0_24px_50px_-30px_var(--color-primary)]",
        )}
      >
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((o) => !o)}
          className="press group relative flex w-full items-center gap-4 p-5 text-left sm:p-6"
        >
          <span className="relative grid size-14 shrink-0 place-items-center rounded-2xl bg-accent text-accent-foreground">
            <BookOpenText className="size-6" />
            {current?.audio_path && !open && (
              <span
                aria-hidden="true"
                className="absolute -right-1 -top-1 size-3.5 rounded-full bg-accent ring-4 ring-night motion-safe:animate-ping"
              />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span id={titleId} className="block text-sm font-medium text-accent">
              {kind === "camp" ? "Méditation du jour" : "Partage et méditation"}
            </span>
            <span className="scripture mt-0.5 block truncate text-xl text-night-foreground sm:text-2xl">
              {q.isPending
                ? "Chargement…"
                : current
                  ? current.verse_ref
                  : "Le verset du jour arrive bientôt"}
            </span>
            {current && (
              <span className="mt-0.5 block truncate text-sm text-night-foreground/70">
                {current.author_name ? `Partagé par ${current.author_name}, ` : "Partagé "}
                {meditationDay(current.created_at)}
              </span>
            )}
          </span>
          {open ? (
            <X className="size-5 shrink-0 text-night-foreground/70" aria-label="Refermer" />
          ) : (
            <ChevronDown className="size-5 shrink-0 text-night-foreground/70 transition-transform group-hover:translate-y-0.5 motion-reduce:transition-none" />
          )}
        </button>

        <div
          id={panelId}
          className={cn(
            "grid transition-[grid-template-rows,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
            open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
          )}
          inert={!open}
        >
          <div className="overflow-hidden">
            <div className="relative border-t border-white/10 px-5 pb-7 pt-6 sm:px-8 sm:pb-9">
              {!current && !q.isPending && (
                <p className="text-night-foreground/75">
                  Les encadreurs partageront ici un verset chaque jour, avec leur voix.
                </p>
              )}
              {q.isError && (
                <p role="alert" className="text-night-foreground/80">
                  L'espace de méditation n'a pas pu être chargé.
                </p>
              )}
              {current && (
                <div className="grid gap-8 md:grid-cols-[1.3fr_1fr]">
                  <div>
                    {current.verse_text && (
                      <blockquote className="scripture text-2xl leading-snug text-night-foreground sm:text-[1.7rem]">
                        « {current.verse_text} »
                        <footer className="mt-3 font-sans text-base not-italic text-accent">
                          {current.verse_ref}
                        </footer>
                      </blockquote>
                    )}
                    {current.message && (
                      <p className="mt-5 whitespace-pre-line text-night-foreground/85">
                        {current.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-5">
                    {current.audio_path ? (
                      <div className="glass-night rounded-2xl p-4">
                        <p className="flex items-center gap-2 text-sm font-medium text-night-foreground">
                          <AudioLines className="size-4 text-accent" />
                          La voix de {current.author_name || "l'encadreur"}
                        </p>
                        {/* La clé force le rechargement quand on change de méditation */}
                        <audio
                          key={current.id}
                          controls
                          preload="none"
                          src={audioUrl(current.audio_path) ?? undefined}
                          className="mt-3 w-full"
                          aria-label={`Méditation audio de ${current.author_name || "l'encadreur"} sur ${current.verse_ref}`}
                        />
                      </div>
                    ) : (
                      <p className="text-sm text-night-foreground/60">
                        Pas de message vocal pour ce verset.
                      </p>
                    )}

                    {others.length > 0 && (
                      <div>
                        <p className="text-sm text-night-foreground/60">
                          {kind === "camp" ? "Cette semaine" : "Les jours précédents"}
                        </p>
                        <ul className="mt-2 flex flex-wrap gap-2">
                          {others.slice(0, kind === "camp" ? 7 : 6).map((m) => (
                            <li key={m.id}>
                              <button
                                type="button"
                                onClick={() => setPickedId(m.id)}
                                className="press rounded-full border border-white/15 px-3 py-1.5 text-sm text-night-foreground/85 hover:bg-white/10"
                              >
                                {kind === "camp" && (
                                  <span className="mr-1.5 text-night-foreground/55">
                                    {meditationDay(m.created_at)}
                                  </span>
                                )}
                                {m.verse_ref}
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
