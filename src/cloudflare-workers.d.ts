// Liaison Workers AI fournie par Cloudflare au moment de l'exécution (voir vite.config.ts).
declare module "cloudflare:workers" {
  export const env: {
    AI: { run(model: string, input: Record<string, unknown>): Promise<Record<string, unknown>> };
  };
}
