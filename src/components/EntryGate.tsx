import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { KeyRound, LoaderCircle, LogOut, UserRound, UsersRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signInFamily, signInMember, signOut, useAccess } from "@/lib/access";
import { cn } from "@/lib/utils";

/**
 * Porte d'entrée de l'application : sans le code familial ou un compte membre,
 * on ne voit que cet écran. Les données sont protégées côté Supabase (RLS) ;
 * cet écran évite simplement d'afficher des pages vides.
 */
export function EntryGate({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const { ready, session, access, error } = useAccess();

  // Changement de compte : on oublie tout ce qui a été chargé avec l'ancien.
  const lastUser = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_e, s) => {
      const uid = s?.user.id ?? null;
      if (lastUser.current !== undefined && lastUser.current !== uid) void qc.resetQueries();
      lastUser.current = uid;
    });
    return () => data.subscription.unsubscribe();
  }, [qc]);

  if (!ready) return <Splash />;
  if (session && access && access.kind !== "none") return <>{children}</>;
  if (session && error) {
    return (
      <EntryScreen>
        <p role="alert" className="text-destructive">
          Impossible de vérifier votre accès. Vérifiez votre connexion puis rechargez la page.
        </p>
      </EntryScreen>
    );
  }
  return (
    <EntryScreen>
      {session && access?.kind === "none" && (
        <p role="alert" className="mb-5 text-sm text-destructive">
          Ce compte n'a plus accès à l'application. Entrez le code familial ou vos identifiants.
        </p>
      )}
      <EntryForms />
    </EntryScreen>
  );
}

function Splash() {
  return (
    <div className="night-stage grain grid min-h-svh place-items-center">
      <img
        src="/photos/logo.jpg"
        alt="Mahol Ma Ndap"
        className="h-14 w-auto rounded-xl bg-background px-3 py-2 opacity-90 motion-safe:animate-pulse"
      />
    </div>
  );
}

function EntryScreen({ children }: { children: ReactNode }) {
  return (
    <div className="night-stage grain relative flex min-h-svh items-center justify-center overflow-hidden px-5 py-12">
      <span
        aria-hidden="true"
        className="print drift absolute -left-10 top-[8%] hidden w-72 -rotate-6 opacity-40 blur-[1px] md:block"
      >
        <img src="/photos/p3.jpg" alt="" style={{ aspectRatio: 960 / 432 }} />
      </span>
      <span
        aria-hidden="true"
        className="print drift absolute -right-8 bottom-[10%] hidden w-64 rotate-6 opacity-40 blur-[1px] md:block"
      >
        <img src="/photos/p7.jpg" alt="" style={{ aspectRatio: 960 / 432 }} />
      </span>
      <div className="relative w-full max-w-md">
        <img
          src="/photos/logo.jpg"
          alt="Logo Mahol Ma Ndap"
          className="soft-rise mx-auto h-14 w-auto rounded-xl bg-background px-3 py-2 shadow-soft"
          style={{ "--d": "0.1s" } as CSSProperties}
        />
        <h1
          className="soft-rise display-lit mt-6 text-center text-[clamp(2.8rem,12vw,4.5rem)] font-extrabold leading-[0.85] tracking-[-0.045em]"
          style={{ "--d": "0.3s" } as CSSProperties}
        >
          Mahol Ma Ndap
        </h1>
        <p
          className="soft-rise mt-4 text-center text-night-foreground/75"
          style={{ "--d": "0.5s" } as CSSProperties}
        >
          L'application de la famille. Elle est réservée aux nôtres.
        </p>
        <div
          className="soft-rise mt-8 rounded-[1.75rem] bg-card p-6 text-foreground shadow-[0_40px_90px_-40px_var(--color-primary)] sm:p-8"
          style={{ "--d": "0.7s" } as CSSProperties}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

type Mode = "famille" | "membre";

function EntryForms() {
  const [mode, setMode] = useState<Mode>("famille");
  return (
    <>
      <div
        role="tablist"
        aria-label="Comment entrer"
        className="grid grid-cols-2 gap-1 rounded-full bg-secondary p-1"
      >
        {(
          [
            ["famille", "Code familial", UsersRound],
            ["membre", "Membre", UserRound],
          ] as const
        ).map(([m, label, Icon]) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={cn(
              "press flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium transition-colors",
              mode === m
                ? "bg-primary text-primary-foreground shadow-soft"
                : "text-foreground/70 hover:text-foreground",
            )}
          >
            <Icon className="size-4" /> {label}
          </button>
        ))}
      </div>
      <div className="mt-6">{mode === "famille" ? <FamilyForm /> : <MemberLoginForm />}</div>
    </>
  );
}

function FamilyForm() {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await signInFamily(code);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      <Label htmlFor="family-code">Code familial</Label>
      <Input
        id="family-code"
        type="password"
        autoComplete="current-password"
        required
        minLength={6}
        value={code}
        onChange={(e) => setCode(e.target.value)}
      />
      <Button type="submit" disabled={busy} className="w-full">
        {busy ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <KeyRound />}{" "}
        Entrer
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Le code vous est donné par la famille. Une fois entré, votre téléphone s'en souvient.
      </p>
    </form>
  );
}

/** Connexion d'un membre de l'association (identifiant + code PIN). */
export function MemberLoginForm({ hint }: { hint?: string }) {
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await signInMember(username, pin);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-3 text-left">
      <div className="space-y-1.5">
        <Label htmlFor="member-username">Identifiant</Label>
        <Input
          id="member-username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="member-pin">Code PIN</Label>
        <Input
          id="member-pin"
          type="password"
          inputMode="numeric"
          autoComplete="current-password"
          required
          minLength={6}
          value={pin}
          onChange={(e) => setPin(e.target.value)}
        />
      </div>
      <Button type="submit" disabled={busy} className="w-full">
        {busy ? (
          <LoaderCircle className="animate-spin motion-reduce:animate-none" />
        ) : (
          <UserRound />
        )}{" "}
        Se connecter
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        {hint ?? "Identifiant ou PIN oublié ? Demandez-les à l'administrateur."}
      </p>
    </form>
  );
}

/** Petit encart « connecté en tant que » avec déconnexion, pour le menu. */
export function AccountBadge({ onAction }: { onAction?: () => void }) {
  const { access } = useAccess();
  if (!access || access.kind === "none") return null;
  const who =
    access.kind === "admin"
      ? "Administrateur"
      : access.member
        ? access.member.full_name
        : "Famille (code familial)";
  return (
    <div className="mt-auto rounded-xl bg-secondary/70 p-3 text-sm">
      <p className="text-muted-foreground">Connecté</p>
      <p className="truncate font-medium text-foreground">{who}</p>
      <button
        type="button"
        onClick={() => {
          onAction?.();
          void signOut();
        }}
        className="mt-2 inline-flex items-center gap-1.5 text-foreground/70 underline underline-offset-4 hover:text-foreground"
      >
        <LogOut className="size-4" />{" "}
        {access.kind === "family" ? "Changer de compte" : "Se déconnecter"}
      </button>
    </div>
  );
}
