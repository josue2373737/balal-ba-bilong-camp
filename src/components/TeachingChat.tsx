import { useEffect, useRef, useState, type FormEvent } from "react";
import { MessagesSquare, Send, Trash2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAccess } from "@/lib/access";
import {
  CHAT_DAYS,
  MAX_CHAT_LENGTH,
  ROLE_BADGE,
  chatName,
  deleteChatMessage,
  groupByDay,
  loadChat,
  mergeLists,
  mergeMessage,
  myMessageIds,
  sendChatMessage,
  subscribeChat,
  timeLabel,
  type ChatMessage,
} from "@/lib/chat";

/** Discussion en direct de la famille sous un enseignement. */
export function TeachingChat({ teachingId }: { teachingId: string }) {
  const { access } = useAccess();
  const memberName = access?.member?.full_name ?? null;
  const canModerate = access?.teacher === true;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [mine, setMine] = useState<Set<string>>(new Set());
  const [live, setLive] = useState(false);
  const [author, setAuthor] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);

  const q = useQuery({
    queryKey: ["teaching-chat", teachingId],
    queryFn: () => loadChat(teachingId),
    // Sans connexion en direct, on regarde s'il y a du nouveau toutes les 15 secondes.
    refetchInterval: live ? false : 15_000,
  });

  useEffect(() => {
    setAuthor(chatName());
    setMine(myMessageIds());
  }, []);

  useEffect(() => {
    if (!q.data) return;
    const loaded = q.data;
    // On garde ses propres messages tout juste envoyés que la liste chargée n'a pas encore.
    setMessages((cur) =>
      mergeLists(
        cur.filter((m) => mine.has(m.id) && Date.now() - new Date(m.created_at).getTime() < 60_000),
        loaded,
      ),
    );
  }, [q.data, mine]);

  useEffect(
    () =>
      subscribeChat(teachingId, {
        onInsert: (m) => setMessages((cur) => mergeMessage(cur, m)),
        onDelete: (id) => setMessages((cur) => cur.filter((m) => m.id !== id)),
        onStatus: setLive,
      }),
    [teachingId],
  );

  // Descend au dernier message, sauf si la personne est remontée lire l'historique.
  useEffect(() => {
    const el = listRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  function onScroll() {
    const el = listRef.current;
    if (el) stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const m = await sendChatMessage(teachingId, { author: memberName ?? author, body });
      setMine((s) => new Set(s).add(m.id));
      stickToBottom.current = true;
      setMessages((cur) => mergeMessage(cur, m));
      setBody("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(m: ChatMessage) {
    if (!window.confirm(`Supprimer le message de ${m.author_name} ?`)) return;
    setError("");
    try {
      await deleteChatMessage(m.id);
      setMessages((cur) => cur.filter((x) => x.id !== m.id));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const groups = groupByDay(messages);

  return (
    <section aria-labelledby="chat-title" className="mt-14 border-t border-foreground/10 pt-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="chat-title" className="flex items-center gap-2 text-2xl text-foreground">
          <MessagesSquare className="size-6 text-primary" /> Discussion
        </h2>
        <span
          className="inline-flex items-center gap-2 text-xs text-muted-foreground"
          aria-live="polite"
        >
          <span
            className={`size-2 rounded-full ${live ? "bg-emerald-500" : "bg-muted-foreground/40"}`}
            aria-hidden
          />
          {live ? "En direct" : "Hors ligne, mise à jour régulière"}
        </span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Échangez en famille avec les encadreurs. Messages des {CHAT_DAYS} derniers jours.
      </p>

      <div
        ref={listRef}
        onScroll={onScroll}
        role="log"
        aria-label="Messages de la discussion"
        className="mt-5 max-h-[60vh] min-h-48 space-y-5 overflow-y-auto rounded-[1.5rem] bg-secondary/60 p-4 sm:p-5"
      >
        {q.isPending && <p className="text-sm text-muted-foreground">Chargement…</p>}
        {q.isError && !messages.length && (
          <p role="alert" className="text-sm text-destructive">
            {(q.error as Error).message}
          </p>
        )}
        {q.isSuccess && !messages.length && (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Aucun message pour l’instant. Lance la discussion !
          </p>
        )}
        {groups.map((g) => (
          <div key={g.label} className="space-y-2">
            <p className="text-center text-xs font-medium text-muted-foreground first-letter:uppercase">
              {g.label}
            </p>
            <ul className="space-y-2">
              {g.messages.map((m) => {
                const own = mine.has(m.id);
                return (
                  <li key={m.id} className={`flex ${own ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`group max-w-[85%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                        own
                          ? "rounded-br-md bg-primary text-primary-foreground"
                          : m.author_role
                            ? "rounded-bl-md bg-accent/15 text-foreground ring-1 ring-accent/40"
                            : "rounded-bl-md bg-background text-foreground"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <p className={`font-semibold ${own ? "" : "text-foreground"}`}>
                          {own ? "Moi" : m.author_name}
                        </p>
                        {m.author_role && (
                          <span className="rounded-full bg-accent px-2 py-0.5 text-[0.7rem] font-semibold text-accent-foreground">
                            {ROLE_BADGE[m.author_role]}
                          </span>
                        )}
                        <span
                          className={`ml-auto text-[0.7rem] ${own ? "opacity-75" : "text-muted-foreground"}`}
                        >
                          {timeLabel(m.created_at)}
                        </span>
                        {canModerate && (
                          <button
                            type="button"
                            onClick={() => void remove(m)}
                            aria-label={`Supprimer le message de ${m.author_name}`}
                            className="-mr-1 rounded-full p-1 opacity-70 hover:bg-foreground/10 hover:opacity-100"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        )}
                      </div>
                      <p className="mt-0.5 whitespace-pre-line break-words">{m.body}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      <form onSubmit={submit} className="mt-4 space-y-2">
        {memberName ? (
          <p className="text-xs text-muted-foreground">
            Tu écris en tant que <span className="font-semibold text-foreground">{memberName}</span>
          </p>
        ) : (
          <Input
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder="Ton prénom"
            maxLength={60}
            aria-label="Ton prénom"
            autoComplete="given-name"
          />
        )}
        <div className="flex items-end gap-2">
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Écris ton message…"
            maxLength={MAX_CHAT_LENGTH}
            rows={2}
            aria-label="Ton message"
            className="min-h-12 flex-1 resize-none"
          />
          <Button
            type="submit"
            size="icon"
            className="size-12 shrink-0 rounded-full"
            disabled={busy || !body.trim() || (!memberName && !author.trim())}
            aria-label="Envoyer le message"
          >
            <Send />
          </Button>
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </form>
    </section>
  );
}
