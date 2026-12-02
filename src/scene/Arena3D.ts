import * as THREE from 'three';
import { KillEffectItem, TrailStyleItem } from '../game/Economy';

export interface SlotVisualConfig {
  id: number;
  position: THREE.Vector3;
  teamColor: number;
  active: boolean;
  hits: number;
}

export interface AvatarVisualConfig {
  id: string;
  position: THREE.Vector3;
  color: number;
  markerColor?: number;
  isShooter?: boolean;
}

interface ActiveProjectile {
  mesh: THREE.Mesh;
  start: THREE.Vector3;
  end: THREE.Vector3;
  progress: number;
  color: number;
  onImpact?: () => void;
}

interface ActiveKillBurst {
  group: THREE.Group;
  ring?: THREE.Mesh;
  particles: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3 }>;
  age: number;
  maxAge: number;
  spinSpeed: number;
}

export class Arena3D {
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();

  private arenaGroup = new THREE.Group();
  private slotMeshes = new Map<number, THREE.Group>();
  private slotHitboxes: THREE.Object3D[] = [];
  private avatarMeshes = new Map<string, THREE.Group>();
  private decals: THREE.Mesh[] = [];
  private readonly maxDecals = 48;
  private projectiles: ActiveProjectile[] = [];
  private killBursts: ActiveKillBurst[] = [];

  private selectedHideSlot: number | null = null;
  private selectedTargetSlot: number | null = null;
  private hoveredSlot: number | null = null;

  private defaultCamPos = new THREE.Vector3(0, 15.5, 16.5);
  private targetCamPos = new THREE.Vector3(0, 15.5, 16.5);
  private targetLookAt = new THREE.Vector3(0, 0.5, 0);
  private currentLookAt = new THREE.Vector3(0, 0.5, 0);
  private shakeIntensity = 0;

  public onSlotTapped?: (slotId: number) => void;

  constructor(canvas: HTMLCanvasElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1020);
    this.scene.fog = new THREE.FogExp2(0x0b1020, 0.018);

    this.camera = new THREE.PerspectiveCamera(
      44,
      window.innerWidth / window.innerHeight,
      0.1,
      120
    );
    this.camera.position.copy(this.defaultCamPos);
    this.camera.lookAt(this.currentLookAt);

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.setupLightingAndFloor();
    this.scene.add(this.arenaGroup);

    window.addEventListener('resize', () => this.onResize());
    canvas.addEventListener('pointermove', (e) => this.handlePointerMove(e));
    canvas.addEventListener('pointerdown', (e) => this.handlePointerDown(e));

    this.renderer.setAnimationLoop(() => this.animate());
  }

  private setupLightingAndFloor(): void {
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 1.15);
    this.scene.add(hemi);

    const dirLight = new THREE.DirectionalLight(0xffffff, 2.1);
    dirLight.position.set(10, 22, 12);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.camera.near = 2;
    dirLight.shadow.camera.far = 55;
    const d = 16;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    dirLight.shadow.bias = -0.0005;
    this.scene.add(dirLight);

    const floorGeo = new THREE.CylinderGeometry(14.5, 15, 0.6, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x172033,
      roughness: 0.82,
      metalness: 0.12
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -0.3;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const ringGeo = new THREE.RingGeometry(8.6, 8.85, 64);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x334155,
      side: THREE.DoubleSide
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.01;
    this.scene.add(ring);
  }

  public clearArena(): void {
    while (this.arenaGroup.children.length > 0) {
      this.arenaGroup.remove(this.arenaGroup.children[0]);
    }
    this.slotMeshes.clear();
    this.slotHitboxes = [];
    this.avatarMeshes.clear();
    this.decals = [];
    this.projectiles = [];
    this.killBursts = [];
    this.resetCamera();
  }

  public buildSlots(configs: SlotVisualConfig[], decalColor: number | null): void {
    for (const cfg of configs) {
      const stack = new THREE.Group();
      stack.position.copy(cfg.position);
      stack.userData = { slotId: cfg.id };

      const tireGeo = new THREE.TorusGeometry(0.55, 0.22, 12, 24);
      tireGeo.rotateX(Math.PI / 2);

      const rubberMat = new THREE.MeshStandardMaterial({
        color: 0x1f2937,
        roughness: 0.78,
        metalness: 0.15
      });

      const stripeMat = new THREE.MeshStandardMaterial({
        color: decalColor ?? cfg.teamColor,
        roughness: 0.45,
        metalness: 0.2
      });

      for (let tier = 0; tier < 3; tier++) {
        const tire = new THREE.Mesh(
          tireGeo,
          tier === 1 ? stripeMat : rubberMat
        );
        tire.position.y = 0.22 + tier * 0.36;
        tire.castShadow = true;
        tire.receiveShadow = true;
        stack.add(tire);
      }

      const ringGeo = new THREE.RingGeometry(0.75, 0.96, 28);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: cfg.teamColor,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide
      });
      const baseRing = new THREE.Mesh(ringGeo, ringMat);
      baseRing.position.y = 0.02;
      baseRing.name = 'baseRing';
      stack.add(baseRing);

      const hitGeo = new THREE.CylinderGeometry(0.95, 0.95, 1.5, 12);
      const hitMat = new THREE.MeshBasicMaterial({ visible: false });
      const hitbox = new THREE.Mesh(hitGeo, hitMat);
      hitbox.position.y = 0.75;
      hitbox.userData = { slotId: cfg.id };
      stack.add(hitbox);
      this.slotHitboxes.push(hitbox);

      this.arenaGroup.add(stack);
      this.slotMeshes.set(cfg.id, stack);
      this.updateSlotVisual(cfg.id, cfg.active, cfg.hits);
    }
  }

  public updateSlotVisual(
    slotId: number,
    active: boolean,
    hits: number,
    shielded = false
  ): void {
    const stack = this.slotMeshes.get(slotId);
    if (!stack) return;

    if (!active) {
      stack.scale.set(1.15, 0.12, 1.15);
      stack.visible = false;
      return;
    }

    stack.visible = true;
    stack.scale.set(1, hits === 1 ? 0.74 : 1, 1);

    const ring = stack.getObjectByName('baseRing') as THREE.Mesh | undefined;
    if (ring) {
      const mat = ring.material as THREE.MeshBasicMaterial;
      if (shielded) {
        mat.color.setHex(0x22d3ee);
        mat.opacity = 0.95;
      } else if (slotId === this.selectedTargetSlot) {
        mat.color.setHex(0xef4444);
        mat.opacity = 0.95;
      } else if (slotId === this.selectedHideSlot) {
        mat.color.setHex(0x22c55e);
        mat.opacity = 0.95;
      } else if (slotId === this.hoveredSlot) {
        mat.color.setHex(0xfacc15);
        mat.opacity = 0.85;
      } else {
        mat.opacity = 0.35;
      }
    }
  }

  public setSelectionHighlights(
    hideSlot: number | null,
    targetSlot: number | null
  ): void {
    this.selectedHideSlot = hideSlot;
    this.selectedTargetSlot = targetSlot;
    this.slotMeshes.forEach((_, id) => {
      const stack = this.slotMeshes.get(id);
      if (stack) {
        this.updateSlotVisual(id, stack.visible, stack.scale.y < 0.9 ? 1 : 0);
      }
    });
  }

  private createStickmanAvatar(cfg: AvatarVisualConfig): THREE.Group {
    const group = new THREE.Group();
    const stickMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.25,
      metalness: 0.2
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: cfg.color,
      roughness: 0.35,
      metalness: 0.25
    });

    // Head sphere + visor/eyes
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 16), stickMat);
    head.position.set(0, 1.38, 0);
    head.castShadow = true;
    group.add(head);

    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.11, 0.14),
      new THREE.MeshStandardMaterial({
        color: 0x0b1020,
        emissive: cfg.isShooter ? 0xef4444 : cfg.color,
        emissiveIntensity: 0.85
      })
    );
    visor.position.set(0, 1.4, 0.23);
    group.add(visor);

    // Stickman torso rod + team sash
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.62, 12), stickMat);
    torso.position.set(0, 0.85, 0);
    torso.castShadow = true;
    group.add(torso);

    const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.16, 12), accentMat);
    sash.position.set(0, 0.98, 0);
    group.add(sash);

    // Stickman legs
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.62, 10), stickMat);
      leg.position.set(side * 0.14, 0.31, 0);
      leg.rotation.x = side > 0 ? 0.12 : -0.1;
      leg.castShadow = true;
      group.add(leg);
    }

    // Stickman arms + paintball marker & hopper
    const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.52, 10), stickMat);
    rightArm.position.set(0.24, 0.96, 0.22);
    rightArm.rotation.x = Math.PI / 2.4;
    group.add(rightArm);

    const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.48, 10), stickMat);
    leftArm.position.set(-0.14, 0.94, 0.26);
    leftArm.rotation.x = Math.PI / 2.2;
    group.add(leftArm);

    const markerMat = new THREE.MeshStandardMaterial({
      color: cfg.markerColor ?? 0x38bdf8,
      roughness: 0.28,
      metalness: 0.45
    });
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.68, 12), markerMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0.14, 0.96, 0.52);
    group.add(barrel);

    const hopper = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), markerMat);
    hopper.position.set(0.14, 1.11, 0.36);
    group.add(hopper);

    return group;
  }

  public previewTrailShot(trail: TrailStyleItem, markerColor: number): void {
    const start = new THREE.Vector3(-2.6, 1.1, 2.2);
    const end = new THREE.Vector3(2.6, 1.1, -1.8);
    const mat = new THREE.MeshStandardMaterial({
      color: trail.color || markerColor,
      emissive: trail.color || markerColor,
      emissiveIntensity: 0.85,
      roughness: 0.2
    });
    const geo =
      trail.trailType === 'streak'
        ? new THREE.CapsuleGeometry(0.09, 0.85, 6, 12)
        : trail.trailType === 'helix'
        ? new THREE.TorusGeometry(0.18, 0.055, 8, 16)
        : new THREE.SphereGeometry(trail.trailType === 'plasma' ? 0.22 : 0.16, 12, 12);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(start);
    this.arenaGroup.add(mesh);
    this.projectiles.push({
      mesh,
      start,
      end,
      progress: 0,
      color: trail.color || markerColor
    });
  }

  public previewKillEffect(fx: KillEffectItem): void {
    const center = new THREE.Vector3(0, 1.2, 0);
    const burstGroup = new THREE.Group();
    burstGroup.position.copy(center);
    this.arenaGroup.add(burstGroup);

    const particles: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3 }> = [];
    const count = fx.effectType === 'prism_shatter' ? 24 : 16;
    for (let i = 0; i < count; i++) {
      const col = i % 2 === 0 ? fx.primaryColor : fx.secondaryColor;
      const pMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 10, 10),
        new THREE.MeshBasicMaterial({ color: col })
      );
      const angle = (i / count) * Math.PI * 2;
      const speed = 0.08 + (i % 4) * 0.03;
      pMesh.userData = { vel: new THREE.Vector3(Math.cos(angle) * speed, 0.08 + (i % 3) * 0.025, Math.sin(angle) * speed) };
      burstGroup.add(pMesh);
      particles.push({ mesh: pMesh, vel: pMesh.userData.vel });
    }

    let ring: THREE.Mesh | undefined;
    if (fx.effectType === 'supernova' || fx.effectType === 'vortex' || fx.effectType === 'prism_shatter') {
      ring = new THREE.Mesh(
        new THREE.RingGeometry(0.25, 0.42, 24),
        new THREE.MeshBasicMaterial({ color: fx.primaryColor, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
      );
      ring.rotation.x = -Math.PI / 2;
      burstGroup.add(ring);
    }

    this.killBursts.push({
      group: burstGroup,
      ring,
      particles,
      age: 0,
      maxAge: 0.95,
      spinSpeed: fx.effectType === 'vortex' ? 0.14 : 0.05
    });
  }

  public syncAvatars(avatars: AvatarVisualConfig[]): void {
    const activeIds = new Set(avatars.map((a) => a.id));

    for (const [id, mesh] of this.avatarMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.arenaGroup.remove(mesh);
        this.avatarMeshes.delete(id);
      }
    }

    for (const cfg of avatars) {
      let group = this.avatarMeshes.get(cfg.id);
      if (!group) {
        group = new THREE.Group();

        const rodMat = new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          roughness: 0.25,
          metalness: 0.2
        });
        const teamMat = new THREE.MeshStandardMaterial({
          color: cfg.color,
          roughness: 0.35,
          metalness: 0.3
        });

        // Stickman head
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 20, 16), rodMat);
        head.position.set(0, 1.38, 0);
        head.castShadow = true;
        group.add(head);

        // Glowing eyes / visor strip
        const visor = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.1, 0.14),
          new THREE.MeshStandardMaterial({
            color: 0x0b1020,
            emissive: cfg.isShooter ? 0xef4444 : cfg.color,
            emissiveIntensity: 0.9
          })
        );
        visor.position.set(0, 1.4, 0.21);
        group.add(visor);

        // Stickman torso + team accent band
        const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.62, 12), rodMat);
        torso.position.set(0, 0.85, 0);
        torso.castShadow = true;
        group.add(torso);

        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.14, 12), teamMat);
        band.position.set(0, 0.98, 0);
        group.add(band);

        // Stickman legs
        for (const side of [-1, 1]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.62, 10), rodMat);
          leg.position.set(side * 0.14, 0.31, 0);
          leg.rotation.x = side > 0 ? 0.12 : -0.1;
          leg.castShadow = true;
          group.add(leg);
        }

        // Stickman arms + marker & hopper
        const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.52, 10), rodMat);
        rightArm.position.set(0.22, 0.96, 0.22);
        rightArm.rotation.x = Math.PI / 2.4;
        group.add(rightArm);

        const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.48, 10), rodMat);
        leftArm.position.set(-0.14, 0.94, 0.26);
        leftArm.rotation.x = Math.PI / 2.2;
        group.add(leftArm);

        const markerMat = new THREE.MeshStandardMaterial({
          color: cfg.markerColor ?? 0x38bdf8,
          roughness: 0.28,
          metalness: 0.45
        });
        const barrel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.055, 0.055, 0.68, 12),
          markerMat
        );
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(0.12, 0.96, 0.52);
        group.add(barrel);

        const hopper = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 14, 12),
          markerMat
        );
        hopper.position.set(0.12, 1.11, 0.36);
        group.add(hopper);

        this.arenaGroup.add(group);
        this.avatarMeshes.set(cfg.id, group);
      }

      group.position.copy(cfg.position);
      group.lookAt(0, cfg.position.y, 0);
    }
  }

  public getSlotPosition(slotId: number): THREE.Vector3 {
    const stack = this.slotMeshes.get(slotId);
    return stack ? stack.position.clone() : new THREE.Vector3(0, 0, 0);
  }

  public firePaintball(
    from: THREE.Vector3,
    to: THREE.Vector3,
    color: number,
    onImpact?: () => void
  ): void {
    const ballGeo = new THREE.SphereGeometry(0.22, 12, 12);
    const ballMat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.65
    });
    const mesh = new THREE.Mesh(ballGeo, ballMat);
    mesh.position.copy(from).add(new THREE.Vector3(0, 1.1, 0));
    this.arenaGroup.add(mesh);

    this.projectiles.push({
      mesh,
      start: mesh.position.clone(),
      end: to.clone().add(new THREE.Vector3(0, 0.75, 0)),
      progress: 0,
      color,
      onImpact
    });
  }

  public triggerKillEffect(at: THREE.Vector3, effect: KillEffectItem): void {
    const group = new THREE.Group();
    group.position.copy(at).add(new THREE.Vector3(0, 0.4, 0));

    let ring: THREE.Mesh | undefined;
    if (
      effect.effectType === 'supernova' ||
      effect.effectType === 'prism_shatter' ||
      effect.effectType === 'gold_splash'
    ) {
      const ringGeo = new THREE.RingGeometry(0.2, 0.55, 28);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: effect.primaryColor,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide
      });
      ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.08;
      group.add(ring);
    }

    const particleCount = effect.isSpecial ? 22 : 14;
    const particles: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3 }> = [];
    const sphereGeo = new THREE.SphereGeometry(0.14, 8, 8);

    for (let i = 0; i < particleCount; i++) {
      const color = i % 2 === 0 ? effect.primaryColor : effect.secondaryColor;
      const mat = new THREE.MeshBasicMaterial({ color });
      const mesh = new THREE.Mesh(sphereGeo, mat);
      const angle = (i / particleCount) * Math.PI * 2;
      const speed = 0.08 + Math.random() * 0.09;
      particles.push({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(angle) * speed,
          0.11 + Math.random() * 0.12,
          Math.sin(angle) * speed
        )
      });
      group.add(mesh);
    }

    if (effect.effectType === 'prism_shatter') {
      this.shakeIntensity = 0.35;
    }

    this.arenaGroup.add(group);
    this.killBursts.push({
      group,
      ring,
      particles,
      age: 0,
      maxAge: 0.9,
      spinSpeed: effect.effectType === 'vortex' ? 0.22 : 0.04
    });

    this.spawnSplatterDecal(at, effect.primaryColor);
    if (effect.isSpecial) {
      this.spawnSplatterDecal(at, effect.secondaryColor);
    }
  }

  public spawnSplatterDecal(at: THREE.Vector3, color: number): void {
    if (this.decals.length >= this.maxDecals) {
      const oldest = this.decals.shift();
      if (oldest) this.arenaGroup.remove(oldest);
    }
    const geo = new THREE.CircleGeometry(0.55 + Math.random() * 0.35, 14);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.82
    });
    const decal = new THREE.Mesh(geo, mat);
    decal.position.set(
      at.x + (Math.random() - 0.5) * 0.5,
      0.03 + this.decals.length * 0.0005,
      at.z + (Math.random() - 0.5) * 0.5
    );
    this.arenaGroup.add(decal);
    this.decals.push(decal);
  }

  public focusCameraOn(target: THREE.Vector3): void {
    this.targetLookAt.copy(target);
    this.targetCamPos.set(target.x * 0.45, 11.5, target.z * 0.45 + 11.5);
  }

  public resetCamera(): void {
    this.targetLookAt.set(0, 0.5, 0);
    this.targetCamPos.copy(this.defaultCamPos);
  }

  private handlePointerMove(e: PointerEvent): void {
    this.updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.slotHitboxes, false);
    const nextHover =
      hits.length > 0 ? (hits[0].object.userData.slotId as number) : null;
    if (nextHover !== this.hoveredSlot) {
      const prev = this.hoveredSlot;
      this.hoveredSlot = nextHover;
      if (prev !== null) {
        const s = this.slotMeshes.get(prev);
        if (s) this.updateSlotVisual(prev, s.visible, s.scale.y < 0.9 ? 1 : 0);
      }
      if (nextHover !== null) {
        const s = this.slotMeshes.get(nextHover);
        if (s)
          this.updateSlotVisual(nextHover, s.visible, s.scale.y < 0.9 ? 1 : 0);
      }
    }
  }

  private handlePointerDown(e: PointerEvent): void {
    this.updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.slotHitboxes, false);
    if (hits.length > 0 && this.onSlotTapped) {
      const slotId = hits[0].object.userData.slotId as number;
      this.onSlotTapped(slotId);
    }
  }

  private updatePointer(e: PointerEvent): void {
    this.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    this.pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  }

  private onResize(): void {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  private animate(): void {
    this.camera.position.lerp(this.targetCamPos, 0.07);
    if (this.shakeIntensity > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity *= 0.88;
    }

    this.currentLookAt.lerp(this.targetLookAt, 0.09);
    this.camera.lookAt(this.currentLookAt);

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.progress += 0.055;
      if (p.progress >= 1) {
        this.arenaGroup.remove(p.mesh);
        this.spawnSplatterDecal(p.end, p.color);
        if (p.onImpact) p.onImpact();
        this.projectiles.splice(i, 1);
      } else {
        p.mesh.position.lerpVectors(p.start, p.end, p.progress);
        p.mesh.position.y += Math.sin(p.progress * Math.PI) * 2.8;
      }
    }

    for (let i = this.killBursts.length - 1; i >= 0; i--) {
      const b = this.killBursts[i];
      b.age += 0.016;
      b.group.rotation.y += b.spinSpeed;
      if (b.ring) {
        const s = 1 + b.age * 5.2;
        b.ring.scale.set(s, s, 1);
        (b.ring.material as THREE.MeshBasicMaterial).opacity = Math.max(
          0,
          1 - b.age / b.maxAge
        );
      }
      for (const pt of b.particles) {
        pt.mesh.position.add(pt.vel);
        pt.vel.y -= 0.008;
      }
      if (b.age >= b.maxAge) {
        this.arenaGroup.remove(b.group);
        this.killBursts.splice(i, 1);
      }
    }

    this.renderer.render(this.scene, this.camera);
  }
}
