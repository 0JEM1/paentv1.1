export type ClassicSubmode =
  | '1v1'
  | '2v2'
  | '2v2v2'
  | '4v4'
  | 'ffa8'
  | 'survival';

export interface ClassicSlot {
  id: number;
  ownerTeam: number;
  ownerId: string;
  active: boolean;
  hits: number;
}

export interface ClassicCombatant {
  id: string;
  name: string;
  team: number;
  isHuman: boolean;
  hearts: number;
  maxHearts: number;
  streakKills: number;
  hideSlotId: number;
  targetSlotId: number;
}

export class ClassicMode {
  public submode: ClassicSubmode;
  public slots: ClassicSlot[] = [];
  public combatants: ClassicCombatant[] = [];
  public survivalWave = 1;
  public secondChanceUsed = false;

  constructor(submode: ClassicSubmode) {
    this.submode = submode;
    this.setupMatch();
  }

  public static computeTotalSlots(submode: ClassicSubmode): number {
    switch (submode) {
      case '1v1':
      case 'survival':
        return (2 + 1) * 2;
      case '2v2':
        return (4 + 1) * 2;
      case '2v2v2':
        return 15;
      case '4v4':
      case 'ffa8':
        return 24;
    }
  }

  public setupMatch(): void {
    this.slots = [];
    this.combatants = [];
    const totalSlots = ClassicMode.computeTotalSlots(this.submode);

    const roster: Array<{
      id: string;
      name: string;
      team: number;
      isHuman: boolean;
    }> = [];

    if (this.submode === '1v1' || this.submode === 'survival') {
      roster.push({ id: 'you', name: 'You', team: 0, isHuman: true });
      roster.push({
        id: 'bot_1',
        name:
          this.submode === 'survival'
            ? `Wave ${this.survivalWave} Bot`
            : 'Bot Alpha',
        team: 1,
        isHuman: false
      });
    } else if (this.submode === '2v2') {
      roster.push({ id: 'you', name: 'You', team: 0, isHuman: true });
      roster.push({ id: 'ally_1', name: 'Ally Blaze', team: 0, isHuman: false });
      roster.push({ id: 'bot_1', name: 'Bot Crimson', team: 1, isHuman: false });
      roster.push({ id: 'bot_2', name: 'Bot Shadow', team: 1, isHuman: false });
    } else if (this.submode === '2v2v2') {
      roster.push({ id: 'you', name: 'You', team: 0, isHuman: true });
      roster.push({ id: 'ally_1', name: 'Ally Pulse', team: 0, isHuman: false });
      roster.push({ id: 'bot_1', name: 'Red One', team: 1, isHuman: false });
      roster.push({ id: 'bot_2', name: 'Red Two', team: 1, isHuman: false });
      roster.push({ id: 'bot_3', name: 'Gold One', team: 2, isHuman: false });
      roster.push({ id: 'bot_4', name: 'Gold Two', team: 2, isHuman: false });
    } else if (this.submode === '4v4') {
      roster.push({ id: 'you', name: 'You', team: 0, isHuman: true });
      for (let i = 1; i < 4; i++) {
        roster.push({ id: `ally_${i}`, name: `Ally ${i}`, team: 0, isHuman: false });
      }
      for (let i = 0; i < 4; i++) {
        roster.push({
          id: `bot_${i}`,
          name: `Rival ${i + 1}`,
          team: 1,
          isHuman: false
        });
      }
    } else {
      roster.push({ id: 'you', name: 'You', team: 0, isHuman: true });
      for (let i = 1; i < 8; i++) {
        roster.push({
          id: `bot_${i}`,
          name: `Fighter ${i}`,
          team: i,
          isHuman: false
        });
      }
    }

    const teams = Array.from(new Set(roster.map((r) => r.team)));
    const slotsPerTeam = Math.floor(totalSlots / teams.length);

    let slotIdx = 0;
    for (const t of teams) {
      const teamMembers = roster.filter((r) => r.team === t);
      for (let s = 0; s < slotsPerTeam; s++) {
        const assignedMember = teamMembers[s % teamMembers.length];
        this.slots.push({
          id: slotIdx++,
          ownerTeam: t,
          ownerId: assignedMember.id,
          active: true,
          hits: 0
        });
      }
    }

    for (const member of roster) {
      const ownSlot =
        this.slots.find((s) => s.ownerTeam === member.team && s.active) ??
        this.slots[0];
      const enemySlot =
        this.slots.find((s) => s.ownerTeam !== member.team && s.active) ??
        this.slots[this.slots.length - 1];
      this.combatants.push({
        ...member,
        hearts: 3,
        maxHearts: 3,
        streakKills: 0,
        hideSlotId: ownSlot.id,
        targetSlotId: enemySlot.id
      });
    }
  }

  public spawnNextSurvivalWave(): void {
    this.survivalWave += 1;
    const player = this.combatants.find((c) => c.id === 'you');
    const savedHearts = player ? player.hearts : 3;
    const savedStreak = player ? player.streakKills : 0;
    this.setupMatch();
    const refreshedPlayer = this.combatants.find((c) => c.id === 'you');
    if (refreshedPlayer) {
      refreshedPlayer.hearts = savedHearts;
      refreshedPlayer.streakKills = savedStreak;
    }
  }
}