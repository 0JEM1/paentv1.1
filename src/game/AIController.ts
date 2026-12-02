import { ClassicMode } from './ClassicMode';
import { HiderMove, RussianRouletteMode } from './RussianRoulette';

export class AIController {
  public static planClassicTurn(classic: ClassicMode): void {
    const waveWeight = Math.min(0.85, 0.35 + (classic.survivalWave - 1) * 0.1);

    for (const bot of classic.combatants) {
      if (bot.isHuman || bot.hearts <= 0) continue;

      const ownActiveSlots = classic.slots.filter((s) => s.ownerTeam === bot.team && s.active);
      if (ownActiveSlots.length > 0) {
        const chosenHide = ownActiveSlots[Math.floor(Math.random() * ownActiveSlots.length)];
        bot.hideSlotId = chosenHide.id;
      }

      const enemyActiveSlots = classic.slots.filter((s) => s.ownerTeam !== bot.team && s.active);
      if (enemyActiveSlots.length > 0) {
        const occupiedEnemySlots = enemyActiveSlots.filter((slot) =>
          classic.combatants.some((c) => c.hearts > 0 && c.team !== bot.team && c.hideSlotId === slot.id)
        );
        if (occupiedEnemySlots.length > 0 && Math.random() < waveWeight) {
          bot.targetSlotId = occupiedEnemySlots[Math.floor(Math.random() * occupiedEnemySlots.length)].id;
        } else {
          bot.targetSlotId = enemyActiveSlots[Math.floor(Math.random() * enemyActiveSlots.length)].id;
        }
      }
    }
  }

  public static planRussianRouletteHiders(rr: RussianRouletteMode): void {
    const moves: HiderMove[] = ['left', 'stay', 'right'];
    const aliveHiders = rr.players.filter((p) => !p.eliminated && p.role !== 'shooter');

    for (const bot of aliveHiders) {
      if (!bot.isHuman) {
        bot.pendingMove = moves[Math.floor(Math.random() * moves.length)];
      }

      if (!bot.isHuman && bot.role === 'healer') {
        bot.healTargetPlayerId = null;
        bot.shieldTargetSlot = null;

        if (bot.healsLeft > 0) {
          const injuredAlly = aliveHiders.find((h) => h.id !== bot.id && h.hearts < h.maxHearts);
          if (injuredAlly) {
            bot.healTargetPlayerId = injuredAlly.id;
          }
        }
        if (bot.shieldsLeft > 0 && Math.random() < 0.45) {
          const ally = aliveHiders[Math.floor(Math.random() * aliveHiders.length)];
          bot.shieldTargetSlot = ally.slotId;
        }
      }
    }
  }

  public static planRussianRouletteShooter(rr: RussianRouletteMode): void {
    const shooter = rr.players.find((p) => p.role === 'shooter');
    if (!shooter || shooter.isHuman) return;

    const activeSlots = rr.slots.filter((s) => s.active);
    if (activeSlots.length === 0) return;

    const aliveHiders = rr.players.filter((p) => !p.eliminated && p.role !== 'shooter');
    if (aliveHiders.length > 0 && Math.random() < 0.6) {
      const pick = aliveHiders[Math.floor(Math.random() * aliveHiders.length)];
      const offset =
        rr.currentHint.includes('Right') ? 1 : rr.currentHint.includes('Left') ? -1 : 0;
      rr.shooterTargetSlot = rr.getNextActiveSlot(pick.slotId, offset === 0 ? 1 : (offset as -1 | 1));
      if (offset === 0 && rr.slots[pick.slotId]?.active) {
        rr.shooterTargetSlot = pick.slotId;
      }
    } else {
      rr.shooterTargetSlot = activeSlots[Math.floor(Math.random() * activeSlots.length)].id;
    }
  }
}