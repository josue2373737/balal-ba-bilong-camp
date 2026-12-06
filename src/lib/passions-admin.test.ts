// Art et passion : lecture de la durée dans le navigateur, et côté admin
// la liste des vidéos, leur validation et leur suppression (faux Supabase).
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

type Call = { op: string; args: unknown[] };

const sb = vi.hoisted(() => {
  const state = {
    calls: [] as Call[],
    rows: [] as unknown[],
    error: null as { message: string } | null,
    signed: [] as ({ signedUrl: string } | null)[],
  };
  // Requête « chaînable » qui note chaque étape et se résout comme Supabase.
  const chain = (table: string): Record<string, unknown> => {
    const record =
      (op: string) =>
      (...args: unknown[]) => {
        state.calls.push({ op: `${table}.${op}`, args });
        return builder;
      };
    const builder: Record<string, unknown> = {
      select: record("select"),
      eq: record("eq"),
      limit: record("limit"),
      order: record("order"),
      update: record("update"),
      delete: record("delete"),
      then: (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) =>
        Promise.resolve({ data: state.rows, error: state.error }).then(ok, ko),
    };
    return builder;
  };
  const client = {
    from: (t: string) => chain(t),
    storage: {
      from: (bucket: string) => ({
        createSignedUrls: async (paths: string[], ttl: number) => {
          state.calls.push({ op: `${bucket}.createSignedUrls`, args: [paths, ttl] });
          return { data: state.signed };
        },
        remove: async (paths: string[]) => {
          state.calls.push({ op: `${bucket}.remove`, args: [paths] });
          return { error: null };
        },
      }),
    },
  };
  return { state, client };
});

vi.mock("@/integrations/supabase/client", () => ({ supabase: sb.client }));

const { listPassions, approvePassion, deletePassion, readVideoDuration } =
  await import("./passions");

const ops = () => sb.state.calls.map((c) => c.op);
const argsOf = (op: string) => sb.state.calls.find((c) => c.op === op)?.args;

beforeEach(() => {
  Object.assign(sb.state, { calls: [], rows: [], error: null, signed: [] });
});

describe("liste des vidéos", () => {
  const row = (id: string) => ({
    id,
    author_name: "Tabita",
    title: id,
    description: "",
    video_path: `${id}.mp4`,
    duration_s: 30,
    status: "approved",
    likes_count: 0,
    created_at: "",
    approved_at: "",
  });

  test("la famille voit les vidéos validées, les plus récentes d'abord", async () => {
    sb.state.rows = [row("a"), row("b")];
    sb.state.signed = [{ signedUrl: "https://lien/a" }, { signedUrl: "https://lien/b" }];
    const list = await listPassions();
    expect(argsOf("passions.eq")).toEqual(["status", "approved"]);
    expect(argsOf("passions.order")).toEqual(["approved_at", { ascending: false }]);
    expect(list.map((p) => p.url)).toEqual(["https://lien/a", "https://lien/b"]);
  });

  test("l'admin voit les vidéos en attente, les plus anciennes d'abord", async () => {
    await listPassions("pending");
    expect(argsOf("passions.eq")).toEqual(["status", "pending"]);
    expect(argsOf("passions.order")).toEqual(["created_at", { ascending: true }]);
  });

  test("les liens de lecture sont temporaires (2 heures)", async () => {
    sb.state.rows = [row("a")];
    sb.state.signed = [{ signedUrl: "x" }];
    await listPassions();
    expect(argsOf("passion-videos.createSignedUrls")).toEqual([["a.mp4"], 7200]);
  });

  test("lien manquant : la vidéo reste listée, sans lien", async () => {
    sb.state.rows = [row("a"), row("b")];
    sb.state.signed = [{ signedUrl: "x" }];
    const list = await listPassions();
    expect(list[1]?.url).toBeNull();
  });

  test("aucune vidéo : pas d'appel inutile au stockage", async () => {
    expect(await listPassions()).toEqual([]);
    expect(ops()).not.toContain("passion-videos.createSignedUrls");
  });

  test("erreur de la base : l'erreur remonte", async () => {
    sb.state.error = { message: "refusé" };
    await expect(listPassions()).rejects.toEqual({ message: "refusé" });
  });
});

describe("validation par l'admin", () => {
  test("la vidéo passe à « validée » avec la date de validation", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-06T09:30:00Z"));
    await approvePassion("p1");
    vi.useRealTimers();
    expect(argsOf("passions.update")).toEqual([
      { status: "approved", approved_at: "2026-12-06T09:30:00.000Z" },
    ]);
    expect(argsOf("passions.eq")).toEqual(["id", "p1"]);
  });

  test("refus de la base (pas admin) : message clair", async () => {
    sb.state.error = { message: "permission denied" };
    await expect(approvePassion("p1")).rejects.toThrow("Validation impossible.");
  });
});

describe("suppression par l'admin", () => {
  test("la fiche puis le fichier vidéo sont supprimés", async () => {
    await deletePassion({ id: "p1", video_path: "p1.mp4" });
    expect(argsOf("passions.eq")).toEqual(["id", "p1"]);
    expect(argsOf("passion-videos.remove")).toEqual([["p1.mp4"]]);
    expect(ops().indexOf("passions.delete")).toBeLessThan(ops().indexOf("passion-videos.remove"));
  });

  test("si la fiche n'est pas supprimée, le fichier est gardé", async () => {
    sb.state.error = { message: "permission denied" };
    await expect(deletePassion({ id: "p1", video_path: "p1.mp4" })).rejects.toThrow(
      "Suppression impossible.",
    );
    expect(ops()).not.toContain("passion-videos.remove");
  });
});

describe("lecture de la durée dans le navigateur", () => {
  // Faux élément <video> : on déclenche nous-mêmes les événements du navigateur.
  type FakeVideo = {
    duration: number;
    currentTime: number;
    src: string;
    preload?: string;
    muted?: boolean;
    onloadedmetadata: (() => void) | null;
    ontimeupdate: (() => void) | null;
    onerror: (() => void) | null;
  };
  let video: FakeVideo;
  const revoked: string[] = [];

  beforeEach(() => {
    revoked.length = 0;
    video = {
      duration: Number.NaN,
      currentTime: 0,
      src: "",
      onloadedmetadata: null,
      ontimeupdate: null,
      onerror: null,
    };
    vi.stubGlobal("document", { createElement: () => video });
    vi.stubGlobal("URL", {
      createObjectURL: () => "blob:video-1",
      revokeObjectURL: (u: string) => void revoked.push(u),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  const blob = new Blob(["x"], { type: "video/mp4" });

  test("durée normale : lue directement, sans télécharger toute la vidéo", async () => {
    const p = readVideoDuration(blob);
    expect(video.src).toBe("blob:video-1");
    expect(video.preload).toBe("metadata");
    expect(video.muted).toBe(true);
    video.duration = 42.5;
    video.onloadedmetadata?.();
    await expect(p).resolves.toBe(42.5);
    expect(revoked).toEqual(["blob:video-1"]); // mémoire libérée
  });

  test("téléphone qui annonce une durée infinie : on parcourt la vidéo pour la trouver", async () => {
    const p = readVideoDuration(blob);
    video.duration = Number.POSITIVE_INFINITY;
    video.onloadedmetadata?.();
    expect(video.currentTime).toBeGreaterThan(1e6); // saut à la fin
    video.duration = 58.2;
    video.ontimeupdate?.();
    await expect(p).resolves.toBe(58.2);
    expect(revoked).toEqual(["blob:video-1"]);
  });

  test("durée toujours introuvable : « Durée illisible »", async () => {
    const p = readVideoDuration(blob);
    video.duration = Number.POSITIVE_INFINITY;
    video.onloadedmetadata?.();
    video.ontimeupdate?.();
    await expect(p).rejects.toThrow("Durée illisible.");
  });

  test("vidéo que le téléphone ne sait pas lire : message clair", async () => {
    const p = readVideoDuration(blob);
    video.onerror?.();
    await expect(p).rejects.toThrow("ne peut pas être lue sur ce téléphone");
    expect(revoked).toEqual(["blob:video-1"]);
  });
});
