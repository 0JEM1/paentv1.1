import * as THREE from 'three';

/**
 * One registry + one pooled player for every kill effect in the game.
 * The arena (kills), the Customize preview box and the win bursts all use
 * KillEffectPlayer, so an effect looks identical everywhere.
 *
 * Add the player once:   scene.add(fx.group)
 * Tick it every frame:   fx.update(dt)
 */

export interface KillEffectDef {
  id: string;
  name: string;
  colors: number[];     // particles pick randomly; colors[0] also tints the shockwave ring
  count: number;        // particles per burst (before lowFx scaling)
  speed: number;        // initial speed, world units / s
  gravity: number;      // negative values rise (embers, void)
  size: number;         // base particle radius
  life: number;         // seconds
  upward: number;       // 0..1+, bias of the launch direction toward +Y
  shape: 'orb' | 'shard';
  ring: boolean;        // ground shockwave ring
}

export const KILL_EFFECTS: KillEffectDef[] = [
  { id: 'paint-pop', name: 'Paint pop', colors: [0xff5a36, 0xffc83a, 0x3aa0ff, 0x4dff88], count: 34, speed: 5.2, gravity: 9,    size: 0.14, life: 0.9, upward: 0.6, shape: 'orb',   ring: false },
  { id: 'confetti',  name: 'Confetti',  colors: [0xff4d8d, 0xffd23a, 0x3ad6ff, 0x9b5bff, 0x5bff9b], count: 46, speed: 4.6, gravity: 5,    size: 0.12, life: 1.6, upward: 1.0, shape: 'shard', ring: false },
  { id: 'embers',    name: 'Embers',    colors: [0xff7a1a, 0xffb347, 0xff3d00],                count: 40, speed: 3.2, gravity: -1.4, size: 0.1,  life: 1.5, upward: 1.0, shape: 'orb',   ring: false },
  { id: 'plasma',    name: 'Plasma',    colors: [0x2ff3ff, 0x7aa8ff, 0xffffff],                count: 36, speed: 6.5, gravity: 1.5,  size: 0.11, life: 0.8, upward: 0.5, shape: 'orb',   ring: true  },
  { id: 'void',      name: 'Void',      colors: [0xb04dff, 0x5a1aff, 0x1a0033],                count: 38, speed: 4.0, gravity: -0.6, size: 0.13, life: 1.2, upward: 0.7, shape: 'shard', ring: true  },
  { id: 'gold-rush', name: 'Gold rush', colors: [0xffd23a, 0xfff2a8, 0xffa81a],                count: 44, speed: 5.8, gravity: 7,    size: 0.1,  life: 1.3, upward: 0.9, shape: 'shard', ring: true  },
];

export const DEFAULT_KILL_EFFECT = KILL_EFFECTS[0].id;

/** Unknown / removed ids fall back to the default so a stale save never breaks a burst. */
export function getKillEffect(id: string | null | undefined): KillEffectDef {
  return KILL_EFFECTS.find(e => e.id === id) ?? KILL_EFFECTS[0];
}

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  spin: THREE.Vector3;
  life: number;
  max: number;
  size: number;
  gravity: number;
  shard: boolean;
}

interface Ring { mesh: THREE.Mesh; t: number; max: number; size: number; }

export class KillEffectPlayer {
  readonly group = new THREE.Group();
  /** Set true on phones / reduced-motion: cuts particle counts to 40%. */
  lowFx = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  private pool: Particle[] = [];
  private rings: Ring[] = [];
  private queue: { t: number; run: () => void }[] = [];
  private orb = new THREE.SphereGeometry(1, 8, 6);
  private shard = new THREE.OctahedronGeometry(1, 0);
  private ringGeo = new THREE.RingGeometry(0.82, 1, 48);
  private tmp = new THREE.Vector3();

  constructor(poolSize = 180, ringCount = 8) {
    this.group.name = 'kill-fx';
    for (let i = 0; i < poolSize; i++) {
      const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false });
      const mesh = new THREE.Mesh(this.orb, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 10;
      this.group.add(mesh);
      this.pool.push({ mesh, vel: new THREE.Vector3(), spin: new THREE.Vector3(), life: 0, max: 1, size: 0.1, gravity: 0, shard: false });
    }
    for (let i = 0; i < ringCount; i++) {
      const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(this.ringGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 9;
      this.group.add(mesh);
      this.rings.push({ mesh, t: 0, max: 0.7, size: 2 });
    }
  }

  /** True while anything is animating or queued. Lets the preview stop its render loop when idle. */
  get active(): boolean {
    return this.queue.length > 0 || this.pool.some(p => p.life > 0) || this.rings.some(r => r.t > 0);
  }

  /** One burst of the given effect. `scale` > 1 makes it bigger and denser (capped at 2x count). */
  burst(effectId: string, origin: THREE.Vector3, scale = 1): void {
    const def = getKillEffect(effectId);
    const want = Math.round(def.count * (this.lowFx ? 0.4 : 1) * Math.min(scale, 2));
    let spawned = 0;
    for (const p of this.pool) {
      if (spawned >= want) break;
      if (p.life > 0) continue; // pool is the hard cap: if it is full, extra particles are dropped
      const a = Math.random() * Math.PI * 2;
      const lift = 0.25 + Math.random() * def.upward;
      p.vel.set(Math.cos(a) * (0.4 + Math.random() * 0.8), lift, Math.sin(a) * (0.4 + Math.random() * 0.8))
        .normalize()
        .multiplyScalar(def.speed * (0.5 + Math.random() * 0.8) * scale);
      p.spin.set(Math.random() * 8, Math.random() * 8, Math.random() * 8);
      p.max = p.life = def.life * (0.7 + Math.random() * 0.6);
      p.size = def.size * (0.6 + Math.random() * 0.8) * scale;
      p.gravity = def.gravity;
      p.shard = def.shape === 'shard';
      p.mesh.geometry = p.shard ? this.shard : this.orb;
      p.mesh.position.copy(origin);
      p.mesh.visible = true;
      (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(def.colors[Math.floor(Math.random() * def.colors.length)]);
      spawned++;
    }
    if (def.ring) this.spawnRing(origin, def.colors[0], scale);
  }

  /** Several bursts of the same effect, `gap` seconds apart. Used by the wave / match win burst. */
  burstSequence(effectId: string, origins: THREE.Vector3[], gap = 0.18, scale = 1): void {
    origins.forEach((o, i) => {
      const at = o.clone();
      this.later(i * gap, () => this.burst(effectId, at, scale));
    });
  }

  later(delay: number, run: () => void): void {
    if (delay <= 0) run();
    else this.queue.push({ t: delay, run });
  }

  update(dt: number): void {
    dt = Math.min(dt, 0.05);

    for (let i = this.queue.length - 1; i >= 0; i--) {
      const q = this.queue[i];
      q.t -= dt;
      if (q.t <= 0) { this.queue.splice(i, 1); q.run(); }
    }

    for (const p of this.pool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.mesh.visible = false; continue; }
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.mesh.position.y < 0.05 && p.vel.y < 0) {
        p.mesh.position.y = 0.05;
        p.vel.y *= -0.35; p.vel.x *= 0.7; p.vel.z *= 0.7;
      }
      p.mesh.rotation.x += p.spin.x * dt;
      p.mesh.rotation.y += p.spin.y * dt;
      const k = p.life / p.max;
      const s = p.size * (0.35 + 0.65 * Math.sqrt(k));
      if (p.shard) p.mesh.scale.set(s, s * 0.4, s * 0.7); else p.mesh.scale.setScalar(s);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(1, k * 2.2);
    }

    for (const r of this.rings) {
      if (r.t <= 0) continue;
      r.t -= dt;
      if (r.t <= 0) { r.mesh.visible = false; continue; }
      const k = 1 - r.t / r.max;
      r.mesh.scale.setScalar(0.3 + r.size * k);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.9;
    }
  }

  /** Stop everything immediately (preview Replay, leaving the arena). */
  clear(): void {
    this.queue.length = 0;
    for (const p of this.pool) { p.life = 0; p.mesh.visible = false; }
    for (const r of this.rings) { r.t = 0; r.mesh.visible = false; }
  }

  dispose(): void {
    this.clear();
    this.group.removeFromParent();
    this.orb.dispose(); this.shard.dispose(); this.ringGeo.dispose();
    for (const p of this.pool) (p.mesh.material as THREE.Material).dispose();
    for (const r of this.rings) (r.mesh.material as THREE.Material).dispose();
  }

  private spawnRing(origin: THREE.Vector3, color: number, scale: number): void {
    const r = this.rings.find(x => x.t <= 0);
    if (!r) return;
    this.tmp.set(origin.x, 0.04, origin.z);
    r.mesh.position.copy(this.tmp);
    (r.mesh.material as THREE.MeshBasicMaterial).color.setHex(color);
    r.max = r.t = 0.7;
    r.size = 2.6 * scale;
    r.mesh.scale.setScalar(0.3);
    r.mesh.visible = true;
  }
}
