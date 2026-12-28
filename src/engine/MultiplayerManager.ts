import Peer, { type DataConnection } from 'peerjs';
import type { EquippedGear, TrackItemType } from '../types';

export interface MultiplayerMember {
  playerId: string;
  name: string;
  equipped: EquippedGear;
  isHost: boolean;
  ready: boolean;
}

export interface RemoteRacerPacket {
  playerId: string;
  x: number;
  y: number;
  z: number;
  speed: number;
  boardActive: boolean;
  animType: string;
  animProgress: number;
  finished: boolean;
  finishTime: number;
  score: number;
}

export interface RemoteItemActionPacket {
  playerId: string;
  itemType: TrackItemType;
  lane: -1 | 0 | 1;
  x: number;
  z: number;
}

export type MultiplayerStatus = 'idle' | 'connecting' | 'hosting' | 'joined' | 'error';

export interface MultiplayerSnapshot {
  status: MultiplayerStatus;
  roomCode: string | null;
  raceId: string | null;
  isHost: boolean;
  localPlayerId: string;
  localPlayerName: string;
  shareUrl: string;
  members: MultiplayerMember[];
  errorMessage: string | null;
}

type WireMessage =
  | {
      type: 'hello';
      member: MultiplayerMember;
    }
  | {
      type: 'roster';
      raceId: string;
      members: MultiplayerMember[];
    }
  | {
      type: 'start_race';
      raceId: string;
      members: MultiplayerMember[];
    }
  | {
      type: 'state';
      packet: RemoteRacerPacket;
    }
  | {
      type: 'item_action';
      packet: RemoteItemActionPacket;
    }
  | {
      type: 'leave';
      playerId: string;
    };

const NAME_STORAGE_KEY = 'stackman_mp_name_v1';
const PEER_PREFIX = 'stackman-cash-chomp-room-';

function randomRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `BLAZE-${suffix}`;
}

function randomPlayerId(): string {
  return 'p_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

function loadSavedName(): string {
  try {
    const saved = window.localStorage.getItem(NAME_STORAGE_KEY);
    if (saved && saved.trim().length > 0) return saved.trim().slice(0, 14);
  } catch {
    // Ignore storage errors
  }
  return `STACK-${Math.floor(10 + Math.random() * 89)}`;
}

/**
 * Shared-Link Real-Time Multiplayer Manager:
 * Uses PeerJS (WebRTC DataChannels) for cross-device internet play via shared URL
 * (`?room=BLAZE-XXXX&race=...`) PLUS a same-origin BroadcastChannel bridge so
 * multi-tab play works instantaneously even without external signaling!
 */
export class MultiplayerManager {
  private status: MultiplayerStatus = 'idle';
  private roomCode: string | null = null;
  private raceId: string | null = null;
  private isHost = false;
  private localPlayerId = randomPlayerId();
  private localPlayerName = loadSavedName();
  private localEquipped: EquippedGear | null = null;
  private members: MultiplayerMember[] = [];
  private errorMessage: string | null = null;

  private peer: Peer | null = null;
  private hostConn: DataConnection | null = null;
  private guestConns = new Map<string, DataConnection>();
  private bc: BroadcastChannel | null = null;

  private stateListeners = new Set<(snap: MultiplayerSnapshot) => void>();
  private startListeners = new Set<(raceId: string, members: MultiplayerMember[]) => void>();
  private racerPacketListeners = new Set<(packet: RemoteRacerPacket) => void>();
  private itemActionListeners = new Set<(packet: RemoteItemActionPacket) => void>();

  public getLocalPlayerId(): string {
    return this.localPlayerId;
  }

  public getLocalPlayerName(): string {
    return this.localPlayerName;
  }

  public setLocalPlayerName(name: string): void {
    const clean = name.trim().slice(0, 14) || 'STACKMAN';
    this.localPlayerName = clean;
    try {
      window.localStorage.setItem(NAME_STORAGE_KEY, clean);
    } catch {
      // Ignore storage errors
    }
    const existing = this.members.find((m) => m.playerId === this.localPlayerId);
    if (existing) {
      existing.name = clean;
      if (this.isHost) {
        this.broadcastRoster();
      } else if (this.localEquipped) {
        this.sendToHost({
          type: 'hello',
          member: {
            playerId: this.localPlayerId,
            name: this.localPlayerName,
            equipped: this.localEquipped,
            isHost: false,
            ready: true,
          },
        });
      }
    }
    this.emitSnapshot();
  }

  public updateLocalEquipped(equipped: EquippedGear): void {
    this.localEquipped = { ...equipped };
    const existing = this.members.find((m) => m.playerId === this.localPlayerId);
    if (existing) {
      existing.equipped = { ...equipped };
      if (this.isHost) {
        this.broadcastRoster();
      } else if (this.status === 'joined') {
        this.sendToHost({
          type: 'hello',
          member: { ...existing },
        });
      }
      this.emitSnapshot();
    }
  }

  public getShareUrl(): string {
    if (!this.roomCode) return window.location.href;
    const base = `${window.location.origin}${window.location.pathname}`;
    const params = new URLSearchParams();
    params.set('room', this.roomCode);
    if (this.raceId) params.set('race', this.raceId);
    return `${base}?${params.toString()}`;
  }

  public getSnapshot(): MultiplayerSnapshot {
    return {
      status: this.status,
      roomCode: this.roomCode,
      raceId: this.raceId,
      isHost: this.isHost,
      localPlayerId: this.localPlayerId,
      localPlayerName: this.localPlayerName,
      shareUrl: this.getShareUrl(),
      members: this.members.map((m) => ({ ...m, equipped: { ...m.equipped } })),
      errorMessage: this.errorMessage,
    };
  }

  public isActiveSession(): boolean {
    return (this.status === 'hosting' || this.status === 'joined') && this.members.length >= 1;
  }

  public subscribe(fn: (snap: MultiplayerSnapshot) => void): () => void {
    this.stateListeners.add(fn);
    return () => this.stateListeners.delete(fn);
  }

  public onRaceStart(fn: (raceId: string, members: MultiplayerMember[]) => void): () => void {
    this.startListeners.add(fn);
    return () => this.startListeners.delete(fn);
  }

  public onRemoteRacerPacket(fn: (packet: RemoteRacerPacket) => void): () => void {
    this.racerPacketListeners.add(fn);
    return () => this.racerPacketListeners.delete(fn);
  }

  public onRemoteItemAction(fn: (packet: RemoteItemActionPacket) => void): () => void {
    this.itemActionListeners.add(fn);
    return () => this.itemActionListeners.delete(fn);
  }

  private emitSnapshot(): void {
    const snap = this.getSnapshot();
    for (const fn of this.stateListeners) {
      fn(snap);
    }
  }

  public setHostRace(raceId: string): void {
    if (!this.isHost) return;
    this.raceId = raceId;
    this.broadcastRoster();
    this.emitSnapshot();
  }

  public hostRoom(raceId: string, equipped: EquippedGear): void {
    this.leaveRoom();
    this.roomCode = randomRoomCode();
    this.raceId = raceId;
    this.isHost = true;
    this.localEquipped = { ...equipped };
    this.errorMessage = null;
    this.status = 'hosting';
    this.members = [
      {
        playerId: this.localPlayerId,
        name: this.localPlayerName,
        equipped: { ...equipped },
        isHost: true,
        ready: true,
      },
    ];

    // 1. Open instant same-browser BroadcastChannel bridge
    this.openBroadcastChannel(this.roomCode);

    // 2. Open internet PeerJS WebRTC room so anyone with the shared link can join live!
    try {
      const peerId = `${PEER_PREFIX}${this.roomCode}`;
      const peer = new Peer(peerId, { debug: 0 });
      this.peer = peer;

      peer.on('open', () => {
        this.status = 'hosting';
        this.errorMessage = null;
        this.emitSnapshot();
      });

      peer.on('connection', (conn) => {
        this.handleHostIncomingConn(conn);
      });

      peer.on('error', (err) => {
        // Keep hosting cleanly via BroadcastChannel even if public signaling is unreachable
        if (this.status === 'hosting') {
          this.errorMessage = `WebRTC relay note: ${err.type || 'offline'} (same-device tabs still sync live!)`;
          this.emitSnapshot();
        }
      });
    } catch {
      // BroadcastChannel remains active
    }

    this.emitSnapshot();
  }

  public joinRoom(rawCode: string, raceIdHint: string | null, equipped: EquippedGear): void {
    const cleanCode = rawCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (!cleanCode) return;

    this.leaveRoom();
    this.roomCode = cleanCode;
    this.raceId = raceIdHint;
    this.isHost = false;
    this.localEquipped = { ...equipped };
    this.errorMessage = null;
    this.status = 'connecting';
    this.members = [
      {
        playerId: this.localPlayerId,
        name: this.localPlayerName,
        equipped: { ...equipped },
        isHost: false,
        ready: true,
      },
    ];

    const helloMsg: WireMessage = {
      type: 'hello',
      member: {
        playerId: this.localPlayerId,
        name: this.localPlayerName,
        equipped: { ...equipped },
        isHost: false,
        ready: true,
      },
    };

    // 1. Same-origin BroadcastChannel bridge (instant connect for local / multi-tab!)
    this.openBroadcastChannel(cleanCode);
    this.postBroadcast(helloMsg);

    // 2. Internet WebRTC PeerJS connection to host
    try {
      const peer = new Peer({ debug: 0 });
      this.peer = peer;

      peer.on('open', () => {
        const targetId = `${PEER_PREFIX}${cleanCode}`;
        const conn = peer.connect(targetId, { reliable: true });
        this.hostConn = conn;

        conn.on('open', () => {
          this.status = 'joined';
          this.errorMessage = null;
          conn.send(helloMsg);
          this.emitSnapshot();
        });

        conn.on('data', (data) => {
          this.handleWireMessage(data as WireMessage);
        });

        conn.on('close', () => {
          if (this.status === 'joined') {
            this.errorMessage = 'Host disconnected from room.';
            this.emitSnapshot();
          }
        });

        conn.on('error', () => {
          if (this.status === 'connecting') {
            this.errorMessage = 'Waiting for host to be online with this room link...';
            this.emitSnapshot();
          }
        });
      });

      peer.on('error', () => {
        if (this.status === 'connecting') {
          this.errorMessage = 'Connecting... make sure the Host has the room open!';
          this.emitSnapshot();
        }
      });
    } catch {
      // BroadcastChannel still listens
    }

    this.emitSnapshot();
  }

  public startMultiplayerRace(): boolean {
    if (!this.isHost || !this.raceId) return false;
    const msg: WireMessage = {
      type: 'start_race',
      raceId: this.raceId,
      members: this.members,
    };
    this.broadcastFromHost(msg);
    for (const fn of this.startListeners) {
      fn(this.raceId, this.members);
    }
    return true;
  }

  public sendRaceState(packet: RemoteRacerPacket): void {
    if (!this.roomCode) return;
    const msg: WireMessage = { type: 'state', packet };
    if (this.isHost) {
      this.broadcastFromHost(msg);
    } else {
      this.sendToHost(msg);
    }
  }

  public sendItemAction(packet: RemoteItemActionPacket): void {
    if (!this.roomCode) return;
    const msg: WireMessage = { type: 'item_action', packet };
    if (this.isHost) {
      this.broadcastFromHost(msg);
    } else {
      this.sendToHost(msg);
    }
  }

  public leaveRoom(): void {
    if (this.roomCode) {
      const leaveMsg: WireMessage = { type: 'leave', playerId: this.localPlayerId };
      if (this.isHost) {
        this.broadcastFromHost(leaveMsg);
      } else {
        this.sendToHost(leaveMsg);
      }
    }

    if (this.hostConn) {
      try {
        this.hostConn.close();
      } catch {
        // Ignore
      }
      this.hostConn = null;
    }

    for (const conn of this.guestConns.values()) {
      try {
        conn.close();
      } catch {
        // Ignore
      }
    }
    this.guestConns.clear();

    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // Ignore
      }
      this.peer = null;
    }

    if (this.bc) {
      try {
        this.bc.close();
      } catch {
        // Ignore
      }
      this.bc = null;
    }

    this.status = 'idle';
    this.roomCode = null;
    this.raceId = null;
    this.isHost = false;
    this.members = [];
    this.errorMessage = null;
    this.emitSnapshot();
  }

  private openBroadcastChannel(code: string): void {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
      this.bc = new BroadcastChannel(`stackman-mp-${code}`);
      this.bc.onmessage = (ev) => {
        const data = ev.data as { senderId?: string; payload?: WireMessage };
        if (!data || data.senderId === this.localPlayerId || !data.payload) return;
        this.handleWireMessage(data.payload);
      };
    } catch {
      this.bc = null;
    }
  }

  private postBroadcast(payload: WireMessage): void {
    if (!this.bc) return;
    try {
      this.bc.postMessage({ senderId: this.localPlayerId, payload });
    } catch {
      // Ignore
    }
  }

  private handleHostIncomingConn(conn: DataConnection): void {
    let connPlayerId: string | null = null;
    conn.on('data', (raw) => {
      const msg = raw as WireMessage;
      if (msg.type === 'hello') {
        connPlayerId = msg.member.playerId;
        this.guestConns.set(connPlayerId, conn);
      }
      this.handleWireMessage(msg, connPlayerId ?? undefined);
    });
    conn.on('close', () => {
      if (connPlayerId) {
        this.guestConns.delete(connPlayerId);
        this.removeMember(connPlayerId);
      }
    });
  }

  private broadcastRoster(): void {
    if (!this.isHost || !this.raceId) return;
    this.broadcastFromHost({
      type: 'roster',
      raceId: this.raceId,
      members: this.members,
    });
  }

  private broadcastFromHost(msg: WireMessage, excludePlayerId?: string): void {
    this.postBroadcast(msg);
    for (const [pid, conn] of this.guestConns.entries()) {
      if (excludePlayerId && pid === excludePlayerId) continue;
      if (conn.open) {
        try {
          conn.send(msg);
        } catch {
          // Ignore broken pipe
        }
      }
    }
  }

  private sendToHost(msg: WireMessage): void {
    this.postBroadcast(msg);
    if (this.hostConn && this.hostConn.open) {
      try {
        this.hostConn.send(msg);
      } catch {
        // Ignore
      }
    }
  }

  private removeMember(playerId: string): void {
    const before = this.members.length;
    this.members = this.members.filter((m) => m.playerId !== playerId);
    if (this.members.length !== before) {
      if (this.isHost) this.broadcastRoster();
      this.emitSnapshot();
    }
  }

  private handleWireMessage(msg: WireMessage, fromPeerId?: string): void {
    if (!msg || typeof msg !== 'object') return;

    switch (msg.type) {
      case 'hello': {
        if (!this.isHost) return;
        const incoming = msg.member;
        const idx = this.members.findIndex((m) => m.playerId === incoming.playerId);
        if (idx >= 0) {
          this.members[idx] = { ...incoming, isHost: false };
        } else if (this.members.length < 4) {
          this.members.push({ ...incoming, isHost: false });
        }
        this.broadcastRoster();
        this.emitSnapshot();
        break;
      }

      case 'roster': {
        if (this.isHost) return;
        this.status = 'joined';
        this.errorMessage = null;
        this.raceId = msg.raceId;
        this.members = msg.members;
        this.emitSnapshot();
        break;
      }

      case 'start_race': {
        if (this.isHost) return;
        this.status = 'joined';
        this.raceId = msg.raceId;
        this.members = msg.members;
        this.emitSnapshot();
        for (const fn of this.startListeners) {
          fn(msg.raceId, msg.members);
        }
        break;
      }

      case 'state': {
        if (msg.packet.playerId === this.localPlayerId) return;
        for (const fn of this.racerPacketListeners) {
          fn(msg.packet);
        }
        if (this.isHost) {
          // Relay to other guests!
          this.broadcastFromHost(msg, fromPeerId ?? msg.packet.playerId);
        }
        break;
      }

      case 'item_action': {
        if (msg.packet.playerId === this.localPlayerId) return;
        for (const fn of this.itemActionListeners) {
          fn(msg.packet);
        }
        if (this.isHost) {
          this.broadcastFromHost(msg, fromPeerId ?? msg.packet.playerId);
        }
        break;
      }

      case 'leave': {
        this.removeMember(msg.playerId);
        break;
      }
    }
  }
}

export const multiplayerManager = new MultiplayerManager();
