import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, LoaderCircle, Megaphone, Send, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  activeAnnouncements,
  deleteAnnouncement,
  formatEndsOn,
  listAnnouncements,
  publishAnnouncement,
} from "@/lib/announcements";
import { cn } from "@/lib/utils";

const ROTATE_MS = 7000;

/**
 * Petit cadran flottant en bas de la page Enseignements : les annonces en cours,
 * qui défilent toutes seules. On peut le réduire en pastille.
 */
export function AnnouncementsFloat() {
  const q = useQuery({ queryKey: ["announcements"], queryFn: listAnnouncements });
  const items = activeAnnouncements(q.data ?? []);
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(true);
  const [paused, setPaused] = useState(false);
  const count = items.length;
  const i = count ? index % count : 0;

  useEffect(() => {
    if (!open || paused || count < 2) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    const t = window.setInterval(() => setIndex((n) => n + 1), ROTATE_MS);
    return () => window.clearInterval(t);
  }, [open, paused, count]);

  if (!count) return null;
  const a = items[i]!;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="press fixed bottom-4 right-4 z-40 inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground shadow-[0_18px_40px_-16px_var(--color-primary)]"
      >
        <Megaphone className="size-4" /> Annonces ({count})
      </button>
    );
  }

  return (
    <aside
      aria-label="Annonces"
      aria-live="polite"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="soft-rise fixed inset-x-3 bottom-3 z-40 mx-auto max-w-md rounded-[1.5rem] border border-white/10 bg-night/95 p-4 text-night-foreground shadow-[0_30px_70px_-30px_var(--color-primary)] backdrop-blur sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-96"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
          <Megaphone className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-accent">
            Annonce{count > 1 ? ` ${i + 1} sur ${count}` : ""}
          </p>
          <p key={a.id} className="mt-1 whitespace-pre-line text-[0.95rem] leading-snug">
            {a.message}
          </p>
          <p className="mt-1.5 text-xs text-night-foreground/60">
            {a.author_name ? `${a.author_name}` : "Les encadreurs"}
            {a.ends_on ? ` · jusqu'au ${formatEndsOn(a.ends_on)}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Réduire les annonces"
          className="press -mr-1 -mt-1 rounded-full p-1.5 text-night-foreground/70 hover:bg-white/10 hover:text-night-foreground"
        >
          <X className="size-4" />
        </button>
      </div>
      {count > 1 && (
        <div className="mt-3 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setIndex(i - 1 + count)}
            aria-label="Annonce précédente"
            className="press rounded-full p-1.5 hover:bg-white/10"
          >
            <ChevronLeft className="size-4" />
          </button>
          <span className="flex gap-1.5" aria-hidden="true">
            {items.map((x, n) => (
              <span
                key={x.id}
                className={cn(
                  "h-1.5 rounded-full transition-all",
                  n === i ? "w-5 bg-accent" : "w-1.5 bg-white/30",
                )}
              />
            ))}
          </span>
          <button
            type="button"
            onClick={() => setIndex(i + 1)}
            aria-label="Annonce suivante"
            className="press rounded-full p-1.5 hover:bg-white/10"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      )}
    </aside>
  );
}

function savedName(): string {
  try {
    return localStorage.getItem("bbc-teacher-name") ?? "";
  } catch {
    return "";
  }
}

/** Espace encadreur : publier et retirer les annonces. */
export function AnnouncementsManager() {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["announcements"], queryFn: listAnnouncements });
  const [message, setMessage] = useState("");
  const [endsOn, setEndsOn] = useState("");
  const [author, setAuthor] = useState(savedName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const active = new Set(activeAnnouncements(list.data ?? []).map((a) => a.id));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await publishAnnouncement({ message, ends_on: endsOn || null, author_name: author });
      setMessage("");
      setEndsOn("");
      await qc.invalidateQueries({ queryKey: ["announcements"] });
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  }

  async function remove(id: string) {
    if (!window.confirm("Retirer cette annonce ?")) return;
    try {
      await deleteAnnouncement(id);
      await qc.invalidateQueries({ queryKey: ["announcements"] });
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <section className="space-y-4 rounded-md border border-border bg-card p-6 shadow-soft">
      <div>
        <h2 className="text-2xl">Annonces</h2>
        <p className="text-sm text-foreground/80">
          Elles défilent dans un petit cadran en bas de la page Enseignements, jusqu'à leur date de
          fin.
        </p>
      </div>
      <form onSubmit={submit} className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="ann-msg">Annonce</Label>
          <Textarea
            id="ann-msg"
            rows={2}
            maxLength={300}
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Ex. : Rencontre de prière samedi à 16 h chez la famille Ella."
          />
          <p className="text-right text-xs text-muted-foreground">{message.length}/300</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="ann-end">Visible jusqu'au (facultatif)</Label>
            <Input
              id="ann-end"
              type="date"
              value={endsOn}
              onChange={(e) => setEndsOn(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ann-author">Signée par</Label>
            <Input
              id="ann-author"
              maxLength={120}
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
            />
          </div>
        </div>
        <Button type="submit" disabled={busy || !message.trim()}>
          {busy ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Send />}{" "}
          Publier l'annonce
        </Button>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </form>
      {list.data && list.data.length > 0 && (
        <ul className="space-y-2 text-sm">
          {list.data.map((a) => (
            <li
              key={a.id}
              className={cn(
                "flex items-start justify-between gap-3 rounded-md px-3 py-2",
                active.has(a.id) ? "bg-secondary/60" : "bg-secondary/25 text-muted-foreground",
              )}
            >
              <span>
                {a.message}
                <span className="block text-xs text-muted-foreground">
                  {active.has(a.id) ? "En cours" : "Terminée"}
                  {a.ends_on ? ` · jusqu'au ${formatEndsOn(a.ends_on)}` : ""}
                </span>
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => remove(a.id)}
                aria-label="Retirer l'annonce"
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
