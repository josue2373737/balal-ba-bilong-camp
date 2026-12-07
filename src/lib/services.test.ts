// Fonctions qui parlent à Supabase, testées avec un faux client :
// connexion, enregistrement, publication, envoi de vidéo, « J'aime ».
import { beforeEach, describe, expect, test, vi } from "vitest";

const sb = vi.hoisted(() => {
  const state = {
    authError: null as { message: string } | null,
    user: { id: "u1" } as { id: string } | null,
    insertError: null as { code?: string; message?: string } | null,
    uploadError: null as { message: string } | null,
    rpcResult: { data: null as unknown, error: null as { message: string } | null },
    inserted: [] as { table: string; row: unknown }[],
    uploaded: [] as { bucket: string; path: string; opts: unknown }[],
    rpcCalls: [] as { fn: string; args: unknown }[],
    signIns: [] as { email: string; password: string }[],
  };
  const query = (table: string) => {
    const res = () => Promise.resolve({ data: null, error: state.insertError });
    const chain = {
      insert: (row: unknown) => {
        state.inserted.push({ table, row });
        return res();
      },
      update: (row: unknown) => {
        state.inserted.push({ table, row });
        return { eq: () => res() };
      },
      delete: () => ({ eq: () => res() }),
    };
    return chain;
  };
  const client = {
    auth: {
      signInWithPassword: vi.fn(async (c: { email: string; password: string }) => {
        state.signIns.push(c);
        return { error: state.authError };
      }),
      getUser: vi.fn(async () => ({ data: { user: state.user } })),
      signOut: vi.fn(async () => ({})),
    },
    from: (table: string) => query(table),
    rpc: vi.fn(async (fn: string, args: unknown) => {
      state.rpcCalls.push({ fn, args });
      return state.rpcResult;
    }),
    storage: {
      from: (bucket: string) => ({
        upload: async (path: string, _file: unknown, opts: unknown) => {
          state.uploaded.push({ bucket, path, opts });
          return { error: state.uploadError };
        },
        getPublicUrl: (path: string) => ({ data: { publicUrl: `https://cdn/${bucket}/${path}` } }),
      }),
    },
  };
  return { state, client };
});

vi.mock("@/integrations/supabase/client", () => ({ supabase: sb.client }));

// Petit localStorage en mémoire (les tests tournent hors navigateur).
const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
});

const { signInFamily, signInMember, saveMember, signOut, FAMILY_EMAIL, memberEmail } =
  await import("./access");
const { publishAnnouncement } = await import("./announcements");
const { submitPassion, toggleAdmire, admiredIds } = await import("./passions");
const { deviceId, likedIds, toggleLike, addTeachingComment, audioUrl } =
  await import("./teachings");
const { saveProject } = await import("./association");

beforeEach(() => {
  Object.assign(sb.state, {
    authError: null,
    user: { id: "u1" },
    insertError: null,
    uploadError: null,
    rpcResult: { data: null, error: null },
    inserted: [],
    uploaded: [],
    rpcCalls: [],
    signIns: [],
  });
  store.clear();
});

describe("entrée dans l'application", () => {
  test("le code familial se connecte au compte famille, espaces retirés", async () => {
    await signInFamily("  1234  ");
    expect(sb.state.signIns[0]).toEqual({ email: FAMILY_EMAIL, password: "1234" });
  });

  test("un mauvais code familial donne un message clair", async () => {
    sb.state.authError = { message: "Invalid login credentials" };
    await expect(signInFamily("0000")).rejects.toThrow("Code incorrect");
  });

  test("trop d'essais : on demande de patienter", async () => {
    sb.state.authError = { message: "Request rate limit reached" };
    await expect(signInFamily("0000")).rejects.toThrow("Trop d'essais");
  });

  test("sans Internet : message de connexion", async () => {
    sb.state.authError = { message: "Failed to fetch" };
    await expect(signInMember("josue", "1234")).rejects.toThrow("Pas de connexion");
  });

  test("le membre se connecte avec son identifiant normalisé et son PIN", async () => {
    await signInMember("  Josue ", " 4321 ");
    expect(sb.state.signIns[0]).toEqual({ email: memberEmail("josue"), password: "4321" });
  });

  test("identifiant vide : refusé sans appeler le serveur", async () => {
    await expect(signInMember("   ", "1234")).rejects.toThrow("Saisissez votre identifiant");
    expect(sb.state.signIns).toHaveLength(0);
  });

  test("mauvais PIN : message générique (ne dit pas si l'identifiant existe)", async () => {
    sb.state.authError = { message: "Invalid login credentials" };
    await expect(signInMember("josue", "0000")).rejects.toThrow(
      "Identifiant ou code PIN incorrect.",
    );
  });
});

describe("déconnexion", () => {
  test("ne déconnecte que ce téléphone (le compte familial est partagé par toute la famille)", async () => {
    sb.client.auth.signOut.mockClear();
    await signOut();
    expect(sb.client.auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });
});

describe("comptes des membres (admin)", () => {
  const input = {
    username: "sara",
    full_name: "Ngo Bilong Sara",
    family_id: 1,
    title: "",
    roles: ["encadreur" as const],
    face_person_id: null,
  };

  test("identifiant déjà pris : message explicite", async () => {
    sb.state.insertError = { code: "23505" };
    await expect(saveMember(input)).rejects.toThrow("Cet identifiant est déjà pris.");
  });

  test("autre erreur : message générique", async () => {
    sb.state.insertError = { code: "42501" };
    await expect(saveMember(input)).rejects.toThrow("Enregistrement impossible.");
  });

  test("données invalides : rien n'est envoyé", async () => {
    await expect(saveMember({ ...input, username: "x" })).rejects.toThrow();
    expect(sb.state.inserted).toHaveLength(0);
  });
});

describe("annonces des encadreurs", () => {
  test("il faut être connecté pour publier", async () => {
    sb.state.user = null;
    await expect(
      publishAnnouncement({ message: "Camp en août", ends_on: null, author_name: "" }),
    ).rejects.toThrow("Connectez-vous");
  });

  test("l'annonce est enregistrée avec son auteur", async () => {
    await publishAnnouncement({
      message: " Camp en août ",
      ends_on: "2026-12-31",
      author_name: "",
    });
    expect(sb.state.inserted[0]).toEqual({
      table: "announcements",
      row: { message: "Camp en août", ends_on: "2026-12-31", author_name: "", author_id: "u1" },
    });
  });

  test("message vide : erreur affichée, rien n'est envoyé", async () => {
    await expect(
      publishAnnouncement({ message: "", ends_on: null, author_name: "" }),
    ).rejects.toThrow("Écrivez l'annonce.");
    expect(sb.state.inserted).toHaveLength(0);
  });
});

describe("Art et passion : envoi d'une vidéo", () => {
  const file = { type: "video/mp4", size: 1000, name: "danse.mp4" } as unknown as File;
  const info = { author_name: "Tabita", title: "Ma danse", description: "" };

  test("une vidéo de plus d'une minute est refusée avant l'envoi", async () => {
    await expect(submitPassion(info, file, 75)).rejects.toThrow("une minute au maximum");
    expect(sb.state.uploaded).toHaveLength(0);
  });

  test("une petite marge d'une seconde est tolérée", async () => {
    await expect(submitPassion(info, file, 60.8)).resolves.toBeUndefined();
  });

  test("durée illisible : refusée", async () => {
    await expect(submitPassion(info, file, Number.NaN)).rejects.toThrow("illisible");
  });

  test("la vidéo est envoyée, enregistrée en attente de validation, et le prénom retenu", async () => {
    await submitPassion(info, file, 42.37);
    expect(sb.state.uploaded[0]?.bucket).toBe("passion-videos");
    expect(sb.state.uploaded[0]?.path).toMatch(/\.mp4$/);
    const row = sb.state.inserted[0]?.row as Record<string, unknown>;
    expect(sb.state.inserted[0]?.table).toBe("passions");
    expect(row["duration_s"]).toBe(42.4);
    expect(row).not.toHaveProperty("status"); // la validation reste à l'admin (base de données)
    expect(store.get("bbc-passion-name")).toBe("Tabita");
  });

  test("échec de l'envoi : message et rien d'enregistré", async () => {
    sb.state.uploadError = { message: "network" };
    await expect(submitPassion(info, file, 30)).rejects.toThrow("L'envoi de la vidéo a échoué");
    expect(sb.state.inserted).toHaveLength(0);
  });
});

describe("« J'aime » et « J'admire »", () => {
  test("l'appareil garde le même identifiant d'une visite à l'autre", () => {
    const a = deviceId();
    expect(deviceId()).toBe(a);
    expect(store.get("bbc-device")).toBe(a);
  });

  test("aimer puis ne plus aimer un enseignement met à jour la liste locale", async () => {
    sb.state.rpcResult = { data: { liked: true, likes: 3 }, error: null };
    expect(await toggleLike("t1")).toEqual({ liked: true, likes: 3 });
    expect(likedIds().has("t1")).toBe(true);
    sb.state.rpcResult = { data: { liked: false, likes: 2 }, error: null };
    await toggleLike("t1");
    expect(likedIds().has("t1")).toBe(false);
  });

  test("« J'admire » envoie l'identifiant de l'appareil", async () => {
    sb.state.rpcResult = { data: { liked: true, likes: 1 }, error: null };
    await toggleAdmire("p1");
    expect(sb.state.rpcCalls[0]).toEqual({
      fn: "toggle_passion_like",
      args: { p_passion: "p1", p_device: deviceId() },
    });
    expect(admiredIds().has("p1")).toBe(true);
  });

  test("erreur serveur : rien ne change localement", async () => {
    sb.state.rpcResult = { data: null, error: { message: "boom" } };
    await expect(toggleAdmire("p2")).rejects.toThrow("n'a pas pu être enregistré");
    expect(admiredIds().has("p2")).toBe(false);
  });

  test("liste locale abîmée : on repart d'une liste vide sans planter", () => {
    store.set("bbc-liked-passions", "{pas du json");
    store.set("bbc-liked-teachings", "{pas du json");
    expect(admiredIds().size).toBe(0);
    expect(likedIds().size).toBe(0);
  });
});

describe("divers", () => {
  test("commentaire d'enseignement sans nom : signé « Un proche »", async () => {
    await addTeachingComment("t1", { author: "", body: "Merci" });
    expect(sb.state.inserted[0]?.row).toEqual({
      teaching_id: "t1",
      author: "Un proche",
      body: "Merci",
    });
  });

  test("lien audio : null sans fichier", () => {
    expect(audioUrl(null)).toBeNull();
    expect(audioUrl("a.webm")).toBe("https://cdn/teaching-audio/a.webm");
  });

  test("projet refusé par la base : message qui oriente vers l'admin", async () => {
    sb.state.insertError = { message: "permission denied" };
    await expect(
      saveProject({ title: "Forage", description: "", status: "idee", progress: 0, budget: null }),
    ).rejects.toThrow("administrateur");
  });
});
