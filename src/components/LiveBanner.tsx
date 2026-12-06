import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Radio, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAccess } from "@/lib/access";
import { currentLive, liveDuration, startLive, subscribeLives } from "@/lib/live";

/** Live en cours, mis à jour en direct quand un live commence ou se termine. */
export function useCurrentLive() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["current-live"], queryFn: currentLive, refetchInterval: 60_000 });
  useEffect(
    () => subscribeLives(() => void qc.invalidateQueries({ queryKey: ["current-live"] })),
    [qc],
  );
  return q;
}

function LiveDot() {
  return (
    <span className="relative flex size-2.5" aria-hidden>
      <span className="absolute inline-flex size-full animate-ping rounded-full bg-red-500 opacity-75" />
      <span className="relative inline-flex size-2.5 rounded-full bg-red-500" />
    </span>
  );
}

/** Pastille « En direct » en haut de l'écran (accueil). */
export function LivePill() {
  const { data: live } = useCurrentLive();
  if (!live) return null;
  return (
    <Link
      to="/live/$id"
      params={{ id: live.id }}
      className="press fixed left-1/2 top-4 z-40 inline-flex -translate-x-1/2 items-center gap-2 rounded-full bg-red-600 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_14px_34px_-12px_rgb(220_38_38)] sm:top-6"
      aria-label={`En direct : ${live.title}. Rejoindre le live`}
    >
      <span className="relative flex size-2.5" aria-hidden>
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-white opacity-75" />
        <span className="relative inline-flex size-2.5 rounded-full bg-white" />
      </span>
      En direct · Rejoindre
    </Link>
  );
}

/** Bandeau du live en haut de la page Enseignements, avec le bouton « Lancer un live » des encadreurs. */
export function LiveCard() {
  const { data: live } = useCurrentLive();
  const { access } = useAccess();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [, tick] = useState(0);

  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, [live]);

  async function start(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const info = await startLive(title);
      await navigate({ to: "/live/$id", params: { id: info.live.id } });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  if (live) {
    return (
      <section
        aria-label="Live en cours"
        className="mb-10 flex flex-wrap items-center gap-4 rounded-[1.5rem] bg-night p-5 text-night-foreground shadow-soft sm:p-6"
      >
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-red-400">
            <LiveDot /> En direct · depuis {liveDuration(live.started_at)}
          </p>
          <p className="mt-1.5 truncate text-xl font-semibold">{live.title}</p>
          <p className="text-sm opacity-75">avec {live.host_name}</p>
        </div>
        <Button asChild size="lg" className="rounded-full bg-red-600 text-white hover:bg-red-700">
          <Link to="/live/$id" params={{ id: live.id }}>
            <Radio /> Rejoindre
          </Link>
        </Button>
      </section>
    );
  }

  if (!access?.teacher) return null;

  return (
    <section
      aria-label="Lancer un live"
      className="mb-10 rounded-[1.5rem] border border-dashed border-primary/40 p-5"
    >
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="press flex w-full items-center gap-3 text-left text-sm font-medium text-primary"
        >
          <Video className="size-5" /> Lancer un live pour la famille
        </button>
      ) : (
        <form onSubmit={start} className="space-y-3">
          <label htmlFor="live-title" className="text-sm font-medium text-foreground">
            Titre du live
          </label>
          <Input
            id="live-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex. : Veillée de prière du samedi"
            maxLength={120}
            autoFocus
          />
          <p className="text-xs text-muted-foreground">
            Toute la famille verra « En direct » et pourra vous rejoindre. Vous pourrez faire monter
            des intervenants.
          </p>
          <div className="flex gap-2">
            <Button
              type="submit"
              disabled={busy || !title.trim()}
              className="rounded-full bg-red-600 text-white hover:bg-red-700"
            >
              <Radio /> {busy ? "Lancement…" : "Lancer le live"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Annuler
            </Button>
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
