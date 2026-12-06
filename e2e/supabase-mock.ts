import { readFileSync } from "node:fs";
import type { Page, Request } from "@playwright/test";

const REF = "bezyeghjnzgoggjuhvdx";
const SUPABASE = `https://${REF}.supabase.co`;
export const FIXTURES = new URL("./fixtures/", import.meta.url).pathname;

export type FakePassion = {
  id: string;
  author_name: string;
  title: string;
  description: string;
  video_path: string;
  duration_s: number;
  status: "approved" | "pending";
  likes_count: number;
  created_at: string;
  approved_at: string | null;
};

export const passion = (id: string, over: Partial<FakePassion> = {}): FakePassion => ({
  id,
  author_name: "Tabita",
  title: `Vidéo ${id}`,
  description: "",
  video_path: `${id}.mp4`,
  duration_s: 10,
  status: "approved",
  likes_count: 0,
  created_at: "2026-12-01T10:00:00Z",
  approved_at: "2026-12-02T10:00:00Z",
  ...over,
});

/** Accès renvoyé par my_access (famille, membre, encadreur…). */
export type FakeAccess = {
  kind: "admin" | "member" | "family";
  teacher: boolean;
  member: {
    id: string;
    full_name: string;
    username: string;
    family_id: number | null;
    title: string;
    roles: string[];
  } | null;
};

/** Ce que la page a envoyé à Supabase pendant le test. */
export type Recorded = {
  uploads: { path: string; contentType: string | null; body: string }[];
  inserts: Record<string, unknown>[];
  listQueries: string[];
  likes: Record<string, unknown>[];
};

const b64url = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");

/**
 * Ouvre une session « famille » (comme après le code familial) et simule Supabase.
 * `passions` : la base telle que la voit la famille ; la page doit n'afficher que les validées.
 */
export async function mockSupabase(
  page: Page,
  opts: {
    passions?: FakePassion[];
    listFails?: boolean;
    uploadFails?: boolean;
    access?: "family" | "none" | FakeAccess;
  } = {},
): Promise<Recorded> {
  const rec: Recorded = { uploads: [], inserts: [], listQueries: [], likes: [] };
  const rows = opts.passions ?? [];
  const access = opts.access ?? "family";
  const likes = new Map(rows.map((p) => [p.id, p.likes_count]));
  const liked = new Set<string>();

  if (access !== "none") {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const user = {
      id: "famille-test",
      aud: "authenticated",
      role: "authenticated",
      email: "famille@test",
    };
    const token = `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url({ sub: user.id, exp, role: "authenticated" })}.sig`;
    const session = {
      access_token: token,
      refresh_token: "refresh",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: exp,
      user,
    };
    await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [
      `sb-${REF}-auth-token`,
      JSON.stringify(session),
    ] as const);
  }

  const json = (body: unknown, status = 200) => ({
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  });
  const video = readFileSync(`${FIXTURES}video-10s.mp4`);

  await page.route(`${SUPABASE}/**`, async (route, req: Request) => {
    const url = new URL(req.url());
    const path = url.pathname;
    const method = req.method();

    if (path === "/rest/v1/rpc/my_access")
      return route.fulfill(
        json(typeof access === "string" ? { kind: access, teacher: false, member: null } : access),
      );

    if (path === "/rest/v1/passions" && method === "GET") {
      rec.listQueries.push(url.search);
      if (opts.listFails) return route.fulfill(json({ message: "erreur" }, 500));
      // Applique le filtre status=eq.xxx demandé par la page, comme le ferait la base.
      const status = url.searchParams.get("status")?.replace("eq.", "");
      return route.fulfill(json(rows.filter((r) => !status || r.status === status)));
    }

    if (path === "/rest/v1/passions" && method === "POST") {
      rec.inserts.push(req.postDataJSON() as Record<string, unknown>);
      return route.fulfill({ status: 201, body: "" });
    }

    if (path.startsWith("/storage/v1/object/sign/passion-videos") && method === "POST") {
      const { paths } = req.postDataJSON() as { paths: string[] };
      return route.fulfill(
        json(
          paths.map((p) => ({
            path: p,
            error: null,
            signedURL: `/object/sign/passion-videos/${p}?token=t`,
          })),
        ),
      );
    }

    if (path.startsWith("/storage/v1/object/sign/passion-videos/") && method === "GET")
      return route.fulfill({ status: 200, contentType: "video/mp4", body: video });

    if (path.startsWith("/storage/v1/object/passion-videos/") && method === "POST") {
      if (opts.uploadFails) return route.fulfill(json({ message: "réseau" }, 500));
      rec.uploads.push({
        path: path.replace("/storage/v1/object/passion-videos/", ""),
        // Supabase envoie le fichier dans un formulaire : on lit le type déclaré de la vidéo.
        contentType:
          /Content-Type: (video\/[\w-]+)/i.exec(
            req.postDataBuffer()?.toString("latin1") ?? "",
          )?.[1] ??
          req.headers()["content-type"] ??
          null,
        body: req.postDataBuffer()?.toString("latin1") ?? "",
      });
      return route.fulfill(json({ Key: path }));
    }

    if (path === "/rest/v1/rpc/toggle_passion_like") {
      const body = req.postDataJSON() as { p_passion: string; p_device: string };
      rec.likes.push(body);
      const isLiked = liked.has(body.p_passion);
      if (isLiked) liked.delete(body.p_passion);
      else liked.add(body.p_passion);
      const n = (likes.get(body.p_passion) ?? 0) + (isLiked ? -1 : 1);
      likes.set(body.p_passion, n);
      return route.fulfill(json({ liked: !isLiked, likes: n }));
    }

    // Tout le reste (autres rubriques) : réponse vide pour ne pas bloquer la page.
    return route.fulfill(json(method === "GET" ? [] : null));
  });

  return rec;
}
