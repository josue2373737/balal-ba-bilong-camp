import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpenText, LoaderCircle, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AudioRecorder } from "@/components/AudioRecorder";
import {
  deleteMeditation,
  listMeditations,
  meditationDay,
  publishMeditation,
} from "@/lib/association";

function savedName(): string {
  try {
    return localStorage.getItem("bbc-teacher-name") ?? "";
  } catch {
    return "";
  }
}

/** Espace encadreur : partager le verset du jour dans l'espace de méditation de l'association. */
export function MeditationsManager() {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["meditations-teacher"], queryFn: () => listMeditations(10) });
  const [open, setOpen] = useState(false);
  const [verseRef, setVerseRef] = useState("");
  const [verseText, setVerseText] = useState("");
  const [message, setMessage] = useState("");
  const [author, setAuthor] = useState(savedName);
  const [audio, setAudio] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["meditations-teacher"] }),
      qc.invalidateQueries({ queryKey: ["meditations"] }),
    ]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setInfo("");
    try {
      await publishMeditation(
        { verse_ref: verseRef, verse_text: verseText, message, author_name: author },
        audio,
      );
      try {
        localStorage.setItem("bbc-teacher-name", author);
      } catch {
        /* ignoré */
      }
      setVerseRef("");
      setVerseText("");
      setMessage("");
      setAudio(null);
      setOpen(false);
      setInfo("Verset partagé : il apparaît maintenant sur la page Association.");
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  }

  async function remove(id: string) {
    if (!window.confirm("Retirer ce partage de l'espace de méditation ?")) return;
    setError("");
    try {
      await deleteMeditation(id);
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <section className="space-y-4 rounded-md border border-border bg-card p-6 shadow-soft">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl">Verset du jour (association)</h2>
          <p className="text-sm text-foreground/80">
            Partagé directement dans l'espace « Partage et méditation » de la page Association.
          </p>
        </div>
        {!open && (
          <Button onClick={() => setOpen(true)}>
            <BookOpenText /> Partager un verset
          </Button>
        )}
      </div>

      {open && (
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="m-ref">Verset (référence)</Label>
              <Input
                id="m-ref"
                required
                maxLength={200}
                value={verseRef}
                onChange={(e) => setVerseRef(e.target.value)}
                placeholder="Psaume 23:1"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="m-author">Encadreur</Label>
              <Input
                id="m-author"
                maxLength={120}
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="Votre nom"
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="m-text">Texte du verset</Label>
            <Textarea
              id="m-text"
              rows={2}
              maxLength={3000}
              value={verseText}
              onChange={(e) => setVerseText(e.target.value)}
            />
          </div>
          <div className="space-y-3 rounded-md bg-secondary/50 p-4">
            <h3 className="text-lg">Votre voix</h3>
            <AudioRecorder value={audio} onChange={setAudio} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="m-msg">Petit mot (facultatif)</Label>
            <Textarea
              id="m-msg"
              rows={3}
              maxLength={4000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Une pensée pour accompagner le verset"
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={busy || !verseRef.trim()}>
              {busy ? (
                <LoaderCircle className="animate-spin motion-reduce:animate-none" />
              ) : (
                <Send />
              )}{" "}
              Partager
            </Button>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={busy}>
              Annuler
            </Button>
          </div>
        </form>
      )}

      {info && (
        <p role="status" className="text-sm text-foreground">
          {info}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {list.data && list.data.length > 0 && (
        <ul className="space-y-2 text-sm">
          {list.data.map((m) => (
            <li
              key={m.id}
              className="flex items-center justify-between gap-3 rounded-md bg-secondary/60 px-3 py-2"
            >
              <span>
                <strong>{m.verse_ref}</strong>
                {m.author_name ? ` · ${m.author_name}` : ""} · {meditationDay(m.created_at)}
                {m.audio_path ? " · 🎙" : ""}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => remove(m.id)}
                aria-label={`Retirer ${m.verse_ref}`}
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
