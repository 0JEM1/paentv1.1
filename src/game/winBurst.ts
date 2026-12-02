import * as THREE from 'three';
import { KillEffectPlayer } from './killEffects';

export interface WinBurstContext {
  fx: KillEffectPlayer;
  getEquippedEffectId: () => string;
  playerPos?: () => THREE.Vector3 | null;
  arenaRadius: number;
  shake?: (amount: number) => void;
  onBurst?: (kind: WinBurstKind) => void;
}

export type WinBurstKind = 'wave' | 'match';

export function playWinBurst(ctx: WinBurstContext, kind: WinBurstKind): void {
  const id = ctx.getEquippedEffectId();
  const center = ctx.playerPos?.() ?? new THREE.Vector3(0, 0, 0);
  const rand = (a: number, b: number) => a + Math.random() * (b - a);

  if (kind === 'wave') {
    const origins = [0, 1, 2].map(i => {
      const a = (i / 3) * Math.PI * 2 + rand(-0.4, 0.4);
      return new THREE.Vector3(center.x + Math.cos(a) * 1.4, rand(1.0, 1.8), center.z + Math.sin(a) * 1.4);
    });
    ctx.fx.burstSequence(id, origins, 0.2, 1.0);
    ctx.shake?.(0.15);
  } else {
    const r = ctx.arenaRadius * 0.45;
    const ring = Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a) * r, rand(1.2, 2.6), Math.sin(a) * r);
    });
    ctx.fx.burstSequence(id, ring, 0.16, 1.25);
    ctx.fx.later(6 * 0.16 + 0.25, () => {
      ctx.fx.burst(id, new THREE.Vector3(center.x, 2.2, center.z), 1.9);
      ctx.shake?.(0.35);
    });
  }
  ctx.onBurst?.(kind);
}
