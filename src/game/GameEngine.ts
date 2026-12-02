import * as THREE from 'three';
import { Arena3D, AvatarVisualConfig, SlotVisualConfig } from '../scene/Arena3D';
import { SoundFX } from '../audio/SoundFX';
import { Economy, KILL_EFFECTS } from './Economy';
import { ClassicMode, ClassicSubmode } from './ClassicMode';
import { HiderMove, RRRole, RussianRouletteMode } from './RussianRoulette';
import { AIController } from './AIController';
import { RoomClient, RoomMessage } from '../net/RoomClient';

export type ActiveModeType = 'menu' | 'classic' | 'roulette';
export type CustomPresetType = ClassicSubmode | 'roulette_dlc';

export type RoomVisibilityType = 'public' | 'private';

export interface CustomRoomListing {
  code: string;
  hostName: string;
  preset: CustomPresetType;
  visibility: RoomVisibilityType;
  password: string | null;
  members: string[];
  memberCount: number;
  maxPlayers: number;
  readyMap: Record<string, boolean>;
  countdownSeconds: number | null;
}

export interface CustomRoomState {
  code: string;
  hostName: string;
  preset: CustomPresetType;
  visibility: RoomVisibilityType;
  password: string | null;
  guestConnected: boolean;
  guestName: string | null;
  members: string[];
  memberCount: number;
  maxPlayers: number;
  readyMap: Record<string, boolean>;
  countdownSeconds: number | null;
}

export interface EngineSnapshot {
  screen: ActiveModeType;
  loggedInUser: string | null;
  displayName: string;
  roomCode: string;
  isPaused: boolean;
  isOnlineMatch: boolean;
  customRoom: CustomRoomState;
  matchMinutesSetting: number;
  matchSecondsLeft: number;
  phaseSecondsLeft: number;
  phaseDuration: number;
  suddenDeath: boolean;
  roundNumber: number;
  bannerText: string;
  hearts: number;
  maxHearts: number;
  enemyHearts: number;
  enemyMaxHearts: number;
  coins: number;
  unlockedRouletteDlc: boolean;
  classicSubmode: ClassicSubmode;
  survivalWave: number;
  canSecondChance: boolean;
  classicSelectMode: 'hide' | 'shoot';
  selectedHideSlot: number;
  selectedTargetSlot: number;
  rrRole: RRRole;
  rrSlotId: number;
  rrPendingMove: HiderMove;
  rrTelemetryHint: string;
  rrHealsLeft: number;
  rrShieldsLeft: number;
  rrShooterTarget: number;
  rrAliveHiders: Array<{
    id: string;
    name: string;
    hearts: number;
    maxHearts: number;
    slotId: number;
  }>;
  rrSelectedAllyId: string | null;
}

export class GameEngine {
  public arena: Arena3D;
  public sfx: SoundFX;
  public economy: Economy;

  private mode: ActiveModeType = 'menu';
  private classic: ClassicMode | null = null;
  private rr: RussianRouletteMode | null = null;

  private roomClient: RoomClient = new RoomClient();
  public roomDirectory: CustomRoomListing[] = [];
  private lobbyCountdownHandle: number | null = null;
  private customRoom: CustomRoomState;
  private onlineCustomMatch = false;
  private pendingRemoteClassicMoves = new Map<string, { round: number; hideSlotId: number; targetSlotId: number }>();
  private pendingRemoteRouletteMoves = new Map<string, { round: number; move: HiderMove; shooterTargetSlot: number }>();
  private localMoveSubmittedForRound = false;
  private paused = false;
  private matchMinutesSetting = 4;
  private matchSecondsLeft = 240;
  private phaseDuration = 10;
  private phaseSecondsLeft = 10;
  private suddenDeathTriggered = false;
  private roundNumber = 1;
  private resolving = false;
  private bannerText = 'Welcome to Pænt';

  private classicSubmode: ClassicSubmode = '1v1';
  private classicSelectMode: 'hide' | 'shoot' = 'shoot';

  private rrSelectedAllyId: string | null = null;
  private rrShieldUsedThisTurn = false;
  private rrHealUsedThisTurn = false;

  private tickHandle: number | null = null;
  public onStateChange?: (snap: EngineSnapshot) => void;
  public onMatchEnd?: (summary: {
    victory: boolean;
    title: string;
    detail: string;
    coinsEarned: number;
    canSecondChance: boolean;
  }) => void;

  constructor(arena: Arena3D, sfx: SoundFX, economy: Economy) {
    this.arena = arena;
    this.sfx = sfx;
    this.economy = economy;

    const initName = this.getOnlinePlayerName();
    this.customRoom = {
      code: this.randomCode(),
      hostName: initName,
      preset: '2v2',
      visibility: 'public',
      password: null,
      guestConnected: false,
      guestName: null,
      members: [initName],
      memberCount: 1,
      maxPlayers: 4,
      readyMap: { [initName]: true },
      countdownSeconds: null
    };

    this.roomClient.connect((msg) => this.handleRoomMessage(msg));

    this.arena.onSlotTapped = (slotId) => this.handleSlotTap(slotId);
    this.buildPreviewArena();
  }

  private randomCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
  }

  private mirrorClassicSlot(slotId: number): number {
    if (!this.classic || this.classic.slots.length === 0) return slotId;
    const total = this.classic.slots.length;
    const half = Math.floor(total / 2);
    if (half <= 0) return slotId;
    return (slotId + half) % total;
  }

  private getMaxPlayersForPreset(preset: CustomPresetType): number {
    switch (preset) {
      case '1v1':
        return 2;
      case '2v2':
        return 4;
      case '2v2v2':
        return 6;
      case '4v4':
        return 8;
      case 'ffa8':
      case 'roulette_dlc':
        return 8;
      default:
        return 2;
    }
  }

  private loadRoomDirectory(): CustomRoomListing[] {
    try {
      const raw = localStorage.getItem('paent_custom_rooms_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private saveRoomDirectory(): void {
    try {
      localStorage.setItem('paent_custom_rooms_v1', JSON.stringify(this.roomDirectory));
    } catch {
      // Ignore storage errors
    }
  }

  private upsertRoomListing(): void {
    const maxPlayers = this.getMaxPlayersForPreset(this.customRoom.preset);
    this.customRoom.maxPlayers = maxPlayers;
    this.customRoom.memberCount = Math.max(1, this.customRoom.members.length);
    const listing: CustomRoomListing = {
      code: this.customRoom.code,
      hostName: this.customRoom.hostName,
      preset: this.customRoom.preset,
      visibility: this.customRoom.visibility,
      password: this.customRoom.password,
      members: [...this.customRoom.members],
      memberCount: this.customRoom.memberCount,
      maxPlayers,
      readyMap: { ...this.customRoom.readyMap },
      countdownSeconds: this.customRoom.countdownSeconds
    };
    const idx = this.roomDirectory.findIndex((r) => r.code === listing.code);
    if (idx >= 0) this.roomDirectory[idx] = listing;
    else this.roomDirectory.unshift(listing);
    this.saveRoomDirectory();
    this.syncFullLobbyCountdown();
  }

  private canStartFullLobbyCountdown(): boolean {
    const isFull = this.customRoom.memberCount >= this.customRoom.maxPlayers && this.customRoom.maxPlayers >= 2;
    if (!isFull) return false;
    const roster = this.customRoom.members.length > 0 ? this.customRoom.members : [this.customRoom.hostName];
    return roster.every((member) => Boolean(this.customRoom.readyMap[member]));
  }

  private clearLobbyCountdown(): void {
    if (this.lobbyCountdownHandle !== null) {
      window.clearInterval(this.lobbyCountdownHandle);
      this.lobbyCountdownHandle = null;
    }
    this.customRoom.countdownSeconds = null;
  }

  private syncFullLobbyCountdown(): void {
    if (!this.canStartFullLobbyCountdown()) {
      this.clearLobbyCountdown();
      return;
    }
    if (this.lobbyCountdownHandle !== null) return;
    this.customRoom.countdownSeconds = 5;
    this.lobbyCountdownHandle = window.setInterval(() => {
      if (!this.canStartFullLobbyCountdown()) {
        this.clearLobbyCountdown();
        this.emit();
        return;
      }
      const next = (this.customRoom.countdownSeconds ?? 5) - 1;
      if (next <= 0) {
        this.clearLobbyCountdown();
        this.emit();
        if (this.customRoom.hostName === this.getOnlinePlayerName()) {
          this.startCustomRoomMatch(this.customRoom.preset);
        }
      } else {
        this.customRoom.countdownSeconds = next;
        this.emit();
      }
    }, 1000);
  }

  public returnToCustomLobby(): void {
    this.stopTimer();
    this.clearLobbyCountdown();
    this.mode = 'menu';
    this.classic = null;
    this.rr = null;
    this.paused = false;
    this.onlineCustomMatch = false;
    this.localMoveSubmittedForRound = false;
    this.pendingRemoteClassicMoves.clear();
    this.pendingRemoteRouletteMoves.clear();
    const me = this.getOnlinePlayerName();
    const nextReadyMap: Record<string, boolean> = {};
    for (const member of this.customRoom.members) {
      nextReadyMap[member] = member === this.customRoom.hostName;
    }
    if (nextReadyMap[me] === undefined) nextReadyMap[me] = false;
    this.customRoom.readyMap = nextReadyMap;
    this.upsertRoomListing();
    this.emit();
  }

  public toggleLobbyReady(): void {
    const me = this.getOnlinePlayerName();
    const nextReady = !Boolean(this.customRoom.readyMap[me]);
    this.customRoom.readyMap[me] = nextReady;
    this.roomClient.send({
      type: 'turn_action',
      code: this.customRoom.code,
      playerName: me,
      preset: this.customRoom.preset,
      payload: { action: 'ready_state', ready: nextReady }
    });
    this.upsertRoomListing();
    this.emit();
  }

  public kickLobbyMember(targetName: string): void {
    const me = this.getOnlinePlayerName();
    if (this.customRoom.hostName !== me || targetName === me) return;
    this.customRoom.members = this.customRoom.members.filter((m) => m !== targetName);
    delete this.customRoom.readyMap[targetName];
    this.customRoom.guestConnected = this.customRoom.members.some((m) => m !== me);
    this.customRoom.guestName = this.customRoom.members.find((m) => m !== me) ?? null;
    this.roomClient.send({
      type: 'turn_action',
      code: this.customRoom.code,
      playerName: me,
      preset: this.customRoom.preset,
      payload: { action: 'kick_player', targetName }
    });
    this.upsertRoomListing();
    this.emit();
  }

  private handleRoomMessage(msg: RoomMessage): void {
    if (!msg || msg.code !== this.customRoom.code) return;

    if (msg.type === 'room_state') {
      const payload = (msg.payload ?? {}) as { peers?: string[]; count?: number };
      const peers = Array.isArray(payload.peers) ? payload.peers.filter(Boolean) : [this.getOnlinePlayerName()];
      const otherPlayers = peers.filter((name) => name !== this.getOnlinePlayerName());

      this.customRoom.members = peers.length > 0 ? peers : [this.getOnlinePlayerName()];
      this.customRoom.memberCount = Math.max(payload.count ?? peers.length, this.customRoom.members.length);
      for (const member of this.customRoom.members) {
        if (this.customRoom.readyMap[member] === undefined) {
          this.customRoom.readyMap[member] = member === this.customRoom.hostName;
        }
      }

      if (otherPlayers.length > 0) {
        this.customRoom.guestConnected = true;
        this.customRoom.guestName = otherPlayers[0];
      } else {
        const previousOpponent = this.customRoom.guestName ?? 'Opponent';
        this.customRoom.guestConnected = false;
        this.customRoom.guestName = null;
        this.customRoom.members = [this.getOnlinePlayerName()];
        this.customRoom.memberCount = 1;
        if (this.onlineCustomMatch && this.mode !== 'menu') {
          this.handleOpponentLeftMatch(previousOpponent);
        }
      }

      if (msg.preset) {
        this.customRoom.preset = msg.preset as CustomPresetType;
      }
      this.upsertRoomListing();
      this.emit();
    } else if (msg.type === 'turn_action') {
      const sender = msg.playerName || 'peer';
      if (sender === this.getOnlinePlayerName()) return;
      const data = (msg.payload ?? {}) as Record<string, unknown>;
      if (data.preset && !data.action) {
        this.customRoom.preset = data.preset as CustomPresetType;
        this.emit();
      } else if (data.action === 'ready_state' && typeof data.ready === 'boolean') {
        this.customRoom.readyMap[sender] = data.ready;
        this.upsertRoomListing();
        this.emit();
      } else if (data.action === 'kick_player' && typeof data.targetName === 'string') {
        const me = this.getOnlinePlayerName();
        if (data.targetName === me) {
          this.mode = 'menu';
          this.stopTimer();
          this.bannerText = 'You were removed from the lobby by the host.';
          this.emit();
        } else {
          this.customRoom.members = this.customRoom.members.filter((m) => m !== data.targetName);
          delete this.customRoom.readyMap[data.targetName as string];
          this.upsertRoomListing();
          this.emit();
        }
      } else if (data.action === 'match_outcome' && typeof data.victory === 'boolean') {
        if (this.mode !== 'menu') {
          this.stopTimer();
          this.onMatchEnd?.({
            victory: !data.victory,
            title: !data.victory ? 'VICTORY!' : 'SPLATTERED!',
            detail: !data.victory
              ? 'Opposing team eliminated!'
              : String(data.detail || 'Match completed.'),
            coinsEarned: typeof data.coinsEarned === 'number' ? data.coinsEarned : 0,
            canSecondChance: false
          });
        }
      } else if (data.action === 'opponent_left') {
        const leftPlayer = typeof data.leftName === 'string' && data.leftName ? data.leftName : sender;
        this.customRoom.guestConnected = false;
        this.customRoom.guestName = null;
        this.customRoom.members = [this.getOnlinePlayerName()];
        this.customRoom.memberCount = 1;
        this.upsertRoomListing();
        this.handleOpponentLeftMatch(leftPlayer);
      } else if (data.action === 'start_match' && data.preset) {
        this.customRoom.preset = data.preset as CustomPresetType;
        this.beginCustomMatchInternal(data.preset as CustomPresetType, true);
      } else if (
        data.action === 'classic_move' &&
        typeof data.hideSlotId === 'number' &&
        typeof data.targetSlotId === 'number'
      ) {
        this.pendingRemoteClassicMoves.set(sender, {
          round: typeof data.round === 'number' ? data.round : this.roundNumber,
          hideSlotId: this.mirrorClassicSlot(data.hideSlotId),
          targetSlotId: this.mirrorClassicSlot(data.targetSlotId)
        });
        if (this.localMoveSubmittedForRound && this.resolving && this.mode === 'classic') {
          this.tryFinalizeOnlineClassicTurn();
        } else {
          this.emit();
        }
      } else if (data.action === 'roulette_move' && typeof data.move === 'string') {
        this.pendingRemoteRouletteMoves.set(sender, {
          round: typeof data.round === 'number' ? data.round : this.roundNumber,
          move: data.move as HiderMove,
          shooterTargetSlot: typeof data.shooterTargetSlot === 'number' ? data.shooterTargetSlot : 0
        });
        if (this.localMoveSubmittedForRound && this.resolving && this.mode === 'roulette') {
          this.tryFinalizeOnlineRouletteTurn();
        } else {
          this.emit();
        }
      }
    }
  }

  private getOnlinePlayerName(): string {
    if (this.economy.currentUser) {
      return this.economy.displayName;
    }
    try {
      const existing = localStorage.getItem('paent_guest_id');
      if (existing && /^guest\d{6}$/.test(existing)) {
        return existing;
      }
      const seqRaw = localStorage.getItem('paent_guest_seq');
      const nextNum = Math.max(1, (parseInt(seqRaw || '0', 10) || 0) + 1);
      const guestId = 'guest' + String(nextNum).padStart(6, '0');
      localStorage.setItem('paent_guest_seq', String(nextNum));
      localStorage.setItem('paent_guest_id', guestId);
      return guestId;
    } catch {
      return 'guest000001';
    }
  }

  public isGuestSession(): boolean {
    return !this.economy.currentUser;
  }

  public getGuestOnlineLabel(): string {
    return this.getOnlinePlayerName();
  }

  public createCustomRoom(
    preset: CustomPresetType,
    visibility: RoomVisibilityType = 'public',
    password: string | null = null
  ): CustomRoomState {
    const me = this.getOnlinePlayerName();
    const cleanPass = visibility === 'private' && password ? password.trim() : null;
    this.customRoom = {
      code: this.randomCode(),
      hostName: me,
      preset,
      visibility,
      password: cleanPass,
      guestConnected: false,
      guestName: null,
      members: [me],
      memberCount: 1,
      maxPlayers: this.getMaxPlayersForPreset(preset),
      readyMap: { [me]: true },
      countdownSeconds: null
    };
    this.upsertRoomListing();
    this.roomClient.send({
      type: 'create_room',
      code: this.customRoom.code,
      playerName: me,
      preset: this.customRoom.preset
    });
    this.emit();
    return this.customRoom;
  }

  public setCustomRoomPreset(preset: CustomPresetType): void {
    this.customRoom.preset = preset;
    this.roomClient.send({
      type: 'turn_action',
      code: this.customRoom.code,
      playerName: this.getOnlinePlayerName(),
      preset,
      payload: { preset }
    });
    this.emit();
  }

  public joinCustomRoom(codeRaw: string, passwordInput?: string): { ok: boolean; message: string } {
    const clean = codeRaw.trim().toUpperCase().slice(0, 4);
    if (clean.length !== 4) {
      return { ok: false, message: 'Enter a 4-character room code.' };
    }
    const existing = this.roomDirectory.find((r) => r.code === clean);
    if (existing && existing.visibility === 'private' && existing.password) {
      if ((passwordInput ?? '').trim() !== existing.password) {
        return { ok: false, message: 'Incorrect password for private room.' };
      }
    }
    const me = this.getOnlinePlayerName();
    const members = existing
      ? Array.from(new Set([...existing.members, me]))
      : [me];
    this.customRoom = {
      code: clean,
      hostName: existing ? existing.hostName : me,
      preset: existing ? existing.preset : this.customRoom.preset,
      visibility: existing ? existing.visibility : 'public',
      password: existing ? existing.password : null,
      guestConnected: members.some((m) => m !== me),
      guestName: members.find((m) => m !== me) ?? null,
      members,
      memberCount: members.length,
      maxPlayers: existing ? existing.maxPlayers : this.getMaxPlayersForPreset(this.customRoom.preset),
      readyMap: { ...(existing?.readyMap ?? {}), [me]: true },
      countdownSeconds: null
    };
    this.upsertRoomListing();
    this.roomClient.send({
      type: 'join_room',
      code: clean,
      playerName: me,
      preset: this.customRoom.preset
    });
    this.emit();
    return { ok: true, message: `Joined room ${clean}.` };
  }

  public setMatchMinutes(minutes: number): void {
    this.matchMinutesSetting = Math.min(5, Math.max(3, minutes));
    this.emit();
  }

  public loginAccount(
    username: string,
    pass: string,
    register: boolean
  ): { ok: boolean; message: string } {
    const res = this.economy.loginOrRegister(username, pass, register);
    if (res.ok) {
      this.customRoom.hostName = this.getOnlinePlayerName();
      this.bannerText = `Signed in as ${this.getOnlinePlayerName()}`;
      this.buildPreviewArena();
      this.emit();
    }
    return res;
  }

  public logoutAccount(): void {
    this.economy.logout();
    this.customRoom.hostName = this.getOnlinePlayerName();
    this.buildPreviewArena();
    this.emit();
  }

  public buildPreviewArena(): void {
    this.arena.clearArena();
    const configs: SlotVisualConfig[] = [];
    for (let i = 0; i < 24; i++) {
      const angle = (i * Math.PI * 2) / 24;
      configs.push({
        id: i,
        position: new THREE.Vector3(Math.cos(angle) * 8.7, 0, Math.sin(angle) * 8.7),
        teamColor: 0x38bdf8,
        active: true,
        hits: 0
      });
    }
    this.arena.buildSlots(configs, this.economy.equippedDecalColor);
  }

  public previewKillEffect(effectId: string): void {
    const effect = KILL_EFFECTS.find((k) => k.id === effectId);
    if (!effect) return;

    const previewPos = this.arena.getSlotPosition(0);
    this.arena.focusCameraOn(previewPos);
    this.sfx.playSplatter();
    this.arena.triggerKillEffect(previewPos, effect);

    window.setTimeout(() => {
      if (this.mode === 'menu') {
        this.arena.resetCamera();
      }
    }, 1300);
  }

  public startCustomRoomMatch(preset: CustomPresetType): { ok: boolean; message: string } {
    const count = this.customRoom.memberCount ?? (this.customRoom.guestConnected ? 2 : 1);
    if (count < 2) {
      return {
        ok: false,
        message: 'Waiting for another player to join the room before starting.'
      };
    }

    this.roomClient.send({
      type: 'turn_action',
      code: this.customRoom.code,
      playerName: this.getOnlinePlayerName(),
      preset,
      payload: { action: 'start_match', preset }
    });

    this.beginCustomMatchInternal(preset, true);
    return { ok: true, message: 'Starting room match...' };
  }

  private beginCustomMatchInternal(preset: CustomPresetType, isOnline: boolean): void {
    this.onlineCustomMatch = isOnline;
    this.pendingRemoteClassicMoves.clear();
    this.pendingRemoteRouletteMoves.clear();
    this.localMoveSubmittedForRound = false;
    if (preset === 'roulette_dlc') {
      this.startRussianRoulette(6, undefined, this.matchMinutesSetting, isOnline);
    } else {
      this.startClassicMatch(preset, this.matchMinutesSetting, isOnline);
    }
  }

  public startClassicMatch(
    submode: ClassicSubmode,
    matchMinutes = this.matchMinutesSetting,
    isOnline = false
  ): void {
    this.stopTimer();
    this.mode = 'classic';
    this.classicSubmode = submode;
    this.onlineCustomMatch = isOnline;
    this.pendingRemoteClassicMoves.clear();
    this.pendingRemoteRouletteMoves.clear();
    this.localMoveSubmittedForRound = false;
    this.classic = new ClassicMode(submode);
    this.rr = null;

    const playerCount = this.classic.combatants.length;
    this.phaseDuration = playerCount <= 6 ? 10 : 20;
    this.phaseSecondsLeft = this.phaseDuration;
    this.matchSecondsLeft = Math.min(300, Math.max(180, matchMinutes * 60));
    this.suddenDeathTriggered = false;
    this.roundNumber = 1;
    this.resolving = false;
    this.paused = false;
    this.classicSelectMode = 'shoot';
    this.bannerText =
      submode === 'survival'
        ? `Wave 1 (${this.getOnlinePlayerName()}) — Survive & Build Streaks!`
        : `${submode.toUpperCase()} — Pick Cover & Target Slot!`;

    this.renderClassicArena();
    this.startTimer();
    this.emit();
  }

  public startRussianRoulette(
    playerCount = 6,
    forceRole?: RRRole,
    matchMinutes = this.matchMinutesSetting,
    isOnline = false
  ): void {
    this.stopTimer();
    this.mode = 'roulette';
    this.onlineCustomMatch = isOnline;
    this.pendingRemoteRouletteMoves.clear();
    this.localMoveSubmittedForRound = false;
    this.rr = new RussianRouletteMode(playerCount, forceRole);
    this.classic = null;

    this.phaseDuration = playerCount <= 6 ? 10 : 20;
    this.phaseSecondsLeft = this.phaseDuration;
    this.matchSecondsLeft = Math.min(300, Math.max(180, matchMinutes * 60));
    this.suddenDeathTriggered = false;
    this.roundNumber = 1;
    this.resolving = false;
    this.rrShieldUsedThisTurn = false;
    this.rrHealUsedThisTurn = false;

    const me = this.rr.players[0];
    const firstAlly = this.rr.players.find(
      (p) => p.id !== 'you' && p.role !== 'shooter'
    );
    this.rrSelectedAllyId = firstAlly ? firstAlly.id : null;
    this.bannerText = `Russian Roulette — Role: ${me.role.toUpperCase()}`;

    this.renderRouletteArena();
    this.startTimer();
    this.emit();
  }

  private handleOpponentLeftMatch(leftName: string): void {
    if (!this.onlineCustomMatch && this.mode === 'menu') return;
    this.onlineCustomMatch = false;
    this.localMoveSubmittedForRound = false;
    this.pendingRemoteClassicMoves.clear();
    this.pendingRemoteRouletteMoves.clear();
    this.bannerText = `${leftName} left the match — continuing against a bot!`;
    this.emit();
  }

  public returnToMenu(): void {
    if (this.onlineCustomMatch && this.mode !== 'menu') {
      this.roomClient.send({
        type: 'turn_action',
        code: this.customRoom.code,
        playerName: this.getOnlinePlayerName(),
        preset: this.customRoom.preset,
        payload: { action: 'opponent_left', leftName: this.getOnlinePlayerName() }
      });
    }
    this.onlineCustomMatch = false;
    this.stopTimer();
    this.mode = 'menu';
    this.classic = null;
    this.rr = null;
    this.buildPreviewArena();
    this.emit();
  }

  private renderClassicArena(): void {
    if (!this.classic) return;
    this.arena.clearArena();

    const teamColors = [
      0x38bdf8,
      0xef4444,
      0xfacc15,
      0xa855f7,
      0x10b981,
      0xf97316,
      0xec4899,
      0x6366f1
    ];
    const slotConfigs: SlotVisualConfig[] = [];
    const teams = Array.from(new Set(this.classic.slots.map((s) => s.ownerTeam)));

    if (teams.length <= 2) {
      for (const team of teams) {
        const teamSlots = this.classic.slots.filter((s) => s.ownerTeam === team);
        const zPos = team === 0 ? 5.8 : -5.8;
        teamSlots.forEach((slot, idx) => {
          const span = (teamSlots.length - 1) * 2.1;
          const xPos = -span / 2 + idx * 2.1;
          slotConfigs.push({
            id: slot.id,
            position: new THREE.Vector3(xPos, 0, zPos),
            teamColor: teamColors[team % teamColors.length],
            active: slot.active,
            hits: slot.hits
          });
        });
      }
    } else {
      const total = this.classic.slots.length;
      this.classic.slots.forEach((slot, idx) => {
        const angle = (idx * Math.PI * 2) / total;
        slotConfigs.push({
          id: slot.id,
          position: new THREE.Vector3(Math.cos(angle) * 8.4, 0, Math.sin(angle) * 8.4),
          teamColor: teamColors[slot.ownerTeam % teamColors.length],
          active: slot.active,
          hits: slot.hits
        });
      });
    }

    this.arena.buildSlots(slotConfigs, this.economy.equippedDecalColor);
    this.syncClassicAvatars();
  }

  private syncClassicAvatars(): void {
    if (!this.classic) return;
    const teamColors = [
      this.economy.equippedSkinColor,
      0xef4444,
      0xfacc15,
      0xa855f7,
      0x10b981,
      0xf97316,
      0xec4899,
      0x6366f1
    ];
    const markerColor = this.economy.equippedMarker.bodyColor;
    const avatars: AvatarVisualConfig[] = [];

    for (const c of this.classic.combatants) {
      if (c.hearts <= 0) continue;
      const slotPos = this.arena.getSlotPosition(c.hideSlotId);
      const offsetDir = slotPos.clone().normalize().multiplyScalar(0.95);
      avatars.push({
        id: c.id,
        position: slotPos.add(
          offsetDir.lengthSq() > 0 ? offsetDir : new THREE.Vector3(0, 0, 1)
        ),
        color: c.isHuman
          ? this.economy.equippedSkinColor
          : teamColors[c.team % teamColors.length],
        markerColor: c.isHuman ? markerColor : 0x64748b
      });
    }

    this.arena.syncAvatars(avatars);
    const me = this.classic.combatants.find((c) => c.id === 'you');
    if (me) {
      this.arena.setSelectionHighlights(me.hideSlotId, me.targetSlotId);
    }
  }

  private renderRouletteArena(): void {
    if (!this.rr) return;
    this.arena.clearArena();

    const slotConfigs: SlotVisualConfig[] = this.rr.slots.map((slot) => {
      const angle = (slot.id * Math.PI * 2) / this.rr!.totalSlots;
      return {
        id: slot.id,
        position: new THREE.Vector3(Math.cos(angle) * 8.7, 0, Math.sin(angle) * 8.7),
        teamColor: 0x38bdf8,
        active: slot.active,
        hits: slot.hits
      };
    });

    this.arena.buildSlots(slotConfigs, this.economy.equippedDecalColor);
    this.syncRouletteAvatars();
  }

  private syncRouletteAvatars(): void {
    if (!this.rr) return;
    const me = this.rr.players[0];
    const avatars: AvatarVisualConfig[] = [];
    const slotOccupants = new Map<number, number>();

    for (const p of this.rr.players) {
      if (p.eliminated) continue;
      if (p.role === 'shooter') {
        avatars.push({
          id: p.id,
          position: new THREE.Vector3(0, 0, 0),
          color: 0xef4444,
          markerColor: p.isHuman ? this.economy.equippedMarker.bodyColor : 0xef4444,
          isShooter: true
        });
      } else {
        const count = slotOccupants.get(p.slotId) ?? 0;
        slotOccupants.set(p.slotId, count + 1);
        const slotPos = this.arena.getSlotPosition(p.slotId);
        const outward = slotPos.clone().normalize().multiplyScalar(0.95);
        const lateral = new THREE.Vector3(-outward.z, 0, outward.x).multiplyScalar(
          (count - 0.5) * 0.45
        );
        avatars.push({
          id: p.id,
          position: slotPos.add(outward).add(lateral),
          color: p.isHuman
            ? this.economy.equippedSkinColor
            : p.role === 'healer'
            ? 0x10b981
            : 0x60a5fa,
          markerColor: p.isHuman ? this.economy.equippedMarker.bodyColor : 0x64748b
        });
      }
    }

    this.arena.syncAvatars(avatars);
    if (me.role === 'shooter') {
      this.arena.setSelectionHighlights(null, this.rr.shooterTargetSlot);
    } else {
      const previewSlot =
        me.pendingMove === 'left'
          ? this.rr.getNextActiveSlot(me.slotId, -1)
          : me.pendingMove === 'right'
          ? this.rr.getNextActiveSlot(me.slotId, 1)
          : me.slotId;
      this.arena.setSelectionHighlights(previewSlot, null);
    }
  }

  public setClassicSelectMode(mode: 'hide' | 'shoot'): void {
    this.classicSelectMode = mode;
    this.sfx.playClick();
    this.emit();
  }

  public setRouletteMove(move: HiderMove): void {
    if (!this.rr) return;
    const me = this.rr.players[0];
    if (me.role === 'shooter' || me.eliminated) return;
    me.pendingMove = move;
    this.sfx.playClick();
    this.syncRouletteAvatars();
    this.emit();
  }

  public triggerHealerShield(): void {
    if (!this.rr) return;
    const me = this.rr.players[0];
    if (me.role !== 'healer' || me.shieldsLeft <= 0 || this.rrShieldUsedThisTurn)
      return;
    const ally = this.rr.players.find(
      (p) => p.id === this.rrSelectedAllyId && !p.eliminated
    );
    if (!ally) return;

    me.shieldTargetSlot = ally.slotId;
    this.rrShieldUsedThisTurn = true;
    this.bannerText = `Shield queued on ${ally.name}'s cover!`;
    this.sfx.playClick();
    this.emit();
  }

  public triggerHealerHeal(): void {
    if (!this.rr) return;
    const me = this.rr.players[0];
    if (me.role !== 'healer' || me.healsLeft <= 0 || this.rrHealUsedThisTurn)
      return;
    const ally = this.rr.players.find(
      (p) => p.id === this.rrSelectedAllyId && p.id !== 'you' && !p.eliminated
    );
    if (!ally) return;

    me.healTargetPlayerId = ally.id;
    this.rrHealUsedThisTurn = true;
    this.bannerText = `Heal queued for ${ally.name}!`;
    this.sfx.playClick();
    this.emit();
  }

  public cycleSelectedAlly(): void {
    if (!this.rr) return;
    const allies = this.rr.players.filter(
      (p) => p.id !== 'you' && !p.eliminated && p.role !== 'shooter'
    );
    if (allies.length === 0) return;
    const idx = allies.findIndex((a) => a.id === this.rrSelectedAllyId);
    this.rrSelectedAllyId = allies[(idx + 1) % allies.length].id;
    this.sfx.playClick();
    this.emit();
  }

  private handleSlotTap(slotId: number): void {
    if (this.resolving) {
      if (this.localMoveSubmittedForRound && this.onlineCustomMatch) {
        this.bannerText = 'Move already locked in for this round';
        this.emit();
      }
      return;
    }

    if (this.mode === 'classic' && this.classic) {
      const slot = this.classic.slots[slotId];
      const me = this.classic.combatants.find((c) => c.id === 'you');
      if (!slot || !slot.active || !me) return;

      if (slot.ownerTeam === me.team) {
        me.hideSlotId = slotId;
        this.classicSelectMode = 'hide';
        this.bannerText = `Hiding behind Slot #${slotId + 1}`;
      } else {
        me.targetSlotId = slotId;
        this.classicSelectMode = 'shoot';
        this.bannerText = `Aiming at Enemy Slot #${slotId + 1}`;
      }
      this.sfx.playClick();
      this.syncClassicAvatars();
      this.emit();
    } else if (this.mode === 'roulette' && this.rr) {
      const me = this.rr.players[0];
      const slot = this.rr.slots[slotId];
      if (!slot || !slot.active) return;

      if (me.role === 'shooter') {
        this.rr.shooterTargetSlot = slotId;
        this.bannerText = `Shooter Locked Target: Slot #${slotId + 1}`;
        this.sfx.playClick();
        this.syncRouletteAvatars();
        this.emit();
      } else {
        const leftSlot = this.rr.getNextActiveSlot(me.slotId, -1);
        const rightSlot = this.rr.getNextActiveSlot(me.slotId, 1);
        if (slotId === leftSlot) this.setRouletteMove('left');
        else if (slotId === rightSlot) this.setRouletteMove('right');
        else if (slotId === me.slotId) this.setRouletteMove('stay');
      }
    }
  }

  public togglePause(): boolean {
    if (this.mode === 'menu' || this.onlineCustomMatch) return false;
    this.paused = !this.paused;
    if (this.paused) {
      this.stopTimer();
    } else {
      this.startTimer();
    }
    this.emit();
    return this.paused;
  }

  public setPaused(paused: boolean): void {
    if (this.mode === 'menu' || this.onlineCustomMatch) return;
    if (this.paused === paused) return;
    this.paused = paused;
    if (this.paused) {
      this.stopTimer();
    } else {
      this.startTimer();
    }
    this.emit();
  }

  public lockInTurn(): void {
    if (this.paused || this.resolving || this.mode === 'menu') return;
    this.sfx.playClick();
    if (this.mode === 'classic') {
      this.resolveClassicTurn();
    } else if (this.mode === 'roulette') {
      this.resolveRouletteTurn();
    }
  }

  private resolveClassicTurn(): void {
    if (!this.classic) return;
    const me = this.classic.combatants.find((c) => c.id === 'you');

    if (this.onlineCustomMatch && me) {
      this.localMoveSubmittedForRound = true;
      this.resolving = true;
      this.roomClient.send({
        type: 'turn_action',
        code: this.customRoom.code,
        playerName: this.getOnlinePlayerName(),
        preset: this.classicSubmode,
        payload: {
          action: 'classic_move',
          round: this.roundNumber,
          hideSlotId: me.hideSlotId,
          targetSlotId: me.targetSlotId
        }
      });
      this.tryFinalizeOnlineClassicTurn();
      return;
    }

    this.finalizeClassicTurnResolution([]);
  }

  private tryFinalizeOnlineClassicTurn(): void {
    if (!this.classic) return;
    const expectedPeers = Math.max(1, (this.customRoom.memberCount || 2) - 1);
    const readyMoves = Array.from(this.pendingRemoteClassicMoves.values()).filter(
      (m) => m.round <= this.roundNumber
    );

    if (readyMoves.length < expectedPeers && this.phaseSecondsLeft > 0) {
      this.bannerText = 'Move locked in (' + readyMoves.length + '/' + expectedPeers + ' peers ready)...';
      this.emit();
      return;
    }

    this.pendingRemoteClassicMoves.clear();
    this.localMoveSubmittedForRound = false;
    this.finalizeClassicTurnResolution(readyMoves);
  }

  private finalizeClassicTurnResolution(
    remoteMoves: Array<{ round: number; hideSlotId: number; targetSlotId: number }>
  ): void {
    if (!this.classic) return;
    this.resolving = true;
    if (!this.onlineCustomMatch) {
      AIController.planClassicTurn(this.classic);
    }

    if (remoteMoves.length > 0) {
      const enemies = this.classic.combatants.filter((c) => !c.isHuman && c.hearts > 0);
      remoteMoves.forEach((mv, idx) => {
        const targetEnemy = enemies[idx];
        if (targetEnemy) {
          targetEnemy.hideSlotId = mv.hideSlotId;
          targetEnemy.targetSlotId = mv.targetSlotId;
        }
      });
    }

    this.syncClassicAvatars();

    const marker = this.economy.equippedMarker;
    const killEffect = this.economy.equippedKillEffect;
    const isFinalShot = this.suddenDeathTriggered || this.matchSecondsLeft <= 10;
    const me = this.classic.combatants.find((c) => c.id === 'you')!;
    let coinsEarnedThisTurn = 0;

    for (const shooter of this.classic.combatants) {
      if (shooter.hearts <= 0) continue;
      const fromPos = this.arena.getSlotPosition(shooter.hideSlotId);
      const toPos = this.arena.getSlotPosition(shooter.targetSlotId);
      const color = shooter.isHuman ? marker.trailColor : 0xef4444;
      this.sfx.playShoot(1);

      this.arena.firePaintball(fromPos, toPos, color, () => {
        this.sfx.playSplatter();
      });
    }

    this.arena.focusCameraOn(this.arena.getSlotPosition(me.targetSlotId));

    setTimeout(() => {
      if (!this.classic) return;
      let playerTookDamage = false;

      for (const shooter of this.classic.combatants) {
        if (shooter.hearts <= 0) continue;
        const targetSlot = this.classic.slots[shooter.targetSlotId];
        if (!targetSlot || !targetSlot.active) continue;

        targetSlot.hits += 1;
        if (targetSlot.hits >= 2) {
          targetSlot.active = false;
          this.sfx.playCollapse();
        }
        this.arena.updateSlotVisual(
          targetSlot.id,
          targetSlot.active,
          targetSlot.hits
        );

        const victims = this.classic.combatants.filter(
          (v) => v.hearts > 0 && v.hideSlotId === targetSlot.id
        );

        for (const v of victims) {
          v.hearts = isFinalShot ? 0 : Math.max(0, v.hearts - 1);
          if (v.id === 'you') {
            playerTookDamage = true;
            me.streakKills = 0;
          }
          if (shooter.id === 'you' && v.team !== me.team) {
            coinsEarnedThisTurn += 25;
            if (v.hearts <= 0) {
              this.arena.triggerKillEffect(
                this.arena.getSlotPosition(targetSlot.id),
                killEffect
              );
              coinsEarnedThisTurn += 40;
              me.streakKills += 1;
              if (me.streakKills >= 2 && !playerTookDamage) {
                me.hearts = me.maxHearts;
                me.streakKills = 0;
                this.bannerText = '2-KILL STREAK! Full Hearts Restored!';
              }
            }
          }
        }
      }

      if (me.hearts > 0) {
        coinsEarnedThisTurn += 15;
        this.economy.addCoins(coinsEarnedThisTurn);
        this.sfx.playCoin();
      }

      for (const c of this.classic.combatants) {
        if (c.hearts <= 0) continue;
        const currentCover = this.classic.slots[c.hideSlotId];
        if (!currentCover || !currentCover.active) {
          const fallback = this.classic.slots.find(
            (s) => s.ownerTeam === c.team && s.active
          );
          if (fallback) c.hideSlotId = fallback.id;
        }
      }

      this.syncClassicAvatars();
      this.arena.resetCamera();
      this.resolving = false;

      const enemiesAlive = this.classic.combatants.filter(
        (c) => c.team !== me.team && c.hearts > 0
      );
      const myActiveSlots = this.classic.slots.filter((s) => s.ownerTeam === me.team && s.active);
      if (me.hearts <= 0 || myActiveSlots.length === 0) {
        if (this.classicSubmode === 'survival') {
          this.economy.recordSurvivalScore(this.classic.survivalWave - 1);
        }
        this.stopTimer();
        if (this.onlineCustomMatch) {
          this.roomClient.send({
            type: 'turn_action',
            code: this.customRoom.code,
            playerName: this.getOnlinePlayerName(),
            preset: this.customRoom.preset,
            payload: {
              action: 'match_outcome',
              victory: false,
              detail: myActiveSlots.length === 0 ? 'All of your cover slots were destroyed!' : 'Your team ran out of hearts.',
              coinsEarned: coinsEarnedThisTurn
            }
          });
        }
        this.arena.triggerKillEffect(
          this.arena.getSlotPosition(this.selectedTargetSlot ?? 0),
          this.economy.equippedKillEffect
        );
        this.sfx.playSplatter();
        this.onMatchEnd?.({
          victory: false,
          title: 'SPLATTERED!',
          detail:
            this.classicSubmode === 'survival'
              ? `You survived ${this.classic.survivalWave - 1} waves in Survival Campaign.`
              : myActiveSlots.length === 0 ? 'All of your cover slots were destroyed!' : 'Your team ran out of hearts.',
          coinsEarned: coinsEarnedThisTurn,
          canSecondChance:
            this.classicSubmode === 'survival' && !this.classic.secondChanceUsed
        });
        return;
      }

      if (enemiesAlive.length === 0) {
        this.arena.triggerKillEffect(
          this.arena.getSlotPosition(this.selectedTargetSlot ?? 0),
          this.economy.equippedKillEffect
        );
        this.sfx.playSplatter();
        if (this.classicSubmode === 'survival') {
          this.classic.spawnNextSurvivalWave();
          this.renderClassicArena();
          const waveEnemyHearts = this.classic.combatants.filter((c) => c.id !== 'you').reduce((s, c) => s + Math.max(0, c.hearts), 0);
          this.bannerText = `WAVE ${this.classic.survivalWave} STARTED! (Enemy Hearts: ${waveEnemyHearts})`;
          this.phaseSecondsLeft = this.phaseDuration;
          this.emit();
          return;
        } else {
          this.stopTimer();
          this.economy.addCoins(100);
          if (this.onlineCustomMatch) {
            this.roomClient.send({
              type: 'turn_action',
              code: this.customRoom.code,
              playerName: this.getOnlinePlayerName(),
              preset: this.customRoom.preset,
              payload: {
                action: 'match_outcome',
                victory: true,
                detail: 'All opposing slots eliminated! +100 Match Bonus.',
                coinsEarned: coinsEarnedThisTurn + 100
              }
            });
          }
          this.arena.triggerKillEffect(
          this.arena.getSlotPosition(this.selectedTargetSlot ?? 0),
          this.economy.equippedKillEffect
        );
        this.sfx.playSplatter();
        this.onMatchEnd?.({
            victory: true,
            title: 'VICTORY!',
            detail: 'All opposing slots eliminated! +100 Match Bonus.',
            coinsEarned: coinsEarnedThisTurn + 100,
            canSecondChance: false
          });
          return;
        }
      }

      this.roundNumber += 1;
      this.phaseSecondsLeft = this.phaseDuration;
      this.emit();
    }, 680);
  }

  private resolveRouletteTurn(): void {
    if (!this.rr) return;
    const me = this.rr.players[0];

    if (this.onlineCustomMatch && me) {
      this.localMoveSubmittedForRound = true;
      this.resolving = true;
      this.roomClient.send({
        type: 'turn_action',
        code: this.customRoom.code,
        playerName: this.getOnlinePlayerName(),
        preset: 'roulette_dlc',
        payload: {
          action: 'roulette_move',
          round: this.roundNumber,
          move: me.pendingMove,
          shooterTargetSlot: this.rr.shooterTargetSlot
        }
      });
      this.tryFinalizeOnlineRouletteTurn();
      return;
    }

    this.finalizeRouletteTurnResolution([]);
  }

  private tryFinalizeOnlineRouletteTurn(): void {
    if (!this.rr) return;
    const expectedPeers = Math.max(1, (this.customRoom.memberCount || 2) - 1);
    const readyMoves = Array.from(this.pendingRemoteRouletteMoves.values()).filter(
      (m) => m.round <= this.roundNumber
    );

    if (readyMoves.length < expectedPeers && this.phaseSecondsLeft > 0) {
      this.bannerText = 'Move locked in (' + readyMoves.length + '/' + expectedPeers + ' peers ready)...';
      this.emit();
      return;
    }

    this.pendingRemoteRouletteMoves.clear();
    this.localMoveSubmittedForRound = false;
    this.finalizeRouletteTurnResolution(readyMoves);
  }

  private finalizeRouletteTurnResolution(
    remoteMoves: Array<{ round: number; move: HiderMove; shooterTargetSlot: number }>
  ): void {
    if (!this.rr) return;
    this.resolving = true;
    AIController.planRussianRouletteHiders(this.rr);

    if (remoteMoves.length > 0) {
      const otherPlayers = this.rr.players.filter((p) => p.id !== 'you' && !p.eliminated);
      remoteMoves.forEach((mv, idx) => {
        const peerPlayer = otherPlayers[idx];
        if (peerPlayer) {
          peerPlayer.pendingMove = mv.move;
        }
      });
    }

    for (const s of this.rr.slots) s.shieldedThisTurn = false;

    const aliveHiders = this.rr.players.filter(
      (p) => !p.eliminated && p.role !== 'shooter'
    );
    const movesRecorded: HiderMove[] = [];

    for (const hider of aliveHiders) {
      movesRecorded.push(hider.pendingMove);
      if (hider.pendingMove === 'left') {
        hider.slotId = this.rr.getNextActiveSlot(hider.slotId, -1);
      } else if (hider.pendingMove === 'right') {
        hider.slotId = this.rr.getNextActiveSlot(hider.slotId, 1);
      }
      hider.pendingMove = 'stay';
    }

    const hint = this.rr.computeTelemetryHint(movesRecorded);
    this.bannerText = hint;

    const healer = this.rr.players.find(
      (p) => p.role === 'healer' && !p.eliminated
    );
    if (healer) {
      if (healer.shieldTargetSlot !== null && healer.shieldsLeft > 0) {
        const targetSlot = this.rr.slots[healer.shieldTargetSlot];
        if (targetSlot && targetSlot.active) {
          targetSlot.shieldedThisTurn = true;
          healer.shieldsLeft -= 1;
          this.arena.updateSlotVisual(
            targetSlot.id,
            targetSlot.active,
            targetSlot.hits,
            true
          );
        }
        healer.shieldTargetSlot = null;
      }
      if (healer.healTargetPlayerId && healer.healsLeft > 0) {
        const recipient = this.rr.players.find(
          (p) => p.id === healer.healTargetPlayerId && p.id !== healer.id
        );
        if (
          recipient &&
          !recipient.eliminated &&
          recipient.hearts < recipient.maxHearts
        ) {
          recipient.hearts += 1;
          healer.healsLeft -= 1;
        }
        healer.healTargetPlayerId = null;
      }
      if (this.rr.checkHealerDemotion(healer) && healer.isHuman) {
        this.bannerText = 'All heals & shield spent — Demoted to Civilian!';
      }
    }

    AIController.planRussianRouletteShooter(this.rr);
    this.syncRouletteAvatars();

    const targetSlotId = this.rr.shooterTargetSlot;
    const targetPos = this.arena.getSlotPosition(targetSlotId);
    const marker = this.economy.equippedMarker;
    const killEffect = this.economy.equippedKillEffect;
    const isFinalShot = this.suddenDeathTriggered || this.matchSecondsLeft <= 10;

    this.sfx.playShoot(1);
    this.arena.firePaintball(
      new THREE.Vector3(0, 0, 0),
      targetPos,
      marker.trailColor,
      () => {
        this.sfx.playSplatter();
      }
    );
    this.arena.focusCameraOn(targetPos);

    setTimeout(() => {
      if (!this.rr) return;
      const me = this.rr.players[0];
      const slot = this.rr.slots[targetSlotId];
      const victims = aliveHiders.filter(
        (h) => !h.eliminated && h.slotId === targetSlotId
      );
      let coinsWon = 0;

      if (isFinalShot && victims.length === 0) {
        this.stopTimer();
        const humanWon = me.role !== 'shooter';
        if (humanWon) {
          coinsWon = 150;
          this.economy.addCoins(coinsWon);
        }
        this.onMatchEnd?.({
          victory: humanWon,
          title: humanWon ? 'SHOOTER MISSED FINAL SHOT!' : 'GAMBLE FAILED!',
          detail:
            'Sudden Death Final Shot hit an empty tire stack — Shooter loses instantly!',
          coinsEarned: coinsWon,
          canSecondChance: false
        });
        return;
      }

      if (slot && slot.active) {
        if (slot.shieldedThisTurn) {
          this.bannerText = `Healer Shield blocked the shot on Slot #${targetSlotId + 1}!`;
        } else {
          slot.hits += 1;
          if (slot.hits >= 2) {
            slot.active = false;
            this.sfx.playCollapse();
          }
          this.arena.updateSlotVisual(slot.id, slot.active, slot.hits, false);

          for (const v of victims) {
            v.hearts = isFinalShot ? 0 : Math.max(0, v.hearts - 1);
            if (v.hearts <= 0) {
              v.eliminated = true;
              if (me.role === 'shooter') {
                this.arena.triggerKillEffect(targetPos, killEffect);
                coinsWon += 50;
              }
            } else if (me.role === 'shooter') {
              coinsWon += 25;
            }
          }
        }
      }

      for (const h of aliveHiders) {
        if (!h.eliminated && !this.rr.slots[h.slotId].active) {
          h.slotId = this.rr.getNextActiveSlot(h.slotId, 1);
        }
      }

      if (!me.eliminated) {
        coinsWon += 20;
        this.economy.addCoins(coinsWon);
        this.sfx.playCoin();
      }

      this.rrShieldUsedThisTurn = false;
      this.rrHealUsedThisTurn = false;
      this.syncRouletteAvatars();
      this.arena.resetCamera();
      this.resolving = false;

      const remainingHiders = this.rr.players.filter(
        (p) => p.role !== 'shooter' && !p.eliminated
      );
      if (remainingHiders.length === 0) {
        this.stopTimer();
        const humanWon = me.role === 'shooter';
        if (humanWon) this.economy.addCoins(120);
        this.onMatchEnd?.({
          victory: humanWon,
          title: humanWon ? 'ARENA CLEARED!' : 'SHOOTER WINS!',
          detail: 'All perimeter hiders were eliminated.',
          coinsEarned: humanWon ? coinsWon + 120 : coinsWon,
          canSecondChance: false
        });
        return;
      }

      if (me.eliminated) {
        this.stopTimer();
        this.onMatchEnd?.({
          victory: false,
          title: 'ELIMINATED!',
          detail: 'The Shooter tracked down your cover.',
          coinsEarned: coinsWon,
          canSecondChance: false
        });
        return;
      }

      this.roundNumber += 1;
      this.phaseSecondsLeft = this.phaseDuration;
      this.emit();
    }, 700);
  }

  public useSurvivalSecondChance(): void {
    if (
      !this.classic ||
      this.classicSubmode !== 'survival' ||
      this.classic.secondChanceUsed
    )
      return;
    this.classic.secondChanceUsed = true;
    const me = this.classic.combatants.find((c) => c.id === 'you');
    if (me) {
      me.hearts = me.maxHearts;
    }
    this.bannerText = 'SECOND CHANCE REVIVE! Back in the fight!';
    this.syncClassicAvatars();
    this.startTimer();
    this.emit();
  }

  private applyFallbackClassicPlacement(): void {
    if (!this.classic) return;
    const me = this.classic.combatants.find((c) => c.id === 'you');
    if (!me) return;

    const mySlots = this.classic.slots.filter((s) => s.ownerTeam === me.team && s.active);
    const currentHide = this.classic.slots[me.hideSlotId];
    if (!currentHide || !currentHide.active) {
      const preferredHide = this.classic.slots[0];
      if (preferredHide && preferredHide.active && preferredHide.ownerTeam === me.team) {
        me.hideSlotId = preferredHide.id;
      } else if (mySlots.length > 0) {
        me.hideSlotId = mySlots[0].id;
      }
    }

    const enemySlots = this.classic.slots.filter((s) => s.ownerTeam !== me.team && s.active);
    const currentAim = this.classic.slots[me.targetSlotId];
    if (!currentAim || !currentAim.active) {
      const slot4 = this.classic.slots[3];
      const slot5 = this.classic.slots[4];
      if (slot4 && slot4.active && slot4.ownerTeam !== me.team) {
        me.targetSlotId = slot4.id;
      } else if (slot5 && slot5.active && slot5.ownerTeam !== me.team) {
        me.targetSlotId = slot5.id;
      } else if (enemySlots.length > 0) {
        me.targetSlotId = enemySlots[0].id;
      }
    }
  }

  private startTimer(): void {
    this.stopTimer();
    this.tickHandle = window.setInterval(() => {
      if (this.resolving || this.mode === 'menu') return;

      this.matchSecondsLeft = Math.max(0, this.matchSecondsLeft - 1);
      this.phaseSecondsLeft = Math.max(0, this.phaseSecondsLeft - 1);

      if (this.matchSecondsLeft <= 15 && !this.suddenDeathTriggered) {
        this.suddenDeathTriggered = true;
        this.sfx.playSuddenDeathKlaxon();
        this.bannerText = 'âš ï¸ SUDDEN DEATH! FINAL SHOT IS INSTANT DEATH!';
      }

      if (this.matchSecondsLeft === 0) {
        this.handleMatchClockExpired();
        return;
      }

      if (this.phaseSecondsLeft <= 1 && !this.localMoveSubmittedForRound && this.mode === 'classic') {
        this.applyFallbackClassicPlacement();
      }

      if (this.phaseSecondsLeft === 0) {
        if (this.mode === 'classic' && !this.localMoveSubmittedForRound) {
          this.applyFallbackClassicPlacement();
        }
        this.lockInTurn();
        return;
      }

      this.emit();
    }, 1000);
  }

  private handleMatchClockExpired(): void {
    this.stopTimer();
    if (this.mode === 'roulette' && this.rr) {
      const me = this.rr.players[0];
      const hidersWon = me.role !== 'shooter' && !me.eliminated;
      if (hidersWon) this.economy.addCoins(120);
      this.onMatchEnd?.({
        victory: hidersWon,
        title: hidersWon
          ? 'TIME EXPIRED — HIDERS WIN!'
          : 'TIME EXPIRED — SHOOTER LOSES!',
        detail: 'Hiders survived the full circular arena clock.',
        coinsEarned: hidersWon ? 120 : 0,
        canSecondChance: false
      });
    } else {
      this.arena.triggerKillEffect(
          this.arena.getSlotPosition(this.selectedTargetSlot ?? 0),
          this.economy.equippedKillEffect
        );
        this.sfx.playSplatter();
        this.onMatchEnd?.({
        victory: true,
        title: 'TIME UP — DRAW / SURVIVED!',
        detail: 'Match clock reached 00:00.',
        coinsEarned: 50,
        canSecondChance: false
      });
    }
  }

  private stopTimer(): void {
    if (this.tickHandle !== null) {
      clearInterval(this.tickHandle);
      this.tickHandle = null;
    }
  }

  public getSnapshot(): EngineSnapshot {
    const meClassic = this.classic?.combatants.find((c) => c.id === 'you');
    const enemyCombatants = this.classic
      ? this.classic.combatants.filter((c) => c.team !== (meClassic?.team ?? 'blue'))
      : [];
    const totalEnemyHearts = enemyCombatants.reduce((sum, c) => sum + Math.max(0, c.hearts), 0);
    const totalEnemyMaxHearts = enemyCombatants.reduce((sum, c) => sum + Math.max(1, c.maxHearts), 0);
    const meRR = this.rr?.players[0];

    return {
      screen: this.mode,
      loggedInUser: this.economy.currentUser,
      displayName: this.economy.displayName,
      roomCode: this.customRoom.code,
      isPaused: this.paused,
      isOnlineMatch: this.onlineCustomMatch,
      customRoom: { ...this.customRoom },
      matchMinutesSetting: this.matchMinutesSetting,
      matchSecondsLeft: this.matchSecondsLeft,
      phaseSecondsLeft: this.phaseSecondsLeft,
      phaseDuration: this.phaseDuration,
      suddenDeath: this.suddenDeathTriggered,
      roundNumber: this.roundNumber,
      bannerText: this.bannerText,
      hearts: meClassic ? meClassic.hearts : meRR ? meRR.hearts : 3,
      maxHearts: meClassic ? meClassic.maxHearts : meRR ? meRR.maxHearts : 3,
      enemyHearts: this.classic ? totalEnemyHearts : 0,
      enemyMaxHearts: this.classic ? totalEnemyMaxHearts : 0,
      coins: this.economy.coins,
      unlockedRouletteDlc: this.economy.unlockedRouletteDlc,
      classicSubmode: this.classicSubmode,
      survivalWave: this.classic?.survivalWave ?? 1,
      canSecondChance: Boolean(
        this.classic &&
          this.classicSubmode === 'survival' &&
          !this.classic.secondChanceUsed
      ),
      classicSelectMode: this.classicSelectMode,
      selectedHideSlot: meClassic?.hideSlotId ?? 0,
      selectedTargetSlot: meClassic?.targetSlotId ?? 0,
      rrRole: meRR?.role ?? 'civilian',
      rrSlotId: meRR?.slotId ?? 0,
      rrPendingMove: meRR?.pendingMove ?? 'stay',
      rrTelemetryHint: this.rr?.currentHint ?? 'Telemetry: Majority Stayed Still',
      rrHealsLeft: meRR?.healsLeft ?? 0,
      rrShieldsLeft: meRR?.shieldsLeft ?? 0,
      rrShooterTarget: this.rr?.shooterTargetSlot ?? 0,
      rrAliveHiders:
        this.rr?.players
          .filter((p) => !p.eliminated && p.role !== 'shooter')
          .map((p) => ({
            id: p.id,
            name: p.name,
            hearts: p.hearts,
            maxHearts: p.maxHearts,
            slotId: p.slotId
          })) ?? [],
      rrSelectedAllyId: this.rrSelectedAllyId
    };
  }

  private emit(): void {
    this.onStateChange?.(this.getSnapshot());
  }
}

