import { Link } from "@tanstack/react-router";
import { BookOpen, Home, Images, Menu, UsersRound } from "lucide-react";
import { useState } from "react";

import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

const items = [
  { to: "/", label: "Accueil", icon: Home },
  { to: "/enseignements", label: "Enseignements", icon: BookOpen },
  { to: "/photos", label: "Photos", icon: Images },
  { to: "/albums", label: "Albums", icon: UsersRound },
] as const;

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Menu principal" className="flex flex-col gap-1">
      {items.map(({ to, label, icon: Icon }) => (
        <Link
          key={to}
          to={to}
          onClick={onNavigate}
          activeOptions={{ exact: to === "/" }}
          className="flex items-center gap-3 rounded-lg px-3 py-3 text-base font-medium text-foreground/80 transition-colors hover:bg-accent hover:text-foreground data-[status=active]:bg-primary data-[status=active]:text-primary-foreground"
        >
          <Icon className="size-5" aria-hidden="true" />
          {label}
        </Link>
      ))}
    </nav>
  );
}

function Brand() {
  return (
    <Link to="/" className="flex items-center gap-3">
      <img src="/photos/logo.jpg" alt="" className="h-9 w-auto rounded" />
      <span className="font-bold leading-tight text-foreground">Balal ba Bilong</span>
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
        <SheetTitle className="mb-6"><Brand /></SheetTitle>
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
