import { Link } from "@tanstack/react-router";
import {
  BookOpen,
  CalendarHeart,
  Clapperboard,
  Home,
  Images,
  Menu,
  Tent,
  UsersRound,
} from "lucide-react";
import { useState } from "react";

import { AccountBadge } from "@/components/EntryGate";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

type Item = {
  to: "/" | "/camp" | "/association" | "/enseignements" | "/art-passion" | "/photos" | "/albums";
  label: string;
  icon: typeof Home;
};

const sections: { title?: string; items: Item[] }[] = [
  {
    items: [
      { to: "/", label: "Accueil", icon: Home },
      { to: "/association", label: "Association", icon: CalendarHeart },
    ],
  },
  {
    title: "Camp biblique",
    items: [
      { to: "/camp", label: "Le camp", icon: Tent },
      { to: "/enseignements", label: "Enseignements", icon: BookOpen },
      { to: "/art-passion", label: "Art et passion", icon: Clapperboard },
    ],
  },
  {
    title: "Photos du camp",
    items: [
      { to: "/photos", label: "Édition précédente", icon: Images },
      { to: "/albums", label: "Albums", icon: UsersRound },
    ],
  },
];

const linkClass =
  "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[0.95rem] font-medium text-foreground/75 transition-[background-color,color,transform] duration-300 hover:translate-x-0.5 hover:bg-secondary hover:text-foreground motion-reduce:transition-none data-[status=active]:bg-primary data-[status=active]:text-primary-foreground data-[status=active]:shadow-[0_12px_24px_-14px_var(--color-primary)]";

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Menu principal" className="flex flex-col gap-6">
      {sections.map((section, i) => (
        <div key={section.title ?? i} className="flex flex-col gap-1">
          {section.title && (
            <p className="px-3 pb-1 text-sm font-medium text-muted-foreground">{section.title}</p>
          )}
          {section.items.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              onClick={onNavigate}
              activeOptions={{ exact: to === "/" }}
              className={linkClass}
            >
              <Icon className="size-5 shrink-0" aria-hidden="true" />
              {label}
              <span
                aria-hidden="true"
                className="ml-auto size-1.5 scale-0 rounded-full bg-accent transition-transform duration-300 group-data-[status=active]:scale-100"
              />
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
      <img src="/photos/logo.jpg" alt="" className="h-9 w-auto rounded-md" />
      <span className="font-display font-bold leading-tight tracking-tight text-foreground">
        Mahol Ma Ndap
      </span>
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
            ? "press glass-night flex size-12 items-center justify-center rounded-full text-night-foreground"
            : "press flex size-10 items-center justify-center rounded-xl text-foreground hover:bg-secondary"
        }
      >
        <Menu className="size-6" />
      </SheetTrigger>
      <SheetContent side="left" className="w-72 bg-background/85 p-6 backdrop-blur-xl">
        <SheetTitle className="mb-6">
          <Brand />
        </SheetTitle>
        <SheetDescription className="sr-only">Navigation du site</SheetDescription>
        <div className="flex h-[calc(100%-4rem)] flex-col gap-6">
          <NavList onNavigate={() => setOpen(false)} />
          <AccountBadge onAction={() => setOpen(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col gap-8 border-r border-foreground/10 bg-background/80 p-5 backdrop-blur-xl lg:flex">
      <Brand />
      <NavList />
      <AccountBadge />
    </aside>
  );
}

export function MobileBar() {
  return (
    <div className="glass sticky top-0 z-40 flex items-center gap-2 rounded-none border-x-0 border-t-0 px-3 py-2 lg:hidden">
      <MenuDrawer />
      <Brand />
    </div>
  );
}
