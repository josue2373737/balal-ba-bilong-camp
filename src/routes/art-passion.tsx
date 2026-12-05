import { useRef, useState, type CSSProperties, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Clapperboard, Heart, LoaderCircle, Play, Upload, X } from "lucide-react";
import { SiteFooter } from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  admiredIds,
  formatDuration,
  listPassions,
  MAX_PASSION_SECONDS,
  readVideoDuration,
  submitPassion,
  toggleAdmire,
  validatePassionFile,
  type Passion,
} from "@/lib/passions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/art-passion")({
  head: () => ({
    meta: [
      { title: "Art et passion | Camp biblique Balal ba Bilong" },
      {
        name: "description",
        content:
          "Chacun partage sa passion en une minute de vidéo : chant, danse, dessin, cuisine…",
      },
    ],
  }),
  component: ArtPassionPage,
});

function ArtPassionPage() {
  const q = useQuery({ queryKey: ["passions"], queryFn: () => listPassions("approved") });
  const [sharing, setSharing] = useState(false);
  const [sent, setSent] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      <header className="night-stage grain relative overflow-hidden">
        <div className="relative mx-auto max-w-5xl px-5 pb-16 pt-16 sm:px-8 md:pb-20 md:pt-24">
          <p className="soft-rise text-lg font-medium text-accent">
            Camp biblique · Art et passion
          </p>
          <h1
            className="soft-rise display-lit mt-3 text-[clamp(2.8rem,8vw,5.5rem)] font-extrabold leading-[0.9] tracking-[-0.04em]"
            style={{ "--d": "0.15s", "--lit-line": "0.9em" } as CSSProperties}
          >
            Une minute
            <br />
            pour ta passion
          </h1>
          <p
            className="soft-rise mt-6 max-w-prose text-lg text-night-foreground/75"
            style={{ "--d": "0.35s" } as CSSProperties}
          >
            Chant, danse, dessin, cuisine, sport, poésie… Filme ce que tu aimes faire, en une minute
            maximum, et fais-le admirer à toute la famille.
          </p>
          {!sharing && (
            <Button
              size="lg"
              onClick={() => {
                setSharing(true);
                setSent(false);
              }}
              className="soft-rise mt-8"
              style={{ "--d": "0.5s" } as CSSProperties}
            >
              <Clapperboard /> Partager ma passion
            </Button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-14 sm:px-8">
        {sent && (
          <p
            role="status"
            className="mb-10 rounded-[1.25rem] border-2 border-accent bg-accent/15 p-5 text-foreground"
          >
            Merci ! Ta vidéo est bien envoyée. Elle apparaîtra ici dès que l'administrateur l'aura
            validée.
          </p>
        )}
        {sharing && (
          <ShareForm
            onCancel={() => setSharing(false)}
            onSent={() => {
              setSharing(false);
              setSent(true);
            }}
          />
        )}

        {q.isPending && (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="aspect-[9/14] animate-pulse rounded-[1.25rem] bg-secondary" />
            ))}
          </div>
        )}
        {q.isError && (
          <p role="alert" className="text-destructive">
            Les vidéos n'ont pas pu être chargées. Réessayez dans un instant.
          </p>
        )}
        {q.data && !q.data.length && !sharing && (
          <p className="rounded-[1.25rem] border border-dashed border-foreground/20 p-10 text-center text-muted-foreground">
            Aucune vidéo pour l'instant. Sois le premier à partager ta passion !
          </p>
        )}
        {q.data && q.data.length > 0 && (
          <ul className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3">
            {q.data.map((p) => (
              <PassionCard key={p.id} passion={p} />
            ))}
          </ul>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}

function PassionCard({ passion: p }: { passion: Passion }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [liked, setLiked] = useState(() => admiredIds().has(p.id));
  const [likes, setLikes] = useState(p.likes_count);
  const [busy, setBusy] = useState(false);

  async function admire() {
    setBusy(true);
    try {
      const r = await toggleAdmire(p.id);
      setLiked(r.liked);
      setLikes(r.likes);
    } catch {
      /* ignoré : le compteur reste tel quel */
    }
    setBusy(false);
  }

  return (
    <li className="reveal">
      <figure className="overflow-hidden rounded-[1.25rem] bg-card shadow-[0_1px_0_oklch(1_0_0)_inset,0_26px_44px_-34px_var(--color-primary)]">
        <div className="relative aspect-[9/14] bg-night">
          {p.url ? (
            <video
              ref={ref}
              src={`${p.url}#t=0.1`}
              preload="metadata"
              playsInline
              controls={playing}
              onPlay={() => setPlaying(true)}
              onEnded={() => setPlaying(false)}
              className="size-full object-cover"
              aria-label={`${p.title}, par ${p.author_name}`}
            />
          ) : (
            <p className="grid size-full place-items-center p-4 text-center text-sm text-night-foreground/70">
              Vidéo indisponible
            </p>
          )}
          {p.url && !playing && (
            <button
              type="button"
              onClick={() => void ref.current?.play()}
              aria-label={`Lire « ${p.title} »`}
              className="press absolute inset-0 grid place-items-center bg-gradient-to-t from-night/70 via-transparent to-transparent"
            >
              <span className="grid size-14 place-items-center rounded-full bg-background/90 text-primary shadow-soft">
                <Play className="ml-0.5 size-6" fill="currentColor" />
              </span>
              <span className="absolute bottom-2 right-2 rounded-full bg-night/70 px-2 py-0.5 text-xs text-night-foreground">
                {formatDuration(p.duration_s)}
              </span>
            </button>
          )}
        </div>
        <figcaption className="p-3 sm:p-4">
          <p className="font-display font-bold leading-tight text-foreground">{p.title}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">{p.author_name}</p>
          {p.description && (
            <p className="mt-2 line-clamp-3 text-sm text-foreground/75">{p.description}</p>
          )}
          <button
            type="button"
            onClick={admire}
            disabled={busy}
            aria-pressed={liked}
            className={cn(
              "press mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium",
              liked ? "bg-primary text-primary-foreground" : "bg-secondary text-foreground",
            )}
          >
            <Heart className="size-4" fill={liked ? "currentColor" : "none"} /> J'admire · {likes}
          </button>
        </figcaption>
      </figure>
    </li>
  );
}

function savedName() {
  try {
    return localStorage.getItem("bbc-passion-name") ?? "";
  } catch {
    return "";
  }
}

function ShareForm({ onCancel, onSent }: { onCancel: () => void; onSent: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState(savedName);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function pick(f: File | undefined) {
    setError("");
    if (preview) URL.revokeObjectURL(preview);
    setFile(null);
    setPreview(null);
    if (!f) return;
    try {
      validatePassionFile(f);
      const d = await readVideoDuration(f);
      if (d > MAX_PASSION_SECONDS + 1) {
        throw new Error(
          `Cette vidéo dure ${formatDuration(d)}. Elle doit durer une minute au maximum : raccourcis-la puis réessaie.`,
        );
      }
      setDuration(d);
      setFile(f);
      setPreview(URL.createObjectURL(f));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!file) return setError("Choisis ou filme ta vidéo.");
    setBusy(true);
    setError("");
    try {
      await submitPassion({ author_name: name, title, description }, file, duration);
      if (preview) URL.revokeObjectURL(preview);
      await qc.invalidateQueries({ queryKey: ["passions-pending"] });
      onSent();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="mb-14 grid gap-6 rounded-[1.75rem] bg-card p-6 shadow-[0_40px_90px_-50px_var(--color-primary)] sm:p-8 md:grid-cols-[1fr_1.2fr]"
    >
      <div>
        <Label htmlFor="passion-video" className="mb-2 block">
          Ta vidéo (1 minute maximum)
        </Label>
        <label
          htmlFor="passion-video"
          className="relative grid aspect-[9/14] w-full max-w-[16rem] cursor-pointer place-items-center overflow-hidden rounded-[1.25rem] border-2 border-dashed border-primary/30 bg-secondary/50 text-center"
        >
          {preview ? (
            <video src={preview} controls playsInline className="size-full object-cover" />
          ) : (
            <span className="px-4 text-sm text-foreground/75">
              <Upload className="mx-auto mb-2 size-7 text-primary" />
              Filmer ou choisir une vidéo
            </span>
          )}
        </label>
        <input
          id="passion-video"
          type="file"
          accept="video/mp4,video/webm,video/quicktime,video/*"
          className="sr-only"
          onChange={(e) => void pick(e.target.files?.[0])}
        />
        {file && (
          <p className="mt-2 text-sm text-muted-foreground">
            {formatDuration(duration)} · {(file.size / 1048576).toFixed(1)} Mo{" "}
            <button type="button" onClick={() => void pick(undefined)} className="ml-1 underline">
              Changer
            </button>
          </p>
        )}
      </div>

      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-2xl">Partager ma passion</h2>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Fermer"
            className="press rounded-full p-1.5 text-muted-foreground hover:bg-secondary"
          >
            <X className="size-5" />
          </button>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="passion-name">Ton prénom</Label>
          <Input
            id="passion-name"
            required
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="passion-title">Titre</Label>
          <Input
            id="passion-title"
            required
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex. : Je chante « Amazing Grace »"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="passion-desc">Quelques mots (facultatif)</Label>
          <Textarea
            id="passion-desc"
            rows={3}
            maxLength={600}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Ta vidéo sera visible par la famille après validation de l'administrateur.
        </p>
        <Button type="submit" disabled={busy || !file}>
          {busy ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Upload />}
          {busy ? "Envoi en cours…" : "Envoyer ma vidéo"}
        </Button>
        {busy && (
          <p role="status" className="text-sm text-muted-foreground">
            L'envoi peut prendre une ou deux minutes selon la connexion. Garde la page ouverte.
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </form>
  );
}
