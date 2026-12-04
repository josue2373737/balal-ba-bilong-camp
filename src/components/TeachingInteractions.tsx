import { useState, type FormEvent } from "react";
import { Heart, MessageCircle, Send, Share2, Trash2 } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  addTeachingComment,
  deleteTeachingComment,
  formatDate,
  likedIds,
  loadTeachingComments,
  toggleLike,
  type Teaching,
} from "@/lib/teachings";

export function TeachingInteractions({
  teaching,
  canModerate,
}: {
  teaching: Teaching;
  canModerate: boolean;
}) {
  const qc = useQueryClient();
  const [likes, setLikes] = useState(teaching.likes_count);
  const [liked, setLiked] = useState(() => likedIds().has(teaching.id));
  const [pulse, setPulse] = useState(0);
  const [author, setAuthor] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const comments = useQuery({
    queryKey: ["teaching-comments", teaching.id],
    queryFn: () => loadTeachingComments(teaching.id),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["teaching-comments", teaching.id] });

  async function like() {
    setError("");
    try {
      const r = await toggleLike(teaching.id);
      setLiked(r.liked);
      setLikes(r.likes);
      if (r.liked) setPulse((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await addTeachingComment(teaching.id, { author, body });
      setBody("");
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function remove(id: string) {
    setError("");
    try {
      await deleteTeachingComment(id);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const shareText = `${teaching.title}${teaching.verse_ref ? ` — ${teaching.verse_ref}` : ""}\n${typeof window !== "undefined" ? window.location.href : ""}`;

  return (
    <section className="mt-14 space-y-8 border-t border-foreground/10 pt-10">
      <div className="flex flex-wrap gap-3">
        <Button variant={liked ? "default" : "outline"} onClick={like} aria-pressed={liked}>
          <Heart
            key={pulse}
            className={`${liked ? "fill-current" : ""} ${pulse > 0 && liked ? "bloom" : ""}`}
          />{" "}
          {likes}
        </Button>
        <Button variant="outline" asChild>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Share2 /> Partager sur WhatsApp
          </a>
        </Button>
      </div>

      <div className="space-y-4">
        <h2 className="flex items-center gap-2 text-2xl text-foreground">
          <MessageCircle className="size-6 text-primary" /> Méditations partagées
        </h2>
        {comments.isError && (
          <p role="alert" className="text-sm text-destructive">
            Les commentaires n’ont pas pu être chargés.
          </p>
        )}
        <ul className="space-y-3">
          {comments.data?.map((c) => (
            <li key={c.id} className="rounded-2xl bg-secondary p-5 text-sm">
              <div className="flex items-start justify-between gap-3">
                <p className="font-medium text-foreground">
                  {c.author}{" "}
                  <span className="font-normal text-muted-foreground">
                    · {formatDate(c.created_at)}
                  </span>
                </p>
                {canModerate && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => remove(c.id)}
                    aria-label="Supprimer ce commentaire"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                )}
              </div>
              <p className="mt-1 whitespace-pre-line break-words text-foreground/90">{c.body}</p>
            </li>
          ))}
          {comments.data && !comments.data.length && (
            <li className="text-sm text-muted-foreground">
              Soyez le premier à partager ce que cet enseignement vous inspire.
            </li>
          )}
        </ul>
        <form onSubmit={submit} className="space-y-2">
          <Input
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder="Votre prénom (facultatif)"
            maxLength={80}
            aria-label="Votre prénom"
          />
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Ce que cet enseignement vous inspire…"
            maxLength={1000}
            required
            aria-label="Votre méditation"
          />
          <Button type="submit" disabled={busy}>
            <Send /> Publier
          </Button>
        </form>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
