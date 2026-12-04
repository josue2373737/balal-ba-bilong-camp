import type { CSSProperties } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import { ReceptionCard } from "@/components/ReceptionCard";
import { SiteFooter } from "@/components/SiteFooter";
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

const W = 960 / 432;

function AssociationPage() {
  const q = useQuery({ queryKey: ["receptions"], queryFn: listReceptions });
  const { upcoming, past } = splitReceptions(q.data ?? []);
  const [next, ...later] = upcoming;

  return (
    <div className="min-h-screen bg-background">
      <header className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-32 -top-40 size-[34rem] rounded-full bg-accent/20 blur-3xl"
        />
        <div className="relative mx-auto grid max-w-6xl items-end gap-12 px-5 pb-8 pt-16 sm:px-8 md:grid-cols-[1.2fr_1fr] md:pt-24">
          <div>
            <p className="soft-rise text-lg font-medium text-primary">L'association</p>
            <h1
              className="soft-rise mt-2 text-[clamp(3rem,9vw,6.5rem)] font-extrabold leading-[0.88] tracking-[-0.04em] text-foreground"
              style={{ "--d": "0.15s" } as CSSProperties}
            >
              Mahol
              <br />
              Ma Ndap
            </h1>
            <p
              className="soft-rise mt-6 max-w-prose text-lg text-foreground/80"
              style={{ "--d": "0.3s" } as CSSProperties}
            >
              Tout au long de l'année, les familles de l'association se retrouvent à tour de rôle
              chez l'un ou l'autre. Voici le calendrier des réceptions : qui reçoit, quand et où.
            </p>
          </div>
          <div aria-hidden="true" className="relative hidden h-64 md:block">
            <span
              className="settle print absolute right-6 top-0 w-[78%]"
              style={{ "--r": "5deg", "--d": "0.3s", rotate: "5deg" } as CSSProperties}
            >
              <img src="/photos/p6.jpg" alt="" style={{ aspectRatio: W }} />
            </span>
            <span
              className="settle print absolute bottom-0 left-0 w-[78%]"
              style={{ "--r": "-4deg", "--d": "0.5s", rotate: "-4deg" } as CSSProperties}
            >
              <img src="/photos/p8.jpg" alt="" style={{ aspectRatio: W }} />
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-24 sm:px-8">
        <section className="mt-14" aria-labelledby="prochaine">
          <h2 id="prochaine" className="text-3xl text-foreground sm:text-4xl">
            Prochaine réception
          </h2>
          {q.isPending && (
            <div className="mt-6 h-44 max-w-2xl animate-pulse rounded-[1.25rem] bg-secondary" />
          )}
          {q.isError && (
            <p role="alert" className="mt-6 text-destructive">
              Le calendrier n'a pas pu être chargé. Réessayez dans un instant.
            </p>
          )}
          {q.data && !next && (
            <p className="mt-6 rounded-[1.25rem] border border-dashed border-foreground/20 p-8 text-muted-foreground">
              La prochaine réception sera annoncée ici très bientôt.
            </p>
          )}
          {next && (
            <div className="soft-rise mt-6 max-w-2xl">
              <ReceptionCard r={next} highlight />
            </div>
          )}
        </section>

        <div className="mt-20 grid gap-16 lg:grid-cols-2">
          {later.length > 0 && (
            <section aria-labelledby="ensuite">
              <h2 id="ensuite" className="text-2xl text-foreground">
                Ensuite
              </h2>
              {/* fil du calendrier : une vraie suite de dates */}
              <ol className="relative mt-6 space-y-4 before:absolute before:bottom-6 before:left-[52px] before:top-6 before:w-px before:bg-primary/20">
                {later.map((r) => (
                  <li key={r.id} className="reveal relative">
                    <ReceptionCard r={r} />
                  </li>
                ))}
              </ol>
            </section>
          )}

          {past.length > 0 && (
            <section aria-labelledby="passees">
              <h2 id="passees" className="text-2xl text-foreground">
                Réceptions passées
              </h2>
              <ul className="mt-6 divide-y divide-foreground/10">
                {past.map((r) => (
                  <li key={r.id}>
                    <ReceptionCard r={r} past />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <section className="night-stage grain relative mt-24 overflow-hidden rounded-[2rem] p-8 sm:p-12">
          <div className="relative grid items-center gap-8 md:grid-cols-[1fr_auto]">
            <div>
              <h2 className="text-3xl sm:text-4xl">Vous souhaitez recevoir l'association ?</h2>
              <p className="mt-3 max-w-prose text-night-foreground/80">
                Écrivez-nous sur WhatsApp pour proposer une date : nous l'ajouterons au calendrier.
              </p>
            </div>
            <a
              href="https://wa.me/237678672027"
              className="press inline-flex w-fit items-center gap-2 rounded-full bg-accent px-6 py-3.5 font-semibold text-accent-foreground shadow-[0_16px_34px_-14px_var(--color-accent)]"
            >
              <MessageCircle className="size-5" /> Écrire sur WhatsApp
            </a>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
