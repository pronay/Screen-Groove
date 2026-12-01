import QRCode from 'qrcode';
import { joinRoom, type Room } from 'trystero';
import type {
  AudioMetrics,
  ColorPalette,
  LightMode,
  PartyRole,
  StageTextConfig,
  VibeProfile,
} from '../types/music';

const PARTY_APP_ID = 'screen-groove-party-v2';
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export type PartyConnectionMode = 'solo' | 'host' | 'guest';

export interface PartySyncPacket {
  t: number;
  subBass: number;
  bass: number;
  mid: number;
  high: number;
  energy: number;
  beat: number;
  snare: number;
  buildup: number;
  drop: number;
  beatPulse: boolean;
  snarePulse: boolean;
  dropPulse: boolean;
  bpm: number;
  spec: number[];
  mode: LightMode;
  profile: VibeProfile;
  sharpness: number;
  intensity: number;
  gentleMode: boolean;
  palette: ColorPalette;
  stageText: StageTextConfig;
}

export interface PartyStatusSnapshot {
  connectionMode: PartyConnectionMode;
  roomCode: string;
  peerCount: number;
  peerSlot: number;
  peerTotal: number;
  latencyMs: number;
  error: string | null;
}

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
  }
  return `${code.slice(0, 3)}-${code.slice(3)}`;
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16);
}

export const PUBLIC_HOSTED_URL = 'https://pronay.github.io/Screen-Groove/';

export function isLocalhostHostname(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    hostname === '[::1]'
  );
}

export function getRoomJoinUrl(roomCode: string, currentHref?: string): string {
  const fallbackHref = typeof window !== 'undefined' ? window.location.href : PUBLIC_HOSTED_URL;
  const parsedCurrent = new URL(currentHref ?? fallbackHref);
  const url = isLocalhostHostname(parsedCurrent.hostname)
    ? new URL(PUBLIC_HOSTED_URL)
    : parsedCurrent;
  url.search = '';
  url.hash = '';
  url.searchParams.set('room', normalizeRoomCode(roomCode));
  return url.toString();
}

export function getInitialRoomFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('room');
    if (!raw) return null;
    const normalized = normalizeRoomCode(raw);
    return normalized.length >= 3 ? normalized : null;
  } catch {
    return null;
  }
}

export function clearRoomFromUrl(): void {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('room')) return;
    url.searchParams.delete('room');
    window.history.replaceState({}, document.title, url.toString());
  } catch {
    // Ignore history API errors
  }
}

export async function generateQrDataUrl(text: string): Promise<string> {
  return QRCode.toDataURL(text, {
    width: 220,
    margin: 2,
    color: {
      dark: '#ffffff',
      light: '#0b0b14',
    },
  });
}

export function computePeerOrdering(selfId: string, peerIds: string[]): { slot: number; total: number } {
  const unique = Array.from(new Set([selfId, ...peerIds])).sort();
  const slot = Math.max(0, unique.indexOf(selfId));
  return { slot, total: Math.max(1, unique.length) };
}

export class PartySyncClient {
  private room: Room | null = null;
  private sendSyncFn: ((packet: PartySyncPacket) => Promise<void>) | null = null;
  private pingTimer: number | null = null;
  private selfId = '';
  private hostPeerId: string | null = null;

  private connectionMode: PartyConnectionMode = 'solo';
  private roomCode = '';
  private latencyMs = 0;
  private error: string | null = null;

  private latestPacket: PartySyncPacket | null = null;
  private pendingBeatPulse = false;
  private pendingSnarePulse = false;
  private pendingDropPulse = false;
  private lastPacketReceivedAt = 0;

  private onStatusChange: ((status: PartyStatusSnapshot) => void) | null = null;
  private onGuestPacket: ((packet: PartySyncPacket) => void) | null = null;

  public setCallbacks(callbacks: {
    onStatusChange?: (status: PartyStatusSnapshot) => void;
    onGuestPacket?: (packet: PartySyncPacket) => void;
  }): void {
    this.onStatusChange = callbacks.onStatusChange ?? null;
    this.onGuestPacket = callbacks.onGuestPacket ?? null;
  }

  private emitStatus(): void {
    if (!this.onStatusChange) return;
    const peerIds = this.room ? Object.keys(this.room.getPeers()) : [];
    const { slot, total } = this.selfId
      ? computePeerOrdering(this.selfId, peerIds)
      : { slot: 0, total: 1 };

    this.onStatusChange({
      connectionMode: this.connectionMode,
      roomCode: this.roomCode,
      peerCount: peerIds.length,
      peerSlot: slot,
      peerTotal: total,
      latencyMs: this.latencyMs,
      error: this.error,
    });
  }

  public async startHost(initialCode?: string): Promise<string> {
    await this.leave();
    const code = normalizeRoomCode(initialCode || generateRoomCode());
    await this.connect('host', code);
    return code;
  }

  public async joinAsGuest(codeInput: string): Promise<void> {
    const code = normalizeRoomCode(codeInput);
    if (code.length < 3) {
      throw new Error('Enter a valid party room code (at least 3 characters).');
    }
    await this.leave();
    await this.connect('guest', code);
  }

  private async connect(mode: 'host' | 'guest', code: string): Promise<void> {
    this.connectionMode = mode;
    this.roomCode = code;
    this.error = null;
    this.latestPacket = null;
    this.hostPeerId = null;

    try {
      const room = joinRoom({ appId: PARTY_APP_ID }, code);
      this.room = room;

      const selfInfo = await room.getSelf();
      this.selfId = selfInfo.peerId;

      const syncAction = room.makeAction<PartySyncPacket>('sg-sync');
      this.sendSyncFn = (packet) => syncAction.send(packet);

      syncAction.onMessage((packet, ctx) => {
        if (this.connectionMode !== 'guest') return;
        this.hostPeerId = ctx.peerId;
        this.latestPacket = packet;
        this.lastPacketReceivedAt = performance.now();
        if (packet.beatPulse) this.pendingBeatPulse = true;
        if (packet.snarePulse) this.pendingSnarePulse = true;
        if (packet.dropPulse) this.pendingDropPulse = true;
        this.onGuestPacket?.(packet);
      });

      room.onPeerJoin(() => {
        this.emitStatus();
      });

      room.onPeerLeave((ctx) => {
        if (ctx.peerId === this.hostPeerId) {
          this.hostPeerId = null;
        }
        this.emitStatus();
      });

      room.onError((err) => {
        this.error = err.message;
        this.emitStatus();
      });

      this.pingTimer = window.setInterval(() => {
        if (!this.room || this.connectionMode !== 'guest' || !this.hostPeerId) return;
        void this.room
          .ping(this.hostPeerId)
          .then((rtt) => {
            this.latencyMs = Math.round(rtt / 2);
            this.emitStatus();
          })
          .catch(() => undefined);
      }, 4000);

      this.emitStatus();
    } catch (err) {
      this.error = err instanceof Error ? err.message : 'Unable to start WebRTC party sync.';
      this.emitStatus();
      throw err;
    }
  }

  public broadcastHostFrame(packet: PartySyncPacket): void {
    if (this.connectionMode !== 'host' || !this.sendSyncFn || !this.room) return;
    if (Object.keys(this.room.getPeers()).length === 0) return;
    void this.sendSyncFn(packet).catch(() => undefined);
  }

  public sampleGuestMetrics(nowMs: number): AudioMetrics {
    const p = this.latestPacket;
    if (!p) {
      return {
        subBass: 0,
        bass: 0,
        mid: 0,
        high: 0,
        energy: 0,
        beat: 0,
        snare: 0,
        buildup: 0,
        drop: 0,
        isBeatFrame: false,
        isSnareFrame: false,
        isDropFrame: false,
        bpm: 0,
        spectrum: new Float32Array(64),
        peakLevel: 0,
      };
    }

    // Fade gently if host packet stream stalls for > 1.5s
    const age = nowMs - this.lastPacketReceivedAt;
    const staleScale = age > 1500 ? Math.max(0, 1 - (age - 1500) / 1500) : 1;

    const isBeatFrame = this.pendingBeatPulse;
    const isSnareFrame = this.pendingSnarePulse;
    const isDropFrame = this.pendingDropPulse;
    this.pendingBeatPulse = false;
    this.pendingSnarePulse = false;
    this.pendingDropPulse = false;

    const spec = new Float32Array(64);
    if (Array.isArray(p.spec) && p.spec.length > 0) {
      for (let i = 0; i < 64; i += 1) {
        const idx = Math.min(p.spec.length - 1, Math.floor((i / 64) * p.spec.length));
        spec[i] = (p.spec[idx] / 100) * staleScale;
      }
    }

    return {
      subBass: p.subBass * staleScale,
      bass: p.bass * staleScale,
      mid: p.mid * staleScale,
      high: p.high * staleScale,
      energy: p.energy * staleScale,
      beat: p.beat * staleScale,
      snare: p.snare * staleScale,
      buildup: p.buildup * staleScale,
      drop: p.drop * staleScale,
      isBeatFrame,
      isSnareFrame,
      isDropFrame,
      bpm: p.bpm,
      spectrum: spec,
      peakLevel: p.energy * staleScale,
    };
  }

  public async leave(): Promise<void> {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.room) {
      try {
        await this.room.leave();
      } catch {
        // Ignore cleanup errors
      }
      this.room = null;
    }
    this.sendSyncFn = null;
    this.hostPeerId = null;
    this.latestPacket = null;
    this.connectionMode = 'solo';
    this.roomCode = '';
    this.latencyMs = 0;
    this.error = null;
    this.pendingBeatPulse = false;
    this.pendingSnarePulse = false;
    this.pendingDropPulse = false;
    this.emitStatus();
  }
}

export const PARTY_ROLE_LABELS: Record<PartyRole, string> = {
  sync: 'Full Sync (Match Host)',
  left: 'Left Side of Stage',
  right: 'Right Side of Stage',
  chase: 'Fixture Chase (Alternate Beats)',
};
