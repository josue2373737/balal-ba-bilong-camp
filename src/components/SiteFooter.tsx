import { Link } from "@tanstack/react-router";
import { Facebook, Instagram, Mail, MapPin, Phone } from "lucide-react";

export function SiteFooter() {
  return (
    <footer className="night-stage grain relative overflow-hidden pb-12 pt-24">
      <p
        aria-hidden="true"
        className="display-lit pointer-events-none mx-auto max-w-7xl select-none px-5 font-display text-[clamp(4rem,17vw,15rem)] font-extrabold leading-[0.8] tracking-[-0.05em] opacity-90 sm:px-8"
      >
        Mahol
      </p>
      <div className="relative mx-auto mt-14 grid max-w-7xl gap-10 px-5 sm:grid-cols-3 sm:px-8">
        <div>
          <img
            src="/photos/logo.jpg"
            alt="Logo Mahol Ma Ndap"
            className="h-12 w-auto rounded-lg bg-white p-1.5"
          />
          <p className="mt-4 font-display text-2xl font-bold">Mahol Ma Ndap</p>
          <p className="mt-3 text-sm text-night-foreground/75">
            Association familiale, organisatrice du camp biblique Balal ba Bilong.
          </p>
        </div>
        <div>
          <p className="font-display text-lg font-semibold text-accent">Contact</p>
          <ul className="mt-3 space-y-2 text-sm text-night-foreground/75">
            <li>
              <a
                href="https://wa.me/237678672027"
                className="flex items-center gap-2 underline-offset-4 hover:text-night-foreground hover:underline"
              >
                <Phone className="size-4" /> +237 6 78 67 20 27 (WhatsApp)
              </a>
            </li>
            <li>
              <a
                href="mailto:Maholmandap@gmail.com"
                className="flex items-center gap-2 underline-offset-4 hover:text-night-foreground hover:underline"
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
              className="press rounded-full border border-white/20 p-3 transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              <Facebook className="size-4" />
            </a>
            <a
              href="#"
              aria-label="Instagram"
              className="press rounded-full border border-white/20 p-3 transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              <Instagram className="size-4" />
            </a>
          </div>
        </div>
      </div>
      <p className="relative mx-auto mt-14 max-w-7xl border-t border-white/10 px-5 pt-6 text-xs sm:px-8 text-night-foreground/60">
        © {new Date().getFullYear()} Mahol Ma Ndap.{" "}
        <Link to="/enseignant" className="underline underline-offset-4 hover:text-night-foreground">
          Espace encadreur
        </Link>
      </p>
    </footer>
  );
}
