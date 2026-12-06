import { useEffect, useRef, useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Hand,
  Headphones,
  LogOut,
  MessageCircle,
  Mic,
  MicOff,
  Send,
  Users,
  Video,
  VideoOff,
  Volume2,
} from "lucide-react";
import type { Track } from "livekit-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAccess } from "@/lib/access";
import { chatName } from "@/lib/chat";
import {
  MAX_LIVE_CHAT,
  MAX_SPEAKERS,
  ROLE_LABEL,
  currentLive,
  demote,
  endLive,
  joinLive,
  liveDuration,
  lowerHand,
  promote,
  type JoinInfo,
} from "@/lib/live";
import {
  createLiveSession,
  type LivePerson,
  type LiveSession,
  type LiveState,
} from "@/lib/live-session";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/live/$id")({
  head: () => ({ meta: [{ title: "En direct | Mahol Ma Ndap" }] }),
  component: LivePage,
});

declare global {
  interface Window {
    /** Point d'injection pour les tests : remplace la connexion LiveKit. */
    __createLiveSession?: typeof createLiveSession;
  }
}

function LivePage() {
  const { id } = Route.useParams();
  const [joined, setJoined] = useState<{ info: JoinInfo; name: string } | null>(null);
  if (!joined)
    return <JoinScreen liveId={id} onJoined={(info, name) => setJoined({ info, name })} />;
  return <LiveRoom info={joined.info} myName={joined.name} />;
}

/* ------------------------------------------------------------------ Avant d'entrer */

function JoinScreen({
  liveId,
  onJoined,
}: {
  liveId: string;
  onJoined: (i: JoinInfo, name: string) => void;
}) {
  const { access } = useAccess();
  const memberName = access?.member?.full_name ?? null;
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const live = useQuery({ queryKey: ["current-live"], queryFn: currentLive });
  const info = live.data && live.data.id === liveId ? live.data : null;

  useEffect(() => setName(chatName()), []);

  async function join(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await joinLive(liveId, memberName ? undefined : name);
      try {
        localStorage.setItem("bbc-chat-name", memberName ?? name.trim());
      } catch {
        /* sans conséquence */
      }
      onJoined(res, memberName ?? name.trim());
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="night-stage grain flex min-h-[100svh] flex-col items-center justify-center px-5 py-16 text-night-foreground">
      <div className="w-full max-w-sm">
        <Link
          to="/enseignements"
          className="mb-8 inline-flex items-center gap-1 text-sm opacity-75 hover:opacity-100"
        >
          <ArrowLeft className="size-4" /> Enseignements
        </Link>
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-red-400">
          <span className="size-2.5 rounded-full bg-red-500" aria-hidden /> En direct
        </p>
        <h1 className="mt-2 text-3xl font-semibold">{info?.title ?? "Live des encadreurs"}</h1>
        {info && <p className="mt-1 opacity-75">avec {info.host_name}</p>}
        {live.isSuccess && !info && (
          <p role="status" className="mt-4 rounded-2xl bg-white/10 p-4 text-sm">
            Ce live est terminé ou n'a pas encore commencé.
          </p>
        )}

        <form onSubmit={join} className="mt-8 space-y-3">
          {memberName ? (
            <p className="text-sm opacity-80">
              Tu entres en tant que <span className="font-semibold">{memberName}</span>
            </p>
          ) : (
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ton prénom"
              aria-label="Ton prénom"
              maxLength={40}
              className="border-white/20 bg-white/10 text-night-foreground placeholder:text-white/50"
            />
          )}
          <Button
            type="submit"
            size="lg"
            className="w-full rounded-full bg-red-600 text-white hover:bg-red-700"
            disabled={busy || (!memberName && !name.trim())}
          >
            {busy ? "Connexion…" : "Rejoindre le live"}
          </Button>
          {error && (
            <p role="alert" className="text-sm text-red-300">
              {error}
            </p>
          )}
        </form>
        <p className="mt-6 flex gap-2 text-xs opacity-70">
          <Headphones className="size-4 shrink-0" />
          Astuce : dans le live, le mode « son seulement » économise beaucoup de données mobiles.
        </p>
      </div>
    </main>
  );
}

/* ------------------------------------------------------------------ Le live */

function useLiveSession(info: JoinInfo, myName: string) {
  const [session, setSession] = useState<LiveSession | null>(null);
  const [state, setState] = useState<LiveState | null>(null);
  useEffect(() => {
    const create = window.__createLiveSession ?? createLiveSession;
    const s = create(info.url, info.token, myName);
    setSession(s);
    const off = s.subscribe(setState);
    return () => {
      off();
      void s.leave();
    };
  }, [info.url, info.token, myName]);
  return { session, state };
}

function LiveRoom({ info, myName }: { info: JoinInfo; myName: string }) {
  const { session, state } = useLiveSession(info, myName);
  const [panel, setPanel] = useState<"chat" | "people">("chat");
  const [notice, setNotice] = useState("");
  const [, tick] = useState(0);
  const staff = info.role !== "viewer";
  const wasOnStage = useRef<boolean | null>(null);
  const autoStarted = useRef(false);

  const me = state?.people.find((p) => p.isLocal);
  const stage = state?.people.filter((p) => p.onStage) ?? [];
  const hands = state?.people.filter((p) => p.handRaised) ?? [];
  const audience = state?.people.length ?? 0;

  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);

  // L'animateur démarre avec micro et caméra.
  useEffect(() => {
    if (session && state?.status === "connected" && info.role === "host" && !autoStarted.current) {
      autoStarted.current = true;
      void session.setMic(true).then(() => session.setCam(true));
    }
  }, [session, state?.status, info.role]);

  // Prévenir quand on monte sur scène ou qu'on en redescend.
  useEffect(() => {
    if (!me || info.role !== "viewer") return;
    if (wasOnStage.current === false && me.onStage)
      setNotice("Tu es sur scène ! Active ton micro pour parler.");
    if (wasOnStage.current === true && !me.onStage) setNotice("Tu es redescendu de la scène.");
    wasOnStage.current = me.onStage;
  }, [me, info.role]);

  async function act(fn: () => Promise<unknown>) {
    setNotice("");
    try {
      await fn();
    } catch (err) {
      setNotice((err as Error).message);
    }
  }

  async function finish() {
    if (!window.confirm("Terminer le live pour tout le monde ?")) return;
    await act(() => endLive(info.live.id));
  }

  if (!state || !session) return <FullMessage title="Connexion au live…" />;
  if (state.status === "ended")
    return <FullMessage title="Le live est terminé" text="Merci d'avoir participé !" back />;
  if (state.status === "error")
    return <FullMessage title="Oups" text={state.error ?? "Le live n'est plus accessible."} back />;

  return (
    <main className="night-stage flex min-h-[100svh] flex-col text-night-foreground">
      {/* Barre du haut */}
      <header className="flex items-center gap-3 px-4 pb-2 pt-4 sm:px-6">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-white">
          <span className="size-2 animate-pulse rounded-full bg-white" aria-hidden /> Direct
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-semibold">{info.live.title}</h1>
          <p className="text-xs opacity-70">
            {liveDuration(info.live.started_at)} · <Users className="inline size-3" aria-hidden />{" "}
            <span aria-label={`${audience} personnes`}>{audience}</span>
            {state.status === "reconnecting" && " · reconnexion…"}
          </p>
        </div>
        {info.role === "host" ? (
          <Button
            size="sm"
            variant="destructive"
            className="rounded-full"
            onClick={() => void finish()}
          >
            Terminer
          </Button>
        ) : (
          <Button
            asChild
            size="sm"
            variant="ghost"
            className="rounded-full text-night-foreground hover:bg-white/10"
          >
            <Link to="/enseignements" aria-label="Quitter le live">
              <LogOut /> Quitter
            </Link>
          </Button>
        )}
      </header>

      {/* Scène */}
      <section aria-label="Scène" className="px-3 sm:px-6">
        {stage.length === 0 ? (
          <div className="grid aspect-video place-items-center rounded-3xl bg-white/5 text-sm opacity-70">
            L'animateur arrive…
          </div>
        ) : (
          <ul className={cn("grid gap-2", stage.length === 1 ? "grid-cols-1" : "grid-cols-2")}>
            {stage.map((p, i) => (
              <li
                key={p.identity}
                className={cn(
                  stage.length > 1 && stage.length % 2 === 1 && i === 0 && "col-span-2",
                )}
              >
                <StageTile
                  person={p}
                  audioOnly={state.audioOnly}
                  big={stage.length === 1 || (stage.length % 2 === 1 && i === 0)}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Messages importants */}
      <div className="space-y-2 px-4 pt-3 sm:px-6" aria-live="polite">
        {state.audioBlocked && (
          <Button
            onClick={() => void session.startAudio()}
            className="w-full rounded-full bg-accent text-accent-foreground"
          >
            <Volume2 /> Activer le son
          </Button>
        )}
        {(notice || state.error) && (
          <p role="status" className="rounded-2xl bg-white/10 px-4 py-2.5 text-sm">
            {notice || state.error}
          </p>
        )}
      </div>

      {/* Commandes */}
      <nav
        aria-label="Commandes du live"
        className="flex flex-wrap items-center justify-center gap-2 px-4 py-3"
      >
        {me?.onStage ? (
          <>
            <RoundButton
              label={me.micOn ? "Couper le micro" : "Activer le micro"}
              active={me.micOn}
              onClick={() => void session.setMic(!me.micOn)}
            >
              {me.micOn ? <Mic /> : <MicOff />}
            </RoundButton>
            <RoundButton
              label={me.camOn ? "Couper la caméra" : "Activer la caméra"}
              active={me.camOn}
              onClick={() => void session.setCam(!me.camOn)}
            >
              {me.camOn ? <Video /> : <VideoOff />}
            </RoundButton>
            {!staff && (
              <Button
                variant="ghost"
                className="rounded-full text-night-foreground hover:bg-white/10"
                onClick={() => void act(() => demote(info.live.id, me.identity))}
              >
                Quitter la scène
              </Button>
            )}
          </>
        ) : (
          me && (
            <Button
              className={cn(
                "rounded-full",
                me.handRaised
                  ? "bg-accent text-accent-foreground"
                  : "bg-white/10 text-night-foreground hover:bg-white/20",
              )}
              onClick={() => void session.raiseHand(!me.handRaised)}
              aria-pressed={me.handRaised}
            >
              <Hand /> {me.handRaised ? "Baisser la main" : "Lever la main"}
            </Button>
          )
        )}
        <RoundButton
          label={state.audioOnly ? "Revoir la vidéo" : "Son seulement (économise les données)"}
          active={state.audioOnly}
          onClick={() => session.setAudioOnly(!state.audioOnly)}
        >
          <Headphones />
        </RoundButton>
      </nav>

      {/* Chat / participants */}
      <section className="mx-3 mb-3 flex min-h-[16rem] flex-1 flex-col rounded-3xl bg-white/5 sm:mx-6">
        <div role="tablist" className="flex gap-1 p-1.5">
          <TabButton selected={panel === "chat"} onClick={() => setPanel("chat")}>
            <MessageCircle className="size-4" /> Chat
          </TabButton>
          <TabButton selected={panel === "people"} onClick={() => setPanel("people")}>
            <Users className="size-4" /> Participants
            {staff && hands.length > 0 && (
              <span className="ml-1 rounded-full bg-accent px-1.5 text-xs font-bold text-accent-foreground">
                {hands.length}
              </span>
            )}
          </TabButton>
        </div>
        {panel === "chat" ? (
          <LiveChat state={state} session={session} />
        ) : (
          <People
            people={state.people}
            staff={staff}
            speakers={stage.filter((p) => p.role === "viewer").length}
            onPromote={(p) => void act(() => promote(info.live.id, p.identity))}
            onDemote={(p) => void act(() => demote(info.live.id, p.identity))}
            onLower={(p) => void act(() => lowerHand(info.live.id, p.identity))}
          />
        )}
      </section>
    </main>
  );
}

function StageTile({
  person,
  audioOnly,
  big,
}: {
  person: LivePerson;
  audioOnly: boolean;
  big: boolean;
}) {
  const showVideo = !!person.video && (!audioOnly || person.isLocal);
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-3xl bg-white/5 ring-2 transition",
        big ? "aspect-video" : "aspect-[3/4]",
        person.speaking ? "ring-accent" : "ring-transparent",
      )}
      data-testid="stage-tile"
      aria-label={`${person.name}${person.speaking ? ", parle" : ""}`}
    >
      {showVideo ? (
        <VideoView track={person.video!} mirror={person.isLocal} />
      ) : (
        <div className="grid size-full place-items-center">
          <span className="grid size-16 place-items-center rounded-full bg-primary text-2xl font-bold text-primary-foreground">
            {person.name.charAt(0).toUpperCase()}
          </span>
        </div>
      )}
      <div className="absolute inset-x-2 bottom-2 flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-xs backdrop-blur">
        {person.micOn ? (
          <Mic className="size-3.5" aria-label="micro ouvert" />
        ) : (
          <MicOff className="size-3.5 text-red-300" aria-label="micro coupé" />
        )}
        <span className="truncate font-medium">
          {person.isLocal ? `${person.name} (moi)` : person.name}
        </span>
        {ROLE_LABEL[person.role] && (
          <span className="ml-auto shrink-0 rounded-full bg-accent px-1.5 text-[0.65rem] font-semibold text-accent-foreground">
            {ROLE_LABEL[person.role]}
          </span>
        )}
      </div>
    </div>
  );
}

function VideoView({ track, mirror }: { track: Track; mirror: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    track.attach(el);
    return () => {
      track.detach(el);
    };
  }, [track]);
  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted
      className={cn("size-full object-cover", mirror && "-scale-x-100")}
    />
  );
}

function LiveChat({ state, session }: { state: LiveState; session: LiveSession }) {
  const [text, setText] = useState("");
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [state.chat.length]);

  async function send(e: FormEvent) {
    e.preventDefault();
    if (await session.sendChat(text)) setText("");
  }

  return (
    <div className="flex flex-1 flex-col">
      <ul
        ref={listRef}
        role="log"
        aria-label="Chat du live"
        className="max-h-[40vh] flex-1 space-y-1.5 overflow-y-auto px-4 py-2 text-sm"
      >
        {state.chat.length === 0 && <li className="opacity-60">Dis bonjour à la famille !</li>}
        {state.chat.map((m) => (
          <li key={m.id} className="break-words">
            <span className={cn("font-semibold", m.mine ? "text-accent" : "text-white")}>
              {m.mine ? "Moi" : m.name}
            </span>{" "}
            <span className="opacity-90">{m.body}</span>
          </li>
        ))}
      </ul>
      <form onSubmit={send} className="flex gap-2 p-2">
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Écris un message…"
          aria-label="Message pour le chat du live"
          maxLength={MAX_LIVE_CHAT}
          className="rounded-full border-white/15 bg-white/10 text-night-foreground placeholder:text-white/50"
        />
        <Button
          type="submit"
          size="icon"
          className="size-11 shrink-0 rounded-full"
          disabled={!text.trim()}
          aria-label="Envoyer dans le chat"
        >
          <Send />
        </Button>
      </form>
    </div>
  );
}

function People({
  people,
  staff,
  speakers,
  onPromote,
  onDemote,
  onLower,
}: {
  people: LivePerson[];
  staff: boolean;
  speakers: number;
  onPromote: (p: LivePerson) => void;
  onDemote: (p: LivePerson) => void;
  onLower: (p: LivePerson) => void;
}) {
  const hands = people.filter((p) => p.handRaised);
  const others = people.filter((p) => !p.handRaised);
  const full = speakers >= MAX_SPEAKERS;
  return (
    <div className="max-h-[40vh] flex-1 overflow-y-auto px-3 pb-3 text-sm">
      {staff && hands.length > 0 && (
        <>
          <p className="px-1 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide opacity-70">
            Mains levées
          </p>
          <ul className="space-y-1.5">
            {hands.map((p) => (
              <li
                key={p.identity}
                className="flex items-center gap-2 rounded-2xl bg-white/10 px-3 py-2"
              >
                <Hand className="size-4 text-accent" aria-hidden />
                <span className="flex-1 truncate">{p.name}</span>
                <Button
                  size="sm"
                  className="rounded-full"
                  disabled={full}
                  onClick={() => onPromote(p)}
                >
                  Faire monter
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="rounded-full text-night-foreground hover:bg-white/10"
                  onClick={() => onLower(p)}
                >
                  Refuser
                </Button>
              </li>
            ))}
          </ul>
          {full && (
            <p className="px-1 pt-1 text-xs opacity-70">
              {MAX_SPEAKERS} intervenants au maximum sur scène.
            </p>
          )}
        </>
      )}
      <p className="px-1 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide opacity-70">
        Dans le live ({people.length})
      </p>
      <ul className="space-y-1">
        {others.map((p) => (
          <li key={p.identity} className="flex items-center gap-2 rounded-2xl px-3 py-1.5">
            <span className="flex-1 truncate">
              {p.isLocal ? `${p.name} (moi)` : p.name}
              {ROLE_LABEL[p.role] && (
                <span className="ml-2 text-xs text-accent">{ROLE_LABEL[p.role]}</span>
              )}
              {p.role === "viewer" && p.onStage && (
                <span className="ml-2 text-xs text-accent">Sur scène</span>
              )}
            </span>
            {staff && p.role === "viewer" && p.onStage && !p.isLocal && (
              <Button
                size="sm"
                variant="ghost"
                className="rounded-full text-night-foreground hover:bg-white/10"
                onClick={() => onDemote(p)}
              >
                Faire descendre
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function RoundButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      title={label}
      className={cn(
        "press grid size-12 place-items-center rounded-full transition [&_svg]:size-5",
        active ? "bg-white text-night" : "bg-white/10 text-night-foreground hover:bg-white/20",
      )}
    >
      {children}
    </button>
  );
}

function TabButton({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      onClick={onClick}
      className={cn(
        "press flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium",
        selected ? "bg-white text-night" : "opacity-75 hover:opacity-100",
      )}
    >
      {children}
    </button>
  );
}

function FullMessage({ title, text, back }: { title: string; text?: string; back?: boolean }) {
  return (
    <main className="night-stage grid min-h-[100svh] place-items-center px-6 text-center text-night-foreground">
      <div role="status">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {text && <p className="mt-2 opacity-75">{text}</p>}
        {back && (
          <Button asChild className="mt-6 rounded-full">
            <Link to="/enseignements">Retour aux enseignements</Link>
          </Button>
        )}
      </div>
    </main>
  );
}
