export interface MarkerSkin {
  id: string;
  name: string;
  cost: number;
  isSpecial?: boolean;
  bodyColor: number;
  trailColor: number;
  description: string;
}

export type KillEffectType =
  | 'splatter'
  | 'vortex'
  | 'supernova'
  | 'gold_splash'
  | 'prism_shatter';

export interface KillEffectItem {
  id: string;
  name: string;
  effectType: KillEffectType;
  cost: number;
  isSpecial?: boolean;
  primaryColor: number;
  secondaryColor: number;
  description: string;
}

export type TrailStyleType = 'bolt' | 'streak' | 'helix' | 'plasma';

export interface TrailStyleItem {
  id: string;
  name: string;
  trailType: TrailStyleType;
  cost: number;
  isSpecial?: boolean;
  color: number;
  description: string;
}

export const TRAIL_STYLES: TrailStyleItem[] = [
  {
    id: 'trail_standard',
    name: 'Cobalt Paint Bolt',
    trailType: 'bolt',
    cost: 0,
    color: 0x38bdf8,
    description: 'Crisp high-velocity paintball shot & clean trail.'
  },
  {
    id: 'trail_venom_streak',
    name: 'Venom Ribbon Trail',
    trailType: 'streak',
    cost: 150,
    color: 0x4ade80,
    description: 'Elongated neon green paint ribbon behind every shot.'
  },
  {
    id: 'trail_helix_pulse',
    name: 'Twin Helix Pulse',
    trailType: 'helix',
    cost: 350,
    color: 0xe879f9,
    description: 'Spinning dual-tone paintball spiral trail.'
  },
  {
    id: 'trail_24k_plasma',
    name: '24K Solar Tracer [SPECIAL]',
    trailType: 'plasma',
    cost: 800,
    isSpecial: true,
    color: 0xfacc15,
    description: 'Specials Tier: Blazing golden tracer & heavy impact flash.'
  },
  {
    id: 'trail_prism_beam',
    name: 'Prism Hyper-Shot [SPECIAL]',
    trailType: 'plasma',
    cost: 1250,
    isSpecial: true,
    color: 0x22d3ee,
    description: 'Specials Tier: High-energy cyan-violet tourney shot trail.'
  }
];

export interface CosmeticItem {
  id: string;
  name: string;
  type: 'skin' | 'decal';
  cost: number;
  colorHex: number;
}

export interface LeaderboardEntry {
  name: string;
  rounds: number;
  date: string;
}

export const ROULETTE_DLC_COST = 500;

export const MARKER_SKINS: MarkerSkin[] = [
  {
    id: 'marker_standard',
    name: 'Factory Cobalt Marker',
    cost: 0,
    bodyColor: 0x38bdf8,
    trailColor: 0x38bdf8,
    description: 'Standard regulation paintball marker.'
  },
  {
    id: 'marker_venom',
    name: 'Toxic Lime Marker',
    cost: 120,
    bodyColor: 0x4ade80,
    trailColor: 0x4ade80,
    description: 'Anodized neon green barrel & hopper.'
  },
  {
    id: 'marker_crimson',
    name: 'Crimson Carbon Marker',
    cost: 240,
    bodyColor: 0xf43f5e,
    trailColor: 0xf43f5e,
    description: 'Matte red carbon-fiber marker body.'
  },
  {
    id: 'marker_ultraviolet',
    name: 'Ultraviolet Pulse Marker',
    cost: 420,
    bodyColor: 0xc084fc,
    trailColor: 0xe879f9,
    description: 'Electric violet paint stream.'
  },
  {
    id: 'marker_24k',
    name: '24K Pro Gold Marker [SPECIAL]',
    cost: 900,
    isSpecial: true,
    bodyColor: 0xfacc15,
    trailColor: 0xfde047,
    description: 'Specials Tier: Championship gold-plated marker.'
  },
  {
    id: 'marker_prism',
    name: 'Prism Chrome Marker [SPECIAL]',
    cost: 1400,
    isSpecial: true,
    bodyColor: 0xff00ff,
    trailColor: 0x22d3ee,
    description: 'Specials Tier: Iridescent tourney edition marker.'
  }
];

export const KILL_EFFECTS: KillEffectItem[] = [
  {
    id: 'fx_splatter',
    name: 'Classic Splatter',
    effectType: 'splatter',
    cost: 0,
    primaryColor: 0x38bdf8,
    secondaryColor: 0xffffff,
    description: 'Standard paintball impact burst.'
  },
  {
    id: 'fx_vortex',
    name: 'Paint Vortex',
    effectType: 'vortex',
    cost: 200,
    primaryColor: 0x22d3ee,
    secondaryColor: 0xa855f7,
    description: 'Swirling dual-tone spiral burst on elimination.'
  },
  {
    id: 'fx_supernova',
    name: 'Neon Supernova',
    effectType: 'supernova',
    cost: 450,
    primaryColor: 0x4ade80,
    secondaryColor: 0xfacc15,
    description: 'Expanding electric shockwave ring & droplets.'
  },
  {
    id: 'fx_gold_splash',
    name: '24K Gold Splash [SPECIAL]',
    effectType: 'gold_splash',
    cost: 850,
    isSpecial: true,
    primaryColor: 0xfacc15,
    secondaryColor: 0xfb923c,
    description: 'Specials Tier: Molten gold crown burst on 1v1 & match kills.'
  },
  {
    id: 'fx_prism_shatter',
    name: 'Prism Shatter [SPECIAL]',
    effectType: 'prism_shatter',
    cost: 1300,
    isSpecial: true,
    primaryColor: 0xff00ff,
    secondaryColor: 0x38bdf8,
    description: 'Specials Tier: Multi-spectrum prismatic explosion + camera pulse.'
  }
];

export const COSMETICS: CosmeticItem[] = [
  { id: 'skin_cobalt', name: 'Cobalt Jersey', type: 'skin', cost: 150, colorHex: 0x2563eb },
  { id: 'skin_crimson', name: 'Crimson Jersey', type: 'skin', cost: 250, colorHex: 0xdc2626 },
  { id: 'skin_gold', name: '24K Pro Jersey', type: 'skin', cost: 600, colorHex: 0xeab308 },
  { id: 'decal_hazard', name: 'Hazard Stripe Tires', type: 'decal', cost: 180, colorHex: 0xf59e0b },
  { id: 'decal_neon', name: 'Cyber Mint Tires', type: 'decal', cost: 320, colorHex: 0x10b981 }
];

interface SaveData {
  coins: number;
  unlockedRouletteDlc: boolean;
  unlockedMarkers: string[];
  equippedMarker: string;
  unlockedKillEffects: string[];
  equippedKillEffect: string;
  unlockedTrails: string[];
  equippedTrail: string;
  unlockedCosmetics: string[];
  equippedSkin: string | null;
  equippedDecal: string | null;
  leaderboard: LeaderboardEntry[];
}

interface AccountRecord {
  username: string;
  passcode: string;
  createdAt: string;
}

const ACCOUNTS_KEY = 'paent_v1_1_accounts';
const ACTIVE_USER_KEY = 'paent_v1_1_active_user';
const SAVE_PREFIX = 'paent_v1_1_save_';

export class Economy {
  private activeUsername: string | null = null;
  private data: SaveData;

  constructor() {
    const savedUser = this.readActiveUser();
    this.activeUsername = savedUser;
    this.data = this.loadForUser(savedUser ?? 'guest');
  }

  private readActiveUser(): string | null {
    try {
      return localStorage.getItem(ACTIVE_USER_KEY);
    } catch {
      return null;
    }
  }

  private getAccounts(): AccountRecord[] {
    try {
      const raw = localStorage.getItem(ACCOUNTS_KEY);
      if (raw) return JSON.parse(raw) as AccountRecord[];
    } catch {
      // ignore
    }
    return [];
  }

  private saveAccounts(list: AccountRecord[]): void {
    try {
      localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list));
    } catch {
      // ignore
    }
  }

  public get currentUser(): string | null {
    return this.activeUsername;
  }

  public get displayName(): string {
    return this.activeUsername ?? 'Guest';
  }

  public loginOrRegister(
    usernameRaw: string,
    passRaw: string,
    isRegister: boolean
  ): { ok: boolean; message: string } {
    const username = usernameRaw.trim();
    const pass = passRaw.trim();

    if (username.length < 2) {
      return { ok: false, message: 'Username must be at least 2 characters.' };
    }
    if (pass.length < 3) {
      return { ok: false, message: 'Passcode must be at least 3 characters.' };
    }

    const accounts = this.getAccounts();
    const existing = accounts.find(
      (a) => a.username.toLowerCase() === username.toLowerCase()
    );

    if (isRegister) {
      if (existing) {
        return {
          ok: false,
          message: `"${existing.username}" already exists. Switch to Sign In.`
        };
      }
      accounts.push({
        username,
        passcode: pass,
        createdAt: new Date().toISOString().slice(0, 10)
      });
      this.saveAccounts(accounts);
      this.activeUsername = username;
      try {
        localStorage.setItem(ACTIVE_USER_KEY, username);
      } catch {
        // ignore
      }
      this.data = this.loadForUser(username);
      this.save();
      return { ok: true, message: `Account created! Signed in as ${username}.` };
    }

    if (!existing) {
      return { ok: false, message: 'No account found with that username.' };
    }
    if (existing.passcode !== pass) {
      return { ok: false, message: 'Incorrect passcode.' };
    }

    this.activeUsername = existing.username;
    try {
      localStorage.setItem(ACTIVE_USER_KEY, existing.username);
    } catch {
      // ignore
    }
    this.data = this.loadForUser(existing.username);
    return { ok: true, message: `Signed in as ${existing.username}.` };
  }

  public logout(): void {
    this.activeUsername = null;
    try {
      localStorage.removeItem(ACTIVE_USER_KEY);
    } catch {
      // ignore
    }
    this.data = this.loadForUser('guest');
  }

  private defaultSave(playerLabel: string): SaveData {
    return {
      coins: 650,
      unlockedRouletteDlc: false,
      unlockedMarkers: ['marker_standard'],
      equippedMarker: 'marker_standard',
      unlockedKillEffects: ['fx_splatter'],
      equippedKillEffect: 'fx_splatter',
      unlockedTrails: ['trail_standard'],
      equippedTrail: 'trail_standard',
      unlockedCosmetics: [],
      equippedSkin: null,
      equippedDecal: null,
      leaderboard: [
        { name: 'AI_Viper', rounds: 7, date: '2026-11-28' },
        { name: 'AI_Rook', rounds: 5, date: '2026-11-29' },
        { name: playerLabel, rounds: 2, date: '2026-11-30' }
      ]
    };
  }

  private loadForUser(keySuffix: string): SaveData {
    try {
      const raw = localStorage.getItem(`${SAVE_PREFIX}${keySuffix.toLowerCase()}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SaveData>;
        const base = this.defaultSave(keySuffix);
        return {
          ...base,
          ...parsed,
          unlockedRouletteDlc: Boolean(parsed.unlockedRouletteDlc),
          unlockedMarkers: parsed.unlockedMarkers ?? base.unlockedMarkers,
          unlockedKillEffects: parsed.unlockedKillEffects ?? base.unlockedKillEffects,
          unlockedCosmetics: parsed.unlockedCosmetics ?? base.unlockedCosmetics,
          leaderboard: parsed.leaderboard ?? base.leaderboard
        };
      }
    } catch {
      // Fallback to default save
    }
    return this.defaultSave(keySuffix);
  }

  private save(): void {
    try {
      const keySuffix = (this.activeUsername ?? 'guest').toLowerCase();
      localStorage.setItem(`${SAVE_PREFIX}${keySuffix}`, JSON.stringify(this.data));
    } catch {
      // Ignore storage quota errors
    }
  }

  public get coins(): number {
    return this.data.coins;
  }

  public get unlockedRouletteDlc(): boolean {
    return this.data.unlockedRouletteDlc;
  }

  public get unlockedMarkers(): string[] {
    return this.data.unlockedMarkers;
  }

  public get equippedMarker(): MarkerSkin {
    return (
      MARKER_SKINS.find((m) => m.id === this.data.equippedMarker) ?? MARKER_SKINS[0]
    );
  }

  public get unlockedKillEffects(): string[] {
    return this.data.unlockedKillEffects;
  }

  public get equippedKillEffect(): KillEffectItem {
    return (
      KILL_EFFECTS.find((k) => k.id === this.data.equippedKillEffect) ??
      KILL_EFFECTS[0]
    );
  }

  public get unlockedTrails(): string[] {
    return this.data.unlockedTrails ?? ['trail_standard'];
  }

  public get equippedTrail(): TrailStyleItem {
    const id = this.data.equippedTrail ?? 'trail_standard';
    return TRAIL_STYLES.find((t) => t.id === id) ?? TRAIL_STYLES[0];
  }

  public get unlockedCosmetics(): string[] {
    return this.data.unlockedCosmetics;
  }

  public get equippedSkinColor(): number {
    const skin = COSMETICS.find((c) => c.id === this.data.equippedSkin);
    return skin ? skin.colorHex : 0x38bdf8;
  }

  public get equippedDecalColor(): number | null {
    const decal = COSMETICS.find((c) => c.id === this.data.equippedDecal);
    return decal ? decal.colorHex : null;
  }

  public get leaderboard(): LeaderboardEntry[] {
    return [...this.data.leaderboard]
      .sort((a, b) => b.rounds - a.rounds)
      .slice(0, 8);
  }

  public addCoins(amount: number): void {
    this.data.coins += Math.max(0, Math.round(amount));
    this.save();
  }

  public buyRouletteDlc(): { ok: boolean; message: string } {
    if (this.data.unlockedRouletteDlc) {
      return {
        ok: true,
        message: 'Russian Roulette is already unlocked under Customs -> FFA.'
      };
    }
    if (this.data.coins < ROULETTE_DLC_COST) {
      return {
        ok: false,
        message: `Need ${ROULETTE_DLC_COST - this.data.coins} more coins to unlock Russian Roulette.`
      };
    }
    this.data.coins -= ROULETTE_DLC_COST;
    this.data.unlockedRouletteDlc = true;
    this.save();
    return {
      ok: true,
      message: 'Unlocked Russian Roulette! Find it under Play -> Customs -> FFA.'
    };
  }

  public buyOrEquipMarker(id: string): { ok: boolean; message: string } {
    const item = MARKER_SKINS.find((m) => m.id === id);
    if (!item) return { ok: false, message: 'Marker skin not found.' };

    if (this.data.unlockedMarkers.includes(id)) {
      this.data.equippedMarker = id;
      this.save();
      return { ok: true, message: `Equipped ${item.name}` };
    }

    if (this.data.coins < item.cost) {
      return {
        ok: false,
        message: `Need ${item.cost - this.data.coins} more coins.`
      };
    }

    this.data.coins -= item.cost;
    this.data.unlockedMarkers.push(id);
    this.data.equippedMarker = id;
    this.save();
    return { ok: true, message: `Unlocked & equipped ${item.name}!` };
  }

  public buyOrEquipKillEffect(id: string): { ok: boolean; message: string } {
    const item = KILL_EFFECTS.find((k) => k.id === id);
    if (!item) return { ok: false, message: 'Kill effect not found.' };

    if (this.data.unlockedKillEffects.includes(id)) {
      this.data.equippedKillEffect = id;
      this.save();
      return { ok: true, message: `Equipped ${item.name}` };
    }

    if (this.data.coins < item.cost) {
      return {
        ok: false,
        message: `Need ${item.cost - this.data.coins} more coins.`
      };
    }

    this.data.coins -= item.cost;
    this.data.unlockedKillEffects.push(id);
    this.data.equippedKillEffect = id;
    this.save();
    return { ok: true, message: `Unlocked & equipped ${item.name}!` };
  }

  public buyOrEquipCosmetic(id: string): { ok: boolean; message: string } {
    const item = COSMETICS.find((c) => c.id === id);
    if (!item) return { ok: false, message: 'Cosmetic not found.' };

    if (!this.data.unlockedCosmetics.includes(id)) {
      if (this.data.coins < item.cost) {
        return {
          ok: false,
          message: `Need ${item.cost - this.data.coins} more coins.`
        };
      }
      this.data.coins -= item.cost;
      this.data.unlockedCosmetics.push(id);
    }

    if (item.type === 'skin') {
      this.data.equippedSkin = id;
    } else {
      this.data.equippedDecal = id;
    }
    this.save();
    return { ok: true, message: `Applied ${item.name}` };
  }

  public buyOrEquipTrail(id: string): { ok: boolean; message: string } {
    const item = TRAIL_STYLES.find((t) => t.id === id);
    if (!item) return { ok: false, message: 'Shot trail not found.' };

    const unlocked = this.unlockedTrails;
    if (!this.data.unlockedTrails) this.data.unlockedTrails = [...unlocked];

    if (this.data.unlockedTrails.includes(id)) {
      this.data.equippedTrail = id;
      this.save();
      return { ok: true, message: `Equipped ${item.name}` };
    }

    if (this.data.coins < item.cost) {
      return {
        ok: false,
        message: `Need ${item.cost - this.data.coins} more coins.`
      };
    }

    this.data.coins -= item.cost;
    this.data.unlockedTrails.push(id);
    this.data.equippedTrail = id;
    this.save();
    return { ok: true, message: `Unlocked & equipped ${item.name}!` };
  }

  public recordSurvivalScore(rounds: number): void {
    if (rounds <= 0) return;
    this.data.leaderboard.push({
      name: this.displayName,
      rounds,
      date: new Date().toISOString().slice(0, 10)
    });
    this.data.leaderboard.sort((a, b) => b.rounds - a.rounds);
    this.data.leaderboard = this.data.leaderboard.slice(0, 10);
    this.save();
  }
}