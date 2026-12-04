import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, MapPin, MessageCircle, Play } from "lucide-react";
import { ReceptionCard } from "@/components/ReceptionCard";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import {
  formatReceptionDate,
  listReceptionMedia,
  listReceptions,
  splitReceptions,
  type Reception,
  type ReceptionMedia,
} from "@/lib/receptions";
import { cn } from "@/lib/utils";

/** Onglet Rencontres : prochaines dates, bilan de la dernière réunion, souvenirs des rencontres passées. */
export function RencontresPanel() {
  const q = useQuery({ queryKey: ["receptions"], queryFn: listReceptions });
  const media = useQuery({
    queryKey: ["reception-media"],
    queryFn: listReceptionMedia,
    staleTime: 60 * 60 * 1000,
  });
  const { upcoming, past } = splitReceptions(q.data ?? []);
  const [next, ...later] = upcoming;
  const last = past[0];
  const withMemories = past.filter(
    (r) => (media.data?.get(r.id)?.length ?? 0) > 0 || (r !== last && r.summary),
  );
  const [viewer, setViewer] = useState<{
    items: ReceptionMedia[];
    index: number;
    title: string;
  } | null>(null);
  const open = (r: Reception) => (index: number) =>
    setViewer({ items: media.data?.get(r.id) ?? [], index, title: `Chez ${r.host_name}` });

  return (
    <>
      {/* 1. Prochaines rencontres */}
      <section aria-labelledby="prochaine" className="grid gap-12 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <h2 id="prochaine" className="text-3xl text-foreground sm:text-4xl">
            Prochaine rencontre
          </h2>
          {q.isPending && (
            <div className="mt-6 h-44 animate-pulse rounded-[1.25rem] bg-secondary" />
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
            <div className="soft-rise mt-6">
              <ReceptionCard r={next} highlight />
            </div>
          )}
        </div>
        {later.length > 0 && (
          <div>
            <h3 className="text-2xl text-foreground lg:mt-2">Ensuite</h3>
            <ol className="relative mt-6 space-y-4 before:absolute before:bottom-6 before:left-[52px] before:top-6 before:w-px before:bg-primary/20">
              {later.map((r) => (
                <li key={r.id} className="reveal relative">
                  <ReceptionCard r={r} />
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>

      {/* 2. Bilan de la dernière réunion */}
      {last && (
        <section
          aria-labelledby="bilan"
          className="night-stage grain relative mt-20 overflow-hidden rounded-[2rem]"
        >
          <div className="relative grid gap-10 p-7 sm:p-10 lg:grid-cols-[1fr_1.1fr] lg:p-12">
            <div>
              <p className="text-sm font-medium text-accent">Bilan de la dernière rencontre</p>
              <h2 id="bilan" className="mt-2 text-3xl sm:text-4xl">
                Chez {last.host_name}
              </h2>
              <p className="mt-2 text-night-foreground/70">
                {formatReceptionDate(last.reception_date)}
                {last.place ? (
                  <span className="inline-flex items-center gap-1">
                    &nbsp;· <MapPin className="size-3.5" /> {last.place}
                  </span>
                ) : null}
              </p>
              {last.summary ? (
                <p className="mt-6 whitespace-pre-line leading-relaxed text-night-foreground/90">
                  {last.summary}
                </p>
              ) : (
                <p className="mt-6 text-night-foreground/60">
                  Le bilan de cette rencontre sera publié bientôt.
                </p>
              )}
            </div>
            <MediaMosaic
              items={media.data?.get(last.id) ?? []}
              onOpen={open(last)}
              dark
              loading={media.isPending}
            />
          </div>
        </section>
      )}

      {/* 3. Souvenirs des rencontres passées */}
      {withMemories.filter((r) => r !== last).length > 0 && (
        <section aria-labelledby="souvenirs" className="mt-20">
          <h2 id="souvenirs" className="text-3xl text-foreground sm:text-4xl">
            Souvenirs des rencontres passées
          </h2>
          <p className="mt-2 max-w-prose text-foreground/70">
            Pour ceux qui n'ont pas pu venir : les photos, les petites vidéos et ce qui s'est dit.
          </p>
          <ul className="mt-8 space-y-12">
            {withMemories
              .filter((r) => r !== last)
              .map((r) => (
                <li key={r.id} className="reveal">
                  <PastMeeting r={r} items={media.data?.get(r.id) ?? []} onOpen={open(r)} />
                </li>
              ))}
          </ul>
        </section>
      )}

      {/* Les autres rencontres passées, sans souvenirs */}
      {past.length > 1 && (
        <details className="mt-14 text-foreground/80">
          <summary className="cursor-pointer font-medium text-foreground">
            Toutes les rencontres passées ({past.length})
          </summary>
          <ul className="mt-4 divide-y divide-foreground/10">
            {past.map((r) => (
              <li key={r.id}>
                <ReceptionCard r={r} past />
              </li>
            ))}
          </ul>
        </details>
      )}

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

      <MediaViewer
        viewer={viewer}
        onClose={() => setViewer(null)}
        onIndex={(i) => viewer && setViewer({ ...viewer, index: i })}
      />
    </>
  );
}

function PastMeeting({
  r,
  items,
  onOpen,
}: {
  r: Reception;
  items: ReceptionMedia[];
  onOpen: (i: number) => void;
}) {
  const [readMore, setReadMore] = useState(false);
  return (
    <article className="grid gap-6 md:grid-cols-[16rem_1fr]">
      <header>
        <p className="font-display text-sm font-semibold text-primary">
          {formatReceptionDate(r.reception_date)}
        </p>
        <h3 className="mt-1 font-display text-2xl font-bold leading-tight text-foreground">
          Chez {r.host_name}
        </h3>
        {r.place && (
          <p className="mt-1 flex items-center gap-1.5 text-sm text-foreground/70">
            <MapPin className="size-3.5 shrink-0" /> {r.place}
          </p>
        )}
        {r.summary && (
          <div className="mt-3">
            <p
              className={cn(
                "whitespace-pre-line text-sm text-foreground/80",
                !readMore && "line-clamp-4",
              )}
            >
              {r.summary}
            </p>
            {r.summary.length > 180 && (
              <button
                type="button"
                onClick={() => setReadMore((v) => !v)}
                className="mt-1 text-sm font-medium text-primary underline underline-offset-4"
              >
                {readMore ? "Réduire" : "Lire le bilan"}
              </button>
            )}
          </div>
        )}
      </header>
      {items.length > 0 && <MediaMosaic items={items} onOpen={onOpen} />}
    </article>
  );
}

/** Grille de souvenirs : la première image en grand, les suivantes autour. */
function MediaMosaic({
  items,
  onOpen,
  dark = false,
  loading = false,
}: {
  items: ReceptionMedia[];
  onOpen: (i: number) => void;
  dark?: boolean;
  loading?: boolean;
}) {
  if (loading)
    return (
      <div
        className={cn("min-h-56 animate-pulse rounded-2xl", dark ? "bg-white/10" : "bg-secondary")}
      />
    );
  if (!items.length)
    return (
      <p
        className={cn(
          "grid min-h-40 place-items-center rounded-2xl border border-dashed p-6 text-center text-sm",
          dark
            ? "border-white/20 text-night-foreground/60"
            : "border-foreground/20 text-muted-foreground",
        )}
      >
        Les photos et vidéos de cette rencontre arrivent bientôt.
      </p>
    );
  const shown = items.slice(0, 7);
  const rest = items.length - shown.length;
  return (
    <ul className="grid auto-rows-[7.5rem] grid-cols-3 gap-2 sm:auto-rows-[9rem] sm:gap-3">
      {shown.map((m, i) => (
        <li key={m.id} className={cn(i === 0 && "col-span-2 row-span-2")}>
          <button
            type="button"
            onClick={() => onOpen(i)}
            aria-label={`${m.kind === "video" ? "Voir la vidéo" : "Voir la photo"}${m.caption ? ` : ${m.caption}` : ""}`}
            className="group relative block size-full overflow-hidden rounded-xl bg-black/20"
          >
            {m.kind === "photo" ? (
              <img
                src={m.url}
                alt=""
                loading="lazy"
                className="size-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none"
              />
            ) : (
              <>
                <video
                  src={`${m.url}#t=0.5`}
                  preload="metadata"
                  muted
                  playsInline
                  className="size-full object-cover"
                />
                <span className="absolute inset-0 grid place-items-center bg-black/25">
                  <span className="grid size-11 place-items-center rounded-full bg-accent text-accent-foreground shadow-lg">
                    <Play className="ml-0.5 size-5 fill-current" />
                  </span>
                </span>
              </>
            )}
            {i === shown.length - 1 && rest > 0 && (
              <span className="absolute inset-0 grid place-items-center bg-night/70 font-display text-2xl font-bold text-night-foreground">
                +{rest}
              </span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}

function MediaViewer({
  viewer,
  onClose,
  onIndex,
}: {
  viewer: { items: ReceptionMedia[]; index: number; title: string } | null;
  onClose: () => void;
  onIndex: (i: number) => void;
}) {
  const m = viewer?.items[viewer.index];
  const n = viewer?.items.length ?? 0;
  const go = (d: number) => viewer && onIndex((viewer.index + d + n) % n);
  return (
    <Dialog open={!!m} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className="max-w-5xl border-0 bg-night p-3 text-night-foreground sm:p-4"
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") go(1);
          if (e.key === "ArrowLeft") go(-1);
        }}
      >
        <DialogTitle className="px-1 text-base font-medium">
          {viewer?.title} · {viewer ? viewer.index + 1 : 0}/{n}
        </DialogTitle>
        {m && (
          <figure>
            {m.kind === "photo" ? (
              <img
                src={m.url}
                alt={m.caption || "Souvenir de la rencontre"}
                className="mx-auto max-h-[72svh] w-auto rounded-lg object-contain"
              />
            ) : (
              <video
                key={m.id}
                src={m.url}
                controls
                autoPlay
                playsInline
                className="mx-auto max-h-[72svh] w-full rounded-lg bg-black"
              />
            )}
            {m.caption && (
              <figcaption className="mt-3 text-center text-sm text-night-foreground/80">
                {m.caption}
              </figcaption>
            )}
          </figure>
        )}
        {n > 1 && (
          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label="Précédent"
              className="press rounded-full border border-white/20 p-2.5 hover:bg-white/10"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label="Suivant"
              className="press rounded-full border border-white/20 p-2.5 hover:bg-white/10"
            >
              <ChevronRight className="size-5" />
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
