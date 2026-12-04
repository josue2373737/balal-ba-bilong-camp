import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { User } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { FaceCrop } from "@/components/FaceCrop";
import { loadPeople } from "@/lib/faces";
import { loadMemories } from "@/lib/memories";
import { staticPhotos } from "@/lib/static-photos";

/**
 * Le mot « membres » dans un texte : au clic, la liste des membres de l'application
 * (les albums par visage auxquels l'administrateur a donné un nom).
 */
export function MembersWord({ children = "membres" }: { children?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="cursor-pointer font-semibold text-primary underline decoration-accent decoration-2 underline-offset-4 transition-colors hover:text-foreground hover:decoration-[3px]"
      >
        {children}
      </button>
      <MembersDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

function MembersDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const people = useQuery({ queryKey: ["people"], queryFn: loadPeople, enabled: open });
  const memories = useQuery({
    queryKey: ["camp-memories"],
    queryFn: loadMemories,
    enabled: open,
    staleTime: 60 * 60 * 1000,
  });
  const photos = [...staticPhotos, ...(memories.data ?? [])];
  const members = (people.data ?? [])
    .filter((p) => p.name?.trim())
    .sort((a, b) => a.name!.localeCompare(b.name!, "fr"));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88svh] max-w-3xl overflow-y-auto rounded-[1.75rem] border-0 p-6 sm:p-8">
        <DialogTitle className="font-display text-3xl font-extrabold tracking-tight">
          Les membres
        </DialogTitle>
        <DialogDescription>
          {members.length
            ? `${members.length} membre${members.length > 1 ? "s" : ""} de la famille Mahol Ma Ndap. Touchez un visage pour voir ses photos.`
            : "La famille Mahol Ma Ndap."}
        </DialogDescription>

        {people.isPending && (
          <ul className="grid grid-cols-3 gap-4 sm:grid-cols-4">
            {Array.from({ length: 8 }, (_, i) => (
              <li key={i} className="aspect-square animate-pulse rounded-full bg-secondary" />
            ))}
          </ul>
        )}
        {people.isError && (
          <p role="alert" className="text-destructive">
            La liste n'a pas pu être chargée. Réessayez dans un instant.
          </p>
        )}
        {people.data && !members.length && (
          <p className="rounded-2xl border border-dashed border-foreground/20 p-6 text-muted-foreground">
            Les membres apparaîtront ici dès que leurs albums photo auront reçu un nom.
          </p>
        )}

        {members.length > 0 && (
          <ul className="grid grid-cols-3 gap-x-4 gap-y-6 sm:grid-cols-4">
            {members.map((p) => {
              const cover = photos.find((x) => x.key === p.coverKey);
              return (
                <li key={p.id}>
                  <Link
                    to="/albums"
                    onClick={() => onOpenChange(false)}
                    className="press group block text-center"
                  >
                    {cover && p.coverBox ? (
                      <FaceCrop
                        src={cover.src}
                        box={p.coverBox}
                        className="mx-auto w-full max-w-28 rounded-full ring-2 ring-transparent ring-offset-2 transition group-hover:ring-accent"
                      />
                    ) : (
                      <span className="mx-auto flex aspect-square w-full max-w-28 items-center justify-center rounded-full bg-secondary text-muted-foreground">
                        <User className="size-1/3" />
                      </span>
                    )}
                    <span className="mt-2 block truncate font-display font-semibold text-foreground">
                      {p.name}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
