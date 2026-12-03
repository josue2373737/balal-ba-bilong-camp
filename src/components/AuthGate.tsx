import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Connexion, « mot de passe oublié » et nouveau mot de passe ; affiche les enfants une fois connecté. */
export function AuthGate({ redirectPath, children }: { redirectPath: string; children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => { setSignedIn(!!data.session); setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      setSignedIn(!!session);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function login(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError(""); setInfo("");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setError("Connexion impossible. Vérifiez l’e-mail et le mot de passe.");
    setBusy(false);
  }
  async function forgot() {
    setError(""); setInfo("");
    if (!email) { setError("Saisissez d’abord votre e-mail ci-dessus."); return; }
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}${redirectPath}` });
    setBusy(false);
    if (error) setError("Envoi impossible pour le moment. Réessayez dans quelques minutes.");
    else setInfo("Si ce compte existe, un e-mail avec un lien vient d’être envoyé.");
  }
  async function saveNewPassword(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setBusy(false);
    if (error) { setError("Mot de passe refusé : choisissez-en un plus long (12 caractères ou plus)."); return; }
    setRecovery(false); setNewPassword(""); setInfo("Mot de passe modifié.");
  }

  if (!ready) return <p className="mt-8 text-muted-foreground">Chargement…</p>;

  if (signedIn && recovery) {
    return (
      <form onSubmit={saveNewPassword} className="mt-8 space-y-4">
        <div className="space-y-2"><Label htmlFor="new-password">Nouveau mot de passe</Label><Input id="new-password" type="password" autoComplete="new-password" minLength={12} required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} /></div>
        <Button type="submit" disabled={busy}>{busy && <LoaderCircle className="animate-spin motion-reduce:animate-none" />} Enregistrer le mot de passe</Button>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </form>
    );
  }

  if (!signedIn) {
    return (
      <form onSubmit={login} className="mt-8 space-y-4">
        <div className="space-y-2"><Label htmlFor="auth-email">E-mail</Label><Input id="auth-email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="space-y-2"><Label htmlFor="auth-password">Mot de passe</Label><Input id="auth-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        <Button type="submit" disabled={busy}>{busy && <LoaderCircle className="animate-spin motion-reduce:animate-none" />} Se connecter</Button>
        <p><button type="button" onClick={forgot} className="text-sm underline underline-offset-4">Mot de passe oublié ?</button></p>
        {info && <p role="status" className="text-sm text-foreground">{info}</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </form>
    );
  }

  return <>{children}</>;
}
