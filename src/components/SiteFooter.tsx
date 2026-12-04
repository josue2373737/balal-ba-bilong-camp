import { Link } from "@tanstack/react-router";
import { Facebook, Instagram, Mail, MapPin, Phone } from "lucide-react";

export function SiteFooter() {
  return (
    <footer className="border-t-4 border-accent bg-foreground py-16 text-background">
      <div className="mx-auto grid max-w-6xl gap-10 px-6 sm:grid-cols-3">
        <div>
          <img
            src="/photos/logo.jpg"
            alt="Logo Mahol Ma Ndap"
            className="h-12 w-auto rounded-lg bg-background p-1.5"
          />
          <p className="mt-4 font-display text-2xl font-bold">Mahol Ma Ndap</p>
          <p className="mt-3 text-sm text-background/75">
            Association familiale, organisatrice du camp biblique Balal ba Bilong.
          </p>
        </div>
        <div>
          <p className="font-display text-lg font-semibold text-accent">Contact</p>
          <ul className="mt-3 space-y-2 text-sm text-background/75">
            <li>
              <a
                href="https://wa.me/237678672027"
                className="flex items-center gap-2 underline-offset-4 hover:text-background hover:underline"
              >
                <Phone className="size-4" /> +237 6 78 67 20 27 (WhatsApp)
              </a>
            </li>
            <li>
              <a
                href="mailto:Maholmandap@gmail.com"
                className="flex items-center gap-2 underline-offset-4 hover:text-background hover:underline"
              >
                <Mail className="size-4" /> Maholmandap@gmail.com
              </a>
            </li>
            <li className="flex items-center gap-2">
              <MapPin className="size-4" /> Mbalmayo, quartier Obeck
            </li>
          </ul>
        </div>
        <div>
          <p className="font-display text-lg font-semibold text-accent">Nous suivre</p>
          <div className="mt-3 flex gap-3">
            <a
              href="#"
              aria-label="Facebook"
              className="rounded-full border border-background/25 p-3 transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              <Facebook className="size-4" />
            </a>
            <a
              href="#"
              aria-label="Instagram"
              className="rounded-full border border-background/25 p-3 transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              <Instagram className="size-4" />
            </a>
          </div>
        </div>
      </div>
      <p className="mx-auto mt-12 max-w-6xl px-6 text-xs text-background/60">
        © {new Date().getFullYear()} Mahol Ma Ndap.{" "}
        <Link to="/enseignant" className="underline underline-offset-4 hover:text-background">
          Espace encadreur
        </Link>
      </p>
    </footer>
  );
}
