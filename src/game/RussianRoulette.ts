export type RRRole = 'shooter' | 'healer' | 'civilian';
export type HiderMove = 'left' | 'stay' | 'right';
export type TelemetryHint =
  | 'Telemetry: Majority went Right'
  | 'Telemetry: Majority went Left'
  | 'Telemetry: Majority Stayed Still';

export interface RRPlayer {
  id: string;
  name: string;
  isHuman: boolean;
  role: RRRole;
  hearts: number;
  maxHearts: number;
  slotId: number;
  pendingMove: HiderMove;
  shieldsLeft: number;
  healsLeft: number;
  shieldTargetSlot: number | null;
  healTargetPlayerId: string | null;
  eliminated: boolean;
}

export interface RRSlot {
  id: number;
  hits: number;
  active: boolean;
  shieldedThisTurn: boolean;
}

export class RussianRouletteMode {
  public readonly totalSlots = 24;
  public slots: RRSlot[] = [];
  public players: RRPlayer[] = [];
  public shooterTargetSlot = 0;
  public currentHint: TelemetryHint = 'Telemetry: Majority Stayed Still';

  constructor(playerCount = 6, forceHumanRole?: RRRole) {
    this.initMatch(Math.min(8, Math.max(5, playerCount)), forceHumanRole);
  }

  public initMatch(playerCount: number, forceHumanRole?: RRRole): void {
    this.slots = Array.from({ length: this.totalSlots }, (_, i) => ({
      id: i,
      hits: 0,
      active: true,
      shieldedThisTurn: false
    }));

    const roles: RRRole[] = ['shooter', 'healer'];
    while (roles.length < playerCount) {
      roles.push('civilian');
    }

    for (let i = roles.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [roles[i], roles[j]] = [roles[j], roles[i]];
    }

    if (forceHumanRole) {
      const currentHumanRole = roles[0];
      if (currentHumanRole !== forceHumanRole) {
        const swapIdx = roles.indexOf(forceHumanRole);
        if (swapIdx !== -1) {
          [roles[0], roles[swapIdx]] = [roles[swapIdx], roles[0]];
        }
      }
    }

    this.players = roles.map((role, idx) => {
      const isHuman = idx === 0;
      const startSlot =
        role === 'shooter'
          ? -1
          : Math.floor((idx * this.totalSlots) / playerCount);
      return {
        id: isHuman ? 'you' : `p_${idx}`,
        name: isHuman ? 'You' : `Player ${idx + 1}`,
        isHuman,
        role,
        hearts: role === 'healer' ? 4 : 3,
        maxHearts: role === 'healer' ? 4 : 3,
        slotId: startSlot,
        pendingMove: 'stay',
        shieldsLeft: role === 'healer' ? 1 : 0,
        healsLeft: role === 'healer' ? 3 : 0,
        shieldTargetSlot: null,
        healTargetPlayerId: null,
        eliminated: false
      };
    });

    this.shooterTargetSlot = 0;
  }

  public getNextActiveSlot(currentSlot: number, direction: -1 | 1): number {
    for (let step = 1; step <= this.totalSlots; step++) {
      const candidate =
        (currentSlot + direction * step + this.totalSlots) % this.totalSlots;
      if (this.slots[candidate].active) {
        return candidate;
      }
    }
    return currentSlot;
  }

  public computeTelemetryHint(moves: HiderMove[]): TelemetryHint {
    let left = 0;
    let right = 0;
    let stay = 0;
    for (const m of moves) {
      if (m === 'left') left++;
      else if (m === 'right') right++;
      else stay++;
    }
    if (right > left && right > stay) {
      this.currentHint = 'Telemetry: Majority went Right';
    } else if (left > right && left > stay) {
      this.currentHint = 'Telemetry: Majority went Left';
    } else {
      this.currentHint = 'Telemetry: Majority Stayed Still';
    }
    return this.currentHint;
  }

  public checkHealerDemotion(healer: RRPlayer): boolean {
    if (
      healer.role === 'healer' &&
      healer.healsLeft <= 0 &&
      healer.shieldsLeft <= 0
    ) {
      healer.role = 'civilian';
      return true;
    }
    return false;
  }
}