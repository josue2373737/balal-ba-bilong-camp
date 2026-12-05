import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LogOut, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { AuthGate } from "@/components/AuthGate";
import { TeachingEditor } from "@/components/TeachingEditor";
import { MeditationsManager } from "@/components/association/MeditationsManager";
import { AnnouncementsManager } from "@/components/Announcements";
import { formatDate, isTeacher, listAllForTeachers, type Teaching } from "@/lib/teachings";

export const Route = createFileRoute("/enseignant")({
  head: () => ({ meta: [{ title: "Espace encadreur | Balal ba Bilong" }, { name: "robots", content: "noindex" }] }),
  component: TeacherPage,
});

function TeacherPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="text-4xl text-foreground">Espace encadreur</h1>
      <p className="mt-2 text-foreground/80"><Link to="/" className="underline underline-offset-4">← Retour au site</Link></p>
      <AuthGate redirectPath="/enseignant"><TeacherArea /></AuthGate>
    </main>
  );
}

function TeacherArea() {
  const qc = useQueryClient();
  const allowed = useQuery({ queryKey: ["is-teacher"], queryFn: isTeacher });
  const list = useQuery({ queryKey: ["teacher-list"], queryFn: listAllForTeachers, enabled: allowed.data === true });
  const [editing, setEditing] = useState<Teaching | "new" | null>(null);

  if (allowed.isPending) return <p className="mt-8 text-muted-foreground">Vérification…</p>;
  if (!allowed.data) {
    return (
      <div className="mt-8 space-y-4">
        <p role="alert" className="text-destructive">Ce compte n’est pas encore encadreur. Demandez à l’administrateur de vous ajouter.</p>
        <Button variant="outline" onClick={() => supabase.auth.signOut()}><LogOut /> Se déconnecter</Button>
      </div>
    );
  }

  const close = () => { setEditing(null); void qc.invalidateQueries({ queryKey: ["teacher-list"] }); void qc.invalidateQueries({ queryKey: ["teachings"] }); };

  return (
    <div className="mt-8 space-y-6">
      {editing ? (
        <TeachingEditor key={editing === "new" ? "new" : editing.id} teaching={editing === "new" ? null : editing} onDone={close} />
      ) : (
        <>
          <MeditationsManager kind="camp" />
          <AnnouncementsManager />
          <MeditationsManager kind="association" />
          <h2 className="pt-4 text-2xl">Enseignements</h2>
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => setEditing("new")}><Plus /> Nouvel enseignement</Button>
            <Button variant="outline" onClick={() => supabase.auth.signOut()}><LogOut /> Se déconnecter</Button>
          </div>
          {list.isError && <p role="alert" className="text-sm text-destructive">La liste n’a pas pu être chargée.</p>}
          <ul className="space-y-3">
            {list.data?.map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => setEditing(t)} className="w-full rounded-md border border-border bg-card p-4 text-left shadow-soft transition hover:border-primary">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-foreground">{t.context === "camp" ? `Jour ${t.day_number}` : "Hors camp"} · {t.title}</span>
                    <span className={`rounded-full px-3 py-1 text-xs ${t.status === "published" ? "bg-accent text-accent-foreground" : "bg-secondary"}`}>{t.status === "published" ? "Publié" : "Brouillon"}</span>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{t.edition_year}{t.verse_ref ? ` · ${t.verse_ref}` : ""}{t.author_name ? ` · ${t.author_name}` : ""} · {formatDate(t.created_at)}</p>
                </button>
              </li>
            ))}
            {list.data && !list.data.length && <li className="text-muted-foreground">Aucun enseignement pour l’instant. Commencez par « Nouvel enseignement ».</li>}
          </ul>
        </>
      )}
    </div>
  );
}
