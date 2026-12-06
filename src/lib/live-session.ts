// Connexion à la salle vidéo LiveKit, résumée en un état simple pour l'écran du live.
import {
  ConnectionState,
  DisconnectReason,
  Participant,
  RemoteTrackPublication,
  Room,
  RoomEvent,
  Track,
  VideoPresets,
  type RemoteTrack,
} from "livekit-client";
import {
  decodeChat,
  encodeChat,
  roleOf,
  stageOrder,
  type ChatLine,
  type LiveRole,
} from "@/lib/live";

export type LivePerson = {
  identity: string;
  name: string;
  role: LiveRole;
  isLocal: boolean;
  /** Peut parler (animateur, encadreur ou intervenant monté sur scène). */
  onStage: boolean;
  handRaised: boolean;
  micOn: boolean;
  camOn: boolean;
  speaking: boolean;
  video: Track | null;
};

export type LiveState = {
  status: "connecting" | "connected" | "reconnecting" | "ended" | "error";
  people: LivePerson[];
  chat: ChatLine[];
  audioBlocked: boolean;
  audioOnly: boolean;
  error: string | null;
};

const MAX_CHAT_LINES = 200;

export type LiveSession = {
  getState(): LiveState;
  subscribe(fn: (s: LiveState) => void): () => void;
  setMic(on: boolean): Promise<void>;
  setCam(on: boolean): Promise<void>;
  raiseHand(on: boolean): Promise<void>;
  sendChat(text: string): Promise<boolean>;
  setAudioOnly(on: boolean): void;
  startAudio(): Promise<void>;
  leave(): Promise<void>;
};

function toPerson(p: Participant, isLocal: boolean): LivePerson {
  const role = roleOf(p.metadata);
  const camPub = p.getTrackPublication(Track.Source.Camera);
  const micPub = p.getTrackPublication(Track.Source.Microphone);
  const onStage = role !== "viewer" || p.permissions?.canPublish === true;
  return {
    identity: p.identity,
    name: p.name || "Quelqu'un",
    role,
    isLocal,
    onStage,
    handRaised: !onStage && p.attributes["hand"] === "1",
    micOn: !!micPub && !micPub.isMuted,
    camOn: !!camPub && !camPub.isMuted && !!camPub.track,
    speaking: p.isSpeaking,
    video: camPub && !camPub.isMuted ? (camPub.track ?? null) : null,
  };
}

export function createLiveSession(url: string, token: string, myName: string): LiveSession {
  const room = new Room({
    adaptiveStream: true,
    dynacast: true,
    // Qualité modérée pour économiser les données mobiles.
    videoCaptureDefaults: { resolution: VideoPresets.h360.resolution },
    publishDefaults: { simulcast: true, videoSimulcastLayers: [VideoPresets.h180] },
  });
  const audioBox = document.createElement("div");
  audioBox.hidden = true;
  document.body.appendChild(audioBox);

  let state: LiveState = {
    status: "connecting",
    people: [],
    chat: [],
    audioBlocked: false,
    audioOnly: false,
    error: null,
  };
  const listeners = new Set<(s: LiveState) => void>();
  const emit = (patch: Partial<LiveState> = {}) => {
    state = { ...state, ...patch };
    if (state.status !== "ended" && state.status !== "error") {
      state.people = stageOrder([
        toPerson(room.localParticipant, true),
        ...[...room.remoteParticipants.values()].map((p) => toPerson(p, false)),
      ]);
    }
    listeners.forEach((fn) => fn(state));
  };

  const applyAudioOnly = (pub: RemoteTrackPublication) => {
    if (pub.kind === Track.Kind.Video) pub.setSubscribed(!state.audioOnly);
  };

  room
    .on(RoomEvent.Connected, () => emit({ status: "connected" }))
    .on(RoomEvent.Reconnecting, () => emit({ status: "reconnecting" }))
    .on(RoomEvent.Reconnected, () => emit({ status: "connected" }))
    .on(RoomEvent.Disconnected, (reason?: DisconnectReason) => {
      audioBox.remove();
      if (reason === DisconnectReason.ROOM_DELETED) emit({ status: "ended" });
      else if (reason !== DisconnectReason.CLIENT_INITIATED)
        emit({ status: "error", error: "La connexion au live a été perdue." });
    })
    .on(RoomEvent.TrackSubscribed, (track: RemoteTrack) => {
      if (track.kind === Track.Kind.Audio) audioBox.appendChild(track.attach());
      emit();
    })
    .on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack) => {
      track.detach().forEach((el) => el.remove());
      emit();
    })
    .on(RoomEvent.TrackPublished, (pub: RemoteTrackPublication) => {
      applyAudioOnly(pub);
      emit();
    })
    .on(RoomEvent.AudioPlaybackStatusChanged, () => emit({ audioBlocked: !room.canPlaybackAudio }))
    .on(RoomEvent.DataReceived, (payload: Uint8Array, participant?: Participant) => {
      const m = decodeChat(payload);
      if (!m) return;
      const line: ChatLine = {
        id: `${participant?.identity ?? "?"}-${m.at}-${Math.random().toString(36).slice(2, 6)}`,
        name: participant?.name || m.name,
        body: m.body,
        at: m.at,
        mine: false,
      };
      emit({ chat: [...state.chat, line].slice(-MAX_CHAT_LINES) });
    })
    .on(RoomEvent.LocalTrackPublished, () => emit())
    .on(RoomEvent.LocalTrackUnpublished, () => emit());

  // Tous les autres changements (arrivées, départs, micros, mains levées, montée sur scène…)
  for (const ev of [
    RoomEvent.ParticipantConnected,
    RoomEvent.ParticipantDisconnected,
    RoomEvent.TrackMuted,
    RoomEvent.TrackUnmuted,
    RoomEvent.ActiveSpeakersChanged,
    RoomEvent.ParticipantMetadataChanged,
    RoomEvent.ParticipantAttributesChanged,
    RoomEvent.ParticipantNameChanged,
    RoomEvent.ParticipantPermissionsChanged,
    RoomEvent.ConnectionStateChanged,
  ] as const) {
    room.on(ev, () => emit());
  }

  void room
    .connect(url, token)
    .then(() => {
      emit({ status: "connected", audioBlocked: !room.canPlaybackAudio });
    })
    .catch(() => {
      if (room.state !== ConnectionState.Connected)
        emit({ status: "error", error: "Impossible de rejoindre le live. Vérifie ta connexion." });
    });

  const guard = async (fn: () => Promise<unknown>, message: string) => {
    try {
      await fn();
      emit({ error: null });
    } catch {
      emit({ error: message });
    }
  };

  return {
    getState: () => state,
    subscribe(fn) {
      listeners.add(fn);
      fn(state);
      return () => listeners.delete(fn);
    },
    setMic: (on) =>
      guard(
        () => room.localParticipant.setMicrophoneEnabled(on),
        "Micro indisponible : autorise-le dans le navigateur.",
      ),
    setCam: (on) =>
      guard(
        () => room.localParticipant.setCameraEnabled(on),
        "Caméra indisponible : autorise-la dans le navigateur.",
      ),
    raiseHand: (on) =>
      guard(
        () => room.localParticipant.setAttributes({ hand: on ? "1" : "" }),
        "La main n'a pas pu être levée.",
      ),
    async sendChat(text) {
      const bytes = encodeChat(myName, text);
      if (!bytes) return false;
      try {
        await room.localParticipant.publishData(bytes, { reliable: true });
      } catch {
        emit({ error: "Le message n'est pas parti." });
        return false;
      }
      const decoded = decodeChat(bytes)!;
      const line: ChatLine = {
        id: `moi-${decoded.at}`,
        name: myName,
        body: decoded.body,
        at: decoded.at,
        mine: true,
      };
      emit({ chat: [...state.chat, line].slice(-MAX_CHAT_LINES) });
      return true;
    },
    setAudioOnly(on) {
      state = { ...state, audioOnly: on };
      for (const p of room.remoteParticipants.values()) p.trackPublications.forEach(applyAudioOnly);
      emit();
    },
    startAudio: () => guard(() => room.startAudio(), "Le son n'a pas pu être activé."),
    async leave() {
      await room.disconnect();
      audioBox.remove();
    },
  };
}
