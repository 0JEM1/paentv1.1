import * as THREE from 'three';
import { KillEffectPlayer, getKillEffect } from '../game/killEffects';

/**
 * Plays a kill effect inside the Customize preview box: no stickman, no arena,
 * just a faint impact pad under the burst so the effect reads on any card color.
 */
export class KillEffectPreview {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(34, 1, 0.1, 50);
  private fx = new KillEffectPlayer(120, 4);
  private padMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1 });
  private padGeo = new THREE.CircleGeometry(1.5, 48);
  private ro: ResizeObserver;
  private raf = 0;
  private last = 0;
  private currentId: string;
  private readonly origin = new THREE.Vector3(0, 0.9, 0);

  constructor(private stage: HTMLElement, initialId: string) {
    this.currentId = initialId;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.domElement.className = 'fx-canvas';
    stage.appendChild(this.renderer.domElement);

    const pad = new THREE.Mesh(this.padGeo, this.padMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 0.01;
    this.scene.add(pad, this.fx.group);

    this.camera.position.set(0, 1.9, 6.2);
    this.camera.lookAt(0, 0.9, 0);

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(stage);
    this.resize();
    this.padMat.color.setHex(getKillEffect(initialId).colors[0]);
    this.renderer.render(this.scene, this.camera);
  }

  /** Preview: show this effect (without equipping it). */
  play(effectId: string): void {
    this.currentId = effectId;
    const def = getKillEffect(effectId);
    this.padMat.color.setHex(def.colors[0]);
    this.fx.clear();
    this.fx.burst(effectId, this.origin, 1.1);
    this.start();
  }

  /** Replay: run the last previewed effect again from the start. */
  replay(): void {
    this.play(this.currentId);
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.ro.disconnect();
    this.fx.dispose();
    this.padGeo.dispose();
    this.padMat.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  private resize(): void {
    const w = Math.max(1, this.stage.clientWidth);
    const h = Math.max(1, this.stage.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
  }

  private start(): void {
    if (this.raf) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (now: number): void => {
    const dt = (now - this.last) / 1000;
    this.last = now;
    this.fx.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.raf = this.fx.active ? requestAnimationFrame(this.tick) : 0;
  };
}

export function wireKillEffectButtons(
  root: HTMLElement,
  preview: KillEffectPreview,
  onEquip?: (effectId: string) => void,
): () => void {
  const handler = (e: Event) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-fx-action]');
    if (!btn || !root.contains(btn)) return;
    const id = btn.dataset.fxId ?? btn.closest<HTMLElement>('[data-fx-id]')?.dataset.fxId;
    switch (btn.dataset.fxAction) {
      case 'preview': if (id) preview.play(id); break;
      case 'replay': preview.replay(); break;
      case 'equip': if (id) onEquip?.(id); break;
    }
  };
  root.addEventListener('click', handler);
  return () => root.removeEventListener('click', handler);
}
