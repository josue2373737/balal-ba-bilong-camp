import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { nitro } from "nitro/vite";

// Valeurs publiques (la clé « publishable » est faite pour être visible dans le navigateur).
const SUPABASE_URL = "https://bezyeghjnzgoggjuhvdx.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_GvnAI6TOCPkbLhKFA1jT2A_z1-KJOqc";

export default defineConfig({
  define: {
    "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(SUPABASE_URL),
    "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(SUPABASE_PUBLISHABLE_KEY),
  },
  plugins: [
    tsConfigPaths(),
    tanstackStart({ server: { entry: "server" } }),
    viteReact(),
    tailwindcss(),
    nitro({
      preset: "cloudflare_module",
      cloudflare: {
        wrangler: {
          name: "balal-ba-bilong-camp",
          ai: { binding: "AI" },
          vars: {
            SUPABASE_URL: SUPABASE_URL,
            SUPABASE_PUBLISHABLE_KEY: SUPABASE_PUBLISHABLE_KEY,
          },
        },
      },
    }),
  ],
});
