import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Copy,
  KeyRound,
  LoaderCircle,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  UserCheck,
  UserX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  familyCodeIsSet,
  groupByFamily,
  listFamilies,
  listMembers,
  ROLE_LABEL,
  saveMember,
  type Member,
  type Role,
} from "@/lib/access";
import {
  provisionMemberAccess,
  removeMemberAccess,
  resetMemberPin,
  setFamilyCode,
} from "@/lib/accounts.functions";
import { loadPeople } from "@/lib/faces";

const selectCls = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";
const ROLES = Object.keys(ROLE_LABEL) as Role[];
const errMsg = (err: unknown) =>
  (err as { issues?: { message: string }[] }).issues?.[0]?.message ?? (err as Error).message;

type Pin = { full_name: string; username: string; pin: string };

/** Code familial et comptes des membres (administrateur). */
export function AccountsAdmin() {
  const qc = useQueryClient();
  const members = useQuery({ queryKey: ["members"], queryFn: listMembers });
  const families = useQuery({ queryKey: ["families"], queryFn: listFamilies });
  const [pins, setPins] = useState<Pin[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Member | "new" | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["members"] });

  const missing = (members.data ?? []).filter((m) => !m.user_id);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (err) {
      setError(errMsg(err));
    }
    setBusy(false);
    await refresh();
  }

  const provision = (ids: string[]) =>
    run(async () => {
      const r = await provisionMemberAccess({ data: { ids } });
      setPins((p) => [...r.results, ...p]);
      if (r.failures.length) setError(r.failures.join(" · "));
    });

  const resetPin = (m: Member) =>
    run(async () => {
      if (!confirm(`Donner un nouveau PIN à ${m.full_name} ? L'ancien ne marchera plus.`)) return;
      const r = await resetMemberPin({ data: { id: m.id } });
      setPins((p) => [{ full_name: m.full_name, username: r.username, pin: r.pin }, ...p]);
    });

  const revoke = (m: Member, deleteMember: boolean) =>
    run(async () => {
      const q = deleteMember
        ? `Supprimer ${m.full_name} de la liste des membres ? Son accès sera aussi supprimé.`
        : `Retirer l'accès de ${m.full_name} ? Il ne pourra plus se connecter.`;
      if (!confirm(q)) return;
      await removeMemberAccess({ data: { id: m.id, deleteMember } });
    });

  const groups = groupByFamily(members.data ?? [], families.data ?? []);

  return (
    <section className="space-y-6 rounded-md border border-border bg-card p-6">
      <h2 className="text-2xl">Comptes et accès</h2>

      <FamilyCodeForm />

      <div className="space-y-3">
        <h3 className="text-xl">Membres de l'association</h3>
        <p className="text-sm text-foreground/80">
          Chaque membre se connecte avec son identifiant et un code PIN à 6 chiffres. Les PIN ne
          sont affichés qu'une seule fois : notez-les ou faites une capture avant de quitter la
          page.
        </p>
        <div className="flex flex-wrap gap-2">
          {missing.length > 0 && (
            <Button onClick={() => provision(missing.map((m) => m.id))} disabled={busy}>
              {busy ? (
                <LoaderCircle className="animate-spin motion-reduce:animate-none" />
              ) : (
                <UserCheck />
              )}
              Créer les accès manquants ({missing.length})
            </Button>
          )}
          <Button variant="outline" onClick={() => setEditing("new")} disabled={busy}>
            <Plus /> Ajouter un membre
          </Button>
        </div>
      </div>

      {pins.length > 0 && <PinSheet pins={pins} onClear={() => setPins([])} />}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {editing && (
        <MemberForm
          key={editing === "new" ? "new" : editing.id}
          member={editing === "new" ? null : editing}
          onDone={async () => {
            setEditing(null);
            await refresh();
          }}
        />
      )}

      {members.isPending && <p className="text-muted-foreground">Chargement…</p>}
      {members.isError && (
        <p role="alert" className="text-sm text-destructive">
          Liste indisponible : le script SQL 0010 a-t-il été exécuté ?
        </p>
      )}

      <div className="space-y-5">
        {groups.map(({ family, members: ms }) => (
          <div key={family?.id ?? "sans"}>
            <p className="text-sm font-medium text-muted-foreground">
              {family?.name ?? "Sans famille"}
            </p>
            <ul className="mt-2 space-y-2">
              {ms.map((m) => (
                <li key={m.id} className="rounded-md bg-secondary/60 px-3 py-2.5 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-foreground">
                        {m.full_name}
                        {m.title && (
                          <span className="font-normal text-foreground/70"> · {m.title}</span>
                        )}
                      </p>
                      <p className="text-muted-foreground">
                        Identifiant : <code className="text-foreground">{m.username}</code> ·{" "}
                        {m.user_id ? (
                          "accès créé"
                        ) : (
                          <span className="text-destructive">pas encore d'accès</span>
                        )}
                        {m.roles.length > 0 &&
                          ` · ${m.roles.map((r) => ROLE_LABEL[r].split(" (")[0]).join(", ")}`}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditing(m)}
                        aria-label={`Modifier ${m.full_name}`}
                      >
                        <Pencil />
                      </Button>
                      {m.user_id ? (
                        <>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => resetPin(m)}
                            disabled={busy}
                          >
                            <RotateCcw /> PIN
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => revoke(m, false)}
                            disabled={busy}
                            aria-label={`Retirer l'accès de ${m.full_name}`}
                          >
                            <UserX />
                          </Button>
                        </>
                      ) : (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => provision([m.id])}
                          disabled={busy}
                        >
                          <UserCheck /> Créer l'accès
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => revoke(m, true)}
                        disabled={busy}
                        aria-label={`Supprimer ${m.full_name}`}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function PinSheet({ pins, onClear }: { pins: Pin[]; onClear: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = pins
    .map((p) => `${p.full_name}\n  Identifiant : ${p.username}\n  PIN : ${p.pin}`)
    .join("\n\n");
  return (
    <div role="status" className="space-y-3 rounded-md border-2 border-accent bg-accent/15 p-4">
      <p className="font-medium text-foreground">Accès à transmettre (affichés une seule fois)</p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {pins.map((p) => (
          <li key={p.username + p.pin} className="rounded-md bg-background px-3 py-2 text-sm">
            <p className="font-medium">{p.full_name}</p>
            <p className="font-mono">
              {p.username} · <strong>{p.pin}</strong>
            </p>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true))}
        >
          <Copy /> {copied ? "Copié" : "Copier la liste"}
        </Button>
        <Button size="sm" variant="ghost" onClick={onClear}>
          J'ai noté, masquer
        </Button>
      </div>
    </div>
  );
}

function FamilyCodeForm() {
  const qc = useQueryClient();
  const isSet = useQuery({ queryKey: ["family-code-set"], queryFn: familyCodeIsSet });
  const [code, setCode] = useState("");
  const [logoutAll, setLogoutAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await setFamilyCode({ data: { code, logoutAll } });
      setCode("");
      setMsg({
        ok: true,
        text: logoutAll
          ? "Nouveau code enregistré. Tous les téléphones devront le saisir."
          : "Code familial enregistré. Partagez-le uniquement avec la famille.",
      });
      await qc.invalidateQueries({ queryKey: ["family-code-set"] });
    } catch (err) {
      setMsg({ ok: false, text: errMsg(err) });
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="space-y-2 rounded-md bg-secondary/50 p-4">
      <Label htmlFor="family-code-new">
        {isSet.data ? "Changer le code familial" : "Définir le code familial"}
      </Label>
      <p className="text-xs text-muted-foreground">
        {isSet.data
          ? "Un code existe déjà. Les téléphones déjà entrés restent connectés, sauf si vous cochez la case."
          : "Aucun code pour l'instant : la famille ne peut pas encore entrer dans l'application."}
      </p>
      <div className="flex flex-wrap gap-2">
        <Input
          id="family-code-new"
          type="text"
          autoComplete="off"
          minLength={6}
          maxLength={72}
          required
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="6 caractères minimum"
          className="max-w-xs"
        />
        <Button type="submit" variant="outline" disabled={busy}>
          {busy ? (
            <LoaderCircle className="animate-spin motion-reduce:animate-none" />
          ) : (
            <KeyRound />
          )}{" "}
          Enregistrer
        </Button>
      </div>
      {isSet.data && (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={logoutAll}
            onChange={(e) => setLogoutAll(e.target.checked)}
          />
          Déconnecter tous les téléphones (si le code a circulé hors de la famille)
        </label>
      )}
      {msg && (
        <p
          role={msg.ok ? "status" : "alert"}
          className={msg.ok ? "text-sm" : "text-sm text-destructive"}
        >
          {msg.text}
        </p>
      )}
    </form>
  );
}

function MemberForm({ member, onDone }: { member: Member | null; onDone: () => void }) {
  const families = useQuery({ queryKey: ["families"], queryFn: listFamilies });
  const people = useQuery({ queryKey: ["people"], queryFn: loadPeople });
  const [form, setForm] = useState({
    full_name: member?.full_name ?? "",
    username: member?.username ?? "",
    family_id: member?.family_id ? String(member.family_id) : "",
    title: member?.title ?? "",
    roles: member?.roles ?? ([] as Role[]),
    face_person_id: member?.face_person_id ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const locked = !!member?.user_id; // l'identifiant sert à la connexion : on ne le change plus une fois l'accès créé

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await saveMember(
        {
          ...form,
          family_id: form.family_id ? Number(form.family_id) : null,
          face_person_id: form.face_person_id || null,
        },
        member?.id,
      );
      onDone();
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  }

  const toggleRole = (r: Role) =>
    setForm((f) => ({
      ...f,
      roles: f.roles.includes(r) ? f.roles.filter((x) => x !== r) : [...f.roles, r],
    }));

  return (
    <form
      onSubmit={submit}
      className="grid gap-3 rounded-md border border-primary/30 p-4 sm:grid-cols-2"
    >
      <p className="font-medium sm:col-span-2">
        {member ? `Modifier ${member.full_name}` : "Nouveau membre"}
      </p>
      <div className="space-y-1.5">
        <Label htmlFor="m-name">Nom complet</Label>
        <Input
          id="m-name"
          required
          value={form.full_name}
          onChange={(e) => setForm({ ...form, full_name: e.target.value })}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="m-user">Identifiant</Label>
        <Input
          id="m-user"
          required
          disabled={locked}
          autoCapitalize="none"
          value={form.username}
          onChange={(e) => setForm({ ...form, username: e.target.value })}
        />
        {locked && (
          <p className="text-xs text-muted-foreground">Fixé depuis la création de l'accès.</p>
        )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="m-family">Famille</Label>
        <select
          id="m-family"
          className={selectCls}
          value={form.family_id}
          onChange={(e) => setForm({ ...form, family_id: e.target.value })}
        >
          <option value="">Aucune</option>
          {families.data?.map((f) => (
            <option key={f.id} value={f.id}>
              {f.id}. {f.name}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="m-title">Fonction au bureau</Label>
        <Input
          id="m-title"
          value={form.title}
          placeholder="Ex. Trésorière"
          onChange={(e) => setForm({ ...form, title: e.target.value })}
        />
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="m-face">Album photo (pour sa photo dans la liste des membres)</Label>
        <select
          id="m-face"
          className={selectCls}
          value={form.face_person_id}
          onChange={(e) => setForm({ ...form, face_person_id: e.target.value })}
        >
          <option value="">Aucun</option>
          {people.data
            ?.filter((p) => p.name)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
        </select>
      </div>
      <fieldset className="space-y-1.5 sm:col-span-2">
        <legend className="text-sm font-medium">Rôles</legend>
        {ROLES.map((r) => (
          <label key={r} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.roles.includes(r)}
              onChange={() => toggleRole(r)}
            />{" "}
            {ROLE_LABEL[r]}
          </label>
        ))}
      </fieldset>
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <Button type="submit" disabled={busy}>
          {busy && <LoaderCircle className="animate-spin motion-reduce:animate-none" />} Enregistrer
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          Annuler
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive sm:col-span-2">
          {error}
        </p>
      )}
    </form>
  );
}
