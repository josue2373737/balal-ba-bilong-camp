import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import { ReceptionCard } from "@/components/ReceptionCard";
import { SiteFooter } from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { listReceptions, splitReceptions } from "@/lib/receptions";

export const Route = createFileRoute("/association")({
  head: () => ({
    meta: [
      { title: "Association Mahol Ma Ndap | Réceptions et réunions" },
      {
        name: "description",
        content:
          "Le calendrier des réceptions de l'association Mahol Ma Ndap : qui reçoit, quand et où.",
      },
    ],
  }),
  component: AssociationPage,
});

function AssociationPage() {
  const q = useQuery({ queryKey: ["receptions"], queryFn: listReceptions });
  const { upcoming, past } = splitReceptions(q.data ?? []);
  const [next, ...later] = upcoming;

  return (
    <div className="min-h-screen bg-background">
      <main className="mx-auto max-w-4xl px-6 py-16">
        <p className="text-sm font-medium uppercase tracking-wide text-muted-foreground">
          L'association
        </p>
        <h1 className="mt-2 text-4xl text-foreground sm:text-6xl">Mahol Ma Ndap</h1>
        <p className="mt-4 max-w-prose text-lg text-foreground/80">
          Tout au long de l'année, les familles de l'association se retrouvent à tour de rôle chez
          l'un ou l'autre. Voici le calendrier des réceptions : qui reçoit, quand et où.
        </p>

        <section className="mt-14" aria-labelledby="prochaine">
          <h2 id="prochaine" className="text-3xl text-foreground">
            Prochaine réception
          </h2>
          {q.isPending && <p className="mt-6 text-muted-foreground">Chargement…</p>}
          {q.isError && (
            <p role="alert" className="mt-6 text-destructive">
              Le calendrier n'a pas pu être chargé. Réessayez dans un instant.
            </p>
          )}
          {q.data && !next && (
            <p className="mt-6 text-muted-foreground">
              La prochaine réception sera annoncée ici très bientôt.
            </p>
          )}
          {next && (
            <div className="mt-6">
              <ReceptionCard r={next} highlight />
            </div>
          )}
        </section>

        {later.length > 0 && (
          <section className="mt-14" aria-labelledby="ensuite">
            <h2 id="ensuite" className="text-2xl text-foreground">
              Ensuite
            </h2>
            <ul className="mt-6 grid gap-4 sm:grid-cols-2">
              {later.map((r) => (
                <li key={r.id}>
                  <ReceptionCard r={r} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {past.length > 0 && (
          <section className="mt-14" aria-labelledby="passees">
            <h2 id="passees" className="text-2xl text-foreground">
              Réceptions passées
            </h2>
            <ul className="mt-6 grid gap-4 sm:grid-cols-2">
              {past.map((r) => (
                <li key={r.id}>
                  <ReceptionCard r={r} past />
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-16 rounded-md rounded-br-[3rem] bg-primary p-8 text-primary-foreground sm:p-10">
          <h2 className="text-2xl">Vous souhaitez recevoir l'association ?</h2>
          <p className="mt-3 max-w-prose text-primary-foreground/90">
            Écrivez-nous sur WhatsApp pour proposer une date : nous l'ajouterons au calendrier.
          </p>
          <Button asChild size="lg" variant="secondary" className="mt-6">
            <a href="https://wa.me/237678672027">
              <MessageCircle /> Écrire sur WhatsApp
            </a>
          </Button>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
