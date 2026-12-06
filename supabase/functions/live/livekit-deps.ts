// Accès à LiveKit (jetons et gestion de la salle), partagé par la fonction Supabase (Deno)
// et par les tests réels (Node). Le spécificateur nu est résolu par deno.json côté Deno.
import { AccessToken, RoomServiceClient } from "livekit-server-sdk";
import type { Deps } from "./handler.ts";

export function livekitDeps(cfg: {
  url: string;
  apiKey: string;
  apiSecret: string;
}): Pick<
  Deps,
  "token" | "roomExists" | "participants" | "setPublish" | "setHand" | "deleteRoom" | "livekitUrl"
> {
  const host = cfg.url.replace(/^wss:/, "https:").replace(/^ws:/, "http:");
  const rooms = new RoomServiceClient(host, cfg.apiKey, cfg.apiSecret);
  const viewerPermission = (canPublish: boolean) => ({
    canSubscribe: true,
    canPublish,
    canPublishData: true,
    canUpdateMetadata: true,
  });

  return {
    livekitUrl: cfg.url,
    async token({ identity, name, metadata, grants }) {
      const at = new AccessToken(cfg.apiKey, cfg.apiSecret, {
        identity,
        name,
        metadata,
        ttl: "6h",
      });
      at.addGrant(grants);
      return at.toJwt();
    },
    async roomExists(room) {
      const list = await rooms.listRooms([room]);
      return list.length > 0;
    },
    async participants(room) {
      const list = await rooms.listParticipants(room);
      return list.map((p) => ({
        identity: p.identity,
        canPublish: p.permission?.canPublish ?? false,
        metadata: p.metadata,
      }));
    },
    async setPublish(room, identity, canPublish) {
      await rooms.updateParticipant(room, identity, { permission: viewerPermission(canPublish) });
    },
    async setHand(room, identity, raised) {
      await rooms.updateParticipant(room, identity, { attributes: { hand: raised ? "1" : "" } });
    },
    async deleteRoom(room) {
      await rooms.deleteRoom(room);
    },
  };
}
