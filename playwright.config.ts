import { defineConfig, devices } from "@playwright/test";

// Tests de bout en bout : la vraie page dans un vrai navigateur, au format téléphone.
// Supabase est simulé (voir e2e/supabase-mock.ts) : aucune donnée réelle n'est touchée.
export default defineConfig({
  testDir: "e2e",
  timeout: 45_000,
  fullyParallel: true,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:5173",
    trace: "retain-on-failure",
    // Google Chrome (comme sur Android) : il sait lire les vidéos MP4 (H.264).
    channel: "chrome",
    // Caméra et micro simulés pour les tests du live.
    launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
  },
  projects: [
    { name: "Android (Pixel 7)", use: { ...devices["Pixel 7"], channel: "chrome" } },
    {
      name: "Petit téléphone (360 px)",
      use: {
        viewport: { width: 360, height: 740 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 2,
        channel: "chrome",
      },
    },
  ],
  webServer: {
    command: "npx vite dev --port 5173",
    url: "http://localhost:5173",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
