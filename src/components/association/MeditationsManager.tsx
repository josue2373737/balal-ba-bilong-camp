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
  type MeditationKind,
} from "@/lib/association";

function savedName(): string {
  try {
    return localStorage.getItem("bbc-teacher-name") ?? "";
  } catch {
    return "";
  }
}

const TEXT: Record<MeditationKind, { title: string; help: string; done: string }> = {
  camp: {
    title: "Méditation du jour (page Enseignements)",
    help: "Visible par toute la famille, en haut de la page Enseignements, avec les méditations de la semaine.",
    done: "Méditation partagée : elle apparaît maintenant sur la page Enseignements.",
  },
  association: {
    title: "Verset du jour (association)",
    help: "Partagé directement dans l'espace « Partage et méditation » de la page Association (membres).",
    done: "Verset partagé : il apparaît maintenant sur la page Association.",
  },
};

/** Espace encadreur : partager le verset du jour (page Enseignements ou Association). */
export function MeditationsManager({ kind = "association" }: { kind?: MeditationKind }) {
  const qc = useQueryClient();
  const text = TEXT[kind];
  const list = useQuery({
    queryKey: ["meditations-teacher", kind],
    queryFn: () => listMeditations(10, kind),
  });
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
      qc.invalidateQueries({ queryKey: ["meditations-teacher", kind] }),
      qc.invalidateQueries({ queryKey: ["meditations", kind] }),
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
        kind,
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
      setInfo(text.done);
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
      await deleteMeditation(id, kind);
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <section className="space-y-4 rounded-md border border-border bg-card p-6 shadow-soft">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl">{text.title}</h2>
          <p className="text-sm text-foreground/80">{text.help}</p>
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
              <Label htmlFor={`m-ref-${kind}`}>Verset (référence)</Label>
              <Input
                id={`m-ref-${kind}`}
                required
                maxLength={200}
                value={verseRef}
                onChange={(e) => setVerseRef(e.target.value)}
                placeholder="Psaume 23:1"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`m-author-${kind}`}>Encadreur</Label>
              <Input
                id={`m-author-${kind}`}
                maxLength={120}
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="Votre nom"
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor={`m-text-${kind}`}>Texte du verset</Label>
            <Textarea
              id={`m-text-${kind}`}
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
            <Label htmlFor={`m-msg-${kind}`}>Petit mot (facultatif)</Label>
            <Textarea
              id={`m-msg-${kind}`}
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
