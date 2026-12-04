import { Link } from "@tanstack/react-router";
import { BookOpen, CalendarHeart, Home, Images, Menu, Tent, UsersRound } from "lucide-react";
import { useState } from "react";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

type Item = {
  to: "/" | "/camp" | "/association" | "/enseignements" | "/photos" | "/albums";
  label: string;
  icon: typeof Home;
};

const sections: { title?: string; items: Item[] }[] = [
  {
    items: [
      { to: "/", label: "Accueil", icon: Home },
      { to: "/camp", label: "Camp biblique", icon: Tent },
      { to: "/association", label: "Association", icon: CalendarHeart },
      { to: "/enseignements", label: "Enseignements", icon: BookOpen },
    ],
  },
  {
    title: "Photos et souvenirs",
    items: [
      { to: "/photos", label: "Édition précédente", icon: Images },
      { to: "/albums", label: "Albums", icon: UsersRound },
    ],
  },
];

const linkClass =
  "flex items-center gap-3 rounded-lg px-3 py-3 text-base font-medium text-foreground/80 transition-colors hover:bg-accent hover:text-foreground data-[status=active]:bg-primary data-[status=active]:text-primary-foreground";

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Menu principal" className="flex flex-col gap-6">
      {sections.map((section, i) => (
        <div key={section.title ?? i} className="flex flex-col gap-1">
          {section.title && (
            <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {section.title}
            </p>
          )}
          {section.items.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              onClick={onNavigate}
              activeOptions={{ exact: to === "/" }}
              className={linkClass}
            >
              <Icon className="size-5" aria-hidden="true" />
              {label}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}

function Brand() {
  return (
    <Link to="/" className="flex items-center gap-3">
      <img src="/photos/logo.jpg" alt="" className="h-9 w-auto rounded" />
      <span className="font-bold leading-tight text-foreground">Mahol Ma Ndap</span>
    </Link>
  );
}

export function MenuDrawer({ floating = false }: { floating?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        aria-label="Ouvrir le menu"
        className={
          floating
            ? "flex size-11 items-center justify-center rounded-full bg-background/90 text-foreground shadow-soft backdrop-blur transition-colors hover:bg-background"
            : "flex size-10 items-center justify-center rounded-lg text-foreground hover:bg-accent"
        }
      >
        <Menu className="size-6" />
      </SheetTrigger>
      <SheetContent side="left" className="w-72 bg-background p-6">
        <SheetTitle className="mb-6">
          <Brand />
        </SheetTitle>
        <SheetDescription className="sr-only">Navigation du site</SheetDescription>
        <NavList onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}

export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col gap-8 border-r border-border bg-background p-6 lg:flex">
      <Brand />
      <NavList />
    </aside>
  );
}

export function MobileBar() {
  return (
    <div className="sticky top-0 z-40 flex items-center gap-2 border-b border-border bg-background/95 px-3 py-2 backdrop-blur lg:hidden">
      <MenuDrawer />
      <Brand />
    </div>
  );
}
