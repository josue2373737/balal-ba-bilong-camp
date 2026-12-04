import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { FaceCrop } from "@/components/FaceCrop";
import { loadPeople } from "@/lib/faces";
import { groupByFamily, listFamilies, listMembers } from "@/lib/access";
import { loadMemories } from "@/lib/memories";
import { staticPhotos } from "@/lib/static-photos";

/**
 * Le mot « membres » dans un texte : au clic, la liste des membres de l'association,
 * famille par famille (photo tirée de l'album par visage relié par l'administrateur).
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
  const members = useQuery({ queryKey: ["members"], queryFn: listMembers, enabled: open });
  const families = useQuery({ queryKey: ["families"], queryFn: listFamilies, enabled: open });
  const people = useQuery({ queryKey: ["people"], queryFn: loadPeople, enabled: open });
  const memories = useQuery({
    queryKey: ["camp-memories"],
    queryFn: loadMemories,
    enabled: open,
    staleTime: 60 * 60 * 1000,
  });
  const photos = [...staticPhotos, ...(memories.data ?? [])];
  const groups = groupByFamily(members.data ?? [], families.data ?? []);
  const count = members.data?.length ?? 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88svh] max-w-3xl overflow-y-auto rounded-[1.75rem] border-0 p-6 sm:p-8">
        <DialogTitle className="font-display text-3xl font-extrabold tracking-tight">
          Les membres
        </DialogTitle>
        <DialogDescription>
          {count
            ? `${count} membres de l'association Mahol Ma Ndap, famille par famille.`
            : "L'association Mahol Ma Ndap."}
        </DialogDescription>

        {members.isPending && (
          <ul className="grid grid-cols-3 gap-4 sm:grid-cols-4">
            {Array.from({ length: 8 }, (_, i) => (
              <li key={i} className="aspect-square animate-pulse rounded-full bg-secondary" />
            ))}
          </ul>
        )}
        {members.isError && (
          <p role="alert" className="text-destructive">
            La liste n'a pas pu être chargée. Réessayez dans un instant.
          </p>
        )}

        <div className="space-y-7">
          {groups.map(({ family, members: ms }) => (
            <section key={family?.id ?? "bureau"}>
              <h3 className="border-b border-foreground/10 pb-1.5 font-display text-lg font-bold text-primary">
                {family?.name ?? "Bureau d'honneur"}
              </h3>
              <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
                {ms.map((m) => {
                  const person = people.data?.find((p) => p.id === m.face_person_id);
                  const cover = person && photos.find((x) => x.key === person.coverKey);
                  const face =
                    cover && person?.coverBox ? (
                      <FaceCrop
                        src={cover.src}
                        box={person.coverBox}
                        className="mx-auto w-full max-w-24 rounded-full ring-2 ring-transparent ring-offset-2 transition group-hover:ring-accent"
                      />
                    ) : (
                      <span className="mx-auto flex aspect-square w-full max-w-24 items-center justify-center rounded-full bg-secondary font-display text-2xl font-bold text-primary">
                        {initials(m.full_name)}
                      </span>
                    );
                  const label = (
                    <>
                      {face}
                      <span className="mt-2 block text-sm font-semibold leading-tight text-foreground">
                        {m.full_name}
                      </span>
                      {m.title && (
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                          {m.title}
                        </span>
                      )}
                    </>
                  );
                  return (
                    <li key={m.id} className="text-center">
                      {person ? (
                        <Link
                          to="/albums"
                          onClick={() => onOpenChange(false)}
                          className="press group block"
                        >
                          {label}
                        </Link>
                      ) : (
                        label
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function initials(name: string) {
  const parts = name
    .replace(/^(mme|m\.)\s+/i, "")
    .split(/\s+/)
    .filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase();
}
