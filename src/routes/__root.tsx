import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import { EntryGate } from "@/components/EntryGate";
import { MenuDrawer, MobileBar, Sidebar } from "@/components/SiteNav";
import appCss from "../styles.css?url";

function NotFoundComponent() {
  return (
    <div className="night-stage grain relative flex min-h-screen items-center justify-center overflow-hidden px-5">
      <span
        aria-hidden="true"
        className="print drift absolute right-[8%] top-[12%] hidden w-64 rotate-6 opacity-60 blur-[1px] md:block"
      >
        <img src="/photos/p2.jpg" alt="" style={{ aspectRatio: 960 / 432 }} />
      </span>
      <div className="relative max-w-md text-center">
        <p className="display-lit font-display text-[8rem] font-extrabold leading-none tracking-[-0.05em]">
          404
        </p>
        <h1 className="mt-4 text-2xl">Cette page n’existe pas</h1>
        <p className="mt-2 text-night-foreground/75">
          Le lien est peut-être ancien, ou la page a été déplacée.
        </p>
        <Link
          to="/"
          className="press mt-8 inline-flex items-center justify-center rounded-full bg-accent px-6 py-3 font-semibold text-accent-foreground"
        >
          Revenir à l’accueil
        </Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          La page n’a pas pu se charger
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Vérifiez votre connexion, puis réessayez. Vous pouvez aussi revenir à l’accueil.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Réessayer
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-full border border-input bg-background px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Revenir à l’accueil
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Mahol Ma Ndap" },
      {
        name: "description",
        content:
          "L'association Mahol Ma Ndap : réceptions, camp biblique Balal ba Bilong, enseignements et souvenirs.",
      },
      { name: "author", content: "Mahol Ma Ndap" },
      { name: "theme-color", content: "#2E3192" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "Mahol" },
      { property: "og:title", content: "Mahol Ma Ndap" },
      {
        property: "og:description",
        content:
          "Réceptions, camp biblique Balal ba Bilong, enseignements et souvenirs de l'association.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700;12..96,800&family=Figtree:wght@400;500;600&family=Literata:ital,opsz,wght@1,7..72,400;1,7..72,500&display=swap",
      },
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", type: "image/png", href: "/favicon.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const pathname = useRouterState({ select: (st) => st.location.pathname });

  const isHome = pathname === "/";
  const page = (
    <div key={pathname}>
      <Outlet />
    </div>
  );

  // L'administration garde sa propre connexion par e-mail ; tout le reste passe par la porte d'entrée.
  const open = pathname.startsWith("/admin");
  const layout = isHome ? (
    <>
      <div className="fixed right-4 top-4 z-40">
        <MenuDrawer floating />
      </div>
      {page}
    </>
  ) : (
    <div className="lg:flex">
      <Sidebar />
      <div className="min-w-0 flex-1">
        <MobileBar />
        {page}
      </div>
    </div>
  );

  return (
    <QueryClientProvider client={queryClient}>
      {open ? layout : <EntryGate>{layout}</EntryGate>}
    </QueryClientProvider>
  );
}
