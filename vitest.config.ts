import { defineConfig } from "vitest/config";
import tsConfigPaths from "vite-tsconfig-paths";

// Configuration des tests unitaires, séparée de vite.config.ts pour ne pas
// démarrer TanStack Start ni Nitro pendant les tests.
export default defineConfig({
  plugins: [tsConfigPaths()],
  define: {
    "import.meta.env.VITE_SUPABASE_URL": JSON.stringify("https://exemple.supabase.co"),
    "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify("cle-de-test"),
  },
  test: {
    include: ["src/**/*.test.ts", "src/**/*.test.tsx", "supabase/functions/**/*.test.ts"],
    exclude: ["e2e/**", "node_modules/**"],
    environment: "node",
  },
});
