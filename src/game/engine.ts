import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createPs1Textures, type Ps1Textures } from './textures';
import { SoundEngine } from './audio';
import {
  createBatModel,
  createCrowModel,
  createFireSlugModel,
  createMaceViewModel,
  createMiniBossModel,
  createPlayerSpawnMarkerModel,
  createPropModel,
  createSkeletonModel,
  createShieldViewModel,
  createStaffViewModel,
  createSwordViewModel,
  createXyzGizmoModel,
  type XyzGizmoRig,
} from './models';
import { buildWorldCoreScene, type BuiltWorld } from './worldBuilder';
import { disposeBlenderEnvironment, loadBlenderEnvironment } from './blenderWorld';
import { buildEnemySpawns, buildInteractables, type EnemySpawnSpec } from './worldLayout';
import {
  buildEffectiveEnemySpawns,
  buildPropCollider,
  clearSavedLevelData,
  createDefaultLevelData,
  getEnemyMeta,
  getPropMeta,
  isAerialEnemy,
  loadSavedLevelData,
  parseLevelData,
  saveLevelDataToStorage,
  serializeLevelData,
  type CustomLevelData,
} from './levelData';
import {
  computeArrowAccelerationMultiplier,
  computeMoveDirectionXZ,
  cycleRightWeapon,
  getMovementIntent,
  hasArrowMovementKey,
} from './controls';
import {
  BLOCK_SPEED,
  CHECKPOINT_POSITIONS,
  HELL_PIT_FALL_DURATION,
  LUNGE_DURATION,
  LUNGE_SPEED,
  MACE_BASE_DAMAGE,
  MACE_LUNGE_DAMAGE,
  SPRINT_SPEED,
  SWORD_BASE_DAMAGE,
  SWORD_LUNGE_DAMAGE,
  WALK_SPEED,
  ZONE_LABELS,
  calculateIncomingDamage,
  computeMeleeImpactImpulse,
  createInitialPlayerCombat,
  createInitialProgression,
  detectZone,
  getFootstepSurface,
  isAttackFromFront,
  resolveSprintAndBlock,
  respawnAtActiveCheckpoint,
  restAtCheckpoint,
  tickMana,
  tryConsumeFireballMana,
} from './rules';
import {
  EYE_HEIGHT,
  PLAYER_RADIUS,
  distanceSq3D,
  findNearestInteractable,
  isInCaveTrapPit,
  isInOceanWater,
  isStandingInHellLava,
  resolveEnemyCollision,
  resolvePlayerPhysics,
} from './physics';
import type {
  AabbBox,
  EditorMarker,
  EditorMode,
  EditorStroke,
  EditorTool,
  EnemyActionState,
  EnemyKind,
  GamePhase,
  HudSnapshot,
  InteractableItem,
  KeyboardLayout,
  PlayerCombatState,
  ProgressionState,
  PropKind,
  RightHandWeapon,
  SelectedEditorEntity,
  Vec3,
  ZoneId,
} from './types';

interface ActiveEnemy {
  spec: EnemySpawnSpec & { isDefault?: boolean; rotationY?: number };
  group: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  hp: number;
  maxHp: number;
  state: EnemyActionState;
  stateTimer: number;
  cooldown: number;
  hitFlashTimer: number;
  deathTimer: number;
  yaw: number;
  grounded: boolean;
  orbitPhase: number;
}

interface FireballProjectile {
  active: boolean;
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

// Reusable scratch math objects (zero per-frame allocations)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _tmpColor = new THREE.Color();

const ZONE_FOG_COLORS: Record<ZoneId, number> = {
  bridge: 0x161422,
  sidepath: 0x161422,
  westpath: 0x161422,
  mace_shrine: 0x181526,
  courtyard: 0x14121c,
  bedroom: 0x1a1414,
  library: 0x17141f,
  upper_room: 0x12182b,
  mountains: 0x261738,
  swamp: 0x162419,
  forest: 0x102414,
  coast: 0x101a2f,
  cave: 0x120b0d,
  falling: 0x1f0805,
  hell: 0x330a04,
};

export class QueensDomainEngine {
  private container: HTMLElement;
  private onHudUpdate: (snap: HudSnapshot) => void;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmremEnv: THREE.Texture;
  private textures: Ps1Textures;
  private world: BuiltWorld;
  public sound: SoundEngine;
  private isSoftwareGl: boolean;

  private phase: GamePhase = 'title';
  private keyboardLayout: KeyboardLayout = 'azerty';
  private progression: ProgressionState = createInitialProgression();
  private combat: PlayerCombatState = createInitialPlayerCombat();

  // Player kinematics
  private playerPos = new THREE.Vector3(0, 0, 2);
  private playerVel = new THREE.Vector3(0, 0, 0);
  private playerKnockbackX = 0;
  private playerKnockbackZ = 0;
  private playerGrounded = true;
  private yaw = 0; // 0 = looking toward -Z (Castle)
  private pitch = 0;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private walkBobPhase = 0;
  private footstepDistanceAcc = 0;
  private trauma = 0;
  private hitstopTimer = 0;
  private lavaBurnCooldown = 0;
  private elapsedSec = 0;

  // Viewmodel rig attached to camera
  private viewModelRoot = new THREE.Group();
  private swordRig: THREE.Group;
  private maceRig: THREE.Group;
  private staffRig: THREE.Group;
  private shieldRig: THREE.Group;
  private rightSwingTimer = 0;
  private rightSwingDuration = 0.28;
  private rightSwingCooldown = 0;
  private swordHitDelivered = false;
  private shieldRaiseAlpha = 0;

  // Input & sprint/lunge state
  private pressedKeys = new Set<string>();
  private leftMouseHeld = false;
  private sprintLockedUntilRelease = false;
  private lungeTimer = 0;
  private lungeDirX = 0;
  private lungeDirZ = 0;
  private isLungeStrike = false;
  private lungeAnimActive = false;
  private pointerLocked = false;
  private ignoreNextMouseMove = false;
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Entities & Interactables
  private interactables: InteractableItem[] = buildInteractables();
  private enemies: ActiveEnemy[] = [];
  private fireballs: FireballProjectile[] = [];
  private particles: ParticleSlot[] = [];
  private particleMesh: THREE.InstancedMesh;

  // Level Editor & Custom Level State
  private levelData: CustomLevelData = loadSavedLevelData();
  private activeColliders: AabbBox[] = [];
  private customPropMeshes = new Map<string, THREE.Group>();
  private propTerrainMeshes: THREE.Object3D[] = [];
  private editorTorchFlames: THREE.Object3D[] = [];
  private spawnMarkerGroup: THREE.Group;
  private selectionBoxHelper: THREE.BoxHelper;
  private xyzGizmo: XyzGizmoRig;
  private activeGizmoAxis: 'x' | 'y' | 'z' | null = null;
  private gizmoDragStartPos: Vec3 = { x: 0, y: 0, z: 0 };
  private gizmoDragStartAnchor = new THREE.Vector3();
  private gizmoDragStartAxisT = 0;
  private editorMode: EditorMode = 'freecam';
  private editorTool: EditorTool = 'select';
  private selectedEntity: SelectedEditorEntity | null = null;
  private freecamPos = new THREE.Vector3(0, 7.5, 13);
  private freecamYaw = 0;
  private freecamPitch = -0.34;
  private arrowHoldDuration = 0;
  private raycaster = new THREE.Raycaster();
  private isFreecamLook = false;
  private freecamCanvasMouseDown = false;
  private isDraggingEntity = false;
  private dragEntityYPlane = 0;
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private dragHitPoint = new THREE.Vector3();
  private pointerDownClientX = 0;
  private pointerDownClientY = 0;
  private pointerMovedDist = 0;

  // Dynamic world animation state
  private drawbridgeAngle = -Math.PI * 0.47;
  private chestLidAngle = 0;
  private leverAngle = -0.55;
  private bannerMessage: string | null = null;
  private bannerTimer = 0;
  private drawbridgeHintShown = false;
  private currentZone: ZoneId = 'bridge';

  // Loop & timers
  private frameId = 0;
  private lastTime = 0;
  private hudSyncTimer = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.sound = new SoundEngine();

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: false, // Authentic PS1 crisp jagged edges
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;

    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(ZONE_FOG_COLORS.bridge);
    this.scene.fog = new THREE.FogExp2(ZONE_FOG_COLORS.bridge, 0.044);

    const w = Math.max(320, this.container.clientWidth);
    const h = Math.max(240, this.container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(72, w / h, 0.1, 260);
    this.scene.add(this.camera);

    // Mandatory studio environment reflection
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmremEnv = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.pmremEnv;
    pmrem.dispose();

    // Warm/cool PS1 twilight lighting rig (1 shadow caster max)
    const hemi = new THREE.HemisphereLight(0x7c8cc4, 0x3b2c26, 0.95);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffdfb0, 1.5);
    keyLight.position.set(18, 34, 12);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -45;
      keyLight.shadow.camera.right = 45;
      keyLight.shadow.camera.top = 45;
      keyLight.shadow.camera.bottom = -45;
      keyLight.shadow.bias = -0.0005;
    }
    this.scene.add(keyLight);

    const southernFill = new THREE.DirectionalLight(0x6f82c7, 0.46);
    southernFill.position.set(-24, 22, 58);
    this.scene.add(southernFill);

    // Textures & World
    this.textures = createPs1Textures();
    this.world = buildWorldCoreScene(this.scene, this.textures);
    void this.installBlenderEnvironment();

    // First-person weapon & shield viewmodels
    this.swordRig = createSwordViewModel();
    this.maceRig = createMaceViewModel(this.textures);
    this.staffRig = createStaffViewModel(this.textures);
    this.shieldRig = createShieldViewModel(this.textures);
    this.maceRig.visible = false;
    this.staffRig.visible = false;

    this.swordRig.position.set(0.38, -0.34, -0.58);
    this.maceRig.position.set(0.41, -0.38, -0.58);
    this.staffRig.position.set(0.38, -0.4, -0.62);
    this.shieldRig.position.set(-0.42, -0.34, -0.54);
    this.viewModelRoot.add(this.swordRig, this.maceRig, this.staffRig, this.shieldRig);
    this.camera.add(this.viewModelRoot);

    // Pooled Fireball projectiles (4 slots)
    const fbGeo = new THREE.OctahedronGeometry(0.24, 0);
    const fbMat = new THREE.MeshStandardMaterial({
      color: 0xffaa22,
      emissive: 0xff4400,
      emissiveIntensity: 2.0,
      flatShading: true,
    });
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(fbGeo, fbMat);
      m.visible = false;
      this.scene.add(m);
      this.fireballs.push({
        active: false,
        mesh: m,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
      });
    }

    // Pooled InstancedMesh particles (160 slots, zero GC)
    const pGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, 160);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < 160; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 0,
        color: new THREE.Color(0xffffff),
      });
      _mat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _tmpColor.setHex(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particleMesh);

    // Editor Spawn Marker & Selection Highlight Helper
    this.spawnMarkerGroup = createPlayerSpawnMarkerModel();
    this.spawnMarkerGroup.visible = false;
    this.scene.add(this.spawnMarkerGroup);

    this.selectionBoxHelper = new THREE.BoxHelper(new THREE.Object3D(), 0xffd24a);
    this.selectionBoxHelper.visible = false;
    this.scene.add(this.selectionBoxHelper);

    this.xyzGizmo = createXyzGizmoModel();
    this.xyzGizmo.group.visible = false;
    this.scene.add(this.xyzGizmo.group);

    // Build custom props & spawn initial enemies
    this.rebuildCustomPropsAndColliders();
    this.spawnAllEnemies();

    // Size canvas at retro PS1 resolution scale (0.55x)
    this.updateRendererSize();
    this.resizeObserver = new ResizeObserver(() => this.updateRendererSize());
    this.resizeObserver.observe(this.container);

    // Bind events
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTime = performance.now();
    this.pushHudSnapshot();
    this.scheduleNextFrame();
  }

  private async installBlenderEnvironment() {
    try {
      const result = await loadBlenderEnvironment(this.scene);
      if (this.disposed) {
        disposeBlenderEnvironment(result);
        return;
      }
      this.world.terrainMeshes.push(...result.terrainMeshes);
      this.world.worldObjects.push(...result.worldObjects);
      this.world.disposables.push(...result.disposables);
      this.applyWorldObjectOverrides();
      if (result.errors.length > 0) {
        console.warn('Certains environnements Blender n’ont pas pu être chargés:', result.errors);
      }
    } catch (error) {
      console.warn('Échec du chargement des environnements Blender:', error);
    }
  }

  private updateRendererSize() {
    const w = Math.max(320, this.container.clientWidth);
    const h = Math.max(240, this.container.clientHeight);
    // Authentic retro PS1 internal resolution scaling (crisp pixelated edges + fast software GL)
    const ps1Scale = 0.52;
    const rw = Math.max(240, Math.floor(w * ps1Scale));
    const rh = Math.max(180, Math.floor(h * ps1Scale));
    this.renderer.setSize(rw, rh, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private applyWorldObjectOverrides() {
    for (const entry of this.world.worldObjects) {
      const ov = this.levelData.worldObjectOverrides[entry.id];
      const dx = ov?.dx ?? 0;
      const dy = ov?.dy ?? 0;
      const dz = ov?.dz ?? 0;
      const rotY = ov?.rotationY ?? 0;
      const sc = ov?.scale ?? 1;
      const deleted = Boolean(ov?.deleted);

      entry.object.position.set(entry.basePos.x + dx, entry.basePos.y + dy, entry.basePos.z + dz);
      entry.object.rotation.y = rotY;
      entry.object.scale.setScalar(sc);
      entry.object.visible = !deleted;

      if (entry.colliderId) {
        const col = this.activeColliders.find((c) => c.id === entry.colliderId);
        if (col) {
          if (deleted) {
            col.solid = false;
          } else {
            const cx = (col.minX + col.maxX) * 0.5 + dx;
            const cy = (col.minY + col.maxY) * 0.5 + dy;
            const cz = (col.minZ + col.maxZ) * 0.5 + dz;
            const hx = ((col.maxX - col.minX) * 0.5) * sc;
            const hy = ((col.maxY - col.minY) * 0.5) * sc;
            const hz = ((col.maxZ - col.minZ) * 0.5) * sc;
            col.minX = cx - hx;
            col.maxX = cx + hx;
            col.minY = cy - hy;
            col.maxY = cy + hy;
            col.minZ = cz - hz;
            col.maxZ = cz + hz;
          }
        }
      }
    }
  }

  private rebuildCustomPropsAndColliders() {
    for (const [, g] of this.customPropMeshes) {
      this.scene.remove(g);
    }
    this.customPropMeshes.clear();
    this.propTerrainMeshes = [];
    this.editorTorchFlames = [];
    this.activeColliders = this.world.colliders.map((c) => ({ ...c }));

    this.applyWorldObjectOverrides();

    for (const prop of this.levelData.props) {
      const group = createPropModel(prop.kind, this.textures);
      group.position.set(prop.position.x, prop.position.y, prop.position.z);
      group.rotation.y = prop.rotationY;
      group.scale.setScalar(prop.scale || 1);
      group.userData.editorPropId = prop.id;
      group.traverse((child) => {
        child.userData.editorPropId = prop.id;
      });
      this.scene.add(group);
      this.customPropMeshes.set(prop.id, group);
      this.propTerrainMeshes.push(group);
      if (group.userData.flame) {
        this.editorTorchFlames.push(group.userData.flame);
      }

      const col = buildPropCollider(prop);
      if (col) {
        this.activeColliders.push(col);
      }
    }

    this.spawnMarkerGroup.position.set(
      this.levelData.playerSpawn.x,
      this.levelData.playerSpawn.y,
      this.levelData.playerSpawn.z,
    );
  }

  private spawnAllEnemies() {
    for (const e of this.enemies) {
      this.scene.remove(e.group);
    }
    this.enemies = [];

    const specs = buildEffectiveEnemySpawns(buildEnemySpawns(), this.levelData);
    for (const spec of specs) {
      // Do not respawn mini-boss if already defeated permanently in regular play
      if (spec.kind === 'miniboss' && this.progression.miniBossDefeated) {
        continue;
      }
      let group: THREE.Group;
      if (spec.kind === 'skeleton') group = createSkeletonModel(this.textures);
      else if (spec.kind === 'crow') group = createCrowModel();
      else if (spec.kind === 'bat') group = createBatModel();
      else if (spec.kind === 'miniboss') group = createMiniBossModel(this.textures);
      else group = createFireSlugModel(this.textures);

      const initialYaw = spec.rotationY ?? 0;
      group.position.set(spec.position.x, spec.position.y, spec.position.z);
      group.rotation.y = initialYaw;
      group.userData.editorEnemyId = spec.id;
      group.traverse((child) => {
        child.userData.editorEnemyId = spec.id;
      });
      this.scene.add(group);

      this.enemies.push({
        spec,
        group,
        pos: new THREE.Vector3(spec.position.x, spec.position.y, spec.position.z),
        vel: new THREE.Vector3(),
        hp: spec.maxHp,
        maxHp: spec.maxHp,
        state: 'patrol',
        stateTimer: 0,
        cooldown: Math.random() * 0.8,
        hitFlashTimer: 0,
        deathTimer: 0,
        yaw: initialYaw,
        grounded: true,
        orbitPhase: Math.random() * Math.PI * 2,
      });
    }
  }

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);

    const dom = this.renderer.domElement;
    dom.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    dom.addEventListener('contextmenu', this.onContextMenu);
    this.container.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('contextmenu', this.onContextMenu);
  }

  private unbindEvents() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);

    const dom = this.renderer.domElement;
    dom.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    this.container.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('contextmenu', this.onContextMenu);
  }

  private onContextMenu = (e: MouseEvent) => {
    if (this.phase === 'playing' || this.phase === 'editor') {
      e.preventDefault();
    }
  };

  private resetInputStates() {
    this.pressedKeys.clear();
    this.leftMouseHeld = false;
    this.sprintLockedUntilRelease = false;
    this.lungeTimer = 0;
    this.isLungeStrike = false;
    this.lungeAnimActive = false;
    this.combat.isBlocking = false;
    this.combat.isSprinting = false;
    this.isDraggingLook = false;
    this.isFreecamLook = false;
    this.isDraggingEntity = false;
    this.activeGizmoAxis = null;
    this.freecamCanvasMouseDown = false;
    this.arrowHoldDuration = 0;
  }

  private onWindowBlur = () => {
    this.resetInputStates();
  };

  private onVisibilityChange = () => {
    if (document.hidden) {
      this.resetInputStates();
    }
  };

  private onPointerLockChange = () => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    if (locked && !this.pointerLocked) {
      this.ignoreNextMouseMove = true;
    }
    this.pointerLocked = locked;
    this.pushHudSnapshot();
  };

  private isPlayableActive(): boolean {
    return this.phase === 'playing' || (this.phase === 'editor' && this.editorMode === 'playtest');
  }

  private isFreecamActive(): boolean {
    return this.phase === 'editor' && this.editorMode === 'freecam';
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
    if (activeTag === 'TEXTAREA' || activeTag === 'INPUT') {
      return;
    }

    const key = e.key.toLowerCase();
    if (
      key === ' ' ||
      e.code === 'Space' ||
      key === 'arrowup' ||
      key === 'arrowdown' ||
      key === 'arrowleft' ||
      key === 'arrowright'
    ) {
      if (this.isPlayableActive() || this.isFreecamActive()) e.preventDefault();
    }

    if (this.phase === 'note') {
      if (key === 'e' || key === 'escape' || key === 'enter') {
        this.closeNote();
      }
      return;
    }

    // Tab toggles between Freecam and Playtest inside the Level Editor
    if (key === 'tab' && this.phase === 'editor') {
      e.preventDefault();
      this.setEditorMode(this.editorMode === 'freecam' ? 'playtest' : 'freecam');
      return;
    }

    if (this.isFreecamActive()) {
      if (key === 'e') {
        this.setEditorTool(this.editorTool === 'marker' ? 'select' : 'marker');
        return;
      }
      if (key === 'r') {
        this.setEditorTool(this.editorTool === 'draw' ? 'select' : 'draw');
        return;
      }
      if (key === 'g') {
        this.setEditorTool(this.editorTool === 'move' ? 'select' : 'move');
        return;
      }
      if (key === 'v') {
        this.setEditorTool('select');
        return;
      }
      if (key === 'escape') {
        this.setEditorTool('select');
        this.selectedEntity = null;
        this.selectionBoxHelper.visible = false;
        this.pushHudSnapshot();
        return;
      }
      if (key === 'delete' || key === 'backspace') {
        this.deleteSelectedEntity();
        return;
      }
      if (e.shiftKey || key === 'shift') {
        this.pressedKeys.add('shift');
      }
      this.pressedKeys.add(key);
      return;
    }

    if (key === 'escape' || key === 'p') {
      if (this.phase === 'playing') {
        this.pauseGame();
        return;
      } else if (this.phase === 'paused') {
        this.resumeGame();
        return;
      }
    }

    if (!this.isPlayableActive()) return;

    if (key === ' ' || e.code === 'Space') {
      this.jumpBufferTimer = 0.13;
    }
    if (key === 'e') {
      this.tryInteract();
    }
    if (key === '1' && this.combat.rightWeapon !== 'sword') {
      this.combat.rightWeapon = 'sword';
      this.syncWeaponVisibility();
      this.pushHudSnapshot();
    }
    if (key === '2' && this.progression.hasMace && this.combat.rightWeapon !== 'mace') {
      this.combat.rightWeapon = 'mace';
      this.syncWeaponVisibility();
      this.pushHudSnapshot();
    }
    if (key === '3' && this.progression.hasMagicStaff && this.combat.rightWeapon !== 'staff') {
      this.combat.rightWeapon = 'staff';
      this.syncWeaponVisibility();
      this.pushHudSnapshot();
    }
    if (key === 'm') {
      this.toggleMute();
    }

    if (e.shiftKey || key === 'shift') {
      this.pressedKeys.add('shift');
    }
    this.pressedKeys.add(key);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    const key = e.key.toLowerCase();
    this.pressedKeys.delete(key);
    if (key === 'shift' || !e.shiftKey) {
      this.pressedKeys.delete('shift');
      this.sprintLockedUntilRelease = false;
    }
    if (
      this.isPlayableActive() &&
      (key === ' ' || e.code === 'Space') &&
      this.playerVel.y > 2.5 &&
      !this.combat.isFallingInPit
    ) {
      this.playerVel.y *= 0.45;
    }
  };

  private isCurrentlySprinting(): boolean {
    const intent = getMovementIntent(this.pressedKeys, this.keyboardLayout);
    const hasMoveInput = intent.forward !== 0 || intent.strafe !== 0;
    return resolveSprintAndBlock({
      shiftHeld: this.pressedKeys.has('shift'),
      sprintLockedUntilRelease: this.sprintLockedUntilRelease,
      hasMoveInput,
      wantsBlock: this.leftMouseHeld,
      isFallingInPit: this.combat.isFallingInPit,
    }).isSprinting;
  }

  private onMouseDown = (e: MouseEvent) => {
    if (this.isFreecamActive()) {
      this.freecamCanvasMouseDown = true;
      this.pointerDownClientX = e.clientX;
      this.pointerDownClientY = e.clientY;
      this.pointerMovedDist = 0;

      if (e.button === 2) {
        e.preventDefault();
        this.isFreecamLook = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        return;
      }

      if (e.button === 0) {
        const rect = this.renderer.domElement.getBoundingClientRect();
        const normX = (e.clientX - rect.left) / Math.max(1, rect.width);
        const normY = (e.clientY - rect.top) / Math.max(1, rect.height);

        // 1. Check 3D XYZ gizmo handles first when an entity is selected
        if (
          this.selectedEntity &&
          this.xyzGizmo.group.visible &&
          (this.editorTool === 'select' || this.editorTool === 'move')
        ) {
          const hitAxis = this.pickGizmoAxisAtNorm(normX, normY);
          if (hitAxis) {
            this.activeGizmoAxis = hitAxis;
            this.xyzGizmo.setHoveredAxis(hitAxis);
            this.isDraggingEntity = true;
            this.gizmoDragStartPos = { ...this.selectedEntity.position };
            this.gizmoDragStartAnchor.copy(this.xyzGizmo.group.position);
            this.gizmoDragStartAxisT = this.computeGizmoAxisT(
              normX,
              normY,
              this.gizmoDragStartAnchor,
              hitAxis,
            );
            this.renderer.domElement.style.cursor = 'grabbing';
            return;
          }
        }

        if (this.editorTool === 'move') {
          if (!this.selectedEntity || !this.isSelectedEntityAtNorm(normX, normY)) {
            this.pickEditorEntityAtNorm(normX, normY);
          }
          if (this.selectedEntity) {
            this.isDraggingEntity = true;
            this.dragEntityYPlane = this.selectedEntity.position.y;
            this.dragPlane.set(new THREE.Vector3(0, 1, 0), -this.dragEntityYPlane);
          }
          return;
        }

        if (this.editorTool === 'select') {
          if (this.selectedEntity && this.isSelectedEntityAtNorm(normX, normY)) {
            this.isDraggingEntity = true;
            this.dragEntityYPlane = this.selectedEntity.position.y;
            this.dragPlane.set(new THREE.Vector3(0, 1, 0), -this.dragEntityYPlane);
          } else {
            this.isFreecamLook = true;
            this.lastPointerX = e.clientX;
            this.lastPointerY = e.clientY;
          }
        }
      }
      return;
    }

    if (!this.isPlayableActive()) return;
    if (!this.pointerLocked && document.pointerLockElement !== this.renderer.domElement) {
      this.renderer.domElement.requestPointerLock?.();
      this.isDraggingLook = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }

    // Left mouse button (0) = Left hand (Shield) — disabled while sprinting
    if (e.button === 0) {
      this.leftMouseHeld = true;
      this.combat.isBlocking = !this.isCurrentlySprinting();
    }
    // Right mouse button (2) = Right hand (Sword / Mace / Magic Staff)
    if (e.button === 2) {
      this.triggerRightHandAction();
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (this.isFreecamActive()) {
      const validCanvasInteraction =
        this.freecamCanvasMouseDown && e.target === this.renderer.domElement;
      const wasClick = this.pointerMovedDist <= 5;
      const wasDragging = this.isDraggingEntity;
      this.isFreecamLook = false;
      this.isDraggingEntity = false;
      this.activeGizmoAxis = null;
      this.freecamCanvasMouseDown = false;
      this.renderer.domElement.style.cursor = '';

      if (validCanvasInteraction && e.button === 0 && wasClick && !wasDragging) {
        const rect = this.renderer.domElement.getBoundingClientRect();
        const normX = (e.clientX - rect.left) / Math.max(1, rect.width);
        const normY = (e.clientY - rect.top) / Math.max(1, rect.height);
        if (normX >= 0 && normX <= 1 && normY >= 0 && normY <= 1) {
          if (this.editorTool === 'place_player') {
            this.placePlayerSpawnAtNorm(normX, normY);
          } else if (this.editorTool === 'select' || this.editorTool === 'move') {
            this.pickEditorEntityAtNorm(normX, normY);
          }
        }
      }
      return;
    }

    if (e.button === 0) {
      this.leftMouseHeld = false;
      this.combat.isBlocking = false;
      this.isDraggingLook = false;
    }
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.isFreecamActive()) {
      if (this.isDraggingEntity && this.selectedEntity) {
        const dx = e.clientX - this.pointerDownClientX;
        const dy = e.clientY - this.pointerDownClientY;
        this.pointerMovedDist = Math.max(this.pointerMovedDist, Math.hypot(dx, dy));
        const rect = this.renderer.domElement.getBoundingClientRect();
        const normX = THREE.MathUtils.clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0.02, 0.98);
        const normY = THREE.MathUtils.clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0.02, 0.98);

        if (this.activeGizmoAxis) {
          const curT = this.computeGizmoAxisT(
            normX,
            normY,
            this.gizmoDragStartAnchor,
            this.activeGizmoAxis,
          );
          const deltaT = Math.round((curT - this.gizmoDragStartAxisT) * 4) / 4;
          const nextX =
            Math.round((this.gizmoDragStartPos.x + (this.activeGizmoAxis === 'x' ? deltaT : 0)) * 100) /
            100;
          const nextY =
            Math.round((this.gizmoDragStartPos.y + (this.activeGizmoAxis === 'y' ? deltaT : 0)) * 100) /
            100;
          const nextZ =
            Math.round((this.gizmoDragStartPos.z + (this.activeGizmoAxis === 'z' ? deltaT : 0)) * 100) /
            100;
          this.moveSelectedEntityTo(nextX, nextY, nextZ);
          return;
        }

        this.raycaster.setFromCamera(new THREE.Vector2(normX * 2 - 1, -(normY * 2 - 1)), this.camera);
        if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragHitPoint)) {
          const sx = Math.round(this.dragHitPoint.x * 4) / 4;
          const sz = Math.round(this.dragHitPoint.z * 4) / 4;
          this.moveSelectedEntityTo(sx, this.dragEntityYPlane, sz);
        }
        return;
      }
      if (!this.isFreecamLook) {
        if (this.xyzGizmo.group.visible && e.target === this.renderer.domElement) {
          const rect = this.renderer.domElement.getBoundingClientRect();
          const normX = (e.clientX - rect.left) / Math.max(1, rect.width);
          const normY = (e.clientY - rect.top) / Math.max(1, rect.height);
          const hoverAxis = this.pickGizmoAxisAtNorm(normX, normY);
          this.xyzGizmo.setHoveredAxis(hoverAxis);
          this.renderer.domElement.style.cursor = hoverAxis ? 'grab' : '';
        } else {
          this.xyzGizmo.setHoveredAxis(null);
          this.renderer.domElement.style.cursor = '';
        }
        return;
      }
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.pointerMovedDist += Math.hypot(dx, dy);
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.freecamYaw -= dx * 0.0045;
      this.freecamPitch = THREE.MathUtils.clamp(this.freecamPitch - dy * 0.0045, -1.45, 1.45);
      return;
    }

    if (!this.isPlayableActive()) return;
    if (this.pointerLocked) {
      if (this.ignoreNextMouseMove) {
        this.ignoreNextMouseMove = false;
        return;
      }
      const mx = THREE.MathUtils.clamp(e.movementX, -80, 80);
      const my = THREE.MathUtils.clamp(e.movementY, -80, 80);
      const sens = 0.0024;
      this.yaw -= mx * sens;
      this.pitch = THREE.MathUtils.clamp(this.pitch - my * sens, -1.35, 1.35);
    } else if (this.isDraggingLook) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.yaw -= dx * 0.004;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.004, -1.35, 1.35);
    }
  };

  private onWheel = (e: WheelEvent) => {
    if (this.isFreecamActive()) {
      e.preventDefault();
      // Zoom/dolly forward/backward along camera look direction in freecam
      _v1.set(0, 0, -1).applyEuler(new THREE.Euler(this.freecamPitch, this.freecamYaw, 0, 'YXZ'));
      const step = e.deltaY < 0 ? 1.8 : -1.8;
      this.freecamPos.addScaledVector(_v1, step);
      return;
    }
    if (!this.isPlayableActive()) return;
    e.preventDefault();
    const next = cycleRightWeapon(
      this.combat.rightWeapon,
      this.progression.hasMagicStaff,
      e.deltaY,
      this.progression.hasMace,
    );
    if (next !== this.combat.rightWeapon) {
      this.combat.rightWeapon = next;
      this.syncWeaponVisibility();
      this.sound.playPageRead();
      this.showBanner(
        next === 'staff'
          ? 'Bâton Magique équipé'
          : next === 'mace'
          ? 'Massue Lourde équipée'
          : 'Épée équipée',
        1.8,
      );
      this.pushHudSnapshot();
    }
  };

  private syncWeaponVisibility() {
    this.swordRig.visible = this.combat.rightWeapon === 'sword';
    this.maceRig.visible = this.combat.rightWeapon === 'mace';
    this.staffRig.visible = this.combat.rightWeapon === 'staff';
  }

  private resetWorldPropsAndProgression() {
    this.progression = createInitialProgression();
    this.combat = createInitialPlayerCombat();
    if (this.levelData.startingWeapon === 'staff') {
      this.progression.hasMagicStaff = true;
      this.combat.rightWeapon = 'staff';
      this.combat.mana = this.combat.maxMana;
    } else if (this.levelData.startingWeapon === 'mace') {
      this.progression.hasMace = true;
      this.combat.rightWeapon = 'mace';
    }
    this.resetInputStates();
    this.drawbridgeAngle = -Math.PI * 0.47;
    this.leverAngle = -0.55;
    this.chestLidAngle = 0;
    this.world.drawbridgePivot.rotation.x = this.drawbridgeAngle;
    this.world.leverGroup.userData.armPivot.rotation.x = this.leverAngle;
    this.world.chestGroup.userData.lidPivot.rotation.x = 0;
    this.world.chestGroup.userData.glowOrb.visible = false;
    this.world.bouldersGroup.visible = true;
    this.world.bossSealMesh.visible = true;
    this.world.courtyardBrazier.userData.flameGroup.visible = false;
    this.world.courtyardBrazier.userData.light.intensity = 0;
    if (this.world.macePedestal.userData.maceObj) {
      this.world.macePedestal.userData.maceObj.visible = !this.progression.hasMace;
    }
    for (const [, m] of this.world.bookMeshes) {
      m.position.x = 26.35;
    }
    this.rebuildCustomPropsAndColliders();
    this.syncWeaponVisibility();
    this.spawnAllEnemies();
  }

  public startGame() {
    this.resetWorldPropsAndProgression();
    this.playerPos.set(
      this.levelData.playerSpawn.x,
      this.levelData.playerSpawn.y,
      this.levelData.playerSpawn.z,
    );
    this.playerVel.set(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0;
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.elapsedSec = 0;
    this.drawbridgeHintShown = false;
    this.sound.startExplorationMusic();
    this.showBanner('Grand Pont — Sautez à droite vers le sentier pour trouver le levier du pont-levis', 4.5);
    this.pushHudSnapshot();
  }

  public startEditor() {
    this.levelData = loadSavedLevelData();
    this.resetWorldPropsAndProgression();
    this.phase = 'editor';
    this.editorMode = 'freecam';
    this.editorTool = 'select';
    this.selectedEntity = null;
    this.selectionBoxHelper.visible = false;
    this.freecamPos.set(
      this.levelData.playerSpawn.x,
      this.levelData.playerSpawn.y + 6.8,
      this.levelData.playerSpawn.z + 10.5,
    );
    this.freecamYaw = 0;
    this.freecamPitch = -0.35;
    document.body.dataset.state = 'editor';
    this.sound.pauseExplorationMusic();
    this.showBanner('Éditeur de Niveau — Clic droit pour tourner · ZQSD/Espace/C voler · E Marqueur · R Dessin', 4.5);
    this.pushHudSnapshot();
  }

  public setEditorMode(mode: EditorMode) {
    if (this.phase !== 'editor' || this.editorMode === mode) return;
    this.resetInputStates();
    if (mode === 'playtest') {
      this.combat = createInitialPlayerCombat();
      this.progression = createInitialProgression();
      if (this.levelData.startingWeapon === 'staff') {
        this.progression.hasMagicStaff = true;
        this.combat.rightWeapon = 'staff';
        this.combat.mana = this.combat.maxMana;
      } else if (this.levelData.startingWeapon === 'mace') {
        this.progression.hasMace = true;
        this.combat.rightWeapon = 'mace';
      }
      if (this.world.macePedestal.userData.maceObj) {
        this.world.macePedestal.userData.maceObj.visible = !this.progression.hasMace;
      }
      this.playerPos.set(
        this.levelData.playerSpawn.x,
        this.levelData.playerSpawn.y + 0.05,
        this.levelData.playerSpawn.z,
      );
      this.playerVel.set(0, 0, 0);
      this.yaw = this.freecamYaw;
      this.pitch = 0;
      this.selectedEntity = null;
      this.selectionBoxHelper.visible = false;
      this.spawnAllEnemies();
      this.syncWeaponVisibility();
      this.editorMode = 'playtest';
      this.sound.startExplorationMusic();
      this.showBanner('Mode Test Joueur — Appuyez sur Tab pour revenir en caméra libre', 3.5);
    } else {
      document.exitPointerLock?.();
      this.sound.pauseExplorationMusic();
      this.editorMode = 'freecam';
      this.freecamPos.set(this.playerPos.x, this.playerPos.y + 3.2, this.playerPos.z + 4.0);
      this.freecamYaw = this.yaw;
      this.freecamPitch = -0.25;
      this.spawnAllEnemies();
      this.showBanner('Caméra libre — Glissez-déposez des ennemis ou props depuis la palette', 3.0);
    }
    this.pushHudSnapshot();
  }

  public setEditorTool(tool: EditorTool) {
    this.editorTool = tool;
    this.pushHudSnapshot();
  }

  public setEditorStartingWeapon(weapon: RightHandWeapon) {
    this.levelData.startingWeapon = weapon;
    if (this.phase === 'editor' && this.editorMode === 'playtest') {
      this.progression.hasMagicStaff = weapon === 'staff';
      this.progression.hasMace = weapon === 'mace';
      this.combat.rightWeapon = weapon;
      if (weapon === 'staff') this.combat.mana = this.combat.maxMana;
      this.syncWeaponVisibility();
    }
    this.pushHudSnapshot();
  }

  public getEditorAnnotations(): { markers: EditorMarker[]; strokes: EditorStroke[] } {
    return {
      markers: this.levelData.markers,
      strokes: this.levelData.strokes,
    };
  }

  public addEditorMarker(x: number, y: number, label?: string) {
    this.levelData.markers = [
      ...this.levelData.markers,
      { id: `mk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, x, y, label },
    ];
  }

  public removeEditorMarker(id: string) {
    this.levelData.markers = this.levelData.markers.filter((m) => m.id !== id);
  }

  public addEditorStroke(stroke: EditorStroke) {
    if (stroke.points.length < 2) return;
    this.levelData.strokes = [...this.levelData.strokes, stroke];
  }

  public undoLastAnnotation() {
    if (this.levelData.strokes.length > 0) {
      this.levelData.strokes = this.levelData.strokes.slice(0, -1);
    } else if (this.levelData.markers.length > 0) {
      this.levelData.markers = this.levelData.markers.slice(0, -1);
    }
  }

  public clearEditorAnnotations() {
    this.levelData.markers = [];
    this.levelData.strokes = [];
  }

  private raycastWorldSurface(
    normX: number,
    normY: number,
  ): { hit: boolean; point: THREE.Vector3; normal: THREE.Vector3 } {
    const ndcX = normX * 2 - 1;
    const ndcY = -(normY * 2 - 1);
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);

    const targets = [...this.world.terrainMeshes, ...this.propTerrainMeshes];
    const hits = this.raycaster.intersectObjects(targets, true);
    if (hits.length > 0) {
      const h = hits[0];
      const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
      return { hit: true, point: h.point.clone(), normal: n };
    }

    // Fallback plane y = 0 or forward ray
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const pt = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(plane, pt) && pt.distanceTo(this.camera.position) < 60) {
      return { hit: false, point: pt, normal: new THREE.Vector3(0, 1, 0) };
    }
    const fallback = this.raycaster.ray.origin.clone().addScaledVector(this.raycaster.ray.direction, 12);
    return { hit: false, point: fallback, normal: new THREE.Vector3(0, 1, 0) };
  }

  public dropEditorItemAtClientPos(
    category: 'enemy' | 'prop' | 'player',
    kind: string,
    clientX: number,
    clientY: number,
  ) {
    if (this.phase !== 'editor') return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const normX = THREE.MathUtils.clamp((clientX - rect.left) / Math.max(1, rect.width), 0.02, 0.98);
    const normY = THREE.MathUtils.clamp((clientY - rect.top) / Math.max(1, rect.height), 0.02, 0.98);

    if (category === 'player') {
      this.placePlayerSpawnAtNorm(normX, normY);
      return;
    }

    if (category === 'prop') {
      const propKind = kind as PropKind;
      const surf = this.raycastWorldSurface(normX, normY);
      const meta = getPropMeta(propKind);
      const pos = surf.point.clone();
      // If dropped on a vertical wall face, offset outward by half-width so blocks align cleanly
      if (surf.hit && Math.abs(surf.normal.y) < 0.45) {
        pos.x += surf.normal.x * meta.halfW;
        pos.z += surf.normal.z * meta.halfD;
      }
      const snapped: Vec3 = {
        x: Math.round(pos.x * 4) / 4,
        y: Math.round(pos.y * 4) / 4,
        z: Math.round(pos.z * 4) / 4,
      };
      const id = `prop_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      this.levelData.props.push({
        id,
        kind: propKind,
        position: snapped,
        rotationY: 0,
        scale: 1,
      });
      this.rebuildCustomPropsAndColliders();
      this.selectPropById(id);
      this.showBanner(`${meta.label} posé sur le niveau`, 2.0);
      this.pushHudSnapshot();
      return;
    }

    if (category === 'enemy') {
      const enemyKind = kind as EnemyKind;
      const meta = getEnemyMeta(enemyKind);
      const surf = this.raycastWorldSurface(normX, normY);
      let pos: Vec3;
      if (isAerialEnemy(enemyKind)) {
        // Aerial enemies (Corbeau, Chauve-souris) do NOT snap to ground — float in air!
        if (surf.hit && surf.point.distanceTo(this.camera.position) < 26) {
          pos = {
            x: Math.round(surf.point.x * 4) / 4,
            y: Math.round((surf.point.y + 2.2) * 4) / 4,
            z: Math.round(surf.point.z * 4) / 4,
          };
        } else {
          const ndcX = normX * 2 - 1;
          const ndcY = -(normY * 2 - 1);
          this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
          const airPt = this.raycaster.ray.origin.clone().addScaledVector(this.raycaster.ray.direction, 11);
          pos = {
            x: Math.round(airPt.x * 4) / 4,
            y: Math.round(airPt.y * 4) / 4,
            z: Math.round(airPt.z * 4) / 4,
          };
        }
      } else {
        // Ground enemies (Squelette, Limace, Mini-Boss) snap onto the terrain surface!
        pos = {
          x: Math.round(surf.point.x * 4) / 4,
          y: Math.round(surf.point.y * 4) / 4,
          z: Math.round(surf.point.z * 4) / 4,
        };
      }
      const id = `enemy_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      this.levelData.customEnemies.push({ id, kind: enemyKind, position: pos });
      this.spawnAllEnemies();
      this.selectEnemyById(id);
      this.showBanner(`${meta.label} ajouté (${meta.aerial ? 'aérien' : 'aimanté au sol'})`, 2.2);
      this.pushHudSnapshot();
    }
  }

  private placePlayerSpawnAtNorm(normX: number, normY: number) {
    const surf = this.raycastWorldSurface(normX, normY);
    this.levelData.playerSpawn = {
      x: Math.round(surf.point.x * 4) / 4,
      y: Math.round(surf.point.y * 4) / 4,
      z: Math.round(surf.point.z * 4) / 4,
    };
    this.spawnMarkerGroup.position.set(
      this.levelData.playerSpawn.x,
      this.levelData.playerSpawn.y,
      this.levelData.playerSpawn.z,
    );
    this.editorTool = 'select';
    this.showBanner('Point de départ du joueur déplacé ici !', 2.4);
    this.pushHudSnapshot();
  }

  private pickGizmoAxisAtNorm(normX: number, normY: number): 'x' | 'y' | 'z' | null {
    if (!this.xyzGizmo.group.visible) return null;
    this.raycaster.setFromCamera(new THREE.Vector2(normX * 2 - 1, -(normY * 2 - 1)), this.camera);
    const hits = this.raycaster.intersectObjects(this.xyzGizmo.hitTargets, false);
    if (hits.length > 0) {
      const axis = hits[0].object.userData.gizmoAxis as 'x' | 'y' | 'z' | undefined;
      if (axis) return axis;
    }
    return null;
  }

  private computeGizmoAxisT(
    normX: number,
    normY: number,
    anchorPos: THREE.Vector3,
    axis: 'x' | 'y' | 'z',
  ): number {
    this.raycaster.setFromCamera(new THREE.Vector2(normX * 2 - 1, -(normY * 2 - 1)), this.camera);
    const u = this.raycaster.ray.direction;
    const v = _v1.set(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0);
    const w0 = _v2.copy(this.raycaster.ray.origin).sub(anchorPos);
    const b = u.dot(v);
    const d = u.dot(w0);
    const e = v.dot(w0);
    const denom = 1 - b * b;
    if (denom < 0.02) return 0;
    return (e - b * d) / denom;
  }

  private updateGizmoTransform() {
    const show = this.isFreecamActive() && this.selectedEntity !== null;
    this.xyzGizmo.group.visible = show;
    if (!show || !this.selectedEntity) return;

    const p = this.selectedEntity.position;
    let ay = p.y + 0.85;
    if (this.selectedEntity.type === 'prop') {
      ay = p.y + 0.55;
    } else if (this.selectedEntity.type === 'world') {
      const entry = this.world.worldObjects.find((w) => w.id === this.selectedEntity?.id);
      if (entry && entry.object.visible) {
        const box = new THREE.Box3().setFromObject(entry.object);
        if (!box.isEmpty()) {
          box.getCenter(_v1);
          this.xyzGizmo.group.position.copy(_v1);
          const dist = this.camera.position.distanceTo(this.xyzGizmo.group.position);
          this.xyzGizmo.group.scale.setScalar(THREE.MathUtils.clamp(dist * 0.13, 0.75, 3.4));
          return;
        }
      }
    }
    this.xyzGizmo.group.position.set(p.x, ay, p.z);
    const dist = this.camera.position.distanceTo(this.xyzGizmo.group.position);
    this.xyzGizmo.group.scale.setScalar(THREE.MathUtils.clamp(dist * 0.13, 0.75, 3.4));
  }

  private isSelectedEntityAtNorm(normX: number, normY: number): boolean {
    if (!this.selectedEntity) return false;
    this.raycaster.setFromCamera(new THREE.Vector2(normX * 2 - 1, -(normY * 2 - 1)), this.camera);
    if (this.selectedEntity.type === 'enemy') {
      const target = this.enemies.find((e) => e.spec.id === this.selectedEntity?.id);
      if (!target) return false;
      return this.raycaster.intersectObject(target.group, true).length > 0;
    }
    if (this.selectedEntity.type === 'prop') {
      const mesh = this.customPropMeshes.get(this.selectedEntity.id);
      if (!mesh) return false;
      return this.raycaster.intersectObject(mesh, true).length > 0;
    }
    if (this.selectedEntity.type === 'spawn') {
      return this.raycaster.intersectObject(this.spawnMarkerGroup, true).length > 0;
    }
    if (this.selectedEntity.type === 'world') {
      const entry = this.world.worldObjects.find((w) => w.id === this.selectedEntity?.id);
      if (!entry || !entry.object.visible) return false;
      return this.raycaster.intersectObject(entry.object, true).length > 0;
    }
    return false;
  }

  private pickEditorEntityAtNorm(normX: number, normY: number) {
    const ndcX = normX * 2 - 1;
    const ndcY = -(normY * 2 - 1);
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);

    const enemyGroups = this.enemies.map((e) => e.group);
    const enemyHits = this.raycaster.intersectObjects(enemyGroups, true);
    if (enemyHits.length > 0) {
      const id = enemyHits[0].object.userData.editorEnemyId as string | undefined;
      if (id) {
        this.selectEnemyById(id);
        this.pushHudSnapshot();
        return;
      }
    }

    const propHits = this.raycaster.intersectObjects(this.propTerrainMeshes, true);
    if (propHits.length > 0) {
      const id = propHits[0].object.userData.editorPropId as string | undefined;
      if (id) {
        this.selectPropById(id);
        this.pushHudSnapshot();
        return;
      }
    }

    if (this.spawnMarkerGroup.visible) {
      const spawnHits = this.raycaster.intersectObject(this.spawnMarkerGroup, true);
      if (spawnHits.length > 0) {
        this.selectSpawnMarker();
        this.pushHudSnapshot();
        return;
      }
    }

    const worldTargets = this.world.worldObjects.filter((w) => w.object.visible).map((w) => w.object);
    const worldHits = this.raycaster.intersectObjects(worldTargets, true);
    if (worldHits.length > 0) {
      const id = worldHits[0].object.userData.editorWorldId as string | undefined;
      if (id) {
        this.selectWorldObjectById(id);
        this.pushHudSnapshot();
        return;
      }
    }

    this.selectedEntity = null;
    this.selectionBoxHelper.visible = false;
    this.pushHudSnapshot();
  }

  private selectEnemyById(id: string) {
    const found = this.enemies.find((e) => e.spec.id === id);
    if (!found) return;
    this.selectedEntity = {
      type: 'enemy',
      id,
      kind: found.spec.kind,
      isDefault: Boolean(found.spec.isDefault),
      position: { x: found.pos.x, y: found.pos.y, z: found.pos.z },
      rotationY: found.yaw,
    };
    this.selectionBoxHelper.setFromObject(found.group);
    this.selectionBoxHelper.visible = true;
  }

  private selectPropById(id: string) {
    const prop = this.levelData.props.find((p) => p.id === id);
    const mesh = this.customPropMeshes.get(id);
    if (!prop || !mesh) return;
    this.selectedEntity = {
      type: 'prop',
      id,
      kind: prop.kind,
      position: { ...prop.position },
      rotationY: prop.rotationY,
      scale: prop.scale || 1,
    };
    this.selectionBoxHelper.setFromObject(mesh);
    this.selectionBoxHelper.visible = true;
  }

  private selectSpawnMarker() {
    this.selectedEntity = {
      type: 'spawn',
      id: 'player_spawn',
      position: { ...this.levelData.playerSpawn },
    };
    this.selectionBoxHelper.setFromObject(this.spawnMarkerGroup);
    this.selectionBoxHelper.visible = true;
  }

  private selectWorldObjectById(id: string) {
    const entry = this.world.worldObjects.find((w) => w.id === id);
    if (!entry) return;
    const ov = this.levelData.worldObjectOverrides[id];
    const pos = {
      x: entry.basePos.x + (ov?.dx ?? 0),
      y: entry.basePos.y + (ov?.dy ?? 0),
      z: entry.basePos.z + (ov?.dz ?? 0),
    };
    this.selectedEntity = {
      type: 'world',
      id: entry.id,
      label: entry.label,
      position: pos,
      rotationY: ov?.rotationY ?? 0,
      scale: ov?.scale ?? 1,
    };
    this.selectionBoxHelper.setFromObject(entry.object);
    this.selectionBoxHelper.visible = true;
  }

  private moveSelectedEntityTo(x: number, y: number, z: number) {
    if (!this.selectedEntity) return;
    if (this.selectedEntity.type === 'enemy') {
      const { id, isDefault } = this.selectedEntity;
      if (isDefault) {
        this.levelData.enemyPositions[id] = { x, y, z };
      } else {
        const custom = this.levelData.customEnemies.find((e) => e.id === id);
        if (custom) custom.position = { x, y, z };
      }
      const active = this.enemies.find((e) => e.spec.id === id);
      if (active) {
        active.pos.set(x, y, z);
        active.spec.position = { x, y, z };
        active.group.position.set(x, y, z);
        this.selectionBoxHelper.setFromObject(active.group);
      }
      this.selectedEntity = { ...this.selectedEntity, position: { x, y, z } };
      this.pushHudSnapshot();
      return;
    }

    if (this.selectedEntity.type === 'prop') {
      const prop = this.levelData.props.find((p) => p.id === this.selectedEntity!.id);
      if (!prop) return;
      prop.position = { x, y, z };
      this.rebuildCustomPropsAndColliders();
      this.selectPropById(prop.id);
      this.pushHudSnapshot();
      return;
    }

    if (this.selectedEntity.type === 'spawn') {
      this.levelData.playerSpawn = { x, y, z };
      this.spawnMarkerGroup.position.set(x, y, z);
      this.selectSpawnMarker();
      this.pushHudSnapshot();
      return;
    }

    if (this.selectedEntity.type === 'world') {
      const entry = this.world.worldObjects.find((w) => w.id === this.selectedEntity!.id);
      if (!entry) return;
      const prev = this.levelData.worldObjectOverrides[entry.id] ?? {
        dx: 0,
        dy: 0,
        dz: 0,
        rotationY: 0,
        scale: 1,
      };
      this.levelData.worldObjectOverrides[entry.id] = {
        ...prev,
        dx: Math.round((x - entry.basePos.x) * 100) / 100,
        dy: Math.round((y - entry.basePos.y) * 100) / 100,
        dz: Math.round((z - entry.basePos.z) * 100) / 100,
      };
      this.rebuildCustomPropsAndColliders();
      this.selectWorldObjectById(entry.id);
      this.pushHudSnapshot();
    }
  }

  public moveSelectedEntity(dx: number, dy: number, dz: number) {
    if (!this.selectedEntity) return;
    const p = this.selectedEntity.position;
    this.moveSelectedEntityTo(
      Math.round((p.x + dx) * 100) / 100,
      Math.round((p.y + dy) * 100) / 100,
      Math.round((p.z + dz) * 100) / 100,
    );
  }

  public rotateSelectedEntity(deltaRad: number) {
    if (!this.selectedEntity || this.selectedEntity.type === 'spawn') return;
    if (this.selectedEntity.type === 'enemy') {
      const { id, isDefault } = this.selectedEntity;
      const active = this.enemies.find((e) => e.spec.id === id);
      const nextRot = ((active?.yaw ?? this.selectedEntity.rotationY) + deltaRad) % (Math.PI * 2);
      if (isDefault) {
        this.levelData.enemyRotations[id] = nextRot;
      } else {
        const custom = this.levelData.customEnemies.find((e) => e.id === id);
        if (custom) custom.rotationY = nextRot;
      }
      if (active) {
        active.yaw = nextRot;
        active.spec.rotationY = nextRot;
        active.group.rotation.y = nextRot;
        this.selectionBoxHelper.setFromObject(active.group);
      }
      this.selectedEntity = { ...this.selectedEntity, rotationY: nextRot };
      this.pushHudSnapshot();
      return;
    }

    if (this.selectedEntity.type === 'prop') {
      const prop = this.levelData.props.find((p) => p.id === this.selectedEntity!.id);
      if (!prop) return;
      prop.rotationY = (prop.rotationY + deltaRad) % (Math.PI * 2);
      this.rebuildCustomPropsAndColliders();
      this.selectPropById(prop.id);
      this.pushHudSnapshot();
      return;
    }

    if (this.selectedEntity.type === 'world') {
      const entry = this.world.worldObjects.find((w) => w.id === this.selectedEntity!.id);
      if (!entry) return;
      const prev = this.levelData.worldObjectOverrides[entry.id] ?? {
        dx: 0,
        dy: 0,
        dz: 0,
        rotationY: 0,
        scale: 1,
      };
      this.levelData.worldObjectOverrides[entry.id] = {
        ...prev,
        rotationY: (prev.rotationY + deltaRad) % (Math.PI * 2),
      };
      this.rebuildCustomPropsAndColliders();
      this.selectWorldObjectById(entry.id);
      this.pushHudSnapshot();
    }
  }

  public scaleSelectedEntity(deltaScale: number) {
    if (!this.selectedEntity) return;
    if (this.selectedEntity.type === 'prop') {
      const prop = this.levelData.props.find((p) => p.id === this.selectedEntity!.id);
      if (!prop) return;
      prop.scale = THREE.MathUtils.clamp(Math.round(((prop.scale || 1) + deltaScale) * 100) / 100, 0.4, 4.0);
      this.rebuildCustomPropsAndColliders();
      this.selectPropById(prop.id);
      this.pushHudSnapshot();
      return;
    }
    if (this.selectedEntity.type === 'world') {
      const entry = this.world.worldObjects.find((w) => w.id === this.selectedEntity!.id);
      if (!entry) return;
      const prev = this.levelData.worldObjectOverrides[entry.id] ?? {
        dx: 0,
        dy: 0,
        dz: 0,
        rotationY: 0,
        scale: 1,
      };
      this.levelData.worldObjectOverrides[entry.id] = {
        ...prev,
        scale: THREE.MathUtils.clamp(Math.round(((prev.scale || 1) + deltaScale) * 100) / 100, 0.4, 4.0),
      };
      this.rebuildCustomPropsAndColliders();
      this.selectWorldObjectById(entry.id);
      this.pushHudSnapshot();
    }
  }

  public deleteSelectedEntity() {
    if (!this.selectedEntity) return;
    if (this.selectedEntity.type === 'enemy') {
      const { id, isDefault } = this.selectedEntity;
      if (isDefault) {
        if (!this.levelData.removedDefaultEnemyIds.includes(id)) {
          this.levelData.removedDefaultEnemyIds.push(id);
        }
        delete this.levelData.replacedDefaultEnemies[id];
        delete this.levelData.enemyPositions[id];
        delete this.levelData.enemyRotations[id];
      } else {
        this.levelData.customEnemies = this.levelData.customEnemies.filter((e) => e.id !== id);
      }
      this.selectedEntity = null;
      this.selectionBoxHelper.visible = false;
      this.spawnAllEnemies();
      this.showBanner('Ennemi supprimé', 1.8);
      this.pushHudSnapshot();
    } else if (this.selectedEntity.type === 'prop') {
      const { id } = this.selectedEntity;
      this.levelData.props = this.levelData.props.filter((p) => p.id !== id);
      this.selectedEntity = null;
      this.selectionBoxHelper.visible = false;
      this.rebuildCustomPropsAndColliders();
      this.showBanner('Élément supprimé', 1.8);
      this.pushHudSnapshot();
    } else if (this.selectedEntity.type === 'world') {
      const { id } = this.selectedEntity;
      const prev = this.levelData.worldObjectOverrides[id] ?? {
        dx: 0,
        dy: 0,
        dz: 0,
        rotationY: 0,
        scale: 1,
      };
      this.levelData.worldObjectOverrides[id] = { ...prev, deleted: true };
      this.selectedEntity = null;
      this.selectionBoxHelper.visible = false;
      this.rebuildCustomPropsAndColliders();
      this.showBanner('Objet du décor supprimé', 1.8);
      this.pushHudSnapshot();
    }
  }

  public replaceSelectedEnemy(newKind: EnemyKind) {
    if (!this.selectedEntity || this.selectedEntity.type !== 'enemy') return;
    const { id, isDefault, kind: oldKind } = this.selectedEntity;
    if (oldKind === newKind) return;

    if (isDefault) {
      this.levelData.replacedDefaultEnemies[id] = newKind;
      const curPos = this.levelData.enemyPositions[id];
      if (curPos) {
        if (!isAerialEnemy(oldKind) && isAerialEnemy(newKind)) curPos.y += 2.0;
        else if (isAerialEnemy(oldKind) && !isAerialEnemy(newKind)) curPos.y = Math.max(0, curPos.y - 2.0);
      }
    } else {
      const custom = this.levelData.customEnemies.find((e) => e.id === id);
      if (custom) {
        if (!isAerialEnemy(custom.kind) && isAerialEnemy(newKind)) {
          custom.position.y += 2.0;
        } else if (isAerialEnemy(custom.kind) && !isAerialEnemy(newKind)) {
          custom.position.y = Math.max(0, custom.position.y - 2.0);
        }
        custom.kind = newKind;
      }
    }
    this.spawnAllEnemies();
    this.selectEnemyById(id);
    this.showBanner(`Ennemi remplacé par : ${getEnemyMeta(newKind).label}`, 2.0);
    this.pushHudSnapshot();
  }

  public rotateSelectedProp() {
    this.rotateSelectedEntity(Math.PI / 4);
  }

  public saveEditorLevel(): string {
    saveLevelDataToStorage(this.levelData);
    this.showBanner('Niveau sauvegardé en JSON (localStorage) !', 2.8);
    this.pushHudSnapshot();
    return serializeLevelData(this.levelData);
  }

  public getExportLevelJson(): string {
    return serializeLevelData(this.levelData);
  }

  public importLevelJson(raw: string): boolean {
    const parsed = parseLevelData(raw);
    if (!parsed) {
      this.showBanner('JSON invalide — impossible de charger', 2.6);
      return false;
    }
    this.levelData = parsed;
    saveLevelDataToStorage(this.levelData);
    this.selectedEntity = null;
    this.selectionBoxHelper.visible = false;
    this.rebuildCustomPropsAndColliders();
    this.spawnAllEnemies();
    this.showBanner('Niveau JSON importé avec succès !', 2.8);
    this.pushHudSnapshot();
    return true;
  }

  public resetEditorLevel() {
    clearSavedLevelData();
    this.levelData = createDefaultLevelData();
    this.selectedEntity = null;
    this.selectionBoxHelper.visible = false;
    this.rebuildCustomPropsAndColliders();
    this.spawnAllEnemies();
    this.showBanner('Niveau réinitialisé par défaut', 2.4);
    this.pushHudSnapshot();
  }

  public pauseGame() {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    document.body.dataset.state = 'paused';
    this.sound.pauseExplorationMusic();
    this.resetInputStates();
    document.exitPointerLock?.();
    this.pushHudSnapshot();
  }

  public resumeGame() {
    if (this.phase !== 'paused') return;
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.sound.startExplorationMusic();
    this.resetInputStates();
    this.pushHudSnapshot();
  }

  public closeNote() {
    if (this.phase !== 'note') return;
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.pushHudSnapshot();
  }

  public returnToTitle() {
    this.phase = 'title';
    this.editorMode = 'freecam';
    this.selectedEntity = null;
    this.selectionBoxHelper.visible = false;
    document.body.dataset.state = 'title';
    this.sound.pauseExplorationMusic();
    this.resetInputStates();
    document.exitPointerLock?.();
    this.pushHudSnapshot();
  }

  public respawnFromDeath() {
    const res = respawnAtActiveCheckpoint(this.combat, this.progression);
    this.combat = res.combat;
    this.resetInputStates();
    this.playerPos.set(res.spawnPos.x, res.spawnPos.y, res.spawnPos.z);
    this.playerVel.set(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0;
    if (res.respawnEnemies) {
      this.spawnAllEnemies();
    }
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.sound.startExplorationMusic();
    this.sound.playCheckpoint();
    this.showBanner('Ressuscité au point de sauvegarde — Les ennemis sont revenus', 3.2);
    this.pushHudSnapshot();
  }

  public setKeyboardLayout(layout: KeyboardLayout) {
    this.keyboardLayout = layout;
    this.pushHudSnapshot();
  }

  public toggleMute() {
    this.sound.setMuted(!this.sound.isMuted());
    this.pushHudSnapshot();
  }

  private showBanner(msg: string, duration = 2.8) {
    this.bannerMessage = msg;
    this.bannerTimer = duration;
  }

  public triggerRightHandAction() {
    if (!this.isPlayableActive() || this.rightSwingCooldown > 0) return;

    const wasSprinting = this.isCurrentlySprinting();
    let triggeredLunge = false;

    const beginSprintLungeIfNeeded = () => {
      if (!wasSprinting) {
        this.isLungeStrike = false;
        this.lungeAnimActive = false;
        return;
      }
      const intent = getMovementIntent(this.pressedKeys, this.keyboardLayout);
      const dir = computeMoveDirectionXZ(intent, this.yaw);
      this.combat.isSprinting = false;
      this.sprintLockedUntilRelease = true;
      this.lungeDirX = dir.x;
      this.lungeDirZ = dir.z;
      this.lungeTimer = LUNGE_DURATION;
      this.isLungeStrike = true;
      this.lungeAnimActive = true;
      this.trauma = Math.min(1, this.trauma + 0.16);
      this.emitParticles(this.playerPos.x, this.playerPos.y + 0.4, this.playerPos.z, 10, 0xd9cfb8, 5.5, 0.32);
      triggeredLunge = true;
    };

    if (this.combat.rightWeapon === 'sword') {
      beginSprintLungeIfNeeded();
      this.rightSwingDuration = triggeredLunge ? 0.34 : 0.28;
      this.rightSwingTimer = this.rightSwingDuration;
      this.rightSwingCooldown = triggeredLunge ? 0.40 : 0.36;
      this.swordHitDelivered = false;
      this.sound.playSwordSwing();
      if (triggeredLunge) this.pushHudSnapshot();
    } else if (this.combat.rightWeapon === 'mace') {
      beginSprintLungeIfNeeded();
      this.rightSwingDuration = triggeredLunge ? 0.48 : 0.44;
      this.rightSwingTimer = this.rightSwingDuration;
      this.rightSwingCooldown = triggeredLunge ? 0.58 : 0.54;
      this.swordHitDelivered = false;
      this.sound.playMaceSwing();
      if (triggeredLunge) this.pushHudSnapshot();
    } else if (this.combat.rightWeapon === 'staff') {
      const cast = tryConsumeFireballMana(this.combat.mana, this.progression.hasMagicStaff);
      if (!cast.ok) {
        this.showBanner('Mana insuffisant !', 1.2);
        return;
      }
      beginSprintLungeIfNeeded();
      this.combat.mana = cast.nextMana;
      this.rightSwingDuration = 0.24;
      this.rightSwingTimer = 0.24;
      this.rightSwingCooldown = 0.42;
      this.spawnFireball();
      this.sound.playFireballCast();
      this.pushHudSnapshot();
    }
  }

  private spawnFireball() {
    const slot = this.fireballs.find((f) => !f.active);
    if (!slot) return;

    _v1.set(0, 0, -1).applyEuler(this.camera.rotation).normalize();
    slot.pos.copy(this.camera.position).addScaledVector(_v1, 0.7);
    slot.vel.copy(_v1).multiplyScalar(22);
    slot.life = 3.0;
    slot.active = true;
    slot.mesh.position.copy(slot.pos);
    slot.mesh.visible = true;
  }

  private explodeFireball(at: THREE.Vector3) {
    this.sound.playExplosion();
    this.trauma = Math.min(1, this.trauma + 0.45);
    this.emitParticles(at.x, at.y, at.z, 22, 0xff6a1a, 7.5, 0.55);

    // Check Mountain Blocking Boulders!
    if (!this.progression.bouldersDestroyed) {
      const boulderCenter = _v1.set(0, 1.8, 38.5);
      if (at.distanceTo(boulderCenter) < 6.8) {
        this.progression.bouldersDestroyed = true;
        this.world.bouldersGroup.visible = false;
        this.emitParticles(0, 2.0, 38.5, 28, 0x8a6ca8, 9.0, 0.85);
        this.showBanner('Les gros rochers explosent ! Le passage vers le Marais est ouvert !', 4.0);
        this.pushHudSnapshot();
      }
    }

    // AOE damage to enemies
    for (const enemy of this.enemies) {
      if (enemy.state === 'dead') continue;
      const dist = enemy.pos.distanceTo(at);
      if (dist < 4.8) {
        this.damageEnemy(enemy, 58, at);
      }
    }
  }

  private deliverSwordHit() {
    const isMace = this.combat.rightWeapon === 'mace';
    const wasLungeStrike = this.isLungeStrike;
    const reach = wasLungeStrike ? (isMace ? 4.4 : 4.2) : isMace ? 3.5 : 3.3;
    const damage = isMace
      ? wasLungeStrike
        ? MACE_LUNGE_DAMAGE
        : MACE_BASE_DAMAGE
      : wasLungeStrike
      ? SWORD_LUNGE_DAMAGE
      : SWORD_BASE_DAMAGE;
    const impactImpulse = computeMeleeImpactImpulse(isMace, wasLungeStrike);
    const knockbackForce = impactImpulse.enemy;
    this.isLungeStrike = false;
    _v1.set(0, 0, -1).applyEuler(new THREE.Euler(0, this.yaw, 0)).normalize();

    let hitSomething = false;
    for (const enemy of this.enemies) {
      if (enemy.state === 'dead') continue;
      _v2.copy(enemy.pos).sub(this.playerPos);
      _v2.y = 0;
      const horizDist = _v2.length();
      const dy = Math.abs((enemy.pos.y + 0.9) - (this.playerPos.y + 1.0));
      if (horizDist <= reach && dy < 2.2) {
        if (horizDist > 0.05) _v2.normalize();
        const dot = _v1.dot(_v2);
        if (dot > 0.28 || horizDist < 1.35) {
          this.damageEnemy(enemy, damage, this.playerPos, knockbackForce, isMace);
          hitSomething = true;
        }
      }
    }

    if (hitSomething) {
      // Physical impact reaction: a successful melee hit stops forward penetration and pushes both bodies apart.
      this.playerKnockbackX -= _v1.x * impactImpulse.player;
      this.playerKnockbackZ -= _v1.z * impactImpulse.player;
      if (wasLungeStrike) {
        this.lungeTimer = 0;
        this.lungeAnimActive = false;
      }
    }

    // Hint if swinging melee at mountain boulders
    if (!hitSomething && !this.progression.bouldersDestroyed) {
      const bPos = _v2.set(0, 1.5, 38.5);
      if (this.playerPos.distanceTo(bPos) < 5.5) {
        this.showBanner('Rochers trop durs pour cette arme — Il faudrait une boule de feu explosive !', 3.0);
      }
    }
  }

  private damageEnemy(
    enemy: ActiveEnemy,
    dmg: number,
    sourcePos: Vec3,
    knockbackForce = 5.5,
    heavyMaceHit = false,
  ) {
    enemy.hp -= dmg;
    enemy.hitFlashTimer = 0.07;
    this.hitstopTimer = heavyMaceHit ? 0.065 : 0.045;
    this.trauma = Math.min(1, this.trauma + (heavyMaceHit ? 0.26 : 0.18));
    if (heavyMaceHit) this.sound.playMaceHit();
    else this.sound.playSwordHit();
    this.emitParticles(enemy.pos.x, enemy.pos.y + 1.1, enemy.pos.z, heavyMaceHit ? 14 : 10, 0xffd28a, 4.5, 0.4);

    // Knockback
    _v1.set(enemy.pos.x - sourcePos.x, 0, enemy.pos.z - sourcePos.z);
    if (_v1.lengthSq() > 0.001) {
      const force = enemy.spec.kind === 'miniboss' ? knockbackForce * 0.45 : knockbackForce;
      _v1.normalize().multiplyScalar(force);
      enemy.vel.x = _v1.x;
      enemy.vel.z = _v1.z;
    }

    if (enemy.hp <= 0) {
      enemy.hp = 0;
      enemy.state = 'dead';
      enemy.deathTimer = 0.45;
      this.combat.kills += 1;
      this.sound.playEnemyDeath(enemy.spec.kind);
      const deathColor = enemy.spec.kind === 'fireslug' ? 0xff6a1a : enemy.spec.kind === 'crow' || enemy.spec.kind === 'bat' ? 0x5b4a68 : 0xe8d5b7;
      this.emitParticles(enemy.pos.x, enemy.pos.y + 1.0, enemy.pos.z, enemy.spec.kind === 'miniboss' ? 30 : 18, deathColor, 6.0, 0.55);

      if (enemy.spec.kind === 'miniboss' && !this.progression.miniBossDefeated) {
        this.progression.miniBossDefeated = true;
        this.progression.activeCheckpoint = 'courtyard';
        this.world.bossSealMesh.visible = false;
        this.world.courtyardBrazier.userData.flameGroup.visible = true;
        this.world.courtyardBrazier.userData.light.intensity = 3.5;
        this.sound.playKeyOrChest();
        this.showBanner("Gardien vaincu ! Brasero du Château activé & escaliers débloqués !", 4.5);
      }
      this.pushHudSnapshot();
    } else {
      this.sound.playEnemyHurt(enemy.spec.kind);
    }
  }

  private tryInteract() {
    const activeInteractables = this.interactables.filter((item) => {
      if (item.id === 'cp_courtyard' && !this.progression.miniBossDefeated) return false;
      if (item.id === 'drawbridge_lever' && this.progression.drawbridgeLowered) return false;
      if (item.id === 'upper_chest' && this.progression.chestOpened) return false;
      return true;
    });

    const target = findNearestInteractable(this.playerPos, activeInteractables);
    if (!target) return;

    if (target.kind === 'checkpoint' && target.checkpointId) {
      const res = restAtCheckpoint(this.combat, this.progression, target.checkpointId);
      this.combat = res.combat;
      this.progression = res.progression;
      if (res.respawnEnemies) this.spawnAllEnemies();
      this.sound.playCheckpoint();
      this.emitParticles(target.position.x, target.position.y + 0.5, target.position.z, 16, 0xffaa33, 4.0, 0.6);
      this.showBanner('Vie et Mana restaurés — Les ennemis vaincus réapparaissent', 3.0);
      this.pushHudSnapshot();
      return;
    }

    if (target.kind === 'lever') {
      this.progression.drawbridgeLowered = true;
      this.sound.playLeverAndBridge();
      this.trauma = 0.55;
      this.showBanner('Le pont-levis s’abat avec fracas ! L’accès au château est ouvert !', 4.0);
      this.pushHudSnapshot();
      return;
    }

    if (target.kind === 'note') {
      this.progression.hasReadNote = true;
      this.phase = 'note';
      document.body.dataset.state = 'note';
      this.resetInputStates();
      document.exitPointerLock?.();
      this.sound.playPageRead();
      this.pushHudSnapshot();
      return;
    }

    if (target.kind === 'book') {
      const bookMesh = this.world.bookMeshes.get(target.id);
      if (bookMesh) {
        bookMesh.position.x = 26.05; // Pull book out visually
      }
      if (target.bookColor === 'green') {
        if (!this.progression.hasChestKey) {
          this.progression.hasChestKey = true;
          this.sound.playKeyOrChest();
          this.showBanner('Vous retirez le livre vert et trouvez la Clé du Coffre !', 4.0);
        } else {
          this.showBanner('Vous avez déjà pris la clé derrière le livre vert.', 2.2);
        }
      } else {
        this.sound.playPageRead();
        this.showBanner('Rien derrière ce bouquin...', 1.8);
      }
      this.pushHudSnapshot();
      return;
    }

    if (target.kind === 'chest') {
      if (!this.progression.hasChestKey) {
        this.sound.playShieldBlock();
        this.showBanner('Le coffre est verrouillé. Cherchez un indice dans le château.', 3.2);
      } else {
        this.progression.chestOpened = true;
        this.progression.hasMagicStaff = true;
        this.combat.rightWeapon = 'staff';
        this.combat.mana = this.combat.maxMana;
        this.world.chestGroup.userData.glowOrb.visible = true;
        this.syncWeaponVisibility();
        this.sound.playKeyOrChest();
        this.emitParticles(0, 5.6, -77.4, 24, 0xff6622, 5.5, 0.7);
        this.showBanner('Bâton Magique obtenu ! Utilisez la molette pour changer d’arme (Épée / Bâton).', 4.8);
      }
      this.pushHudSnapshot();
      return;
    }

    if (target.kind === 'mace_pickup') {
      this.progression.hasMace = true;
      this.combat.rightWeapon = 'mace';
      if (this.world.macePedestal.userData.maceObj) {
        this.world.macePedestal.userData.maceObj.visible = false;
      }
      this.syncWeaponVisibility();
      this.sound.playKeyOrChest();
      this.emitParticles(target.position.x, target.position.y + 0.4, target.position.z, 22, 0xffcc44, 5.5, 0.7);
      this.showBanner('Massue Lourde obtenue ! Dégâts massifs · Molette pour changer d’arme.', 4.5);
      this.pushHudSnapshot();
      return;
    }

    if (target.kind === 'portal') {
      this.progression.hellRelicClaimed = true;
      this.sound.playKeyOrChest();
      this.phase = 'victory';
      document.body.dataset.state = 'gameover';
      this.resetInputStates();
      document.exitPointerLock?.();
      this.pushHudSnapshot();
    }
  }

  private emitParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    hex: number,
    speed: number,
    life: number,
  ) {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.x = x + (Math.random() - 0.5) * 0.4;
        p.y = y + (Math.random() - 0.5) * 0.4;
        p.z = z + (Math.random() - 0.5) * 0.4;
        p.vx = (Math.random() - 0.5) * speed;
        p.vy = Math.random() * speed * 0.8 + 1.0;
        p.vz = (Math.random() - 0.5) * speed;
        p.life = life * (0.7 + Math.random() * 0.5);
        p.maxLife = p.life;
        p.scale = 0.8 + Math.random() * 0.9;
        p.color.setHex(hex);
        spawned++;
      }
    }
  }

  private applyPlayerDamage(raw: number, isHazard = false, attackerPos?: Vec3) {
    if (!this.isPlayableActive() || this.combat.hp <= 0) return;
    const isFrontalHit =
      !isHazard && attackerPos
        ? isAttackFromFront(this.playerPos, this.yaw, attackerPos)
        : !isHazard;
    const blocked = !isHazard && this.combat.isBlocking && isFrontalHit;
    const actual = calculateIncomingDamage(raw, this.combat.isBlocking, isHazard, isFrontalHit);
    this.combat.hp = Math.max(0, this.combat.hp - actual);

    if (blocked) {
      this.sound.playShieldBlock();
      this.trauma = Math.min(1, this.trauma + 0.14);
      const shieldX = this.playerPos.x - Math.sin(this.yaw) * 0.72;
      const shieldZ = this.playerPos.z - Math.cos(this.yaw) * 0.72;
      this.emitParticles(shieldX, this.playerPos.y + 1.1, shieldZ, 14, 0xffe066, 5.2, 0.32);
      this.emitParticles(shieldX, this.playerPos.y + 1.0, shieldZ, 5, 0xfff6c8, 3.4, 0.22);
    } else {
      this.sound.playPlayerHurt();
      this.trauma = Math.min(1, this.trauma + 0.35);
      this.emitParticles(this.playerPos.x, this.playerPos.y + 1.15, this.playerPos.z, 8, 0xb3182d, 3.8, 0.34);
    }

    if (this.combat.hp <= 0) {
      this.sound.playDeath();
      if (this.phase === 'editor') {
        this.combat = createInitialPlayerCombat();
        if (this.levelData.startingWeapon === 'staff') {
          this.progression.hasMagicStaff = true;
          this.combat.rightWeapon = 'staff';
          this.combat.mana = this.combat.maxMana;
        } else if (this.levelData.startingWeapon === 'mace') {
          this.progression.hasMace = true;
          this.combat.rightWeapon = 'mace';
        }
        this.resetInputStates();
        this.playerPos.set(
          this.levelData.playerSpawn.x,
          this.levelData.playerSpawn.y + 0.05,
          this.levelData.playerSpawn.z,
        );
        this.playerVel.set(0, 0, 0);
        this.spawnAllEnemies();
        this.syncWeaponVisibility();
        this.showBanner('Mort en test — Réapparition au point de départ', 2.8);
      } else {
        this.phase = 'gameover';
        document.body.dataset.state = 'gameover';
        this.sound.pauseExplorationMusic();
        this.resetInputStates();
        document.exitPointerLock?.();
      }
    }
    this.pushHudSnapshot();
  }

  private updatePlayer(dt: number) {
    // Mana regeneration over time
    this.combat.mana = tickMana(
      this.combat.mana,
      this.combat.maxMana,
      this.progression.hasMagicStaff,
      dt,
    );

    // Handle 10-second Hell Pit free fall!
    if (this.combat.isFallingInPit) {
      this.combat.fallTimer -= dt;
      this.playerPos.x = THREE.MathUtils.damp(this.playerPos.x, 0, 4, dt);
      this.playerPos.z = THREE.MathUtils.damp(this.playerPos.z, 87, 4, dt);
      const progress = 1 - Math.max(0, this.combat.fallTimer) / HELL_PIT_FALL_DURATION;
      this.playerPos.y = THREE.MathUtils.lerp(0, -220, progress);
      this.playerVel.set(0, -22, 0);

      if (Math.random() < 0.6) {
        this.emitParticles(
          (Math.random() - 0.5) * 3.0,
          this.playerPos.y - 4,
          87 + (Math.random() - 0.5) * 3.0,
          2,
          0xff5522,
          2.0,
          0.5,
        );
      }

      if (this.combat.fallTimer <= 0) {
        this.combat.isFallingInPit = false;
        this.playerPos.set(0, -220, 87);
        this.playerVel.set(0, 0, 0);
        this.playerGrounded = true;
        this.trauma = 0.6;
        this.sound.playExplosion();
        this.showBanner('Les Profondeurs Infernales — Sautez d’îlot en îlot au-dessus de la lave !', 4.5);
        this.pushHudSnapshot();
      }
      return;
    }

    // Movement intent (AZERTY / QWERTY / Arrows) & Sprint / Shield exclusivity
    const intent = getMovementIntent(this.pressedKeys, this.keyboardLayout);
    const hasMoveInput = intent.forward !== 0 || intent.strafe !== 0;
    const sprintBlock = resolveSprintAndBlock({
      shiftHeld: this.pressedKeys.has('shift'),
      sprintLockedUntilRelease: this.sprintLockedUntilRelease,
      hasMoveInput,
      wantsBlock: this.leftMouseHeld,
      isFallingInPit: this.combat.isFallingInPit,
    });
    this.combat.isSprinting = sprintBlock.isSprinting;
    this.combat.isBlocking = sprintBlock.isBlocking;

    if (this.lungeTimer > 0) {
      this.lungeTimer = Math.max(0, this.lungeTimer - dt);
      const t = this.lungeTimer / LUNGE_DURATION;
      const lungeSpeed = THREE.MathUtils.lerp(WALK_SPEED, LUNGE_SPEED, t);
      this.playerVel.x = this.lungeDirX * lungeSpeed;
      this.playerVel.z = this.lungeDirZ * lungeSpeed;
      if (this.playerGrounded) {
        this.walkBobPhase += dt * lungeSpeed * 1.4;
      }
    } else {
      if (hasArrowMovementKey(this.pressedKeys)) {
        this.arrowHoldDuration = Math.min(4.0, this.arrowHoldDuration + dt);
      } else {
        this.arrowHoldDuration = 0;
      }
      const arrowBoost = hasArrowMovementKey(this.pressedKeys)
        ? computeArrowAccelerationMultiplier(this.arrowHoldDuration, 'player')
        : 1;
      const baseSpeed = this.combat.isSprinting
        ? SPRINT_SPEED
        : this.combat.isBlocking
        ? BLOCK_SPEED
        : WALK_SPEED;
      const speed = baseSpeed * arrowBoost;

      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);
      // Camera forward is (-sinY, -cosY), right is (cosY, -sinY)
      let moveX = -sinY * intent.forward + cosY * intent.strafe;
      let moveZ = -cosY * intent.forward - sinY * intent.strafe;
      const len = Math.hypot(moveX, moveZ);
      if (len > 0.001) {
        moveX = (moveX / len) * speed;
        moveZ = (moveZ / len) * speed;
        if (this.playerGrounded) {
          this.walkBobPhase += dt * len * (this.combat.isSprinting ? 1.55 : 1.45);
        }
      }

      this.playerVel.x = moveX;
      this.playerVel.z = moveZ;
    }

    this.playerVel.x += this.playerKnockbackX;
    this.playerVel.z += this.playerKnockbackZ;

    // Coyote time & jump buffer
    if (this.playerGrounded) this.coyoteTimer = 0.11;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);

    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.playerVel.y = 9.2;
      this.playerGrounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.sound.playJump();
    }

    const prevX = this.playerPos.x;
    const prevZ = this.playerPos.z;
    const wasGrounded = this.playerGrounded;
    const impactFallSpeed = Math.max(0, -this.playerVel.y);
    const res = resolvePlayerPhysics(
      this.playerPos,
      this.playerVel,
      dt,
      this.activeColliders,
      this.progression,
    );
    this.playerPos.set(res.pos.x, res.pos.y, res.pos.z);
    this.playerVel.set(res.vel.x, res.vel.y, res.vel.z);
    this.playerGrounded = res.grounded;

    const footSurface = getFootstepSurface(this.playerPos, this.combat.isFallingInPit);
    const horizontalTravel = Math.hypot(this.playerPos.x - prevX, this.playerPos.z - prevZ);
    if (this.playerGrounded && horizontalTravel > 0.005) {
      this.footstepDistanceAcc += horizontalTravel;
      const strideLength = this.combat.isSprinting ? 1.9 : this.combat.isBlocking ? 1.35 : 1.55;
      if (this.footstepDistanceAcc >= strideLength) {
        this.footstepDistanceAcc %= strideLength;
        const intensity = this.combat.isSprinting ? 1.25 : this.combat.isBlocking ? 0.68 : 1.0;
        this.sound.playFootstep(footSurface, intensity);
      }
    } else if (!this.playerGrounded) {
      this.footstepDistanceAcc = 0;
    }

    if (!wasGrounded && this.playerGrounded && impactFallSpeed > 4.5) {
      this.sound.playLanding(footSurface, impactFallSpeed);
      const dustColor = footSurface === 'grass' ? 0x6c7a42 : footSurface === 'mud' ? 0x4a3828 : footSurface === 'obsidian' ? 0x594a70 : 0x8d8794;
      this.emitParticles(this.playerPos.x, this.playerPos.y + 0.08, this.playerPos.z, 7, dustColor, 2.8, 0.32);
    }

    this.playerKnockbackX = THREE.MathUtils.damp(this.playerKnockbackX, 0, 9, dt);
    this.playerKnockbackZ = THREE.MathUtils.damp(this.playerKnockbackZ, 0, 9, dt);
    this.resolvePlayerEnemyOverlap();

    if (
      !this.drawbridgeHintShown &&
      !this.progression.drawbridgeLowered &&
      this.playerPos.x >= -4 &&
      this.playerPos.x <= 4 &&
      this.playerPos.z < -20
    ) {
      this.drawbridgeHintShown = true;
      this.showBanner('Pont-levis fermé ! Sautez sur la plateforme à droite (Est) et suivez le sentier jusqu’au levier.', 4.5);
    }

    // Check Cave Trap Pit entry
    if (isInCaveTrapPit(this.playerPos)) {
      this.combat.isFallingInPit = true;
      this.combat.fallTimer = HELL_PIT_FALL_DURATION;
      this.sound.playPitFallWhoosh();
      this.showBanner('Piège ! Vous tombez dans l’abîme infernal...', 4.0);
      this.pushHudSnapshot();
      return;
    }

    // Fall into abyss off bridge/sidepath or into the ocean -> lethal
    const hitOceanWater = isInOceanWater(this.playerPos);
    if ((this.playerPos.y < -18 && this.playerPos.y > -80) || hitOceanWater) {
      if (hitOceanWater) {
        this.sound.playSplash();
        this.emitParticles(this.playerPos.x, -7.65, this.playerPos.z, 24, 0x6fa8c8, 5.5, 0.6);
      }
      this.applyPlayerDamage(999, true);
      return;
    }

    // Lava floor hazard in Hell
    if (this.lavaBurnCooldown > 0) this.lavaBurnCooldown -= dt;
    if (isStandingInHellLava(this.playerPos, this.playerGrounded) && this.lavaBurnCooldown <= 0) {
      this.lavaBurnCooldown = 0.65;
      this.playerVel.y = 5.5; // Reflexive sear hop
      this.playerGrounded = false;
      this.sound.playLavaSizzle();
      this.emitParticles(this.playerPos.x, this.playerPos.y + 0.3, this.playerPos.z, 10, 0xff5500, 5.0, 0.4);
      this.applyPlayerDamage(24, true);
    }
  }

  private resolvePlayerEnemyOverlap() {
    for (const enemy of this.enemies) {
      if (enemy.state === 'dead') continue;
      const isAerial = enemy.spec.kind === 'crow' || enemy.spec.kind === 'bat';
      const isBoss = enemy.spec.kind === 'miniboss';
      const enemyRadius = isBoss ? 0.8 : enemy.spec.kind === 'fireslug' ? 0.65 : isAerial ? 0.5 : 0.48;
      const enemyHeight = isBoss ? 2.6 : enemy.spec.kind === 'fireslug' ? 1.1 : isAerial ? 0.75 : 1.85;
      if (this.playerPos.y + 1.75 <= enemy.pos.y || this.playerPos.y >= enemy.pos.y + enemyHeight) continue;

      let dx = this.playerPos.x - enemy.pos.x;
      let dz = this.playerPos.z - enemy.pos.z;
      let dist = Math.hypot(dx, dz);
      const minDist = PLAYER_RADIUS + enemyRadius;
      if (dist >= minDist) continue;
      if (dist < 0.001) {
        dx = Math.sin(this.yaw);
        dz = Math.cos(this.yaw);
        dist = 1;
      }
      const nx = dx / dist;
      const nz = dz / dist;
      const overlap = minDist - dist;
      this.playerPos.x += nx * overlap * 0.42;
      this.playerPos.z += nz * overlap * 0.42;

      const enemyDesired = {
        x: enemy.pos.x - nx * overlap * 0.58,
        y: enemy.pos.y,
        z: enemy.pos.z - nz * overlap * 0.58,
      };
      const enemyRes = resolveEnemyCollision(
        { x: enemy.pos.x, y: enemy.pos.y, z: enemy.pos.z },
        enemyDesired,
        enemyRadius,
        enemyHeight,
        this.activeColliders,
        this.progression,
        { isAerial, checkCliffEdge: !isAerial && enemy.spec.kind !== 'fireslug' },
      );
      enemy.pos.x = enemyRes.pos.x;
      enemy.pos.z = enemyRes.pos.z;
    }
  }

  private updateFreecam(dt: number) {
    const intent = getMovementIntent(this.pressedKeys, this.keyboardLayout);
    if (hasArrowMovementKey(this.pressedKeys)) {
      this.arrowHoldDuration = Math.min(4.0, this.arrowHoldDuration + dt);
    } else {
      this.arrowHoldDuration = 0;
    }
    const arrowBoost = hasArrowMovementKey(this.pressedKeys)
      ? computeArrowAccelerationMultiplier(this.arrowHoldDuration, 'freecam')
      : 1;
    const speed = (this.pressedKeys.has('shift') ? 20 : 10) * arrowBoost;
    const sinY = Math.sin(this.freecamYaw);
    const cosY = Math.cos(this.freecamYaw);

    let mx = -sinY * intent.forward + cosY * intent.strafe;
    let mz = -cosY * intent.forward - sinY * intent.strafe;
    const len = Math.hypot(mx, mz);
    if (len > 0.001) {
      mx = (mx / len) * speed;
      mz = (mz / len) * speed;
    }

    let my = 0;
    if (this.pressedKeys.has(' ') || this.pressedKeys.has('space')) my += speed;
    if (this.pressedKeys.has('c') || this.pressedKeys.has('control')) my -= speed;

    this.freecamPos.x += mx * dt;
    this.freecamPos.y += my * dt;
    this.freecamPos.z += mz * dt;
  }

  private updateEnemies(dt: number, elapsed: number) {
    // Attack token pool: max 3 enemies winding up or striking simultaneously
    let activeTokens = 0;
    for (const e of this.enemies) {
      if (e.state === 'windup' || e.state === 'attack') activeTokens++;
    }

    for (const enemy of this.enemies) {
      if (enemy.state === 'dead') {
        if (enemy.deathTimer > 0) {
          enemy.deathTimer = Math.max(0, enemy.deathTimer - dt);
          enemy.group.rotation.x = THREE.MathUtils.lerp(Math.PI / 2, 0, enemy.deathTimer / 0.45);
          enemy.group.scale.setScalar(Math.max(0.01, enemy.deathTimer / 0.45));
          if (enemy.deathTimer <= 0) {
            enemy.group.visible = false;
          }
        }
        continue;
      }

      if (enemy.cooldown > 0) enemy.cooldown -= dt;
      if (enemy.hitFlashTimer > 0) {
        enemy.hitFlashTimer -= dt;
        enemy.group.scale.setScalar(1.06);
      } else {
        enemy.group.scale.setScalar(1.0);
      }

      const distToPlayer = enemy.pos.distanceTo(this.playerPos);
      const aggroRange = enemy.spec.kind === 'miniboss' ? 18 : 14;
      const isAerial = enemy.spec.kind === 'crow' || enemy.spec.kind === 'bat';
      const isBoss = enemy.spec.kind === 'miniboss';
      const colRadius = isBoss ? 0.8 : enemy.spec.kind === 'fireslug' ? 0.65 : isAerial ? 0.5 : 0.48;
      const colHeight = isBoss ? 2.6 : enemy.spec.kind === 'fireslug' ? 1.1 : isAerial ? 0.75 : 1.85;

      // Apply knockback velocity decay with obstacle collision
      if (Math.abs(enemy.vel.x) > 0.01 || Math.abs(enemy.vel.z) > 0.01) {
        const kbPrev = { x: enemy.pos.x, y: enemy.pos.y, z: enemy.pos.z };
        const kbDesired = {
          x: enemy.pos.x + enemy.vel.x * dt,
          y: enemy.pos.y,
          z: enemy.pos.z + enemy.vel.z * dt,
        };
        const kbRes = resolveEnemyCollision(
          kbPrev,
          kbDesired,
          colRadius,
          colHeight,
          this.activeColliders,
          this.progression,
          { isAerial, checkCliffEdge: !isAerial && enemy.spec.kind !== 'fireslug' },
        );
        enemy.pos.x = kbRes.pos.x;
        enemy.pos.z = kbRes.pos.z;
      }
      enemy.vel.x = THREE.MathUtils.damp(enemy.vel.x, 0, 8, dt);
      enemy.vel.z = THREE.MathUtils.damp(enemy.vel.z, 0, 8, dt);

      // 4 distinct AI movement & attack policies!
      if (enemy.spec.kind === 'crow' || enemy.spec.kind === 'bat') {
        // POLICY: Flying Swooper/Kiter (Crow & Bat)
        const flapSpeed = enemy.spec.kind === 'bat' ? 20 : 14;
        const wingAngle = Math.sin(elapsed * flapSpeed + enemy.orbitPhase) * 0.68;
        enemy.group.userData.wingLPivot.rotation.z = wingAngle;
        enemy.group.userData.wingRPivot.rotation.z = -wingAngle;

        const prevFlying = { x: enemy.pos.x, y: enemy.pos.y, z: enemy.pos.z };
        if (enemy.state === 'patrol' || enemy.state === 'chase') {
          enemy.orbitPhase += dt * 1.8;
          if (distToPlayer < aggroRange) {
            enemy.state = 'chase';
            // Circle around player at height +1.9m
            const targetX = this.playerPos.x + Math.cos(enemy.orbitPhase) * 3.4;
            const targetZ = this.playerPos.z + Math.sin(enemy.orbitPhase) * 3.4;
            const targetY = this.playerPos.y + 1.9 + Math.sin(elapsed * 3) * 0.25;
            enemy.pos.x = THREE.MathUtils.damp(enemy.pos.x, targetX, 2.8, dt);
            enemy.pos.z = THREE.MathUtils.damp(enemy.pos.z, targetZ, 2.8, dt);
            enemy.pos.y = THREE.MathUtils.damp(enemy.pos.y, targetY, 3.0, dt);
            enemy.yaw = Math.atan2(this.playerPos.x - enemy.pos.x, this.playerPos.z - enemy.pos.z);

            if (distToPlayer < 6.0 && enemy.cooldown <= 0 && activeTokens < 3) {
              enemy.state = 'windup';
              enemy.stateTimer = 0.42;
              activeTokens++;
              this.sound.playEnemyTelegraph('crow');
            }
          } else {
            const hx = enemy.spec.position.x + Math.cos(enemy.orbitPhase) * 1.8;
            const hz = enemy.spec.position.z + Math.sin(enemy.orbitPhase) * 1.8;
            enemy.pos.x = THREE.MathUtils.damp(enemy.pos.x, hx, 2.0, dt);
            enemy.pos.z = THREE.MathUtils.damp(enemy.pos.z, hz, 2.0, dt);
            enemy.pos.y = THREE.MathUtils.damp(enemy.pos.y, enemy.spec.position.y, 2.0, dt);
            if (enemy.spec.rotationY !== undefined) {
              enemy.yaw = enemy.spec.rotationY;
            }
          }
        } else if (enemy.state === 'windup') {
          enemy.stateTimer -= dt;
          enemy.pos.y += dt * 1.2; // Rise before dive!
          enemy.yaw = Math.atan2(this.playerPos.x - enemy.pos.x, this.playerPos.z - enemy.pos.z);
          if (enemy.stateTimer <= 0) {
            enemy.state = 'attack';
            enemy.stateTimer = 0.35;
            this.sound.playEnemyAttack(enemy.spec.kind);
          }
        } else if (enemy.state === 'attack') {
          enemy.stateTimer -= dt;
          enemy.pos.x = THREE.MathUtils.damp(enemy.pos.x, this.playerPos.x, 7.5, dt);
          enemy.pos.z = THREE.MathUtils.damp(enemy.pos.z, this.playerPos.z, 7.5, dt);
          enemy.pos.y = THREE.MathUtils.damp(enemy.pos.y, this.playerPos.y + 1.0, 7.5, dt);
          if (distToPlayer < 1.65) {
            this.applyPlayerDamage(enemy.spec.damage, false, enemy.pos);
            enemy.state = 'recover';
            enemy.stateTimer = 0.7;
            enemy.cooldown = 1.6;
          } else if (enemy.stateTimer <= 0) {
            enemy.state = 'recover';
            enemy.stateTimer = 0.6;
            enemy.cooldown = 1.4;
          }
        } else if (enemy.state === 'recover') {
          enemy.stateTimer -= dt;
          enemy.pos.y = THREE.MathUtils.damp(enemy.pos.y, this.playerPos.y + 2.2, 4.0, dt);
          if (enemy.stateTimer <= 0) enemy.state = 'chase';
        }

        const airRes = resolveEnemyCollision(
          prevFlying,
          enemy.pos,
          colRadius,
          colHeight,
          this.activeColliders,
          this.progression,
          { isAerial: true },
        );
        enemy.pos.x = airRes.pos.x;
        enemy.pos.z = airRes.pos.z;
      } else if (enemy.spec.kind === 'fireslug') {
        // POLICY: Lava Leaper (parabolic jumps toward player!)
        if (enemy.state === 'patrol' || enemy.state === 'chase') {
          if (distToPlayer < 22) {
            enemy.state = 'chase';
            enemy.yaw = Math.atan2(this.playerPos.x - enemy.pos.x, this.playerPos.z - enemy.pos.z);
            if (enemy.cooldown <= 0 && activeTokens < 3) {
              enemy.state = 'windup';
              enemy.stateTimer = 0.55; // Crouch telegraph
              activeTokens++;
              this.sound.playEnemyTelegraph('slug');
            }
          }
        } else if (enemy.state === 'windup') {
          enemy.stateTimer -= dt;
          enemy.group.scale.set(1.22, 0.72, 1.22); // Squash crouch telegraph
          enemy.yaw = Math.atan2(this.playerPos.x - enemy.pos.x, this.playerPos.z - enemy.pos.z);
          if (enemy.stateTimer <= 0) {
            enemy.state = 'attack';
            enemy.stateTimer = 0.85;
            this.sound.playEnemyAttack('fireslug');
            // Launch parabolic leap toward player!
            const dx = this.playerPos.x - enemy.pos.x;
            const dz = this.playerPos.z - enemy.pos.z;
            const d = Math.max(1, Math.hypot(dx, dz));
            const jumpSpeed = Math.min(9.5, d * 1.15);
            enemy.vel.x = (dx / d) * jumpSpeed;
            enemy.vel.z = (dz / d) * jumpSpeed;
            enemy.vel.y = 9.5;
            enemy.grounded = false;
          }
        } else if (enemy.state === 'attack') {
          enemy.stateTimer -= dt;
          enemy.vel.y -= 20 * dt;
          enemy.pos.y += enemy.vel.y * dt;
          enemy.group.scale.set(0.85, 1.25, 0.85);
          if (enemy.pos.distanceTo(this.playerPos) < 1.85) {
            this.applyPlayerDamage(enemy.spec.damage, false, enemy.pos);
            enemy.state = 'recover';
            enemy.stateTimer = 0.6;
            enemy.cooldown = 1.8;
          }
          if (enemy.pos.y <= -220) {
            enemy.pos.y = -220;
            enemy.vel.y = 0;
            enemy.grounded = true;
            enemy.state = 'recover';
            enemy.stateTimer = 0.6;
            enemy.cooldown = 1.6;
            this.emitParticles(enemy.pos.x, -219.8, enemy.pos.z, 8, 0xff5500, 4.0, 0.35);
          }
        } else if (enemy.state === 'recover') {
          enemy.stateTimer -= dt;
          if (enemy.pos.y > -220) {
            enemy.vel.y -= 20 * dt;
            enemy.pos.y = Math.max(-220, enemy.pos.y + enemy.vel.y * dt);
          }
          if (enemy.stateTimer <= 0) enemy.state = 'chase';
        }
      } else {
        // POLICY: Chaser Duelist (Skeleton) & Boss Sentinel (Mini-Boss)
        const moveSpeed = isBoss ? 3.1 : 3.6;
        const attackRange = isBoss ? 2.9 : 2.1;
        const windupDur = isBoss ? 0.62 : 0.42;

        // Keep grounded at spawn height level
        enemy.pos.y = enemy.spec.position.y;

        if (enemy.state === 'patrol' || enemy.state === 'chase') {
          if (distToPlayer < aggroRange && Math.abs(this.playerPos.y - enemy.pos.y) < 3.0) {
            enemy.state = 'chase';
            enemy.yaw = Math.atan2(this.playerPos.x - enemy.pos.x, this.playerPos.z - enemy.pos.z);

            if (distToPlayer <= attackRange && enemy.cooldown <= 0 && activeTokens < 3) {
              enemy.state = 'windup';
              enemy.stateTimer = windupDur;
              activeTokens++;
              this.sound.playEnemyTelegraph(isBoss ? 'boss' : 'skeleton');
            } else if (distToPlayer > attackRange * 0.82) {
              const step = moveSpeed * dt;
              const prev = { x: enemy.pos.x, y: enemy.pos.y, z: enemy.pos.z };
              const desired = {
                x: prev.x + Math.sin(enemy.yaw) * step,
                y: prev.y,
                z: prev.z + Math.cos(enemy.yaw) * step,
              };
              const colRes = resolveEnemyCollision(
                prev,
                desired,
                colRadius,
                colHeight,
                this.activeColliders,
                this.progression,
                { isAerial: false, checkCliffEdge: true },
              );
              enemy.pos.x = colRes.pos.x;
              enemy.pos.z = colRes.pos.z;

              // Tangential steering around obstacles (rocks, crates, pillars, etc.)
              if (colRes.blocked && Math.hypot(colRes.pushX, colRes.pushZ) > 0.001) {
                const pLen = Math.hypot(colRes.pushX, colRes.pushZ);
                const nx = colRes.pushX / pLen;
                const nz = colRes.pushZ / pLen;
                const sideSign = enemy.orbitPhase >= Math.PI ? 1 : -1;
                const tx = -nz * sideSign;
                const tz = nx * sideSign;
                const slideDesired = {
                  x: enemy.pos.x + tx * step * 0.85,
                  y: prev.y,
                  z: enemy.pos.z + tz * step * 0.85,
                };
                const slideRes = resolveEnemyCollision(
                  enemy.pos,
                  slideDesired,
                  colRadius,
                  colHeight,
                  this.activeColliders,
                  this.progression,
                  { isAerial: false, checkCliffEdge: true },
                );
                enemy.pos.x = slideRes.pos.x;
                enemy.pos.z = slideRes.pos.z;
              }

              // Soft separation from other active ground enemies
              for (const other of this.enemies) {
                if (other === enemy || other.state === 'dead') continue;
                if (other.spec.kind === 'crow' || other.spec.kind === 'bat') continue;
                const sdx = enemy.pos.x - other.pos.x;
                const sdz = enemy.pos.z - other.pos.z;
                const sDistSq = sdx * sdx + sdz * sdz;
                const minSep = colRadius * 1.9;
                if (sDistSq > 0.0001 && sDistSq < minSep * minSep) {
                  const sDist = Math.sqrt(sDistSq);
                  const push = (minSep - sDist) * 0.45;
                  const sepDesired = {
                    x: enemy.pos.x + (sdx / sDist) * push,
                    y: enemy.pos.y,
                    z: enemy.pos.z + (sdz / sDist) * push,
                  };
                  const sepRes = resolveEnemyCollision(
                    enemy.pos,
                    sepDesired,
                    colRadius,
                    colHeight,
                    this.activeColliders,
                    this.progression,
                    { isAerial: false, checkCliffEdge: true },
                  );
                  enemy.pos.x = sepRes.pos.x;
                  enemy.pos.z = sepRes.pos.z;
                }
              }

              // Walk leg animation
              const gait = Math.sin(elapsed * 9 + enemy.orbitPhase) * 0.45;
              enemy.group.userData.leftLeg.rotation.x = gait;
              enemy.group.userData.rightLeg.rotation.x = -gait;
            }
          } else {
            // Idle patrol sway (preserve custom editor yaw)
            enemy.group.userData.leftLeg.rotation.x = 0;
            enemy.group.userData.rightLeg.rotation.x = 0;
            if (enemy.spec.rotationY !== undefined) {
              enemy.yaw = enemy.spec.rotationY;
            }
          }
          enemy.group.userData.swordPivot.rotation.x = THREE.MathUtils.damp(
            enemy.group.userData.swordPivot.rotation.x,
            0,
            10,
            dt,
          );
        } else if (enemy.state === 'windup') {
          enemy.stateTimer -= dt;
          // Raise weapon high as clear visual attack telegraph!
          enemy.group.userData.swordPivot.rotation.x = THREE.MathUtils.damp(
            enemy.group.userData.swordPivot.rotation.x,
            -1.9,
            12,
            dt,
          );
          enemy.yaw = Math.atan2(this.playerPos.x - enemy.pos.x, this.playerPos.z - enemy.pos.z);
          if (enemy.stateTimer <= 0) {
            enemy.state = 'attack';
            enemy.stateTimer = 0.2;
            this.sound.playEnemyAttack(enemy.spec.kind);
            if (distToPlayer <= attackRange + 0.6 && Math.abs(this.playerPos.y - enemy.pos.y) < 2.2) {
              this.applyPlayerDamage(enemy.spec.damage, false, enemy.pos);
            }
          }
        } else if (enemy.state === 'attack') {
          enemy.stateTimer -= dt;
          enemy.group.userData.swordPivot.rotation.x = THREE.MathUtils.damp(
            enemy.group.userData.swordPivot.rotation.x,
            1.1,
            22,
            dt,
          );
          if (enemy.stateTimer <= 0) {
            enemy.state = 'recover';
            enemy.stateTimer = isBoss ? 0.85 : 0.65;
            enemy.cooldown = isBoss ? 1.15 : 1.0;
          }
        } else if (enemy.state === 'recover') {
          enemy.stateTimer -= dt;
          enemy.group.userData.swordPivot.rotation.x = THREE.MathUtils.damp(
            enemy.group.userData.swordPivot.rotation.x,
            0,
            6,
            dt,
          );
          if (enemy.stateTimer <= 0) enemy.state = 'chase';
        }
      }

      enemy.group.position.copy(enemy.pos);
      enemy.group.rotation.y = enemy.yaw;
    }
  }

  private updateFireballs(dt: number) {
    for (const fb of this.fireballs) {
      if (!fb.active) continue;
      fb.life -= dt;
      fb.pos.addScaledVector(fb.vel, dt);
      fb.mesh.position.copy(fb.pos);
      fb.mesh.rotation.y += dt * 10;

      if (Math.random() < 0.7) {
        this.emitParticles(fb.pos.x, fb.pos.y, fb.pos.z, 1, 0xff8822, 1.5, 0.25);
      }

      let hit = fb.life <= 0;

      // Enemy hit check
      if (!hit) {
        for (const e of this.enemies) {
          if (e.state === 'dead') continue;
          const targetCenter = _v1.set(e.pos.x, e.pos.y + 1.0, e.pos.z);
          if (fb.pos.distanceTo(targetCenter) < 1.35) {
            hit = true;
            break;
          }
        }
      }

      // World wall/boulder/floor hit check
      if (!hit) {
        for (const box of this.activeColliders) {
          if (box.tag === 'boulders' && this.progression.bouldersDestroyed) continue;
          if (box.tag === 'drawbridge_raised' && this.progression.drawbridgeLowered) continue;
          if (box.tag === 'drawbridge_lowered' && !this.progression.drawbridgeLowered) continue;
          if (box.tag === 'boss_gate' && this.progression.miniBossDefeated) continue;
          if (
            fb.pos.x >= box.minX - 0.25 &&
            fb.pos.x <= box.maxX + 0.25 &&
            fb.pos.y >= box.minY - 0.25 &&
            fb.pos.y <= box.maxY + 0.25 &&
            fb.pos.z >= box.minZ - 0.25 &&
            fb.pos.z <= box.maxZ + 0.25
          ) {
            hit = true;
            break;
          }
        }
      }

      if (hit) {
        fb.active = false;
        fb.mesh.visible = false;
        this.explodeFireball(fb.pos);
      }
    }
  }

  private updateParticles(dt: number) {
    let anyDirty = false;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy -= 12 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const s = p.scale * (p.life / p.maxLife);
      _scale.set(s, s, s);
      _quat.identity();
      _v1.set(p.x, p.y, p.z);
      _mat4.compose(_v1, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (anyDirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateAnimationsAndWorld(dt: number, elapsed: number) {
    // Drawbridge lowering animation
    const targetDbAngle = this.progression.drawbridgeLowered ? 0 : -Math.PI * 0.47;
    this.drawbridgeAngle = THREE.MathUtils.damp(this.drawbridgeAngle, targetDbAngle, 6.5, dt);
    this.world.drawbridgePivot.rotation.x = this.drawbridgeAngle;

    // Lever arm animation
    const targetLeverAngle = this.progression.drawbridgeLowered ? 0.65 : -0.55;
    this.leverAngle = THREE.MathUtils.damp(this.leverAngle, targetLeverAngle, 10, dt);
    this.world.leverGroup.userData.armPivot.rotation.x = this.leverAngle;

    // Chest lid animation
    const targetChestAngle = this.progression.chestOpened ? -1.4 : 0;
    this.chestLidAngle = THREE.MathUtils.damp(this.chestLidAngle, targetChestAngle, 7, dt);
    this.world.chestGroup.userData.lidPivot.rotation.x = this.chestLidAngle;

    // Flame flicker & Hell relic spin
    for (let i = 0; i < this.world.flameMeshes.length; i++) {
      const f = this.world.flameMeshes[i];
      const s = 0.9 + Math.sin(elapsed * 18 + i * 2.1) * 0.16;
      f.scale.set(1, s, 1);
    }
    for (let i = 0; i < this.editorTorchFlames.length; i++) {
      const f = this.editorTorchFlames[i];
      const s = 0.88 + Math.sin(elapsed * 20 + i * 1.7) * 0.18;
      f.scale.set(1, s, 1);
    }
    this.spawnMarkerGroup.visible = this.isFreecamActive();
    if (this.spawnMarkerGroup.visible && this.spawnMarkerGroup.userData.gem) {
      this.spawnMarkerGroup.userData.gem.rotation.y = elapsed * 2.4;
      this.spawnMarkerGroup.userData.gem.position.y = 1.1 + Math.sin(elapsed * 3.0) * 0.12;
    }
    this.selectionBoxHelper.visible = this.isFreecamActive() && this.selectedEntity !== null;
    if (this.selectionBoxHelper.visible) {
      this.selectionBoxHelper.update();
    }
    this.updateGizmoTransform();
    this.world.hellRelic.userData.crown.rotation.z = elapsed * 1.4;
    this.world.hellRelic.userData.gem.rotation.y = elapsed * 2.2;
    if (this.world.macePedestal.userData.maceObj && this.world.macePedestal.userData.maceObj.visible) {
      this.world.macePedestal.userData.maceObj.rotation.y = elapsed * 1.3;
    }

    // Scroll lava and swamp water UV offsets
    const lavaTex = (this.world.lavaMesh.material as THREE.MeshStandardMaterial).map;
    if (lavaTex) {
      lavaTex.offset.x = (elapsed * 0.06) % 1;
      lavaTex.offset.y = (elapsed * 0.04) % 1;
    }
    const swampTex = (this.world.swampWaterMesh.material as THREE.MeshStandardMaterial).map;
    if (swampTex) {
      swampTex.offset.x = (elapsed * 0.015) % 1;
    }

    // Viewmodels animation (walk bob, shield block, sword/mace/staff swing)
    const bobX = Math.cos(this.walkBobPhase) * 0.015;
    const bobY = Math.abs(Math.sin(this.walkBobPhase)) * 0.022;

    this.shieldRaiseAlpha = THREE.MathUtils.damp(
      this.shieldRaiseAlpha,
      this.combat.isBlocking ? 1 : 0,
      14,
      dt,
    );
    this.shieldRig.position.set(
      THREE.MathUtils.lerp(-0.44, -0.27, this.shieldRaiseAlpha) + bobX,
      THREE.MathUtils.lerp(-0.36, -0.21, this.shieldRaiseAlpha) - bobY,
      THREE.MathUtils.lerp(-0.54, -0.46, this.shieldRaiseAlpha),
    );
    this.shieldRig.rotation.set(0, THREE.MathUtils.lerp(0.25, 0.08, this.shieldRaiseAlpha), 0);

    if (this.rightSwingCooldown > 0) this.rightSwingCooldown = Math.max(0, this.rightSwingCooldown - dt);
    if (this.rightSwingTimer > 0) {
      this.rightSwingTimer = Math.max(0, this.rightSwingTimer - dt);
      const t = 1 - this.rightSwingTimer / Math.max(0.01, this.rightSwingDuration);
      if (this.combat.rightWeapon === 'sword') {
        const hitThreshold = this.lungeAnimActive ? 0.22 : 0.35;
        if (t > hitThreshold && !this.swordHitDelivered) {
          this.swordHitDelivered = true;
          this.deliverSwordHit();
        }
        if (this.lungeAnimActive) {
          // Point sword straight forward (-Z) and thrust toward target during sprint lunge
          const thrust = t < 0.72 ? Math.sin(Math.min(1, t / 0.25) * Math.PI * 0.5) : 1 - (t - 0.72) / 0.28;
          this.swordRig.position.set(
            0.42 - thrust * 0.16,
            -0.38 + thrust * 0.14,
            -0.58 - thrust * 0.38,
          );
          this.swordRig.rotation.set(
            -0.28 - thrust * (Math.PI * 0.5 - 0.24),
            -0.18 + thrust * 0.22,
            0.16 - thrust * 0.12,
          );
        } else {
          const slash = Math.sin(t * Math.PI);
          this.swordRig.position.set(0.42 - slash * 0.38, -0.38 + slash * 0.1, -0.58 - slash * 0.14);
          this.swordRig.rotation.set(-slash * 1.15, slash * 0.65, slash * 0.9);
        }
      } else if (this.combat.rightWeapon === 'mace') {
        const hitThreshold = this.lungeAnimActive ? 0.26 : 0.42;
        if (t > hitThreshold && !this.swordHitDelivered) {
          this.swordHitDelivered = true;
          this.deliverSwordHit();
        }
        if (this.lungeAnimActive) {
          const thrust = t < 0.7 ? Math.sin(Math.min(1, t / 0.25) * Math.PI * 0.5) : 1 - (t - 0.7) / 0.3;
          this.maceRig.position.set(0.41 - thrust * 0.18, -0.36 + thrust * 0.12, -0.58 - thrust * 0.34);
          this.maceRig.rotation.set(-0.3 - thrust * 1.25, -0.1, 0.1);
        } else {
          // Heavy overhead mace crush arc!
          const wind = t < 0.35 ? -Math.sin((t / 0.35) * Math.PI * 0.5) * 0.45 : Math.sin(((t - 0.35) / 0.65) * Math.PI);
          this.maceRig.position.set(0.41 - Math.max(0, wind) * 0.28, -0.38 + (t < 0.35 ? 0.16 : -Math.max(0, wind) * 0.14), -0.58 - Math.max(0, wind) * 0.2);
          this.maceRig.rotation.set(-0.2 - wind * 1.45, Math.max(0, wind) * 0.3, Math.max(0, wind) * 0.45);
        }
      } else {
        const thrust = Math.sin(t * Math.PI);
        this.staffRig.position.set(0.42, -0.42 + thrust * 0.08, -0.62 - thrust * 0.22);
        this.staffRig.rotation.set(-thrust * 0.45, 0, 0);
      }
      if (this.rightSwingTimer <= 0) {
        this.lungeAnimActive = false;
      }
    } else {
      this.lungeAnimActive = false;
      const sprintTilt = this.combat.isSprinting ? 0.34 : 0;
      const sprintBack = this.combat.isSprinting ? 0.07 : 0;
      this.swordRig.position.set(0.43 + bobX, -0.42 - bobY - sprintBack * 0.5, -0.58 + sprintBack);
      this.swordRig.rotation.set(-0.28 - sprintTilt, -0.18, 0.16 + sprintTilt * 0.4);
      this.maceRig.position.set(0.41 + bobX, -0.4 - bobY - sprintBack * 0.5, -0.58 + sprintBack);
      this.maceRig.rotation.set(-0.22 - sprintTilt, -0.14, 0.12 + sprintTilt * 0.3);
      this.staffRig.position.set(0.42 + bobX, -0.44 - bobY - sprintBack * 0.5, -0.62 + sprintBack);
      this.staffRig.rotation.set(-0.2 - sprintTilt, 0, 0);
    }

    if (this.staffRig.userData.orb) {
      this.staffRig.userData.orb.rotation.y = elapsed * 2.5;
    }

    // Zone fog color interpolation (stronger retro PS1 mist)
    const zoneProbe = this.isFreecamActive() ? this.freecamPos : this.playerPos;
    this.currentZone = detectZone(zoneProbe, this.combat.isFallingInPit);
    const targetHex = ZONE_FOG_COLORS[this.currentZone];
    _tmpColor.setHex(targetHex);
    (this.scene.background as THREE.Color).lerp(_tmpColor, 1 - Math.exp(-3 * dt));
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.lerp(_tmpColor, 1 - Math.exp(-3 * dt));
      const targetDensity =
        this.currentZone === 'hell' || this.currentZone === 'falling'
          ? 0.058
          : this.currentZone === 'swamp'
          ? 0.068
          : this.currentZone === 'cave'
          ? 0.062
          : this.currentZone === 'mountains'
          ? 0.050
          : this.isFreecamActive()
          ? 0.038
          : 0.045;
      this.scene.fog.density = THREE.MathUtils.damp(this.scene.fog.density, targetDensity, 3, dt);
    }
  }

  private updateCamera(elapsed: number, dt: number) {
    if (this.phase === 'title') {
      // Live world camera tour on the Grand Bridge looking toward the Gothic Castle Gatehouse
      this.viewModelRoot.visible = false;
      if (Math.abs(this.camera.fov - 72) > 0.05) {
        this.camera.fov = 72;
        this.camera.updateProjectionMatrix();
      }
      const panX = Math.sin(elapsed * 0.35) * 2.4;
      this.camera.position.set(panX, 3.0 + Math.sin(elapsed * 0.6) * 0.15, 11.5);
      this.camera.lookAt(0, 6.2, -32);
      return;
    }

    if (this.isFreecamActive()) {
      this.viewModelRoot.visible = false;
      if (Math.abs(this.camera.fov - 72) > 0.05) {
        this.camera.fov = 72;
        this.camera.updateProjectionMatrix();
      }
      this.camera.position.copy(this.freecamPos);
      _euler.set(this.freecamPitch, this.freecamYaw, 0, 'YXZ');
      this.camera.quaternion.setFromEuler(_euler);
      return;
    }

    this.viewModelRoot.visible = true;
    const targetFov = this.lungeTimer > 0 ? 80 : this.combat.isSprinting ? 77 : 72;
    const nextFov = THREE.MathUtils.damp(this.camera.fov, targetFov, 12, dt);
    if (Math.abs(nextFov - this.camera.fov) > 0.05) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }

    this.trauma = Math.max(0, this.trauma - dt * 2.2);
    const shake = this.trauma * this.trauma;
    const sx = (Math.random() - 0.5) * shake * 0.14;
    const sy = (Math.random() - 0.5) * shake * 0.14;

    this.camera.position.set(
      this.playerPos.x + sx,
      this.playerPos.y + EYE_HEIGHT + Math.abs(Math.sin(this.walkBobPhase)) * 0.04 + sy,
      this.playerPos.z,
    );
    _euler.set(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(_euler);
  }

  private syncSkyboxToCamera() {
    this.world.skyboxMesh.position.copy(this.camera.position);
    this.world.skyboxMesh.visible =
      !this.combat.isFallingInPit &&
      this.currentZone !== 'hell' &&
      this.camera.position.y > -80;
  }

  private pushHudSnapshot() {
    const activeInteractables = this.interactables.filter((item) => {
      if (item.id === 'cp_courtyard' && !this.progression.miniBossDefeated) return false;
      if (item.id === 'drawbridge_lever' && this.progression.drawbridgeLowered) return false;
      if (item.id === 'upper_chest' && this.progression.chestOpened) return false;
      return true;
    });

    const near = this.isPlayableActive()
      ? findNearestInteractable(this.playerPos, activeInteractables)
      : null;
    const boss = this.enemies.find(
      (e) => e.spec.kind === 'miniboss' && e.state !== 'dead' && this.currentZone === 'courtyard',
    );

    this.onHudUpdate({
      phase: this.phase,
      hp: Math.round(this.combat.hp),
      maxHp: this.combat.maxHp,
      mana: Math.round(this.combat.mana),
      maxMana: this.combat.maxMana,
      hasMagicStaff: this.progression.hasMagicStaff,
      hasMace: this.progression.hasMace,
      hasChestKey: this.progression.hasChestKey,
      rightWeapon: this.combat.rightWeapon,
      isBlocking: this.combat.isBlocking,
      isSprinting: this.combat.isSprinting,
      zone: this.currentZone,
      zoneLabel: ZONE_LABELS[this.currentZone],
      activeCheckpoint: this.progression.activeCheckpoint,
      interactPrompt: near ? near.label : null,
      bannerMessage: this.bannerTimer > 0 ? this.bannerMessage : null,
      bossHp: boss ? Math.round(boss.hp) : null,
      bossMaxHp: boss ? boss.maxHp : null,
      bossName: boss ? (boss.spec.name ?? 'Gardien') : null,
      isFallingInPit: this.combat.isFallingInPit,
      fallRemainingSec: Math.max(0, this.combat.fallTimer),
      pointerLocked: this.pointerLocked,
      keyboardLayout: this.keyboardLayout,
      muted: this.sound.isMuted(),
      progression: { ...this.progression },
      kills: this.combat.kills,
      deaths: this.combat.deaths,
      elapsedSec: Math.floor(this.elapsedSec),
      editorMode: this.editorMode,
      editorTool: this.editorTool,
      editorStartingWeapon: this.levelData.startingWeapon,
      selectedEntity: this.selectedEntity ? { ...this.selectedEntity } : null,
      editorPropCount: this.levelData.props.length,
      editorEnemyCount: this.enemies.length,
      editorSpawnPos: { ...this.levelData.playerSpawn },
    });
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(rawDt, 0.05);
    const elapsed = now / 1000;

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    }

    if (this.phase === 'playing') {
      this.elapsedSec += dt;
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      } else {
        this.updatePlayer(dt);
        this.updateEnemies(dt, elapsed);
        this.updateFireballs(dt);
      }
      this.updateAnimationsAndWorld(dt, elapsed);
      this.updateParticles(dt);

      this.hudSyncTimer += dt;
      if (this.hudSyncTimer >= 0.1) {
        this.hudSyncTimer = 0;
        this.pushHudSnapshot();
      }
    } else if (this.phase === 'editor') {
      if (this.editorMode === 'playtest') {
        if (this.hitstopTimer > 0) {
          this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
        } else {
          this.updatePlayer(dt);
          this.updateEnemies(dt, elapsed);
          this.updateFireballs(dt);
        }
      } else {
        this.updateFreecam(dt);
      }
      this.updateAnimationsAndWorld(dt, elapsed);
      this.updateParticles(dt);

      this.hudSyncTimer += dt;
      if (this.hudSyncTimer >= 0.1) {
        this.hudSyncTimer = 0;
        this.pushHudSnapshot();
      }
    } else if (this.phase === 'title') {
      this.updateAnimationsAndWorld(dt, elapsed);
    }

    this.updateCamera(elapsed, dt);
    this.syncSkyboxToCamera();
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  private scheduleNextFrame() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.unbindEvents();
    this.sound.dispose();
    this.textures.dispose();
    this.pmremEnv.dispose();
    this.xyzGizmo.dispose();
    for (const d of this.world.disposables) {
      d.dispose();
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
