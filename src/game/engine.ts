import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createPs1Textures, type Ps1Textures } from './textures';
import { SoundEngine } from './audio';
import {
  createBatModel,
  createCrowModel,
  createFireSlugModel,
  createMaceViewModel,
  createMiniBossModel, createDemonModel, createBlackmageModel,
  createPickaxeViewModel,
  createPlayerSpawnMarkerModel,
  createPropModel,
  createRayStaffViewModel,
  createBoomerangViewModel,
  createBowViewModel,
  createArrowMesh,
  createSkeletonModel,
  createShieldViewModel,
    createStaffViewModel,
    createSwordViewModel,
    createExcaliburViewModel,
        createExcaliburStoneModel,
        createSkeletonSittingModel,
  createXyzGizmoModel,
  type XyzGizmoRig,
} from './models';
import { buildWorldCoreScene, type BuiltWorld } from './worldBuilder';
import { disposeBlenderEnvironment, loadBlenderEnvironment } from './blenderWorld';
import { createWeaponObject, ensureWeaponKit, isWeaponKitReady, swapRigMesh, type WeaponKitName } from './weaponKit';
import { buildEnemySpawns, buildInteractables, type EnemySpawnSpec } from './worldLayout';
import { buildPhDataOnly, disposePhWorld, type BuiltPhWorld } from './princehouse/phBuilder';
import { loadPhGlbWorld } from './princehouse/phBlenderWorld';
import { detectPhZone, getPhFootstepSurface, PH_BOW_CHEST, PH_PLAYER_SPAWN } from './princehouse/phLayout';
import {
  createInitialPhProgression,
  PH_CHECKPOINT_POSITIONS,
  PH_ITEM_META,
  PH_ZONE_FOG_COLORS,
  PH_ZONE_LABELS,
  type PhZoneId,
} from './princehouse/phTypes';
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
  PH_LEVEL_STORAGE_KEY,
  LEVEL_STORAGE_KEY,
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
  AERIAL_HIT_BOUNCE_VELOCITY,
  AERIAL_HIT_CHAIN_WINDOW,
  ATTACK_STEP_DURATION,
  BLOCK_SPEED,
  CHECKPOINT_POSITIONS,
  DIVE_ATTACK_DOWNWARD_ACCEL,
  DIVE_ATTACK_FALL_SPEED,
  DIVE_ATTACK_GROUND_HOLD_DURATION,
  DIVE_ATTACK_HORIZONTAL_CONTROL,
  DIVE_ATTACK_RADIUS,
  DIVE_ATTACK_SLOW_DURATION,
  DIVE_ATTACK_SLOW_MULTIPLIER,
  LUNGE_DURATION,
  LUNGE_LANDING_DURATION,
  LUNGE_SPEED,
  MACE_BASE_DAMAGE,
  MACE_LUNGE_DAMAGE,
  SPRINT_SPEED,
  SWORD_BASE_DAMAGE,
    EXCALIBUR_BASE_DAMAGE,
    EXCALIBUR_LUNGE_DAMAGE,
    SWORD_LUNGE_DAMAGE,
    WALK_SPEED,
  ZONE_LABELS,
  calculateIncomingDamage,
  computeAttackStepVelocity,
  computeDiveAttackDamage,
  computeLungeLandingSlideVelocity,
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
  CROUCH_EYE_HEIGHT,
  PLAYER_HEIGHT,
  CROUCH_HEIGHT,
  EYE_HEIGHT,
  PLAYER_RADIUS,
  distanceSq3D,
  findNearestInteractable,
  isInCaveTrapPit,
  isInOceanWater,
  isStandingInHellLava,
  rayIntersectAabb,
  rayIntersectSphere,
  resolveEnemyCollision,
  resolvePlayerPhysics,
} from './physics';
import type {
  AabbBox,
  BoxActivationState,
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
  PhProgression,
  PlayerCombatState,
  ProgressionState,
  PropKind,
  RightHandWeapon,
  SelectedEditorEntity,
  Vec3,
  WorldMode,
  ZoneId,
} from './types';

type ProtoInventory = Pick<ProgressionState, 'hasMagicStaff' | 'hasMace' | 'hasBoomerang'>;

const PROTO_INVENTORY_STORAGE_KEY = 'ph_proto_inventory_v1';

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
  attackDelayTimer: number;
  hitFlashTimer: number;
  hitFlashActive: boolean;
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
// Direction de la source lumineuse principale par monde (vers la lumière).
const PROTO_SUN_DIR = new THREE.Vector3(-28, 34, -105).normalize(); // lune du ciel proto
const PH_SUN_DIR = new THREE.Vector3(0.5, 0.75, -0.55).normalize(); // soleil nord-est du ciel jour PH
const PH_SKY_ZONES = new Set<PhZoneId>([
  'ph_tower', 'ph_plains', 'ph_mountains', 'ph_forest', 'ph_temple',
  'ph_bridge', 'ph_ruins', 'ph_swamp', 'ph_station', 'ph_ice',
]);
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
  private composer: EffectComposer | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmremEnv: THREE.Texture;
  private textures: Ps1Textures;
  private world: BuiltWorld;
  public sound: SoundEngine;
  private isSoftwareGl: boolean;
  private keyLight!: THREE.DirectionalLight;
  private keyLightTarget!: THREE.Object3D;
  private hemi!: THREE.HemisphereLight;
  private phSkyMesh!: THREE.Mesh;
  private phSkyMat!: THREE.ShaderMaterial;
  private phSunMesh!: THREE.Mesh;
  private phCloudGroup!: THREE.Group;

  private phase: GamePhase = 'title';
  private keyboardLayout: KeyboardLayout = 'azerty';
  /** Debug : invincibilité pour les tests (activable via window.__engine.godMode) */
  public godMode = false;
  private worldMode: WorldMode = 'niveau0';
  private progression: ProgressionState = createInitialProgression();
  private phProgression: PhProgression = createInitialPhProgression();
  private phWorld: BuiltPhWorld | null = null;
  private combat: PlayerCombatState = createInitialPlayerCombat();
  private activeNoteId: string | null = null;
  private airJumpsUsed = 0;
  private oxygen = 100;
  private playerInWater = false;
  private playerUnderwater = false;
  private hazardDamageTimer = 0;
  private rayBeamTimer = 0;
  private phEnding: 'take' | 'leave' | null = null;
  private phCine: { mode: 'sit' | 'bed'; t: number } | null = null;
  private cineRoll = 0;
  private phFade = 0;
  private phAshTimer = 0;
  private phFlashes: { mat: { emissiveIntensity: number }; t: number }[] = [];
  private rayBeamMesh: THREE.Mesh | null = null;
  private discoveredSpots = new Set<string>();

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
  private hellGraceTimer = 0;
  private elapsedSec = 0;

  // Viewmodel rig attached to camera
  private viewModelRoot = new THREE.Group();
  private swordRig: THREE.Group;
  private excaliburRig: THREE.Group;
  /** Pierre d'Excalibur plantée dans la forêt (null hors mode Prince House). */
  private excaliburStone: THREE.Group | null = null;
  private excaliburBladeAnchor: THREE.Object3D | null = null;
  /** Squelette assis contre un arbre, avec la note d'Excalibur. */
  private excaliburNote: THREE.Group | null = null;
  /** Sprite « N 💀 » au-dessus de la pierre. */
  private excaliburCounter: THREE.Sprite | null = null;
  private excaliburCounterCanvas: HTMLCanvasElement | null = null;
  private excaliburCounterTexture: THREE.CanvasTexture | null = null;
  private excaliburCounterValue = -1;
  /** Nombre d'âmes requises pour arracher Excalibur. */
    public static readonly EXCALIBUR_SOULS = 100;
    /** Décalage X du monde Prince House (coordonnées authored locales). */
    private static readonly PH_OFFSET = 1000;
    /** Position LOCALE de la pierre d'Excalibur, dans la forêt. */
    private static readonly EXCALIBUR_SPOT = { x: 112, z: 35.5 };
  private maceRig: THREE.Group;
  private staffRig: THREE.Group;
  private pickaxeRig: THREE.Group;
  private raystaffRig: THREE.Group;
  private boomerangRig!: THREE.Group;
  private boomerang!: { active: boolean; returning: boolean; mesh: THREE.Object3D; pos: THREE.Vector3; vel: THREE.Vector3; traveled: number; hitIds: Set<number> };
  private bowRig!: THREE.Group;
  /** Flèches de l'arc (pool de projectiles). */
  private arrows: Array<{ mesh: THREE.Object3D; pos: THREE.Vector3; vel: THREE.Vector3; traveled: number; stuck: number }> = [];
  /** Portée des flèches : 2× les 14 m parcourus par le boomerang. */
  private static readonly BOW_RANGE = 28;
  /** Coffre du chasseur (arc) dans les plaines : couvercle animé. */
  private bowChestLid: THREE.Group | null = null;
  private bowChestLidAngle = 0;
  private shieldRig: THREE.Group;
  private rightSwingTimer = 0;
  private rightSwingDuration = 0.28;
  private rightSwingCooldown = 0;
  private swordHitDelivered = false;
  private meleeHitLanded = false;
  private attackStepTimer = 0;
  private attackStepYaw = 0;
  private shieldRaiseAlpha = 0;

  // Input & sprint/lunge state
  private pressedKeys = new Set<string>();
  private crouching = false;
  private eyeHeightSmooth = EYE_HEIGHT;
  private leftMouseHeld = false;
  private sprintLockedUntilRelease = false;
  private straightRunTimer = 0;
  private sprintBoost = 1;
  private prevCamYaw = 0;
  private prevCamPitch = 0;
  private lungeTimer = 0;
  private lungeArmed = false;
  private groundedSince = 0;
  private lungeDirX = 0;
  private lungeDirZ = 0;
  private isLungeStrike = false;
  private lungeAnimActive = false;
  private lungeWasAirborne = false;
  private lungeLandingTimer = 0;
  private lungeLandingStartX = 0;
  private lungeLandingStartZ = 0;
  private aerialBounceTimer = 0;
  private diveAttackActive = false;
  private diveAttackHitEnemyIds = new Set<string>();
  private diveAttackDamage = 0;
  private diveAttackDidHit = false;
  private diveAttackGroundHoldTimer = 0;
  private diveAttackSlowTimer = 0;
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
  private currentPhZone: PhZoneId = 'ph_tower';

  // Loop & timers
  private frameId = 0;
  private lastTime = 0;
  private hudSyncTimer = 0;
  private phSaveTimer = 0;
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

    // Post-traitement : GTAO (occlusion ambiante) + sortie tonemap/sRGB.
    // Désactivé en software GL (trop lourd) — rendu direct dans ce cas.
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      const gtao = new GTAOPass(this.scene, this.camera, w, h);
      gtao.updateGtaoMaterial({ radius: 0.4, thickness: 1.5, distanceExponent: 1.2 });
      gtao.blendIntensity = 0.9;
      // L'AO s'estompe avec la distance : sinon les silhouettes lointaines
      // ressortent dans le brouillard au lieu d'y disparaître.
      gtao.blendMaterial.uniforms.tDepth = { value: gtao.depthTexture };
      gtao.blendMaterial.uniforms.cameraNear = { value: this.camera.near };
      gtao.blendMaterial.uniforms.cameraFar = { value: this.camera.far };
      gtao.blendMaterial.uniforms.fadeStart = { value: 10 };
      gtao.blendMaterial.uniforms.fadeEnd = { value: 30 };
      gtao.blendMaterial.fragmentShader = /* glsl */ `
        uniform float intensity;
        uniform sampler2D tDiffuse;
        uniform sampler2D tDepth;
        uniform float cameraNear;
        uniform float cameraFar;
        uniform float fadeStart;
        uniform float fadeEnd;
        varying vec2 vUv;

        #include <packing>

        void main() {
          vec4 texel = texture2D( tDiffuse, vUv );
          vec3 ao = mix( vec3( 1. ), texel.rgb, intensity );
          float fragCoordZ = texture2D( tDepth, vUv ).x;
          float dist = - perspectiveDepthToViewZ( fragCoordZ, cameraNear, cameraFar );
          ao = mix( ao, vec3( 1. ), smoothstep( fadeStart, fadeEnd, dist ) );
          gl_FragColor = vec4( ao, texel.a );
        }`;
      gtao.blendMaterial.needsUpdate = true;
      this.composer.addPass(gtao);
      this.composer.addPass(new OutputPass());
    }

    // Mandatory studio environment reflection
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmremEnv = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.pmremEnv;
    this.scene.environmentIntensity = 0.18;
    pmrem.dispose();

    // Warm/cool PS1 twilight lighting rig (1 shadow caster max)
    const hemi = new THREE.HemisphereLight(0x7c8cc4, 0x3b2c26, 0.3);
    this.hemi = hemi;
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffdfb0, 1.5);
    this.keyLight = keyLight;
    this.keyLightTarget = new THREE.Object3D();
    keyLight.target = this.keyLightTarget;
    this.scene.add(this.keyLightTarget);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.left = -70;
      keyLight.shadow.camera.right = 70;
      keyLight.shadow.camera.top = 70;
      keyLight.shadow.camera.bottom = -70;
      keyLight.shadow.camera.near = 5;
      keyLight.shadow.camera.far = 180;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.4;
    }
    this.scene.add(keyLight);

    const southernFill = new THREE.DirectionalLight(0x6f82c7, 0.3);
    southernFill.position.set(-24, 22, 58);
    this.scene.add(southernFill);

    // Ciel jour + soleil du monde Prince House, aligné sur la clé directionnelle.
    const phSkyGeo = new THREE.SphereGeometry(220, 24, 12);
    this.phSkyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        zenith: { value: new THREE.Color(0x5d7fa8) },
        horizon: { value: new THREE.Color(0x9fb8d4) },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 zenith;
        uniform vec3 horizon;
        varying vec3 vPos;
        void main() {
          float h = normalize(vPos).y;
          gl_FragColor = vec4(mix(horizon, zenith, smoothstep(-0.08, 0.5, h)), 1.0);
        }
      `,
    });
    this.phSkyMesh = new THREE.Mesh(phSkyGeo, this.phSkyMat);
    this.phSkyMesh.renderOrder = -20;
    this.phSkyMesh.frustumCulled = false;
    this.phSkyMesh.visible = false;
    this.scene.add(this.phSkyMesh);
    this.phSunMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(9, 1),
      new THREE.MeshBasicMaterial({ color: 0xffe08a, fog: false }),
    );
    this.phSunMesh.frustumCulled = false;
    this.phSunMesh.visible = false;
    this.scene.add(this.phSunMesh);

    // Nuages bas sombres, ciel jour menaçant — dérivent lentement autour du joueur.
    this.phCloudGroup = new THREE.Group();
    const cloudGeo = new THREE.IcosahedronGeometry(1, 0);
    const cloudTop = new THREE.Color(0x9aa0b8);
    const cloudDark = new THREE.Color(0x4e5268);
    for (let i = 0; i < 30; i++) {
      const puff = new THREE.Group();
      const shade = cloudTop.clone().lerp(cloudDark, Math.random());
      const mat = new THREE.MeshBasicMaterial({ color: shade, fog: false, transparent: true, opacity: 0.94 });
      const lobes = 3 + Math.floor(Math.random() * 4);
      for (let j = 0; j < lobes; j++) {
        const m = new THREE.Mesh(cloudGeo, mat);
        m.position.set((Math.random() - 0.5) * 30, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 14);
        m.scale.set(8 + Math.random() * 12, 2.2 + Math.random() * 3, 5 + Math.random() * 8);
        m.frustumCulled = false;
        puff.add(m);
      }
      const az = Math.random() * Math.PI * 2;
      const el = 0.2 + Math.random() * 0.6;
      const dist = 185 + Math.random() * 25;
      puff.position.set(Math.cos(az) * Math.cos(el) * dist, Math.sin(el) * dist, Math.sin(az) * Math.cos(el) * dist);
      puff.rotation.y = Math.random() * Math.PI;
      this.phCloudGroup.add(puff);
    }
    this.phCloudGroup.visible = false;
    this.scene.add(this.phCloudGroup);

    // Textures & World
    this.textures = createPs1Textures();
    this.world = buildWorldCoreScene(this.scene, this.textures);
    void this.installBlenderEnvironment();

    // First-person weapon & shield viewmodels
    this.swordRig = createSwordViewModel();
    this.maceRig = createMaceViewModel(this.textures);
    this.staffRig = createStaffViewModel(this.textures);
    this.pickaxeRig = createPickaxeViewModel(this.textures);
    this.raystaffRig = createRayStaffViewModel(this.textures);
    this.boomerangRig = createBoomerangViewModel();
    this.bowRig = createBowViewModel();
    this.shieldRig = createShieldViewModel(this.textures);
        this.excaliburRig = createExcaliburViewModel();
        this.maceRig.visible = false;
    this.staffRig.visible = false;
    this.pickaxeRig.visible = false;
    this.raystaffRig.visible = false;
    this.boomerangRig.visible = false;
    this.bowRig.visible = false;
    this.excaliburRig.visible = false;

    this.swordRig.position.set(0.38, -0.34, -0.58);
    this.maceRig.position.set(0.41, -0.38, -0.58);
    this.staffRig.position.set(0.38, -0.4, -0.62);
    this.pickaxeRig.position.set(0.4, -0.38, -0.58);
    this.raystaffRig.position.set(0.38, -0.4, -0.62);
    this.boomerangRig.position.set(0.4, -0.36, -0.55);
    this.bowRig.position.set(0.36, -0.4, -0.68);
    this.bowRig.scale.setScalar(0.82);
    this.shieldRig.position.set(-0.42, -0.34, -0.54);
        this.shieldRig.scale.setScalar(1.18);
        this.excaliburRig.position.set(0.44, -0.52, -0.64);
        this.viewModelRoot.add(this.swordRig, this.maceRig, this.staffRig, this.pickaxeRig, this.raystaffRig, this.boomerangRig, this.bowRig, this.shieldRig, this.excaliburRig);
    // Projectile boomerang : conteneur remplacé par le mesh Blender dès que le kit est prêt.
    const boomerangMesh = new THREE.Group();
    boomerangMesh.visible = false;
    this.scene.add(boomerangMesh);
    this.boomerang = { active: false, returning: false, mesh: boomerangMesh, pos: new THREE.Vector3(), vel: new THREE.Vector3(), traveled: 0, hitIds: new Set() };
    this.camera.add(this.viewModelRoot);

    // Armes & bouclier authored dans Blender : remplacent les viewmodels procéduraux.
    void ensureWeaponKit().then((ok) => {
      if (ok) this.applyWeaponKit();
    });

    // Ray beam visual (thin stretched box, flashed on hitscan shots)
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x7ce8ff,
      transparent: true,
      opacity: 0.85,
      fog: false,
    });
    this.rayBeamMesh = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 1), beamMat);
    this.rayBeamMesh.visible = false;
    this.scene.add(this.rayBeamMesh);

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

    if (new URLSearchParams(window.location.search).has('mute')) this.sound.setMuted(true);
    this.sound.startTitleMusic();
    this.lastTime = performance.now();
    this.pushHudSnapshot();
    this.scheduleNextFrame();
  }

  private blenderRoots: THREE.Object3D[] = [];

  /** Le monde proto (et son ocean geant) ne doit jamais etre visible en mode aventure. */
  private applyBlenderRootsVisibility() {
    for (const root of this.blenderRoots) root.visible = !this.isPh();
  }

  private async installBlenderEnvironment() {
    try {
      const result = await loadBlenderEnvironment(this.scene);
      if (this.disposed) {
        disposeBlenderEnvironment(result);
        return;
      }
      this.blenderRoots = result.roots;
      this.applyBlenderRootsVisibility();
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
    this.composer?.setSize(rw, rh);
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
    // Colliders de base selon le monde, puis props de l'éditeur dans les deux cas
    this.activeColliders = this.isPh()
      ? this.phWorld
        ? this.phWorld.colliders.map((c) => ({ ...c }))
        : []
      : this.world.colliders.map((c) => ({ ...c }));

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

    const specs: Array<EnemySpawnSpec & { isDefault?: boolean; rotationY?: number }> = this.isPh()
      ? buildEffectiveEnemySpawns(this.phWorld?.enemySpawns ?? [], this.levelData)
      : buildEffectiveEnemySpawns(buildEnemySpawns(), this.levelData);
    for (const spec of specs) {
      // Do not respawn mini-boss if already defeated permanently in regular play
      if (!this.isPh() && spec.kind === 'miniboss' && this.progression.miniBossDefeated) {
        continue;
      }
      if (spec.kind === 'demon' && (this.isPh() ? this.phProgression.miniBossDefeated : this.progression.demonDefeated)) {
        continue;
      }
      let group: THREE.Group;
      if (spec.kind === 'skeleton') {
        if (spec.variant === 'black_axe') {
          group = createSkeletonModel(this.textures, { black: true, weapon: 'axe' });
          // Per-frame scaling reads bossScale, so the elite keeps its bulk.
          group.userData.bossScale = 1.12;
          group.scale.setScalar(1.12);
        } else {
          group = createSkeletonModel(this.textures);
        }
      } else if (spec.kind === 'crow') group = createCrowModel();
      else if (spec.kind === 'bat') group = createBatModel();
      else if (spec.kind === 'miniboss') group = createMiniBossModel(this.textures);
      else if (spec.kind === 'demon') group = spec.id === 'ph_demon_xl' ? createBlackmageModel(this.textures) : createDemonModel(this.textures);
      else group = createFireSlugModel(this.textures);

      const initialYaw = spec.rotationY ?? 0;
      group.position.set(spec.position.x, spec.position.y, spec.position.z);
      group.rotation.y = initialYaw;
      group.userData.editorEnemyId = spec.id;
      group.traverse((child) => {
        child.userData.editorEnemyId = spec.id;
        if ((child as THREE.Mesh).isMesh) child.castShadow = true;
      });
      this.scene.add(group);
      if (spec.kind === 'demon') {
        const bs = spec.id === 'ph_demon_xl' ? 1.5 : 1;
        group.scale.setScalar(bs);
        group.userData.bossScale = bs;
      }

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
        attackDelayTimer: 0,
        hitFlashTimer: 0,
        hitFlashActive: false,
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
    e.preventDefault();
  };

  private resetInputStates() {
    this.pressedKeys.clear();
    if (this.editorTool === 'marker' || this.editorTool === 'draw') {
      this.editorTool = 'select';
    }
    this.leftMouseHeld = false;
    this.sprintLockedUntilRelease = false;
    this.lungeTimer = 0;
    this.lungeArmed = false;
    this.groundedSince = 0;
    this.isLungeStrike = false;
    this.meleeHitLanded = false;
    this.lungeAnimActive = false;
    this.lungeWasAirborne = false;
    this.lungeLandingTimer = 0;
    this.aerialBounceTimer = 0;
    this.diveAttackActive = false;
    this.diveAttackHitEnemyIds.clear();
    this.diveAttackDidHit = false;
    this.diveAttackGroundHoldTimer = 0;
    this.diveAttackSlowTimer = 0;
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

  // ==========================================================================
  // Prince House world mode helpers
  // ==========================================================================

  private isPh(): boolean {
    return this.worldMode === 'princehouse';
  }

  private levelStorageKey(): string {
    return this.isPh() ? PH_LEVEL_STORAGE_KEY : LEVEL_STORAGE_KEY;
  }

  private ensurePhWorld() {
    if (!this.phWorld) {
      this.phWorld = buildPhDataOnly(this.scene);
            this.buildPhBowChest();
                        this.buildExcaliburStone();
                  void loadPhGlbWorld(this.phWorld)
                    .then(() => {
                      this.applyPhRestoredVisuals();
                      this.rebuildCustomPropsAndColliders();
                      this.addExcaliburCollider();
                    })
        .catch((err) => console.warn('[ph] chargement GLB échoué', err));
    }
  }

  /**
   * Coffre du chasseur (plaines) : construit en procédural — bois + ferrures —
   * avec un couvercle sur charnière qui s'ouvre quand l'arc a été récupéré.
   */
  private buildPhBowChest() {
    if (!this.phWorld || this.bowChestLid) return;
    const g = new THREE.Group();
    g.position.set(PH_BOW_CHEST.x, PH_BOW_CHEST.y, PH_BOW_CHEST.z);
    g.rotation.y = 0.35;
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a2a, roughness: 0.85, flatShading: true });
    const iron = new THREE.MeshStandardMaterial({ color: 0x3a3a3a, metalness: 0.6, roughness: 0.5, flatShading: true });
    const gold = new THREE.MeshStandardMaterial({ color: 0xc8a860, metalness: 0.7, roughness: 0.35, flatShading: true });

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.6, 0.85), wood);
    base.position.y = 0.3;
    g.add(base);
    for (const x of [-0.45, 0.45]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 0.9), iron);
      band.position.set(x, 0.3, 0);
      g.add(band);
    }

    const lid = new THREE.Group();
    lid.position.set(0, 0.6, -0.42); // charnière côté fond
    const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.26, 0.88), wood);
    lidMesh.position.set(0, 0.13, 0.42);
    lid.add(lidMesh);
    for (const x of [-0.45, 0.45]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, 0.92), iron);
      band.position.set(x, 0.13, 0.42);
      lid.add(band);
    }
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.06), gold);
    latch.position.set(0, 0.0, 0.88);
    lid.add(latch);
    g.add(lid);

    this.phWorld.root.add(g);

    this.bowChestLid = lid;
    this.bowChestLidAngle = this.phProgression.hasBow ? -1.15 : 0;
    lid.rotation.x = this.bowChestLidAngle;
  }

  /** Cache les meshes selon la progression restaurée (destructibles brisés, items ramassés). Idempotent. */
  private applyPhRestoredVisuals() {
    if (!this.phWorld) return;
    for (const d of this.phWorld.destructibles) {
      if (this.phProgression.dynamicFlags[d.tag]) {
        const mesh = this.phWorld.destructibleMeshes.get(d.id);
        if (mesh) mesh.visible = false;
      }
    }
    const seal = this.phWorld.root.getObjectByName('ph_demon_seal');
    if (seal) seal.visible = !this.phProgression.dynamicFlags['ph_demon_gate'];
    const owned: Record<string, boolean> = {
      pickaxe: this.phProgression.hasPickaxe,
      templeKey: this.phProgression.hasTempleKey,
      obsidianBoots: this.phProgression.hasObsidianBoots,
      doubleJump: this.phProgression.hasDoubleJump,
      divingSuit: this.phProgression.hasDivingSuit,
      rayStaff: this.phProgression.hasRayStaff,
    };
    for (const it of this.phWorld.interactables) {
      if (it.kind === 'ph_item' && it.phItem && owned[it.phItem]) {
        const mesh = this.phWorld.pickupMeshes.get(it.id);
        if (mesh) mesh.visible = false;
      }
    }
    if (this.bowChestLid) {
      this.bowChestLidAngle = this.phProgression.hasBow ? -1.15 : 0;
      this.bowChestLid.rotation.x = this.bowChestLidAngle;
    }
  }

  /** Progression utilisée par la physique (colliders dynamiques) selon le monde actif. */
  private activeProg(): BoxActivationState {
    return this.isPh() ? this.phProgression : this.progression;
  }

  /** Liste brute des interactables du monde actif, avant filtrage d'état. */
  private baseInteractables(): InteractableItem[] {
    if (this.isPh()) return this.phWorld?.interactables ?? [];
    return this.interactables;
  }

  /**
   * Excalibur : la pierre scellée de la forêt, l'épée plantée dedans et le
   * compteur d'âmes (« N 💀 ») qui flotte au-dessus.
   */
  private buildExcaliburStone() {
    if (this.excaliburStone) return;
    const group = createExcaliburStoneModel(this.textures);
    group.position.set(
      QueensDomainEngine.PH_OFFSET + QueensDomainEngine.EXCALIBUR_SPOT.x,
      0,
      QueensDomainEngine.EXCALIBUR_SPOT.z,
    );
    group.rotation.y = -0.6;
    this.scene.add(group);
    this.excaliburStone = group;

    const anchor = group.userData.bladeAnchor as THREE.Object3D;
    this.excaliburBladeAnchor = anchor;
    // épée plantée : pointe vers le bas, dans le rocher
        const planted = (isWeaponKitReady() ? createWeaponObject('excalibur') : null) ?? createExcaliburViewModel();
        planted.rotation.x = Math.PI;
        planted.scale.setScalar(1.2);
    planted.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = true;
    });
    anchor.add(planted);

        // halo magique : la pierre et l'épée restent lisibles de loin (aucun compteur affiché)
                const glow = new THREE.PointLight(0x7fd4ff, 6.0, 14, 1.4);
                glow.position.set(0, 2.0, 0);
                group.add(glow);

                // le chevalier mort, assis contre son arbre, à quelques pas de la lame
                const deadKnight = createSkeletonSittingModel(this.textures);
                        deadKnight.position.set(
                          group.position.x - 8.0,
                          0,
                          group.position.z + 10.5,
                        );
                        // assis dos à l'arbre, tourné vers l'ouest : le passant le voit de face
                        deadKnight.rotation.y = -Math.PI / 2;
                this.scene.add(deadKnight);
                this.excaliburNote = deadKnight;
              }

  /** Redessine le sprite « N / 100 💀 » (dessin vectoriel, pas d'emoji système). */
    private updateExcaliburCounter(force = false) {
      const kills = this.combat.kills;
      if (!force && kills === this.excaliburCounterValue) return;
      this.excaliburCounterValue = kills;
      const canvas = this.excaliburCounterCanvas;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      const ready = kills >= QueensDomainEngine.EXCALIBUR_SOULS;
      const shown = Math.min(kills, QueensDomainEngine.EXCALIBUR_SOULS);
      const W = canvas.width;
      const H = canvas.height;

      ctx.clearRect(0, 0, W, H);

      // panneau arrondi
      ctx.fillStyle = ready ? 'rgba(34, 24, 4, 0.90)' : 'rgba(6, 9, 13, 0.86)';
      ctx.strokeStyle = ready ? '#f2c94c' : '#6b7a8a';
      ctx.lineWidth = 7;
      const r = 24;
      ctx.beginPath();
      ctx.moveTo(r, 8);
      ctx.lineTo(W - r, 8);
      ctx.quadraticCurveTo(W - 8, 8, W - 8, r);
      ctx.lineTo(W - 8, H - r);
      ctx.quadraticCurveTo(W - 8, H - 8, W - r, H - 8);
      ctx.lineTo(r, H - 8);
      ctx.quadraticCurveTo(8, H - 8, 8, H - r);
      ctx.lineTo(8, r);
      ctx.quadraticCurveTo(8, 8, r, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // crâne à gauche
      ctx.save();
      ctx.translate(78, 82);
      ctx.fillStyle = ready ? '#fff3cf' : '#e2e9f1';
      ctx.strokeStyle = ready ? '#8a6a12' : '#2a333d';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, -8, 40, Math.PI, 0);
      ctx.lineTo(31, 22);
      ctx.quadraticCurveTo(31, 38, 9, 40);
      ctx.lineTo(-9, 40);
      ctx.quadraticCurveTo(-31, 38, -31, 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ready ? '#3a2a05' : '#161d24';
      ctx.beginPath();
      ctx.ellipse(-15, 0, 11, 13, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(15, 0, 11, 13, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-14, 28);
      ctx.lineTo(-14, 40);
      ctx.moveTo(0, 28);
      ctx.lineTo(0, 42);
      ctx.moveTo(14, 28);
      ctx.lineTo(14, 40);
      ctx.stroke();
      ctx.restore();

      // « N / 100 »
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 96px sans-serif';
            ctx.fillStyle = ready ? '#f7d774' : '#eef4fb';
            const numText = String(shown);
            ctx.fillText(numText, 128, 84);
            const numWidth = ctx.measureText(numText).width;
            ctx.font = 'bold 40px sans-serif';
            ctx.fillStyle = ready ? '#f2c94c' : '#b7c6d6';
            ctx.fillText(`/ ${QueensDomainEngine.EXCALIBUR_SOULS}`, 128 + numWidth + 10, 98);

      if (this.excaliburCounterTexture) this.excaliburCounterTexture.needsUpdate = true;
    }

  /** Bloque la pierre d'Excalibur (réinjecté après chaque reconstruction des colliders). */
  private addExcaliburCollider() {
    if (!this.excaliburStone) return;
    const p = this.excaliburStone.position;
    const half = 0.8;
    this.activeColliders.push({
          id: 'ph_excalibur_stone',
          minX: p.x - half,
      maxX: p.x + half,
      minY: 0,
      maxY: 1.55,
      minZ: p.z - half,
      maxZ: p.z + half,
      solid: true,
    });
  }

  /** Interactables visibles/activables en tenant compte de la progression. */
  private getActiveInteractables(): InteractableItem[] {
      if (this.isPh()) {
        const prog = this.phProgression;
        const list = this.baseInteractables().filter((item) => {
          if (item.kind === 'ph_item' && item.phItem) {
            const owned: Record<string, boolean> = {
              pickaxe: prog.hasPickaxe,
              templeKey: prog.hasTempleKey,
              obsidianBoots: prog.hasObsidianBoots,
              doubleJump: prog.hasDoubleJump,
              divingSuit: prog.hasDivingSuit,
              rayStaff: prog.hasRayStaff,
            };
            if (owned[item.phItem]) return false;
          }
          if (item.kind === 'ph_door' && item.phDoorId && prog.dynamicFlags[item.phDoorId]) {
            return false;
          }
          // Coffre du chasseur déjà pillé : plus de prompt
          if (item.kind === 'ph_chest' && prog.hasBow) return false;
          if (item.id === 'ph_end_bed' && !prog.dynamicFlags['ph_dead_world']) return false;
          return true;
        });
        // Excalibur : prompt dynamique tant que l'épée est dans la pierre
        if (this.excaliburStone && !prog.hasExcalibur) {
                const p = this.excaliburStone.position;
          list.push({
            id: 'ph_excalibur',
            kind: 'ph_excalibur',
            position: { x: p.x, y: p.y, z: p.z },
            radius: 2.4,
            label: 'Excalibur — scellée dans la pierre',
                      });
                    }
                    // La note du chevalier mort, assis contre son arbre
                    if (this.excaliburNote) {
                      const q = this.excaliburNote.position;
                      list.push({
                        id: 'ph_excalibur_note',
                        kind: 'note',
                        noteId: 'ph_excalibur_note',
                        position: { x: q.x, y: q.y, z: q.z },
                        radius: 2.9,
                                    label: 'Lire la note posée sur le squelette',
                      });
                    }
                    return list;
      }
    return this.interactables.filter((item) => {
      if (item.id === 'cp_courtyard' && !this.progression.miniBossDefeated) return false;
      if (item.id === 'drawbridge_lever' && this.progression.drawbridgeLowered) return false;
      if (item.id === 'upper_chest' && this.progression.chestOpened) return false;
      return true;
    });
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
    if (activeTag === 'TEXTAREA' || activeTag === 'INPUT') {
      return;
    }

    const key = e.key.toLowerCase();
    // Neutralise les raccourcis navigateur (Ctrl+D, Ctrl+S, Ctrl+F…) pendant le jeu
    if ((e.ctrlKey || e.metaKey) && this.isPlayableActive()) {
      e.preventDefault();
    }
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
        this.pressedKeys.add(key);
        if (!e.repeat) this.setEditorTool('marker');
        return;
      }
      if (key === 'r') {
        this.pressedKeys.add(key);
        if (!e.repeat) this.setEditorTool('draw');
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
      // Double saut Prince House : une pression fraîche en plein air déclenche le saut aérien
      if (!e.repeat && this.canAirJump()) {
        this.performAirJump();
      } else if (!e.repeat) {
        this.jumpBufferTimer = 0.13;
      }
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
    if (key === '4' && this.progression.hasBoomerang && this.combat.rightWeapon !== 'boomerang') {
      this.combat.rightWeapon = 'boomerang';
      this.syncWeaponVisibility();
      this.pushHudSnapshot();
    }
    if (key === '5' && this.isPh() && this.phProgression.hasPickaxe && this.combat.rightWeapon !== 'pickaxe') {
      this.combat.rightWeapon = 'pickaxe';
      this.syncWeaponVisibility();
      this.pushHudSnapshot();
    }
    if (key === '6' && this.isPh() && this.phProgression.hasRayStaff && this.combat.rightWeapon !== 'raystaff') {
      this.combat.rightWeapon = 'raystaff';
      this.syncWeaponVisibility();
      this.pushHudSnapshot();
    }
    if (key === '7' && this.isPh() && this.phProgression.hasBow && this.combat.rightWeapon !== 'bow') {
          this.combat.rightWeapon = 'bow';
          this.syncWeaponVisibility();
          this.pushHudSnapshot();
        }
        if (key === '8' && this.isPh() && this.phProgression.hasExcalibur && this.combat.rightWeapon !== 'excalibur') {
          this.combat.rightWeapon = 'excalibur';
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
    if ((key === 'e' || key === 'r') && this.isFreecamActive()) {
      const markerHeld = this.pressedKeys.has('e');
      const drawHeld = this.pressedKeys.has('r');
      if ((this.editorTool === 'marker' && !markerHeld) || (this.editorTool === 'draw' && !drawHeld)) {
        this.setEditorTool(drawHeld ? 'draw' : markerHeld ? 'marker' : 'select');
      }
    }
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
      this.isPh()
        ? {
            hasPickaxe: this.phProgression.hasPickaxe,
            hasRayStaff: this.phProgression.hasRayStaff,
            hasBoomerang: this.progression.hasBoomerang,
                        hasBow: this.phProgression.hasBow,
                        hasExcalibur: this.phProgression.hasExcalibur,
                      }
        : { hasBoomerang: this.progression.hasBoomerang },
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
          : next === 'boomerang'
          ? 'Boomerang équipé'
          : next === 'pickaxe'
          ? 'Pioche équipée'
          : next === 'raystaff'
          ? 'Bâton de rayon équipé'
          : next === 'bow'
          ? 'Arc du chasseur équipé (portée ×2)'
          : 'Épée équipée',
        1.8,
      );
      this.pushHudSnapshot();
    }
  };

  /**
   * Remplace les viewmodels procéduraux par les meshes authored dans Blender
   * (public/assets/weapons/weapons.glb). Les rigs gardent leurs animations :
   * seule leur descendance change.
   */
  private applyWeaponKit() {
    const rigs: Array<[THREE.Group, WeaponKitName]> = [
      [this.swordRig, 'sword'],
      [this.maceRig, 'mace'],
      [this.staffRig, 'staff'],
      [this.pickaxeRig, 'pickaxe'],
      [this.raystaffRig, 'raystaff'],
      [this.bowRig, 'bow'],
      [this.shieldRig, 'shield'],
            [this.boomerangRig, 'boomerang'],
            [this.excaliburRig, 'excalibur'],
    ];
    for (const [rig, name] of rigs) {
      swapRigMesh(rig, name);
    }

    // Le modèle de l'arc est plus fin que l'ancien torus : on rééquilibre l'échelle.
    this.bowRig.scale.setScalar(1.0);
    // Boomerang projeté (mesh volant indépendant du rig de vue).
    const flyingBoomerang = createWeaponObject('boomerang');
    if (flyingBoomerang) {
      this.boomerang.mesh.clear();
      this.boomerang.mesh.add(flyingBoomerang);
    }

    // Excalibur plantée dans la pierre : même mesh que l'arme en main
    if (this.excaliburBladeAnchor) {
      const planted = createWeaponObject('excalibur');
      if (planted) {
        const fallback = this.excaliburBladeAnchor.children[0];
        if (fallback) this.excaliburBladeAnchor.remove(fallback);
        planted.rotation.x = Math.PI;
        planted.scale.setScalar(1.2);
        this.excaliburBladeAnchor.add(planted);
      }
    }

    // La masse exposée sur son piédestal (Niveau 0) reçoit le même mesh.
    const pedestalMace = this.world.macePedestal.userData.maceObj as THREE.Group | undefined;
    if (pedestalMace) {
      const pedestalModel = createWeaponObject('mace');
      if (pedestalModel) {
        pedestalMace.clear();
        pedestalMace.add(pedestalModel);
      }
    }
  }

  private syncWeaponVisibility() {
    this.swordRig.visible = this.combat.rightWeapon === 'sword';
    this.maceRig.visible = this.combat.rightWeapon === 'mace';
    this.staffRig.visible = this.combat.rightWeapon === 'staff';
    this.pickaxeRig.visible = this.combat.rightWeapon === 'pickaxe';
    this.raystaffRig.visible = this.combat.rightWeapon === 'raystaff';
    this.boomerangRig.visible = this.combat.rightWeapon === 'boomerang';
    this.bowRig.visible = this.combat.rightWeapon === 'bow';
    this.excaliburRig.visible = this.combat.rightWeapon === 'excalibur';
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
    if (this.world.campfire) {
      this.world.campfire.userData.flameGroup.visible = false;
      this.world.campfire.userData.light.intensity = 0;
    }
    if (this.world.forestChest) {
      this.world.forestChest.userData.lidPivot.rotation.x = 0;
      this.world.forestChest.userData.glowOrb.visible = false;
    }
    this.boomerang.active = false;
    this.boomerang.mesh.visible = false;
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
    this.worldMode = 'niveau0';
    this.applyBlenderRootsVisibility();
    this.levelData = loadSavedLevelData(this.levelStorageKey(), 'niveau0');
    this.resetWorldPropsAndProgression();
    let restored = false;
    try {
      const raw = localStorage.getItem('proto_save_v1');
      const data = raw ? JSON.parse(raw) : null;
      if (data?.progression && !data.progression.hellRelicClaimed) {
        this.progression = { ...this.progression, ...data.progression };
        restored = true;
      }
    } catch {
      // sauvegarde corrompue — nouvelle partie
    }
    if (restored) {
      this.applyProtoRestoredVisuals();
      this.spawnAllEnemies(); // respawn z uwzględnieniem flag (np. pokonany miniboss)
      if (this.progression.hasMace) this.combat.rightWeapon = 'mace';
      else if (this.progression.hasMagicStaff) this.combat.rightWeapon = 'staff';
      this.syncWeaponVisibility();
      const res = respawnAtActiveCheckpoint(this.combat, this.progression);
      this.playerPos.set(res.spawnPos.x, res.spawnPos.y, res.spawnPos.z);
    } else {
      this.playerPos.set(
        this.levelData.playerSpawn.x,
        this.levelData.playerSpawn.y,
        this.levelData.playerSpawn.z,
      );
    }
    this.playerVel.set(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0;
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.elapsedSec = 0;
    this.drawbridgeHintShown = false;
    this.sound.stopTitleMusic();
    this.sound.setBossMode(false);
    this.sound.startExplorationMusic();
    this.showBanner(
      restored
        ? 'Le prototype reprend — reliques et progrès restaurés.'
        : 'Grand Pont — Sautez à droite vers le sentier pour trouver le levier du pont-levis',
      4.5,
    );
    this.pushHudSnapshot();
  }

  /** Démarre la grande aventure Prince House : la chambre du prince, au sommet de la tour. */
  /** Sauvegarde la progression aventure dans localStorage (objets, flags, checkpoint). */
  private savePhProgression() {
      if (this.phase !== 'playing' || !this.isPh()) return;
      try {
        localStorage.setItem(
          'ph_save_v1',
          JSON.stringify({ progression: this.phProgression, kills: this.combat.kills }),
        );
      } catch {
        // quota ou navigation privée — silencieux
      }
    }

  private readProtoInventory(): ProtoInventory {
    const inventory: ProtoInventory = {
      hasMagicStaff: false,
      hasMace: false,
      hasBoomerang: false,
    };
    const merge = (source: unknown) => {
      if (!source || typeof source !== 'object') return;
      const progression = source as Partial<ProtoInventory>;
      inventory.hasMagicStaff ||= progression.hasMagicStaff === true;
      inventory.hasMace ||= progression.hasMace === true;
      inventory.hasBoomerang ||= progression.hasBoomerang === true;
    };
    try {
      const raw = localStorage.getItem(PROTO_INVENTORY_STORAGE_KEY);
      merge(raw ? JSON.parse(raw) : null);
    } catch {
      merge(null);
    }
    try {
      const raw = localStorage.getItem('proto_save_v1');
      merge(raw ? JSON.parse(raw)?.progression : null);
    } catch {
      merge(null);
    }
    return inventory;
  }

  private writeProtoInventory() {
    try {
      const inventory: ProtoInventory = {
        hasMagicStaff: this.progression.hasMagicStaff,
        hasMace: this.progression.hasMace,
        hasBoomerang: this.progression.hasBoomerang,
      };
      localStorage.setItem(PROTO_INVENTORY_STORAGE_KEY, JSON.stringify(inventory));
    } catch {
      return;
    }
  }

  /** Sauvegarde la progression du prototype (reliques, portes, destructibles, checkpoint). */
  private saveProtoProgression() {
    if (this.phase !== 'playing' || this.isPh()) return;
    try {
      localStorage.setItem('proto_save_v1', JSON.stringify({ progression: this.progression }));
    } catch {
      // quota ou navigation privée — silencieux
    }
    this.writeProtoInventory();
  }

  private applyProtoRestoredVisuals() {
    const p = this.progression;
    this.world.bouldersGroup.visible = !p.bouldersDestroyed;
    this.world.bossSealMesh.visible = !p.miniBossDefeated;
    if (p.miniBossDefeated) {
      this.world.courtyardBrazier.userData.flameGroup.visible = true;
      this.world.courtyardBrazier.userData.light.intensity = 3.5;
    }
    if (this.world.macePedestal.userData.maceObj) {
      this.world.macePedestal.userData.maceObj.visible = !p.hasMace;
    }
    if (p.chestOpened) this.world.chestGroup.userData.glowOrb.visible = false;
    if (p.campfireLit && this.world.campfire) {
      this.world.campfire.userData.flameGroup.visible = true;
      this.world.campfire.userData.light.intensity = 3.2;
    }
    if (p.hasBoomerang && this.world.forestChest) {
      this.world.forestChest.userData.lidPivot.rotation.x = -1.9;
      this.world.forestChest.userData.glowOrb.visible = true;
    }
    const protoSeal = this.scene.getObjectByName('hell_demon_gate');
    if (protoSeal) protoSeal.visible = !p.demonDefeated;
  }

  private loadPhSave(): { progression: ReturnType<typeof createInitialPhProgression>; kills?: number } | null {
    try {
      const raw = localStorage.getItem('ph_save_v1');
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object' || !data.progression) return null;
      return data;
    } catch {
      return null;
    }
  }

  public startPrinceHouse() {
    this.worldMode = 'princehouse';
    this.applyBlenderRootsVisibility();
    this.ensurePhWorld();
    this.levelData = loadSavedLevelData(this.levelStorageKey(), 'prince');
    const fresh = createInitialPhProgression();
    const save = this.loadPhSave();
    const restored = save?.progression ?? null;
    this.phProgression = restored
      ? { ...fresh, ...restored, dynamicFlags: { ...(restored.dynamicFlags ?? {}) } }
      : fresh;
    this.combat = createInitialPlayerCombat();
            // les ennemis vaincus sont cumulés sur la partie sauvegardée (sceau d'Excalibur)
            this.combat.kills = Math.max(0, Math.floor(Number(save?.kills) || 0));
        const protoInventory = this.readProtoInventory();
        this.progression = createInitialProgression();
    // la baguette de feu est acquise dans le prototype — le prince la conserve en aventure
    this.progression.hasMagicStaff = protoInventory.hasMagicStaff;
    this.progression.hasMace = protoInventory.hasMace;
    this.progression.hasBoomerang = protoInventory.hasBoomerang;
    this.discoveredSpots = new Set<string>();
    this.destructibleHp = new Map<string, number>();
    this.activeNoteId = null;
    this.airJumpsUsed = 0;
    this.oxygen = 100;
    this.rayBeamTimer = 0;
    if (this.rayBeamMesh) this.rayBeamMesh.visible = false;
    for (const [, mesh] of this.phWorld?.destructibleMeshes ?? []) {
      mesh.visible = true;
    }
    // état sauvegardé : destructibles déjà brisés invisibles, items déjà pris cachés
    // (si le GLB est encore en chargement, applyPhRestoredVisuals sera rappelé à la fin du chargement)
    if (restored) this.applyPhRestoredVisuals();

    this.resetInputStates();
    this.rebuildCustomPropsAndColliders();
    this.spawnAllEnemies();
    this.syncWeaponVisibility();

    // Lancement depuis le titre (ou apres le proto) : toujours dans la chambre du prince.
    // La progression est restauree, mais le point de depart est la chambre.
    const spawnPos = PH_PLAYER_SPAWN;
    this.playerPos.set(spawnPos.x, spawnPos.y + 0.05, spawnPos.z);
    this.playerVel.set(0, 0, 0);
    this.yaw = Math.PI; // face à la porte de la chambre, vers le sud
    this.pitch = 0;
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.elapsedSec = 0;
    this.sound.stopTitleMusic();
    this.sound.setBossMode(false);
    this.sound.startExplorationMusic();
    this.showBanner(
      restored
        ? 'Le voyage du Prince reprend — vos reliques sont intactes.'
        : 'Chambre du Prince — Descendez de la tour. Quelque chose manque dans votre poitrine.',
      5.5,
    );
    this.pushHudSnapshot();
  }

  public startEditor(mode: 'niveau0' | 'prince' = 'niveau0') {
    this.worldMode = mode === 'prince' ? 'princehouse' : 'niveau0';
    if (this.isPh()) this.ensurePhWorld();
    this.levelData = loadSavedLevelData(this.levelStorageKey(), mode);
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
    this.sound.stopTitleMusic();
    this.sound.pauseExplorationMusic();
    this.showBanner('Éditeur de Niveau — Clic droit pour tourner · ZQSD/Espace/C voler · E Marqueur · R Dessin', 4.5);
    this.pushHudSnapshot();
  }

  /** Bascule l'éditeur sur l'autre monde — sauvegarde le niveau courant avant. */
  public switchEditorWorld() {
    if (this.phase !== 'editor') return;
    saveLevelDataToStorage(this.levelData, this.levelStorageKey());
    const next = this.isPh() ? 'niveau0' : 'prince';
    this.startEditor(next);
    this.showBanner(next === 'prince' ? 'Éditeur — Monde Aventure' : 'Éditeur — Monde Prototype', 2.8);
  }

  public setEditorMode(mode: EditorMode) {
    if (this.phase !== 'editor' || this.editorMode === mode) return;
    this.resetInputStates();
    if (mode === 'playtest') {
      this.combat = createInitialPlayerCombat();
      this.progression = createInitialProgression();
      if (this.isPh()) {
        this.phProgression = createInitialPhProgression();
        this.oxygen = 100;
      }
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
    if ((tool === 'marker' && !this.pressedKeys.has('e')) || (tool === 'draw' && !this.pressedKeys.has('r'))) {
      tool = 'select';
    }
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
    if (this.isPh() && this.phWorld) {
      this.phWorld.root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh && obj.visible) targets.push(obj as THREE.Mesh);
      });
    }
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
    saveLevelDataToStorage(this.levelData, this.levelStorageKey());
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
    saveLevelDataToStorage(this.levelData, this.levelStorageKey());
    this.selectedEntity = null;
    this.selectionBoxHelper.visible = false;
    this.rebuildCustomPropsAndColliders();
    this.spawnAllEnemies();
    this.showBanner('Niveau JSON importé avec succès !', 2.8);
    this.pushHudSnapshot();
    return true;
  }

  public resetEditorLevel() {
    clearSavedLevelData(this.levelStorageKey());
    this.levelData = createDefaultLevelData(this.isPh() ? 'prince' : 'niveau0');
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
    const wasEnding = this.activeNoteId === 'ph_ending_take' || this.activeNoteId === 'ph_ending_leave';
    this.activeNoteId = null;
    if (wasEnding) {
      // fin atteinte — retour au titre, la sauvegarde aventure est effacée
      localStorage.removeItem('ph_save_v1');
      this.returnToTitle();
      return;
    }
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.pushHudSnapshot();
  }

  /** Epilogue monde mort : tous les ennemis meurent et tombent AU SOL (aeriens inclus). */
  private killAllEnemiesToGround() {
    for (const e of this.enemies) {
      if (e.state !== 'dead') {
        e.state = 'dead';
        (e as unknown as { corpseKeep?: boolean }).corpseKeep = true;
      }
      let ground = -Infinity;
      for (const box of this.activeColliders) {
        if (e.pos.x >= box.minX && e.pos.x <= box.maxX &&
            e.pos.z >= box.minZ && e.pos.z <= box.maxZ &&
            box.maxY <= e.pos.y + 0.6 && box.maxY > ground) {
          ground = box.maxY;
        }
      }
      if (ground > -Infinity) e.pos.y = ground;
    }
  }

  public choosePhEnding(choice: 'take' | 'leave') {
    if (this.activeNoteId !== 'ph_heart_choice') return;
    this.activeNoteId = null;
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.phEnding = choice;
    if (choice === 'take') {
      this.phProgression.dynamicFlags['ph_dead_world'] = true;
      this.killAllEnemiesToGround();
      this.renderer.domElement.style.filter = 'saturate(0.45) brightness(0.82)';
      this.showBanner('Ton coeur bat dans ta poitrine — mais le monde deperit. Rentre dormir dans ta tour.', 6.5);
    } else {
      this.phCine = { mode: 'sit', t: 0 };
      this.showBanner("Le monde bat encore. Toi, tu t'eteins.", 5.0);
    }
    this.pushHudSnapshot();
  }

  private finishPhEnding() {
    this.phCine = null;
    this.cineRoll = 0;
    this.eyeHeightSmooth = 1.62;
    this.pitch = 0;
    this.phFade = 0;
    this.renderer.domElement.style.filter = '';
    localStorage.removeItem('ph_save_v1');
    this.returnToTitle();
  }

  private updatePhEpilogue(dt: number): boolean {
    if (!this.isPh()) return false;
    const deadWorld = !!this.phProgression.dynamicFlags['ph_dead_world'];
    if (deadWorld) {
      this.killAllEnemiesToGround();
      if (this.renderer.domElement.style.filter === '') {
        this.renderer.domElement.style.filter = 'saturate(0.45) brightness(0.82)';
      }
      this.phAshTimer -= dt;
      if (this.phAshTimer <= 0) {
        this.phAshTimer = 0.09;
        const a = Math.random() * Math.PI * 2;
        const r = 1.5 + Math.random() * 11;
        this.emitParticles(
          this.playerPos.x + Math.cos(a) * r,
          this.playerPos.y + 4.5 + Math.random() * 3,
          this.playerPos.z + Math.sin(a) * r,
          2,
          0x9a948c,
          0.7,
          2.4,
        );
      }
    }
    if (!this.phCine) return false;
    this.phCine.t += dt;
    const t = this.phCine.t;
    const k = Math.min(1, dt * 2.1);
    if (this.phCine.mode === 'sit') {
      if (t < 2.4) {
        this.playerPos.x = THREE.MathUtils.lerp(this.playerPos.x, 1000.4, k);
        this.playerPos.z = THREE.MathUtils.lerp(this.playerPos.z, -205.7, k);
        this.playerPos.y = THREE.MathUtils.lerp(this.playerPos.y, -12, Math.min(1, dt * 3));
        this.yaw = Math.PI;
      } else if (t < 3.8) {
        this.eyeHeightSmooth = THREE.MathUtils.lerp(this.eyeHeightSmooth, 0.85, Math.min(1, dt * 3));
      } else if (t < 5.2) {
        const e = Math.min(1, (t - 3.8) / 1.4) ** 2;
        this.cineRoll = e * 0.85;
        this.eyeHeightSmooth = THREE.MathUtils.lerp(0.85, 0.35, e);
        this.pitch = THREE.MathUtils.lerp(this.pitch, 0.3, Math.min(1, dt * 2));
      } else {
        this.phFade = Math.min(1, (t - 5.2) / 2.8);
        this.pushHudSnapshot();
        if (this.phFade >= 1) this.finishPhEnding();
      }
    } else {
      if (t < 1.9) {
        this.playerPos.x = THREE.MathUtils.lerp(this.playerPos.x, 997.1, k);
        this.playerPos.z = THREE.MathUtils.lerp(this.playerPos.z, -37.7, k);
        this.playerPos.y = THREE.MathUtils.lerp(this.playerPos.y, 12.05, k);
        this.eyeHeightSmooth = THREE.MathUtils.lerp(this.eyeHeightSmooth, 0.55, k);
        this.pitch = THREE.MathUtils.lerp(this.pitch, 1.15, Math.min(1, dt * 2.2));
        this.yaw = THREE.MathUtils.lerp(this.yaw, Math.PI / 2, Math.min(1, dt * 2));
      } else {
        this.phFade = Math.min(1, (t - 1.9) / 3.0);
        this.pushHudSnapshot();
        if (this.phFade >= 1) this.finishPhEnding();
      }
    }
    return true;
  }

  public returnToTitle() {
    // Le décor du titre est le monde proto (pont/château) — on le réaffiche après une partie PH.
    this.worldMode = 'niveau0';
    this.applyBlenderRootsVisibility();
    this.phase = 'title';
    this.editorMode = 'freecam';
    this.selectedEntity = null;
    this.selectionBoxHelper.visible = false;
    document.body.dataset.state = 'title';
    this.sound.pauseExplorationMusic();
    this.sound.startTitleMusic();
    this.resetInputStates();
    document.exitPointerLock?.();
    this.pushHudSnapshot();
  }

  public respawnFromDeath() {
    if (this.isPh()) {
      this.combat.hp = this.combat.maxHp;
      this.combat.mana = this.combat.maxMana;
      this.combat.isBlocking = false;
      this.combat.isSprinting = false;
      this.combat.deaths += 1;
      this.oxygen = 100;
      const cpPos = PH_CHECKPOINT_POSITIONS[this.phProgression.activeCheckpoint] ?? PH_CHECKPOINT_POSITIONS.ph_bedroom;
      this.resetInputStates();
      this.playerPos.set(cpPos.x, cpPos.y + 0.05, cpPos.z);
      this.playerVel.set(0, 0, 0);
      this.yaw = Math.PI;
      this.pitch = 0;
      this.spawnAllEnemies();
    } else {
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

  private showBanner(msg: string, duration = 2.8, options?: { itemPickup?: boolean; important?: boolean }) {
    if (this.phase !== 'editor' && !options?.itemPickup && !options?.important) return;
    this.bannerMessage = msg;
    this.bannerTimer = duration;
  }

  private beginAttackStep() {
    this.attackStepTimer = ATTACK_STEP_DURATION;
    this.attackStepYaw = this.yaw;
  }

  private canChainDiveAttack(): boolean {
    const weapon = this.combat.rightWeapon;
    return (
      this.aerialBounceTimer > 0 &&
      !this.playerGrounded &&
      !this.diveAttackActive &&
      (weapon === 'sword' || weapon === 'mace' || weapon === 'pickaxe' || weapon === 'excalibur')
    );
  }

  private beginDiveAttack() {
    const weapon = this.combat.rightWeapon;
    this.diveAttackActive = true;
    this.diveAttackHitEnemyIds.clear();
    this.diveAttackDidHit = false;
    this.diveAttackDamage = computeDiveAttackDamage(weapon);
    this.aerialBounceTimer = 0;
    this.attackStepTimer = 0;
    this.lungeTimer = 0;
    this.lungeArmed = false;
    this.lungeAnimActive = false;
    this.lungeWasAirborne = false;
    this.lungeLandingTimer = 0;
    this.isLungeStrike = false;
    this.diveAttackGroundHoldTimer = 0;
    this.diveAttackSlowTimer = 0;
    this.rightSwingDuration = 0.34;
    this.rightSwingTimer = this.rightSwingDuration;
    this.rightSwingCooldown = 0.42;
    this.swordHitDelivered = true;
    if (weapon === 'mace') this.sound.playMaceSwing();
    else this.sound.playSwordSwing();
    this.trauma = Math.min(1, this.trauma + 0.12);
  }

  private updateDiveAttackHits() {
    if (!this.diveAttackActive) return;
    const heavyMaceHit = this.combat.rightWeapon === 'mace';
    for (const enemy of this.enemies) {
      if (enemy.state === 'dead' || this.diveAttackHitEnemyIds.has(enemy.spec.id)) continue;
      const dx = enemy.pos.x - this.playerPos.x;
      const dz = enemy.pos.z - this.playerPos.z;
      const horizDist = Math.hypot(dx, dz);
      const dy = Math.abs((enemy.pos.y + 0.9) - (this.playerPos.y + 0.9));
      if (horizDist <= DIVE_ATTACK_RADIUS && dy <= 2.05) {
        this.diveAttackHitEnemyIds.add(enemy.spec.id);
        this.diveAttackDidHit = true;
        this.damageEnemy(enemy, this.diveAttackDamage, this.playerPos, heavyMaceHit ? 8.5 : 6.5, heavyMaceHit);
      }
    }
  }

  private finishDiveAttack() {
    if (!this.diveAttackActive) return;
    this.diveAttackActive = false;
    this.diveAttackHitEnemyIds.clear();
    this.rightSwingTimer = 0;
    this.swordHitDelivered = true;
    this.diveAttackGroundHoldTimer = DIVE_ATTACK_GROUND_HOLD_DURATION;
    this.diveAttackSlowTimer = DIVE_ATTACK_SLOW_DURATION;
    this.playerVel.x *= 0.25;
    this.playerVel.z *= 0.25;
    this.emitParticles(this.playerPos.x, this.playerPos.y + 0.16, this.playerPos.z, this.diveAttackDidHit ? 18 : 10, 0xbca98b, 4.8, 0.38);
    this.trauma = Math.min(1, this.trauma + (this.diveAttackDidHit ? 0.18 : 0.08));
    this.diveAttackDidHit = false;
  }

  public triggerRightHandAction() {
    if (!this.isPlayableActive()) return;
    const chainDiveAttack = this.canChainDiveAttack();
    if (this.rightSwingCooldown > 0 && !chainDiveAttack) return;
    if (chainDiveAttack) {
      this.beginDiveAttack();
      return;
    }

    const wasSprinting = this.isCurrentlySprinting();
    let triggeredLunge = false;
    this.meleeHitLanded = false;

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
      this.lungeLandingTimer = 0;
      this.lungeArmed = true;
      this.isLungeStrike = true;
      this.lungeAnimActive = true;
      this.trauma = Math.min(1, this.trauma + 0.16);
      this.emitParticles(this.playerPos.x, this.playerPos.y + 0.4, this.playerPos.z, 10, 0xd9cfb8, 5.5, 0.32);
      triggeredLunge = true;
    };

    const beginBasicAttackStepIfNeeded = () => {
      if (!triggeredLunge) this.beginAttackStep();
    };

    if (this.combat.rightWeapon === 'sword' || this.combat.rightWeapon === 'excalibur') {
          beginSprintLungeIfNeeded();
          beginBasicAttackStepIfNeeded();
          this.rightSwingDuration = triggeredLunge ? 0.34 : 0.28;
          this.rightSwingTimer = this.rightSwingDuration;
          this.rightSwingCooldown = triggeredLunge ? 0.40 : 0.36;
          this.swordHitDelivered = false;
          this.sound.playSwordSwing();
          if (triggeredLunge) this.pushHudSnapshot();
        } else if (this.combat.rightWeapon === 'mace') {
      beginSprintLungeIfNeeded();
      beginBasicAttackStepIfNeeded();
      this.rightSwingDuration = triggeredLunge ? 0.48 : 0.44;
      this.rightSwingTimer = this.rightSwingDuration;
      this.rightSwingCooldown = triggeredLunge ? 0.58 : 0.54;
      this.swordHitDelivered = false;
      this.sound.playMaceSwing();
      if (triggeredLunge) this.pushHudSnapshot();
    } else if (this.combat.rightWeapon === 'pickaxe') {
      beginSprintLungeIfNeeded();
      beginBasicAttackStepIfNeeded();
      this.rightSwingDuration = triggeredLunge ? 0.36 : 0.3;
      this.rightSwingTimer = this.rightSwingDuration;
      this.rightSwingCooldown = triggeredLunge ? 0.44 : 0.38;
      this.swordHitDelivered = false;
      this.sound.playSwordSwing();
      if (triggeredLunge) this.pushHudSnapshot();
    } else if (this.combat.rightWeapon === 'staff') {
      const cast = tryConsumeFireballMana(this.combat.mana, this.progression.hasMagicStaff);
      if (!cast.ok) {
        this.showBanner('Mana insuffisant !', 1.2);
        return;
      }
      beginSprintLungeIfNeeded();
      beginBasicAttackStepIfNeeded();
      this.combat.mana = cast.nextMana;
      this.rightSwingDuration = 0.24;
      this.rightSwingTimer = 0.24;
      this.rightSwingCooldown = 0.42;
      this.spawnFireball();
      this.sound.playFireballCast();
      this.pushHudSnapshot();
    } else if (this.combat.rightWeapon === 'raystaff') {
      if (this.combat.mana < 8) {
        this.showBanner('Mana insuffisant !', 1.2);
        return;
      }
      this.combat.mana -= 8;
      beginBasicAttackStepIfNeeded();
      this.rightSwingDuration = 0.22;
      this.rightSwingTimer = 0.22;
      this.rightSwingCooldown = 0.4;
      this.fireRayBeam();
      this.sound.playFireballCast();
      this.pushHudSnapshot();
    } else if (this.combat.rightWeapon === 'boomerang') {
      if (this.boomerang.active) return;
      this.throwBoomerang();
      beginBasicAttackStepIfNeeded();
      this.rightSwingDuration = 0.22;
      this.rightSwingTimer = 0.22;
      this.rightSwingCooldown = 0.45;
      this.pushHudSnapshot();
    } else if (this.combat.rightWeapon === 'bow') {
      beginBasicAttackStepIfNeeded();
      this.rightSwingDuration = 0.18;
      this.rightSwingTimer = 0.18;
      this.rightSwingCooldown = 0.5;
      this.fireBow();
      this.pushHudSnapshot();
    }
  }

  /**
   * Tir à l'arc : flèche droite (légère gravité) qui porte 2× plus loin que le
   * boomerang (BOW_RANGE = 28 m contre 14 m).
   */
  private fireBow() {
    const dir = new THREE.Vector3(0, 0, -1).applyEuler(this.camera.rotation).normalize();
    let arrow = this.arrows.find((a) => a.stuck <= 0 && a.mesh.visible === false);
    if (!arrow) {
      if (this.arrows.length >= 8) arrow = this.arrows[0];
      else {
        const mesh = createWeaponObject('arrow') ?? createArrowMesh();
        this.scene.add(mesh);
        arrow = { mesh, pos: new THREE.Vector3(), vel: new THREE.Vector3(), traveled: 0, stuck: 0 };
        this.arrows.push(arrow);
      }
    }
    const bowCenter = this.weaponTipWorld(this.bowRig, _v2);
    arrow.pos.copy(bowCenter);
    // La flèche part du centre de l'arc mais converge vers le point visé (~25 m).
    arrow.vel
      .copy(this.camera.position)
      .addScaledVector(dir, 25)
      .sub(bowCenter)
      .normalize()
      .multiplyScalar(42);
    arrow.traveled = 0;
    arrow.stuck = 0;
    arrow.mesh.position.copy(arrow.pos);
    arrow.mesh.visible = true;
    arrow.mesh.lookAt(arrow.pos.clone().add(arrow.vel));
    this.sound.playBowShot();
  }

  private updateArrows(dt: number) {
    for (const a of this.arrows) {
      if (!a.mesh.visible) continue;
      if (a.stuck > 0) {
        a.stuck -= dt;
        if (a.stuck <= 0) a.mesh.visible = false;
        continue;
      }
      a.vel.y -= 5.5 * dt;
      const step = a.vel.length() * dt;
      a.pos.addScaledVector(a.vel, dt);
      a.traveled += step;
      a.mesh.position.copy(a.pos);
      a.mesh.lookAt(_v1.copy(a.pos).add(a.vel));

      // Ennemis
      let hit = false;
      for (const e of this.enemies) {
        if (e.state === 'dead') continue;
        if (a.pos.distanceTo(_v1.set(e.pos.x, e.pos.y + 1.0, e.pos.z)) < 1.25) {
          this.damageEnemy(e, 34, a.pos, 5.0);
          this.emitParticles(a.pos.x, a.pos.y, a.pos.z, 8, 0xd9d2bd, 4.0, 0.3);
          hit = true;
          break;
        }
      }
      // Murs / sol
      if (!hit) {
        for (const box of this.activeColliders) {
          if (!box.solid) continue;
          if (box.tag && box.tag.startsWith('!') && this.phProgression.dynamicFlags[box.tag.slice(1)]) continue;
          if (box.tag && !box.tag.startsWith('!') && this.phProgression.dynamicFlags[box.tag]) continue;
          if (box.tag === 'boulders' && this.progression.bouldersDestroyed) continue;
          if (box.tag === 'drawbridge_raised' && this.progression.drawbridgeLowered) continue;
          if (box.tag === 'drawbridge_lowered' && !this.progression.drawbridgeLowered) continue;
          if (box.tag === 'boss_gate' && this.progression.miniBossDefeated) continue;
          if (box.tag === 'demon_gate' && this.progression.demonDefeated) continue;
          if (box.tag === 'hell_demon_gate' && this.progression.demonDefeated) continue;
          if (
            a.pos.x >= box.minX - 0.12 && a.pos.x <= box.maxX + 0.12 &&
            a.pos.y >= box.minY - 0.12 && a.pos.y <= box.maxY + 0.12 &&
            a.pos.z >= box.minZ - 0.12 && a.pos.z <= box.maxZ + 0.12
          ) {
            this.emitParticles(a.pos.x, a.pos.y, a.pos.z, 5, 0xbfa77a, 3.0, 0.2);
            hit = true;
            break;
          }
        }
      }
      if (hit || a.traveled >= QueensDomainEngine.BOW_RANGE) {
        a.vel.set(0, 0, 0);
        a.stuck = hit ? 3.5 : 0.6;
      }
    }
  }

  /** Lance le boomerang : file droit, revient au premier ennemi touché ou a distance max. */
  private throwBoomerang() {
    const b = this.boomerang;
    b.active = true;
    b.returning = false;
    b.traveled = 0;
    const dir = new THREE.Vector3(0, 0, -1).applyEuler(this.camera.rotation).normalize();
    dir.y *= 0.35;
    dir.normalize();
    b.pos.copy(this.camera.position).addScaledVector(dir, 0.8);
    b.vel.copy(dir).multiplyScalar(19);
    b.mesh.position.copy(b.pos);
    b.mesh.visible = true;
    this.boomerangRig.visible = false;
    this.sound.playFireballCast();
  }

  private updateBoomerang(dt: number) {
    const b = this.boomerang;
    if (!b.active) return;
    const speed = 19;
    b.mesh.rotation.z += dt * 24;
    if (!b.returning) {
      b.pos.addScaledVector(b.vel, dt);
      b.traveled += speed * dt;
      if (Math.random() < 0.5) this.emitParticles(b.pos.x, b.pos.y, b.pos.z, 1, 0xc8a860, 2.0, 0.2);
      for (const e of this.enemies) {
        if (e.state === 'dead') continue;
        if (b.pos.distanceTo(_v1.set(e.pos.x, e.pos.y + 1.0, e.pos.z)) < 1.6) {
          this.damageEnemy(e, 26, b.pos, 4.5);
          b.returning = true;
          break;
        }
      }
      if (!b.returning) {
        for (const box of this.activeColliders) {
          if (box.tag && box.tag.startsWith('!') && this.phProgression.dynamicFlags[box.tag.slice(1)]) continue;
          if (box.tag && !box.tag.startsWith('!') && this.phProgression.dynamicFlags[box.tag]) continue;
          if (box.tag === 'boulders' && this.progression.bouldersDestroyed) continue;
          if (box.tag === 'drawbridge_raised' && this.progression.drawbridgeLowered) continue;
          if (box.tag === 'drawbridge_lowered' && !this.progression.drawbridgeLowered) continue;
          if (box.tag === 'boss_gate' && this.progression.miniBossDefeated) continue;
          if (box.tag === 'demon_gate' && this.progression.demonDefeated) continue;
          if (box.tag === 'hell_demon_gate' && this.progression.demonDefeated) continue;
          if (
            b.pos.x >= box.minX - 0.15 && b.pos.x <= box.maxX + 0.15 &&
            b.pos.y >= box.minY - 0.15 && b.pos.y <= box.maxY + 0.15 &&
            b.pos.z >= box.minZ - 0.15 && b.pos.z <= box.maxZ + 0.15
          ) {
            b.returning = true;
            break;
          }
        }
      }
      if (b.traveled > 14) b.returning = true;
    } else {
      _v1.copy(this.camera.position).sub(b.pos);
      const d = _v1.length();
      if (d < 1.1) {
        b.active = false;
        b.mesh.visible = false;
        this.boomerangRig.visible = this.combat.rightWeapon === 'boomerang';
        return;
      }
      _v1.normalize();
      b.pos.addScaledVector(_v1, Math.min(speed * 1.35 * dt, d));
    }
    b.mesh.position.copy(b.pos);
  }

  /** Rayon hitscan du Bâton de rayon : touche ennemis, blocs de glace, et s'arrête sur les murs. */
  private fireRayBeam() {
    const dir = new THREE.Vector3(0, 0, -1).applyEuler(this.camera.rotation).normalize();
    const origin = this.camera.position.clone();
    const range = 30;

    // Distance d'arrêt contre les colliders (test slab AABB)
    let maxDist = range;
    for (const box of this.activeColliders) {
      if (!box.solid) continue;
      // colliders dynamiques inactifs (glace fondue, porte ouverte…) : le rayon passe
      if (box.tag && box.tag.startsWith('!') && this.phProgression.dynamicFlags[box.tag.slice(1)]) continue;
      if (box.tag && !box.tag.startsWith('!') && this.phProgression.dynamicFlags[box.tag]) continue;
      const t = rayIntersectAabb(origin, dir, box);
      if (t !== null && t < maxDist) maxDist = t;
    }

    // Ennemis : sphère approchée le long du rayon
    let hitEnemy: ActiveEnemy | null = null;
    let enemyDist = maxDist;
    for (const enemy of this.enemies) {
      if (enemy.state === 'dead') continue;
      _v1.copy(enemy.pos);
      _v1.y += 0.9;
      const t = rayIntersectSphere(origin, dir, _v1, 0.95);
      if (t !== null && t < enemyDist) {
        enemyDist = t;
        hitEnemy = enemy;
      }
    }

    // Destructibles de type glace (iceberg) — seul le rayon peut les fondre
    let hitIce: { id: string; dist: number } | null = null;
    if (this.phWorld) {
      for (const d of this.phWorld.destructibles) {
        if (this.phProgression.dynamicFlags[d.tag]) continue;
        // Les colliders taggés sont la source de vérité de la forme : ils coïncident
        // avec le visuel (un destructible peut en avoir plusieurs, ex. iceberg en
        // tranches). La box destructible ne sert que de repli.
        const cols = this.activeColliders.filter((b) => b.tag === d.tag);
        let t: number | null = null;
        if (cols.length > 0) {
          for (const col of cols) {
            const tc = rayIntersectAabb(origin, dir, col);
            if (tc !== null && (t === null || tc < t)) t = tc;
          }
        } else {
          const box: AabbBox = {
            id: d.id,
            minX: d.center.x - d.size.x / 2,
            maxX: d.center.x + d.size.x / 2,
            minY: d.center.y - d.size.y / 2,
            maxY: d.center.y + d.size.y / 2,
            minZ: d.center.z - d.size.z / 2,
            maxZ: d.center.z + d.size.z / 2,
            solid: true,
          };
          t = rayIntersectAabb(origin, dir, box);
        }
        // tolérance : le collider de l'iceberg coincide exactement avec la box du destructible
        // (le rayon s'arrête sur le collider à la même distance — l'égalité doit compter comme un hit)
        if (t !== null && t < Math.min(enemyDist, maxDist) + 0.06) {
          if (d.requiredTool === 'raystaff') {
            hitIce = { id: d.id, dist: t };
          }
        }
      }
    }

    let hitDist = maxDist;
    if (hitIce && hitIce.dist < hitDist) hitDist = hitIce.dist;
    if (hitEnemy && enemyDist < hitDist) hitDist = enemyDist;
    if (hitIce && hitEnemy && enemyDist < hitIce.dist) hitIce = null;

    // Effets de impact
    const impact = origin.clone().addScaledVector(dir, hitDist);
    this.emitParticles(impact.x, impact.y, impact.z, 8, 0x7ce8ff, 4.0, 0.3);
    if (hitDist >= maxDist - 0.01 && hitDist < range - 0.01) {
      this.emitParticles(impact.x, impact.y, impact.z, 5, 0xbfa77a, 3.0, 0.25);
    }

    if (hitEnemy) {
      this.damageEnemy(hitEnemy, 30, this.playerPos, 3.5);
    } else if (hitIce) {
      this.damageDestructible(hitIce.id, 1, 'raystaff');
    }

    // Visuel du rayon : boîte étirée du bout du bâton vers l'impact
    if (this.rayBeamMesh) {
      const beam = this.rayBeamMesh;
      beam.visible = true;
      const tip = this.weaponTipWorld(this.raystaffRig, _v2);
      const len = Math.max(0.3, tip.distanceTo(impact));
      beam.scale.set(1, 1, len);
      beam.position.copy(tip).add(impact).multiplyScalar(0.5);
      beam.lookAt(impact);
      this.rayBeamTimer = 0.12;
    }
  }

  // ==========================================================================
  // Prince House — destructibles (éboulements, icebergs) & double saut
  // ==========================================================================

  private destructibleHp = new Map<string, number>();

  /** Flash blanc bref sur le mesh du destructible touché (feedback impact). */
  private flashDestructibleMesh(id: string) {
    const mesh = this.phWorld?.destructibleMeshes.get(id);
    if (!mesh) return;
    mesh.traverse((obj) => {
      const m = obj as unknown as { isMesh?: boolean; material?: unknown; userData: Record<string, unknown> };
      if (!m.isMesh || !m.material) return;
      if (!m.userData.flashCloned) {
        const src = Array.isArray(m.material) ? m.material[0] : m.material;
        m.material = (src as { clone: () => unknown }).clone();
        m.userData.flashCloned = true;
      }
      const mat = m.material as { emissive?: { setHex: (h: number) => void }; emissiveIntensity: number };
      if (!mat.emissive) return;
      mat.emissive.setHex(0xffffff);
      mat.emissiveIntensity = 1;
      const existing = this.phFlashes.find((f) => f.mat === mat);
      if (existing) existing.t = 0.18;
      else this.phFlashes.push({ mat, t: 0.18 });
    });
  }

  /** Inflige des dégâts à un destructible si l'outil est le bon. Retourne true si touché. */
  private damageDestructible(id: string, dmg: number, tool: 'pickaxe' | 'raystaff' | 'other' | 'impact'): boolean {
    if (!this.phWorld) return false;
    const d = this.phWorld.destructibles.find((dd) => dd.id === id);
    if (!d || this.phProgression.dynamicFlags[d.tag]) return false;

    // 'impact' = destructible par choc (fenêtre) : tout corps-à-corps ou impact la brise, sauf le rayon.
    const toolOk = d.requiredTool === 'impact' ? tool !== 'raystaff' : d.requiredTool === tool;
    if (!toolOk) {
      const hint =
        d.requiredTool === 'pickaxe'
          ? 'Ces rochers sont trop durs — il faudrait une pioche.'
          : 'Cette glace ne cède pas — il faudrait une source de chaleur intense.';
      this.showBanner(hint, 2.6);
      return true;
    }

    const cur = (this.destructibleHp.get(id) ?? d.hp) - dmg;
    this.destructibleHp.set(id, cur);
    this.sound.playSwordHit();
    this.emitParticles(d.center.x, d.center.y, d.center.z, 10, d.kind === 'iceberg' || d.kind === 'window' ? 0x9fd4e8 : 0x8a7a68, 4.5, 0.4);
    this.flashDestructibleMesh(id);

    if (cur <= 0) {
      this.phProgression.dynamicFlags[d.tag] = true;
      const mesh = this.phWorld.destructibleMeshes.get(id);
      if (mesh) mesh.visible = false;
      this.sound.playExplosion();
      this.trauma = Math.min(1, this.trauma + 0.3);
      this.emitParticles(d.center.x, d.center.y, d.center.z, 26, d.kind === 'iceberg' || d.kind === 'window' ? 0x9fd4e8 : 0x8a7a68, 7.0, 0.7);
      this.showBanner(d.destroyBanner, 4.2);
      this.pushHudSnapshot();
    }
    return true;
  }

  /** Tente de frapper un destructible au corps-à-corps. Retourne true si un destructible était à portée. */
  private tryMeleeDestructibles(reach: number, tool: 'pickaxe' | 'other'): boolean {
    if (!this.phWorld) return false;
    let hitAny = false;
    for (const d of this.phWorld.destructibles) {
      if (this.phProgression.dynamicFlags[d.tag]) continue;
      const dx = d.center.x - this.playerPos.x;
      const dz = d.center.z - this.playerPos.z;
      const horizDist = Math.hypot(dx, dz) - Math.max(d.size.x, d.size.z) / 2;
      const dyOk = this.playerPos.y + 1.6 > d.center.y - d.size.y / 2 && this.playerPos.y < d.center.y + d.size.y / 2;
      if (horizDist <= reach && dyOk) {
        hitAny = this.damageDestructible(d.id, 1, tool) || hitAny;
      }
    }
    return hitAny;
  }

  private canAirJump(): boolean {
    return (
      this.isPh() &&
      this.phProgression.hasDoubleJump &&
      this.isPlayableActive() &&
      !this.playerGrounded &&
      this.coyoteTimer <= 0 &&
      this.airJumpsUsed < 1 &&
      !this.diveAttackActive &&
      !this.combat.isFallingInPit
    );
  }

  private performAirJump() {
    this.airJumpsUsed += 1;
    this.lungeTimer = 0;
    this.lungeArmed = false;
    this.lungeWasAirborne = false;
    this.lungeAnimActive = false;
    this.lungeLandingTimer = 0;
    this.aerialBounceTimer = 0;
    this.diveAttackActive = false;
    this.diveAttackHitEnemyIds.clear();
    this.diveAttackGroundHoldTimer = 0;
    this.diveAttackSlowTimer = 0;
    this.playerVel.y = 8.4;
    this.playerGrounded = false;
    this.jumpBufferTimer = 0;
    this.sound.playJump();
    this.emitParticles(this.playerPos.x, this.playerPos.y + 0.15, this.playerPos.z, 8, 0xbfd8ff, 3.2, 0.3);
  }

  /** Position monde du bout de l'arme FPS (orb du bâton, ou centre du rig en repli). */
  private weaponTipWorld(rig: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 {
    const orb = rig.userData.orb as THREE.Object3D | undefined;
    return (orb ?? rig).getWorldPosition(out);
  }

  private spawnFireball() {
    const slot = this.fireballs.find((f) => !f.active);
    if (!slot) return;

    _v1.set(0, 0, -1).applyEuler(this.camera.rotation).normalize();
    const tip = this.weaponTipWorld(this.staffRig, _v2);
    slot.pos.copy(tip);
    // Le projectile part du bout du bâton mais converge vers le point visé (~25 m).
    slot.vel
      .copy(this.camera.position)
      .addScaledVector(_v1, 25)
      .sub(tip)
      .normalize()
      .multiplyScalar(22);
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

  private deliverSwordHit(includeEnvironment = true) {
    const isMace = this.combat.rightWeapon === 'mace';
        const isPickaxe = this.combat.rightWeapon === 'pickaxe';
        const isExcalibur = this.combat.rightWeapon === 'excalibur';
        const wasLungeStrike = this.isLungeStrike;
        const reach = wasLungeStrike ? (isMace ? 4.4 : 4.2) : isMace ? 3.5 : isExcalibur ? 3.6 : 3.3;
        const damage = isPickaxe
          ? wasLungeStrike
            ? 30
            : 18
          : isMace
          ? wasLungeStrike
            ? MACE_LUNGE_DAMAGE
            : MACE_BASE_DAMAGE
          : isExcalibur
          ? wasLungeStrike
            ? EXCALIBUR_LUNGE_DAMAGE
            : EXCALIBUR_BASE_DAMAGE
          : wasLungeStrike
          ? SWORD_LUNGE_DAMAGE
          : SWORD_BASE_DAMAGE;
    const impactImpulse = computeMeleeImpactImpulse(isMace, wasLungeStrike);
    const knockbackForce = impactImpulse.enemy;
    _v1.set(0, 0, -1).applyEuler(new THREE.Euler(0, this.yaw, 0)).normalize();

    let hitSomething = false;
    let airborneLungeHit = false;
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
          const airborneHit = wasLungeStrike && !this.playerGrounded;
          this.damageEnemy(enemy, damage, this.playerPos, knockbackForce * (airborneHit ? 0.22 : 1), isMace);
          hitSomething = true;
          this.meleeHitLanded = true;
          if (airborneHit) airborneLungeHit = true;
        }
      }
    }

    if (airborneLungeHit) {
      this.playerVel.y = Math.max(this.playerVel.y, AERIAL_HIT_BOUNCE_VELOCITY);
      this.aerialBounceTimer = AERIAL_HIT_CHAIN_WINDOW;
    }

    if (hitSomething) {
      // Physical impact reaction: a successful melee hit stops forward penetration and pushes both bodies apart.
      if (!airborneLungeHit) {
        this.playerKnockbackX -= _v1.x * impactImpulse.player;
        this.playerKnockbackZ -= _v1.z * impactImpulse.player;
      } else {
        this.playerKnockbackX = 0;
        this.playerKnockbackZ = 0;
      }
      if (wasLungeStrike) {
        this.lungeTimer = 0;
        this.lungeArmed = false;
        this.lungeAnimActive = false;
        this.lungeWasAirborne = false;
        this.lungeLandingTimer = 0;
      }
    }

    // Destructibles Prince House (éboulements à la pioche, etc.)
    if (includeEnvironment && this.isPh()) {
      const hitDestr = this.tryMeleeDestructibles(reach, isPickaxe ? 'pickaxe' : 'other');
      if (hitDestr && !hitSomething) hitSomething = true;
    }

    // Hint if swinging melee at mountain boulders
    if (includeEnvironment && !hitSomething && !this.isPh() && !this.progression.bouldersDestroyed) {
      const bPos = _v2.set(0, 1.5, 38.5);
      if (this.playerPos.distanceTo(bPos) < 5.5) {
        this.showBanner('Rochers trop durs pour cette arme — Il faudrait une boule de feu explosive !', 3.0);
      }
    }
  }

  private setEnemyHitFlash(enemy: ActiveEnemy, active: boolean) {
    enemy.group.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
        if (!mat.userData.hitFlashBase) {
          mat.userData.hitFlashBase = {
            color: mat.color.clone(),
            emissive: mat.emissive.clone(),
            emissiveIntensity: mat.emissiveIntensity,
          };
        }
        const base = mat.userData.hitFlashBase as {
          color: THREE.Color;
          emissive: THREE.Color;
          emissiveIntensity: number;
        };
        if (active) {
          mat.color.set(0xffffff);
          mat.emissive.set(0xffffff);
          mat.emissiveIntensity = 1.15;
        } else {
          mat.color.copy(base.color);
          mat.emissive.copy(base.emissive);
          mat.emissiveIntensity = base.emissiveIntensity;
        }
      }
    });
  }

  private damageEnemy(
    enemy: ActiveEnemy,
    dmg: number,
    sourcePos: Vec3,
    knockbackForce = 5.5,
    heavyMaceHit = false,
  ) {
    enemy.hp -= dmg;
    enemy.hitFlashTimer = 0.05;
    this.hitstopTimer = heavyMaceHit ? 0.065 : 0.045;
    this.trauma = Math.min(1, this.trauma + (heavyMaceHit ? 0.26 : 0.18));
    if (heavyMaceHit) this.sound.playMaceHit();
    else this.sound.playSwordHit();
    this.emitParticles(enemy.pos.x, enemy.pos.y + 1.1, enemy.pos.z, heavyMaceHit ? 14 : 10, 0xffd28a, 4.5, 0.4);

    // Knockback
    _v1.set(enemy.pos.x - sourcePos.x, 0, enemy.pos.z - sourcePos.z);
    if (_v1.lengthSq() > 0.001) {
      const force =
        enemy.spec.kind === 'miniboss' || enemy.spec.kind === 'demon'
          ? knockbackForce * 0.3
          : enemy.spec.variant === 'black_axe'
          ? knockbackForce * 0.6
          : knockbackForce;
      _v1.normalize().multiplyScalar(force);
      enemy.vel.x = _v1.x;
      enemy.vel.z = _v1.z;
    }

    if (enemy.hp <= 0) {
      enemy.hp = 0;
      enemy.state = 'dead';
      enemy.deathTimer = 0.45;
            this.combat.kills += 1;
            if (this.isPh()) this.savePhProgression();
      this.sound.playEnemyDeath(enemy.spec.kind);
      const deathColor = enemy.spec.kind === 'fireslug' ? 0xff6a1a : enemy.spec.kind === 'crow' || enemy.spec.kind === 'bat' ? 0x5b4a68 : 0xe8d5b7;
      this.emitParticles(enemy.pos.x, enemy.pos.y + 1.0, enemy.pos.z, enemy.spec.kind === 'miniboss' || enemy.spec.kind === 'demon' ? 30 : 18, deathColor, 6.0, 0.55);

      if (enemy.spec.kind === 'miniboss' && !this.progression.miniBossDefeated) {
        this.progression.miniBossDefeated = true;
        this.progression.activeCheckpoint = 'courtyard';
        this.world.bossSealMesh.visible = false;
        this.world.courtyardBrazier.userData.flameGroup.visible = true;
        this.world.courtyardBrazier.userData.light.intensity = 3.5;
        this.sound.playKeyOrChest();
        this.showBanner("Gardien vaincu ! Brasero du Château activé & escaliers débloqués !", 4.5);
      }
      if (enemy.spec.kind === 'demon') {
        if (this.isPh()) {
          this.phProgression.miniBossDefeated = true;
          this.phProgression.dynamicFlags['ph_demon_gate'] = true;
          const seal = this.phWorld?.root.getObjectByName('ph_demon_seal');
          if (seal) seal.visible = false;
          this.showBanner('Démon du Cœur vaincu ! Le sceau du sanctuaire se brise.', 5);
        } else {
          this.progression.demonDefeated = true;
          const protoSeal = this.scene.getObjectByName('hell_demon_gate');
          if (protoSeal) protoSeal.visible = false;
          this.showBanner('Démon des Profondeurs vaincu ! Le sceau de la relique se brise.', 5);
        }
        this.sound.playKeyOrChest();
      }
      this.pushHudSnapshot();
    } else {
      this.sound.playEnemyHurt(enemy.spec.kind);
    }
  }

  private tryInteract() {
    const target = findNearestInteractable(this.playerPos, this.getActiveInteractables());
        if (!target) return;

        // ----- Prince House : Excalibur, scellée dans la pierre de la forêt -----
        if (target.kind === 'ph_excalibur') {
          const prog = this.phProgression;
          const souls = this.combat.kills;
          const needed = QueensDomainEngine.EXCALIBUR_SOULS;
          if (souls < needed) {
            this.showBanner("La pierre refuse de céder. L'épée attend davantage d'âmes.", 3.4);
            this.sound.playShieldBlock();
            return;
          }
          prog.hasExcalibur = true;
          this.combat.rightWeapon = 'excalibur';
          this.syncWeaponVisibility();
          if (this.excaliburBladeAnchor) this.excaliburBladeAnchor.visible = false;
          if (this.excaliburCounter) this.excaliburCounter.visible = false;
          this.sound.playKeyOrChest();
          this.showBanner("EXCALIBUR ! L'épée des rois sort de la pierre. Dégâts +85 %.", 5.5);
          this.emitParticles(this.playerPos.x, this.playerPos.y + 1.2, this.playerPos.z, 40, 0xf2c94c, 7.0, 0.8);
          this.pushHudSnapshot();
          return;
        }

    // ----- Prince House : coffre du chasseur (arc) -----
    if (target.kind === 'ph_chest') {
      const prog = this.phProgression;
      if (prog.hasBow) {
        this.sound.playShieldBlock();
        this.showBanner('Le coffre du chasseur est vide.', 2.4);
        return;
      }
      prog.hasBow = true;
      this.combat.rightWeapon = 'bow';
      this.syncWeaponVisibility();
      this.sound.playKeyOrChest();
      this.emitParticles(target.position.x, target.position.y + 0.4, target.position.z, 26, 0xffd76a, 5.5, 0.7);
      this.showBanner(PH_ITEM_META.bow.pickupBanner, 5.0, { itemPickup: true });
      this.savePhProgression();
      this.pushHudSnapshot();
      return;
    }

    // ----- Prince House : items majeurs, portes, notes -----
    if (target.kind === 'ph_item' && target.phItem) {
      const meta = PH_ITEM_META[target.phItem];
      const prog = this.phProgression;
      if (target.phItem === 'pickaxe') {
        prog.hasPickaxe = true;
        this.combat.rightWeapon = 'pickaxe';
      } else if (target.phItem === 'templeKey') prog.hasTempleKey = true;
      else if (target.phItem === 'obsidianBoots') prog.hasObsidianBoots = true;
      else if (target.phItem === 'doubleJump') prog.hasDoubleJump = true;
      else if (target.phItem === 'divingSuit') prog.hasDivingSuit = true;
      else if (target.phItem === 'rayStaff') {
        prog.hasRayStaff = true;
        this.combat.rightWeapon = 'raystaff';
        this.combat.mana = this.combat.maxMana;
      }
      const mesh = this.phWorld?.pickupMeshes.get(target.id);
      if (mesh) mesh.visible = false;
      this.syncWeaponVisibility();
      this.sound.playKeyOrChest();
      this.emitParticles(target.position.x, target.position.y + 0.4, target.position.z, 24, 0xffd76a, 5.5, 0.7);
      this.showBanner(meta.pickupBanner, 5.0, { itemPickup: true });
      this.pushHudSnapshot();
      return;
    }

    if (target.kind === 'ph_door' && target.phDoorId) {
      const needsKey = target.phDoorId === 'ph_temple_door';
      if (needsKey && !this.phProgression.hasTempleKey) {
        this.sound.playShieldBlock();
        this.showBanner('La porte du temple est verrouillée. Il faut la Clé du temple.', 3.2);
        this.pushHudSnapshot();
        return;
      }
      this.phProgression.dynamicFlags[target.phDoorId] = true;
      const doorMesh = this.phWorld?.doorMeshes.get(target.phDoorId);
      if (doorMesh) doorMesh.visible = false;
      this.sound.playLeverAndBridge();
      this.showBanner('La porte s’ouvre dans un grincement ancien...', 3.5);
      this.pushHudSnapshot();
      return;
    }

    if (target.noteId === 'ph_end_sleep') {
      if (this.phProgression.dynamicFlags['ph_dead_world']) {
        this.phCine = { mode: 'bed', t: 0 };
        this.showBanner("Tu te glisses sous les couvertures. Le monde s'eteint derriere toi.", 4.5);
      }
      return;
    }
    if (target.kind === 'note' && target.noteId) {
      this.activeNoteId = target.noteId;
      if (!this.isPh()) this.progression.hasReadNote = true;
      this.phase = 'note';
      document.body.dataset.state = 'note';
      this.resetInputStates();
      document.exitPointerLock?.();
      this.sound.playPageRead();
      this.pushHudSnapshot();
      return;
    }

    if (target.kind === 'checkpoint' && target.checkpointId) {
      if (this.isPh()) {
        this.combat.hp = this.combat.maxHp;
        this.combat.mana = this.combat.maxMana;
        this.phProgression.activeCheckpoint = target.checkpointId;
        this.spawnAllEnemies();
      } else {
        const res = restAtCheckpoint(this.combat, this.progression, target.checkpointId);
        this.combat = res.combat;
        this.progression = res.progression;
        if (res.respawnEnemies) this.spawnAllEnemies();
      }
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

    if (target.kind === 'book') {
      const bookMesh = this.world.bookMeshes.get(target.id);
      if (bookMesh) {
        bookMesh.position.x = 26.05; // Pull book out visually
      }
      if (target.bookColor === 'green') {
        if (!this.progression.hasChestKey) {
          this.progression.hasChestKey = true;
          this.sound.playKeyOrChest();
          this.showBanner('Vous retirez le livre vert et trouvez la Clé du Coffre !', 4.0, { itemPickup: true });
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
        this.showBanner('Bâton Magique obtenu ! Utilisez la molette pour changer d’arme (Épée / Bâton).', 4.8, { itemPickup: true });
      }
      this.pushHudSnapshot();
      return;
    }

    if (target.kind === 'boomerang_chest') {
      this.progression.hasBoomerang = true;
      this.combat.rightWeapon = 'boomerang';
      if (this.world.forestChest) {
        this.world.forestChest.userData.lidPivot.rotation.x = -1.9;
        this.world.forestChest.userData.glowOrb.visible = true;
      }
      this.syncWeaponVisibility();
      this.sound.playKeyOrChest();
      this.emitParticles(target.position.x, target.position.y + 0.4, target.position.z, 22, 0xc8a860, 5.5, 0.7);
      this.showBanner('Boomerang obtenu ! Lancé gratuit — touche 4, va-et-revient.', 4.5, { itemPickup: true });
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
      this.showBanner('Massue Lourde obtenue ! Dégâts massifs · Molette pour changer d’arme.', 4.5, { itemPickup: true });
      this.pushHudSnapshot();
      return;
    }

    if (target.kind === 'portal' && !this.progression.demonDefeated) {
      this.showBanner('Un sceau démoniaque protège le portail — vaincs le Démon des Profondeurs !', 4);
      return;
    }

    if (target.kind === 'portal') {
      this.progression.hellRelicClaimed = true;
      try {
        localStorage.setItem('ph_prototype_completed', '1');
      } catch {
        // stockage indisponible — pas bloquant
      }
      this.sound.playKeyOrChest();
      this.writeProtoInventory();
      try {
        localStorage.removeItem('proto_save_v1');
      } catch {
        // silencieux
      }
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
    if (this.godMode) return;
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

  /** Volume de danger Prince House contenant un point donné, ou null. */
  private phVolumeAt(x: number, y: number, z: number, type?: 'lava' | 'water' | 'gas') {
    if (!this.phWorld) return null;
    for (const v of this.phWorld.hazardVolumes) {
      if (type && v.type !== type) continue;
      if (x >= v.minX && x <= v.maxX && y >= v.minY && y <= v.maxY && z >= v.minZ && z <= v.maxZ) {
        return v;
      }
    }
    return null;
  }

  /**
   * Accroupissement : Ctrl maintenu, ou resté coincé sous un plafond bas.
   * Retourne la hauteur effective du joueur pour la physique de la frame.
   */
  private updateCrouchState(): number {
    // Accroupi si Ctrl tenu, ou coincé sous un plafond bas même sans Ctrl
    this.crouching = this.pressedKeys.has('control') || !this.hasHeadroomToStand();
    return this.crouching ? CROUCH_HEIGHT : PLAYER_HEIGHT;
  }

  /** Vrai si le joueur peut passer en position debout (aucune box au-dessus de la tête). */
  private hasHeadroomToStand(): boolean {
    const px = this.playerPos.x;
    const pz = this.playerPos.z;
    const feetY = this.playerPos.y;
    for (const b of this.activeColliders) {
      if (!b.solid || b.rampDirection) continue;
      if (px + 0.32 < b.minX || px - 0.32 > b.maxX || pz + 0.32 < b.minZ || pz - 0.32 > b.maxZ) continue;
      // box dont le dessous se situe entre la hauteur accroupie et la hauteur debout
      if (b.minY > feetY + CROUCH_HEIGHT - 0.05 && b.minY < feetY + PLAYER_HEIGHT + 0.06 && b.maxY > feetY + CROUCH_HEIGHT) {
              return false;
            }
          }
          return true;
        }

  private computeNormalMoveVelocity(dt: number, intent: { forward: number; strafe: number }): { x: number; z: number } {
    if (hasArrowMovementKey(this.pressedKeys)) {
      this.arrowHoldDuration = Math.min(4.0, this.arrowHoldDuration + dt);
    } else {
      this.arrowHoldDuration = 0;
    }
    const arrowBoost = hasArrowMovementKey(this.pressedKeys)
      ? computeArrowAccelerationMultiplier(this.arrowHoldDuration, 'player')
      : 1;
    const camMoved =
      Math.abs(this.yaw - this.prevCamYaw) > 0.0006 || Math.abs(this.pitch - this.prevCamPitch) > 0.0006;
    this.prevCamYaw = this.yaw;
    this.prevCamPitch = this.pitch;
    if (this.combat.isSprinting && !camMoved) this.straightRunTimer += dt;
    else this.straightRunTimer = 0;
    const boostTarget = this.combat.isSprinting && this.straightRunTimer > 0.5 ? 1.22 : 1;
    this.sprintBoost = THREE.MathUtils.damp(this.sprintBoost, boostTarget, 3.5, dt);
    const baseSpeed = this.combat.isSprinting
      ? SPRINT_SPEED
      : this.combat.isBlocking
      ? BLOCK_SPEED
      : WALK_SPEED;
    const speed = baseSpeed * arrowBoost * this.sprintBoost * (this.crouching ? 0.55 : 1);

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
    return { x: moveX, z: moveZ };
  }

  private updatePlayer(dt: number) {
    if (this.updatePhEpilogue(dt)) return;
    if (this.hellGraceTimer > 0) this.hellGraceTimer -= dt;
    // Mana regeneration over time (bâton magique au château, bâton de rayon chez Prince House)
    const manaUnlocked = this.progression.hasMagicStaff || (this.isPh() && this.phProgression.hasRayStaff);
    this.combat.mana = tickMana(
      this.combat.mana,
      this.combat.maxMana,
      manaUnlocked,
      dt,
    );
    if (this.progression.campfireLit && this.combat.hp < this.combat.maxHp && this.combat.hp > 0) {
      this.combat.hp = Math.min(this.combat.maxHp, this.combat.hp + dt);
    }

    // Chute dans le puits de la grotte : physique réelle, la gravité fait le travail.
    // Ici on ne gère que les effets et la détection de l'atterrissage.
    if (this.combat.isFallingInPit) {
      // Estimation cosmétique du temps avant impact pour le HUD
      const fallSpeed = Math.max(1, -this.playerVel.y);
      this.combat.fallTimer = Math.max(0, (this.playerPos.y + 220) / fallSpeed);

      if (Math.random() < 0.6) {
        this.emitParticles(
          this.playerPos.x + (Math.random() - 0.5) * 3.0,
          this.playerPos.y - 4,
          this.playerPos.z + (Math.random() - 0.5) * 3.0,
          2,
          0xff5522,
          2.0,
          0.5,
        );
      }

      if (this.playerGrounded && this.playerPos.y < -200) {
        this.combat.isFallingInPit = false;
        this.combat.fallTimer = 0;
        this.hellGraceTimer = 2.0;
        this.trauma = 0.6;
        this.sound.playExplosion();
        this.showBanner('Les Profondeurs Infernales — Sautez d’îlot en îlot au-dessus de la lave !', 4.5);
        this.pushHudSnapshot();
      }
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

    this.groundedSince = this.playerGrounded ? this.groundedSince + dt : 0;
    if (this.aerialBounceTimer > 0) {
      this.aerialBounceTimer = this.playerGrounded ? 0 : Math.max(0, this.aerialBounceTimer - dt);
    }
    if (this.diveAttackGroundHoldTimer > 0) {
      this.diveAttackGroundHoldTimer = Math.max(0, this.diveAttackGroundHoldTimer - dt);
    }
    if (this.diveAttackSlowTimer > 0) {
      this.diveAttackSlowTimer = Math.max(0, this.diveAttackSlowTimer - dt);
    }
    if (this.diveAttackActive) {
      const move = this.computeNormalMoveVelocity(dt, intent);
      this.playerVel.x = move.x * DIVE_ATTACK_HORIZONTAL_CONTROL;
      this.playerVel.z = move.z * DIVE_ATTACK_HORIZONTAL_CONTROL;
    } else if (this.lungeTimer > 0 || this.lungeLandingTimer > 0 || (this.lungeArmed && !this.playerGrounded)) {
      if (!this.playerGrounded) {
        // En l'air : boost plein + arme pointée maintenus jusqu'à l'atterrissage (ou le double saut)
        // lungeArmed garde le lunge vivant meme si le timer a expire au sol juste avant le saut
        this.lungeTimer = Math.max(this.lungeTimer, 0.05);
        this.lungeLandingTimer = 0;
        this.playerVel.x = this.lungeDirX * LUNGE_SPEED;
        this.playerVel.z = this.lungeDirZ * LUNGE_SPEED;
        this.lungeAnimActive = true;
        this.lungeWasAirborne = true;
      } else if (this.lungeWasAirborne) {
        // Atterrissage d'une ruée aérienne : glissement avant fin du boost et de la pointe
        if (this.lungeLandingTimer > 0) {
          this.lungeLandingTimer = Math.max(0, this.lungeLandingTimer - dt);
          const targetMove = this.computeNormalMoveVelocity(dt, intent);
          const slide = computeLungeLandingSlideVelocity(
            { x: this.lungeLandingStartX, z: this.lungeLandingStartZ },
            targetMove,
            this.lungeLandingTimer,
          );
          this.playerVel.x = slide.x;
          this.playerVel.z = slide.z;
          if (this.lungeLandingTimer === 0) {
            this.lungeTimer = 0;
            this.lungeArmed = false;
            this.lungeWasAirborne = false;
            this.lungeAnimActive = false;
            this.sprintLockedUntilRelease = false;
            this.playerVel.x = targetMove.x;
            this.playerVel.z = targetMove.z;
          }
        } else if (this.groundedSince > 0.07) {
          this.lungeTimer = 0;
          this.lungeArmed = false;
          this.lungeWasAirborne = false;
          this.lungeAnimActive = false;
          this.sprintLockedUntilRelease = false;
        }
      } else {
        this.lungeTimer = Math.max(0, this.lungeTimer - dt);
        if (this.lungeTimer === 0) this.sprintLockedUntilRelease = false;
        // lungeArmed reste actif : attaquer en course puis sauter (meme plus tard) declenche la plongee
        const t = this.lungeTimer / LUNGE_DURATION;
        const lungeSpeed = THREE.MathUtils.lerp(WALK_SPEED, LUNGE_SPEED, t);
        this.playerVel.x = this.lungeDirX * lungeSpeed;
        this.playerVel.z = this.lungeDirZ * lungeSpeed;
        this.walkBobPhase += dt * lungeSpeed * 1.4;
      }
    } else {
      const move = this.computeNormalMoveVelocity(dt, intent);
      const diveSlow = this.diveAttackSlowTimer > 0 ? DIVE_ATTACK_SLOW_MULTIPLIER : 1;
      this.playerVel.x = move.x * diveSlow;
      this.playerVel.z = move.z * diveSlow;
    }

    if (this.attackStepTimer > 0) {
      const step = computeAttackStepVelocity(this.attackStepYaw, this.attackStepTimer);
      this.playerVel.x += step.x;
      this.playerVel.z += step.z;
      this.attackStepTimer = Math.max(0, this.attackStepTimer - dt);
    }

    // --- Prince House : état de l'eau avant la physique ---
    if (this.isPh()) {
      const feetVol = this.phVolumeAt(this.playerPos.x, this.playerPos.y + 0.25, this.playerPos.z, 'water');
      this.playerInWater = feetVol !== null;
      this.playerUnderwater =
        feetVol !== null && this.playerPos.y + 1.5 < feetVol.maxY;
    } else {
      this.playerInWater = false;
      this.playerUnderwater = false;
    }

    if (this.playerInWater) {
      this.playerVel.x *= 0.62;
      this.playerVel.z *= 0.62;
    }

    this.playerVel.x += this.playerKnockbackX;
    this.playerVel.z += this.playerKnockbackZ;

    // Coyote time & jump buffer
    if (this.playerGrounded) {
      this.coyoteTimer = 0.11;
      this.airJumpsUsed = 0;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0 && !this.playerInWater) {
      this.playerVel.y = 9.2;
      this.playerGrounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.sound.playJump();
    }

    // Nage : la touche saut fait remonter, coulé lent sinon
    if (this.playerInWater) {
      if (this.pressedKeys.has(' ')) {
        this.playerVel.y = Math.min(this.playerVel.y + 26 * dt, 3.4);
      } else if (this.playerVel.y < -2.2) {
        this.playerVel.y = -2.2;
      }
    }

    const prevX = this.playerPos.x;
    const prevZ = this.playerPos.z;
    const wasGrounded = this.playerGrounded;
    const impactFallSpeed = Math.max(0, -this.playerVel.y);
    const gravity = this.playerInWater
      ? 5.5
      : 22 + (this.diveAttackActive && !this.playerGrounded ? DIVE_ATTACK_DOWNWARD_ACCEL : 0);
    const playerHeight = this.updateCrouchState();
    const res = resolvePlayerPhysics(
      this.playerPos,
      this.playerVel,
      dt,
      this.activeColliders,
      this.activeProg(),
      gravity,
      playerHeight,
    );
    this.playerPos.set(res.pos.x, res.pos.y, res.pos.z);
    this.playerVel.set(res.vel.x, res.vel.y, res.vel.z);
    if (this.diveAttackActive && !res.grounded && this.playerVel.y < -DIVE_ATTACK_FALL_SPEED) {
      this.playerVel.y = -DIVE_ATTACK_FALL_SPEED;
    }
    this.playerGrounded = res.grounded;

    if (this.diveAttackActive) {
      this.updateDiveAttackHits();
      if (this.playerGrounded) this.finishDiveAttack();
    }

    if (
      this.swordHitDelivered &&
      !this.meleeHitLanded &&
      this.isLungeStrike &&
      this.lungeAnimActive &&
      !this.playerGrounded
    ) {
      this.deliverSwordHit(false);
    }

    if (!wasGrounded && this.playerGrounded && this.lungeWasAirborne && this.lungeArmed) {
      this.lungeLandingTimer = LUNGE_LANDING_DURATION;
      this.lungeLandingStartX = this.playerVel.x;
      this.lungeLandingStartZ = this.playerVel.z;
      this.sprintLockedUntilRelease = false;
    }

    // Fenêtre de la chambre : un choc en plein air la brise (sauter dessus)
    if (this.isPh() && this.phWorld && !this.playerGrounded && !this.phProgression.dynamicFlags['ph_window_bedroom']) {
      const wd = this.phWorld.destructibles.find((dd) => dd.id === 'ph_destr_window_bedroom');
      if (wd) {
        const reachPad = 0.62;
        const inX = Math.abs(this.playerPos.x - wd.center.x) < wd.size.x / 2 + reachPad;
        const inZ = Math.abs(this.playerPos.z - wd.center.z) < wd.size.z / 2 + reachPad;
        const inY =
          this.playerPos.y + playerHeight > wd.center.y - wd.size.y / 2 &&
          this.playerPos.y + 0.3 < wd.center.y + wd.size.y / 2;
        // les pieds doivent être presque à hauteur de l'appui : debout au sol ne suffit pas,
        // il faut un vrai saut (les micro-suspensions d'une frame ne montent pas assez)
        const highEnough = this.playerPos.y > wd.center.y - wd.size.y / 2 - 0.25;
        if (inX && inY && inZ && highEnough) {
          this.damageDestructible(wd.id, 99, 'impact');
        }
      }
    }

    const footSurface = this.isPh()
      ? getPhFootstepSurface(detectPhZone(this.playerPos))
      : getFootstepSurface(this.playerPos, this.combat.isFallingInPit);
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
      !this.isPh() &&
      !this.drawbridgeHintShown &&
      !this.progression.drawbridgeLowered &&
      this.playerPos.x >= -4 &&
      this.playerPos.x <= 4 &&
      this.playerPos.z < -20
    ) {
      this.drawbridgeHintShown = true;
      this.showBanner('Pont-levis fermé ! Sautez sur la plateforme à droite (Est) et suivez le sentier jusqu’au levier.', 4.5);
    }

    if (!this.isPh()) {
      // Check Cave Trap Pit entry
      if (!this.combat.isFallingInPit && isInCaveTrapPit(this.playerPos)) {
        this.combat.isFallingInPit = true;
        this.sound.playPitFallWhoosh();
        this.showBanner('Piège ! Vous tombez dans l’abîme infernal...', 4.0);
        this.pushHudSnapshot();
        return;
      }

      // Fall into abyss off bridge/sidepath or into the ocean -> lethal
      // (sauf pendant la chute du puits, qui traverse cette tranche de y naturellement)
      const hitOceanWater = isInOceanWater(this.playerPos);
      if (!this.combat.isFallingInPit && ((this.playerPos.y < -18 && this.playerPos.y > -80) || hitOceanWater)) {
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
      return;
    }

    // ==========================================================================
    // Prince House — dangers : lave, gaz toxique, noyade, vide
    // ==========================================================================
    if (this.hazardDamageTimer > 0) this.hazardDamageTimer -= dt;

    // Chute dans le vide sans fond
    if (this.playerPos.y < -60) {
      this.applyPlayerDamage(999, true);
      return;
    }

    // Lave / sol brûlant — les bottes d'obsidienne immunisent
    const inLava = this.phVolumeAt(this.playerPos.x, this.playerPos.y + 0.1, this.playerPos.z, 'lava');
    if (inLava && !this.phProgression.hasObsidianBoots && this.hazardDamageTimer <= 0) {
      this.hazardDamageTimer = 0.6;
      this.playerVel.y = 5.2;
      this.playerGrounded = false;
      this.sound.playLavaSizzle();
      this.emitParticles(this.playerPos.x, this.playerPos.y + 0.3, this.playerPos.z, 10, 0xff5500, 5.0, 0.4);
      this.applyPlayerDamage(999, true); // la lave tue d'un coup
    }

    // Gaz toxique — le scaphandre protège
    const inGas = this.phVolumeAt(this.playerPos.x, this.playerPos.y + 1.2, this.playerPos.z, 'gas');
    if (inGas && !this.phProgression.hasDivingSuit) {
      if (inGas.lethal) {
        this.emitParticles(this.playerPos.x, this.playerPos.y + 1.2, this.playerPos.z, 18, 0x55ff44, 4.5, 0.7);
        this.applyPlayerDamage(999, true);
        return;
      }
      if (this.hazardDamageTimer <= 0) {
        this.hazardDamageTimer = 0.8;
        this.emitParticles(this.playerPos.x, this.playerPos.y + 1.2, this.playerPos.z, 6, 0x7a9a3a, 2.5, 0.4);
        this.applyPlayerDamage(9, true);
      }
    }

    // Marais : l'eau est toxique au contact sans scaphandre
    if (this.isPh() && this.playerInWater && !this.phProgression.hasDivingSuit && this.hazardDamageTimer <= 0) {
      this.hazardDamageTimer = 1.0;
      this.emitParticles(this.playerPos.x, this.playerPos.y + 0.4, this.playerPos.z, 8, 0x7a9a3a, 3.0, 0.4);
      this.applyPlayerDamage(8, true);
    }

    // Noyade : l'oxygène descend sous l'eau sans scaphandre
    if (this.playerUnderwater && !this.phProgression.hasDivingSuit) {
      this.oxygen = Math.max(0, this.oxygen - 13 * dt);
      if (this.oxygen <= 0 && this.hazardDamageTimer <= 0) {
        this.hazardDamageTimer = 0.9;
        this.applyPlayerDamage(11, true);
      }
    } else {
      this.oxygen = Math.min(100, this.oxygen + 42 * dt);
    }

    // Découverte des lieux remarquables des plaines
    if (this.phWorld) {
      for (const spot of this.phWorld.discoverySpots) {
        if (this.discoveredSpots.has(spot.id)) continue;
        const dx = this.playerPos.x - spot.x;
        const dy = this.playerPos.y - spot.y;
        const dz = this.playerPos.z - spot.z;
        if (dx * dx + dy * dy + dz * dz < spot.radius * spot.radius) {
          this.discoveredSpots.add(spot.id);
          this.showBanner(spot.banner, 4.6);
          this.pushHudSnapshot();
        }
      }
    }
  }

  private resolvePlayerEnemyOverlap() {
    for (const enemy of this.enemies) {
      if (enemy.state === 'dead') continue;
      const isAerial = enemy.spec.kind === 'crow' || enemy.spec.kind === 'bat';
      const isBoss = enemy.spec.kind === 'miniboss' || enemy.spec.kind === 'demon';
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
        this.activeProg(),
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

    // Musique de boss façon Dark Souls : uniquement une fois la porte de brume franchie.
    // Proto : arène du démon au-delà de la porte de brume (z > 96) dans l'enfer.
    // Prince House : arène du démon au-delà de la porte de brume (z < -174) au fond du sanctuaire.
    const demonAlive = this.enemies.some((e) => e.spec.kind === 'demon' && e.state !== 'dead');
    const inBossArena = this.isPh()
      ? this.playerPos.z < -174
      : this.playerPos.y < -200 && this.playerPos.z > 96;
    this.sound.setBossMode(demonAlive && inBossArena);
    for (const enemy of this.enemies) {
      if (enemy.state === 'dead') {
        if (enemy.hitFlashActive) {
          enemy.hitFlashActive = false;
          this.setEnemyHitFlash(enemy, false);
        }
        if ((enemy as unknown as { corpseKeep?: boolean }).corpseKeep) {
          enemy.group.rotation.x = Math.PI / 2;
          enemy.group.scale.setScalar(1);
          enemy.group.visible = true;
          continue;
        }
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
        enemy.group.scale.setScalar((enemy.group.userData.bossScale ?? 1) * 1.04);
      } else {
        enemy.group.scale.setScalar(enemy.group.userData.bossScale ?? 1);
      }

      const distToPlayer = enemy.pos.distanceTo(this.playerPos);
      const aggroRange = enemy.spec.kind === 'miniboss' || enemy.spec.kind === 'demon' ? 22 : 14;
      const isAerial = enemy.spec.kind === 'crow' || enemy.spec.kind === 'bat';
      const isBoss = enemy.spec.kind === 'miniboss' || enemy.spec.kind === 'demon';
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
          this.activeProg(),
          { isAerial, checkCliffEdge: !isAerial && enemy.spec.kind !== 'fireslug' },
        );
        enemy.pos.x = kbRes.pos.x;
        enemy.pos.z = kbRes.pos.z;
      }
      const horizontalDamp = enemy.spec.kind === 'fireslug' && enemy.state === 'attack' ? 0 : 8;
      enemy.vel.x = THREE.MathUtils.damp(enemy.vel.x, 0, horizontalDamp, dt);
      enemy.vel.z = THREE.MathUtils.damp(enemy.vel.z, 0, horizontalDamp, dt);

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
              const requiredDelay = enemy.spec.kind === 'crow' ? 0.5 : 0;
              enemy.attackDelayTimer += dt;
              if (enemy.attackDelayTimer >= requiredDelay) {
                enemy.attackDelayTimer = 0;
                enemy.state = 'windup';
                enemy.stateTimer = 0.42;
                activeTokens++;
                this.sound.playEnemyTelegraph('crow');
              }
            } else {
              enemy.attackDelayTimer = 0;
            }
          } else {
            enemy.attackDelayTimer = 0;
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
          this.activeProg(),
          { isAerial: true },
        );
        enemy.pos.x = airRes.pos.x;
        enemy.pos.z = airRes.pos.z;
      } else if (enemy.spec.kind === 'demon') {
        // POLICY: Souls boss — combo / charge / slam / breath (XL only)
        const boss = enemy as unknown as {
          bossAtk: string;
          bossHit: boolean;
          chargeDir: { x: number; z: number };
        };
        const xl = (enemy.group.userData.bossScale ?? 1) > 1.2;
        const reach = xl ? 4.4 : 3.4;
        // Le combat demarre au franchissement de la porte brouillard (proto z96, aventure z-174)
        if ((!this.isPh() && this.playerPos.z < 96) || (this.isPh() && this.playerPos.z > -174)) {
          enemy.state = 'patrol';
          enemy.yaw = Math.PI;
          enemy.group.position.copy(enemy.pos);
          enemy.group.rotation.y = enemy.yaw;
          continue;
        }
        // Sol reel sous le spawn — le spec y peut etre au-dessus (demon "volant")
        const bossExt = enemy as unknown as { bossGroundY?: number };
        if (bossExt.bossGroundY === undefined) {
          let g = -Infinity;
          for (const box of this.activeColliders) {
            if (enemy.spec.position.x >= box.minX && enemy.spec.position.x <= box.maxX &&
                enemy.spec.position.z >= box.minZ && enemy.spec.position.z <= box.maxZ &&
                box.maxY <= enemy.spec.position.y + 0.5 && box.maxY > g) {
              g = box.maxY;
            }
          }
          bossExt.bossGroundY = g > -Infinity ? g : enemy.spec.position.y;
        }
        const baseY = bossExt.bossGroundY;
        enemy.yaw = Math.atan2(this.playerPos.x - enemy.pos.x, this.playerPos.z - enemy.pos.z);
        if (enemy.state === 'patrol' || enemy.state === 'chase') {
          enemy.state = 'chase';
          const dx = this.playerPos.x - enemy.pos.x;
          const dz = this.playerPos.z - enemy.pos.z;
          const dl = Math.hypot(dx, dz) || 1;
          if (distToPlayer > reach - 0.4) {
            const spd = xl ? 5.4 : 4.6;
            enemy.pos.x += (dx / dl) * spd * dt;
            enemy.pos.z += (dz / dl) * spd * dt;
          }
          enemy.pos.y = THREE.MathUtils.damp(enemy.pos.y, baseY, 6, dt);
          if (enemy.cooldown <= 0 && distToPlayer < (xl ? 16 : 12)) {
            boss.bossAtk =
              distToPlayer < reach + 0.8
                ? 'combo'
                : xl && distToPlayer > 6 && Math.random() < 0.4
                  ? 'breath'
                  : distToPlayer < 6.5
                    ? 'slam'
                    : 'charge';
            enemy.state = 'windup';
            enemy.stateTimer = boss.bossAtk === 'breath' ? 0.95 : 0.6;
            this.sound.playEnemyTelegraph('boss');
          }
        } else if (enemy.state === 'windup') {
          enemy.stateTimer -= dt;
          const bs = enemy.group.userData.bossScale ?? 1;
          enemy.group.scale.setScalar(bs * (1 + Math.sin(elapsed * 28) * 0.05));
          if (enemy.stateTimer <= 0) {
            enemy.state = 'attack';
            boss.bossHit = false;
            enemy.stateTimer =
              boss.bossAtk === 'combo' ? 1.5 : boss.bossAtk === 'charge' ? 0.7 : boss.bossAtk === 'slam' ? 0.85 : 1.15;
            this.sound.playEnemyAttack('miniboss');
            if (boss.bossAtk === 'charge') {
              const dl = distToPlayer || 1;
              boss.chargeDir = {
                x: (this.playerPos.x - enemy.pos.x) / dl,
                z: (this.playerPos.z - enemy.pos.z) / dl,
              };
            }
          }
        } else if (enemy.state === 'attack') {
          enemy.stateTimer -= dt;
          if (boss.bossAtk === 'combo') {
            const t = enemy.stateTimer;
            const inWindow = (t < 1.2 && t > 1.05) || (t < 0.8 && t > 0.65) || (t < 0.4 && t > 0.25);
            if (inWindow && !boss.bossHit && distToPlayer < reach + 0.8) {
              this.applyPlayerDamage(enemy.spec.damage, false, enemy.pos);
              boss.bossHit = true;
            }
            if ((t < 1.05 && t > 0.8) || (t < 0.65 && t > 0.4) || t < 0.25) boss.bossHit = false;
          } else if (boss.bossAtk === 'charge') {
            const prevCh = { x: enemy.pos.x, y: enemy.pos.y, z: enemy.pos.z };
            enemy.pos.x += boss.chargeDir.x * (xl ? 19 : 16) * dt;
            enemy.pos.z += boss.chargeDir.z * (xl ? 19 : 16) * dt;
            const chRes = resolveEnemyCollision(
              prevCh,
              enemy.pos,
              colRadius,
              colHeight,
              this.activeColliders,
              this.activeProg(),
              { isAerial: false, checkCliffEdge: true },
            );
            enemy.pos.x = chRes.pos.x;
            enemy.pos.z = chRes.pos.z;
            if (!boss.bossHit && distToPlayer < 2.0) {
              this.applyPlayerDamage(enemy.spec.damage, false, enemy.pos);
              boss.bossHit = true;
            }
          } else if (boss.bossAtk === 'slam') {
            if (enemy.stateTimer > 0.42) {
              enemy.pos.y += dt * 8;
            } else if (enemy.pos.y > baseY + 0.15) {
              enemy.pos.y -= dt * 30;
            } else if (!boss.bossHit) {
              boss.bossHit = true;
              enemy.pos.y = baseY;
              this.emitParticles(enemy.pos.x, enemy.pos.y + 0.4, enemy.pos.z, 36, 0xff5a1a, 9, 0.8);
              if (distToPlayer < 5.4) this.applyPlayerDamage(enemy.spec.damage + 6, false, enemy.pos);
            }
          } else if (boss.bossAtk === 'breath') {
            if (enemy.stateTimer < 0.75) {
              const bx = enemy.pos.x + Math.sin(enemy.yaw) * 3;
              const bz = enemy.pos.z + Math.cos(enemy.yaw) * 3;
              this.emitParticles(bx, enemy.pos.y + 1.8, bz, 4, 0xff7a1a, 8, 0.5);
              if (!boss.bossHit && distToPlayer < 9.5) {
                const dxp = this.playerPos.x - enemy.pos.x;
                const dzp = this.playerPos.z - enemy.pos.z;
                let da = Math.abs(Math.atan2(dxp, dzp) - enemy.yaw);
                if (da > Math.PI) da = Math.PI * 2 - da;
                if (da < 0.55) {
                  this.applyPlayerDamage(enemy.spec.damage - 4, false, enemy.pos);
                  boss.bossHit = true;
                }
              }
            }
          }
          if (enemy.stateTimer <= 0) {
            enemy.state = 'recover';
            enemy.stateTimer = 0.75;
            enemy.cooldown = xl ? 1.0 : 1.5;
            enemy.group.scale.setScalar(enemy.group.userData.bossScale ?? 1);
          }
        } else if (enemy.state === 'recover') {
          enemy.stateTimer -= dt;
          enemy.pos.y = THREE.MathUtils.damp(enemy.pos.y, baseY, 6, dt);
          if (enemy.stateTimer <= 0) enemy.state = 'chase';
        }
        const bossPrev = { x: enemy.pos.x, y: enemy.pos.y, z: enemy.pos.z };
        const bossRes = resolveEnemyCollision(
          bossPrev,
          enemy.pos,
          colRadius,
          colHeight,
          this.activeColliders,
          this.activeProg(),
          { isAerial: false, checkCliffEdge: true },
        );
        enemy.pos.x = bossRes.pos.x;
        enemy.pos.z = bossRes.pos.z;
      } else if (enemy.spec.kind === 'fireslug') {
        // POLICY: Lava Leaper (parabolic jumps toward player!)
        if (this.hellGraceTimer > 0) {
          enemy.group.position.copy(enemy.pos);
          continue;
        }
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
        const isEliteAxe = enemy.spec.variant === 'black_axe';
        const moveSpeed = enemy.spec.moveSpeed ?? (isBoss ? 3.1 : 3.6);
        const attackRange = isBoss ? 2.9 : isEliteAxe ? 2.35 : 2.1;
        const windupDur = isBoss ? 0.62 : isEliteAxe ? 0.3 : 0.42;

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
                this.activeProg(),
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
                  this.activeProg(),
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
                    this.activeProg(),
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
            enemy.stateTimer = isBoss ? 0.85 : isEliteAxe ? 0.5 : 0.65;
            enemy.cooldown = isBoss ? 1.15 : isEliteAxe ? 0.8 : 1.0;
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

      // Buches du feu de camp : une boule de feu allume le feu (regen permanente)
      if (!hit && !this.isPh() && !this.progression.campfireLit &&
          fb.pos.distanceTo(_v1.set(47, 0.9, 92)) < 2.2) {
        this.progression.campfireLit = true;
        if (this.world.campfire) {
          this.world.campfire.userData.flameGroup.visible = true;
          this.world.campfire.userData.light.intensity = 3.2;
        }
        this.sound.playKeyOrChest();
        this.emitParticles(47, 1.0, 92, 26, 0xff7722, 6.0, 0.7);
        this.showBanner('Feu de camp allume ! Regeneration +1 PV/s permanente.', 4, { important: true });
        hit = true;
      }

      // World wall/boulder/floor hit check
      if (!hit) {
        for (const box of this.activeColliders) {
          if (box.tag === 'boulders' && this.progression.bouldersDestroyed) continue;
          if (box.tag === 'drawbridge_raised' && this.progression.drawbridgeLowered) continue;
          if (box.tag === 'drawbridge_lowered' && !this.progression.drawbridgeLowered) continue;
          if (box.tag === 'boss_gate' && this.progression.miniBossDefeated) continue;
          if (box.tag === 'demon_gate' && this.progression.demonDefeated) continue;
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
    for (const enemy of this.enemies) {
      if (enemy.hitFlashTimer > 0) {
        enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);
        if (!enemy.hitFlashActive && enemy.hitFlashTimer > 0) {
          enemy.hitFlashActive = true;
          this.setEnemyHitFlash(enemy, true);
        }
      }
      if (enemy.hitFlashTimer === 0 && enemy.hitFlashActive) {
        enemy.hitFlashActive = false;
        this.setEnemyHitFlash(enemy, false);
      }
    }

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
    if (this.bowChestLid) {
      const bowLidTarget = this.isPh() && this.phProgression.hasBow ? -1.15 : 0;
      this.bowChestLidAngle = THREE.MathUtils.damp(this.bowChestLidAngle, bowLidTarget, 6, dt);
      this.bowChestLid.rotation.x = this.bowChestLidAngle;
    }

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
      THREE.MathUtils.lerp(-0.36, -0.24, this.shieldRaiseAlpha) + bobX,
      THREE.MathUtils.lerp(-0.38, -0.16, this.shieldRaiseAlpha) - bobY,
      THREE.MathUtils.lerp(-0.66, -0.58, this.shieldRaiseAlpha),
    );
    this.shieldRig.rotation.set(0, THREE.MathUtils.lerp(0.16, 0.05, this.shieldRaiseAlpha), 0);

    if (this.rightSwingCooldown > 0) this.rightSwingCooldown = Math.max(0, this.rightSwingCooldown - dt);
    if (this.rightSwingTimer > 0) {
      this.rightSwingTimer = Math.max(0, this.rightSwingTimer - dt);
      const t = 1 - this.rightSwingTimer / Math.max(0.01, this.rightSwingDuration);
      if (this.combat.rightWeapon === 'sword' || this.combat.rightWeapon === 'pickaxe' || this.combat.rightWeapon === 'excalibur') {
              const meleeRig =
                this.combat.rightWeapon === 'pickaxe'
                  ? this.pickaxeRig
                  : this.combat.rightWeapon === 'excalibur'
                  ? this.excaliburRig
                  : this.swordRig;
        const hitThreshold = this.lungeAnimActive ? 0.22 : 0.45;
        if (t > hitThreshold && !this.swordHitDelivered) {
          this.swordHitDelivered = true;
          this.deliverSwordHit();
        }
        if (this.lungeAnimActive) {
          // Point weapon straight forward (-Z) and thrust toward target during sprint lunge
          const extend = Math.sin(Math.min(1, t / 0.25) * Math.PI * 0.5);
          const thrust = !this.lungeWasAirborne && t >= 0.72 ? 1 - (t - 0.72) / 0.28 : extend;
          meleeRig.position.set(
            0.42 - thrust * 0.16,
            -0.38 + thrust * 0.14,
            -0.58 - thrust * 0.38,
          );
          meleeRig.rotation.set(
            -0.28 - thrust * (Math.PI * 0.5 - 0.24),
            -0.18 + thrust * 0.22,
            0.16 - thrust * 0.12,
          );
        } else {
          // Léger recul pendant les 30 premiers % (comme la masse), puis frappe vers le centre.
          const wind = t < 0.3 ? -Math.sin((t / 0.3) * Math.PI * 0.5) * 0.4 : Math.sin(((t - 0.3) / 0.7) * Math.PI);
          meleeRig.position.set(
            0.42 - Math.max(0, wind) * 0.2,
            -0.38 + (t < 0.3 ? -wind * 0.28 : Math.max(0, wind) * 0.08),
            -0.58 - Math.max(0, wind) * 0.18 + Math.max(0, -wind) * 0.08,
          );
          meleeRig.rotation.set(-wind * 1.1, Math.max(0, wind) * 0.45, Math.max(0, wind) * 0.55 - Math.max(0, -wind) * 0.3);
        }
      } else if (this.combat.rightWeapon === 'mace') {
        const hitThreshold = this.lungeAnimActive ? 0.26 : 0.42;
        if (t > hitThreshold && !this.swordHitDelivered) {
          this.swordHitDelivered = true;
          this.deliverSwordHit();
        }
        if (this.lungeAnimActive) {
          const extend = Math.sin(Math.min(1, t / 0.25) * Math.PI * 0.5);
          const thrust = !this.lungeWasAirborne && t >= 0.7 ? 1 - (t - 0.7) / 0.3 : extend;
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
        const casterRig = this.combat.rightWeapon === 'raystaff' ? this.raystaffRig : this.staffRig;
        casterRig.position.set(0.42, -0.42 + thrust * 0.08, -0.62 - thrust * 0.22);
        casterRig.rotation.set(-thrust * 0.45, 0, 0);
      }
      if (this.rightSwingTimer <= 0 && this.playerGrounded) {
        this.lungeAnimActive = false;
      }
    } else if (this.lungeAnimActive && (!this.playerGrounded || this.lungeLandingTimer > 0)) {
      const meleeRig =
              this.combat.rightWeapon === 'pickaxe'
                ? this.pickaxeRig
                : this.combat.rightWeapon === 'mace'
                ? this.maceRig
                : this.combat.rightWeapon === 'excalibur'
                ? this.excaliburRig
                : this.swordRig;
            meleeRig.position.set(0.26, -0.24, -0.96);
      meleeRig.rotation.set(-1.61, 0.04, 0.04);
    } else {
      this.lungeAnimActive = false;
      const sprintTilt = this.combat.isSprinting ? 0.34 : 0;
      const sprintBack = this.combat.isSprinting ? 0.07 : 0;
      this.swordRig.position.set(0.44 + bobX, -0.46 - bobY - sprintBack * 0.5, -0.64 + sprintBack);
            this.swordRig.rotation.set(-0.3 - sprintTilt, 0.14, -0.16 - sprintTilt * 0.4);
            this.excaliburRig.position.copy(this.swordRig.position);
            this.excaliburRig.rotation.copy(this.swordRig.rotation);
      this.maceRig.position.set(0.41 + bobX, -0.4 - bobY - sprintBack * 0.5, -0.58 + sprintBack);
      this.maceRig.rotation.set(-0.22 - sprintTilt, -0.14, 0.12 + sprintTilt * 0.3);
      this.staffRig.position.set(0.42 + bobX, -0.44 - bobY - sprintBack * 0.5, -0.62 + sprintBack);
      this.staffRig.rotation.set(-0.2 - sprintTilt, 0, 0);
      this.pickaxeRig.position.set(0.42 + bobX, -0.42 - bobY - sprintBack * 0.5, -0.58 + sprintBack);
      this.pickaxeRig.rotation.set(-0.26 - sprintTilt, -0.16, 0.14 + sprintTilt * 0.35);
      this.raystaffRig.position.set(0.42 + bobX, -0.44 - bobY - sprintBack * 0.5, -0.62 + sprintBack);
      this.raystaffRig.rotation.set(-0.2 - sprintTilt, 0, 0);
    }

    if (this.diveAttackActive || this.diveAttackGroundHoldTimer > 0) {
      const diveRig =
              this.combat.rightWeapon === 'pickaxe'
                ? this.pickaxeRig
                : this.combat.rightWeapon === 'mace'
                ? this.maceRig
                : this.combat.rightWeapon === 'excalibur'
                ? this.excaliburRig
                : this.swordRig;
      if (this.diveAttackActive) {
        // Plongée : arme relevée et centrée, lame entière visible pointée vers le sol.
        diveRig.position.set(0.22, 0.03, -0.44);
        diveRig.rotation.set(-2.35, 0.14, 0.1);
      } else {
        diveRig.position.set(0.24, -0.02, -0.46);
        diveRig.rotation.set(-2.55, 0.1, 0.08);
      }
    }

    if (this.staffRig.userData.orb) {
      this.staffRig.userData.orb.rotation.y = elapsed * 2.5;
    }
    if (this.raystaffRig.userData.orb) {
      this.raystaffRig.userData.orb.rotation.y = elapsed * 3.2;
    }

    // Flammes du monde Prince House (braseros, bougies)
    if (this.phWorld) {
      for (let i = 0; i < this.phWorld.flameMeshes.length; i++) {
        const f = this.phWorld.flameMeshes[i];
        const s = 0.9 + Math.sin(elapsed * 17 + i * 1.9) * 0.17;
        f.scale.set(1, s, 1);
      }
    }

    // Rayon hitscan : extinction du visuel
        // decay des flashs destructibles
    for (let i = this.phFlashes.length - 1; i >= 0; i--) {
      const f = this.phFlashes[i];
      f.t -= dt;
      if (f.t <= 0) {
        f.mat.emissiveIntensity = 0;
        this.phFlashes.splice(i, 1);
      } else {
        f.mat.emissiveIntensity = Math.min(1, f.t / 0.18);
      }
    }

    if (this.rayBeamTimer > 0) {
      this.rayBeamTimer = Math.max(0, this.rayBeamTimer - dt);
      if (this.rayBeamTimer <= 0 && this.rayBeamMesh) {
        this.rayBeamMesh.visible = false;
      }
    }

    // Zone fog color interpolation (stronger retro PS1 mist)
    const zoneProbe = this.isFreecamActive() ? this.freecamPos : this.playerPos;
    let targetHex: number;
    let targetDensity: number;
    // Écran titre : la caméra survole le monde proto — brouillard proto même après une fin PH.
    if (this.isPh() && this.phase !== 'title') {
      const phZone = detectPhZone(zoneProbe);
      this.currentPhZone = phZone;
      this.currentZone = 'bridge'; // valeur neutre, non utilisée en mode PH
      targetHex = PH_ZONE_FOG_COLORS[phZone];
      if (this.phProgression.dynamicFlags['ph_dead_world']) targetHex = 0x6e6e78;
      targetDensity =
        phZone === 'ph_tower'
          ? 0.052
          : phZone === 'ph_mine' || phZone === 'ph_tomb' || phZone === 'ph_sanctum'
          ? 0.068
          : phZone === 'ph_swamp' || phZone === 'ph_lighthouse'
          ? 0.064
          : phZone === 'ph_volcano' || phZone === 'ph_heart'
          ? 0.058
          : phZone === 'ph_void'
          ? 0.07
          : 0.042;
    } else {
      this.currentZone = detectZone(zoneProbe, this.combat.isFallingInPit);
      targetHex = ZONE_FOG_COLORS[this.currentZone];
      targetDensity =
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
    }
    // éditeur : brouillard très léger pour voir loin dans les deux mondes
    if (this.phase === 'editor') targetDensity = 0.008;
    _tmpColor.setHex(targetHex);
    (this.scene.background as THREE.Color).lerp(_tmpColor, 1 - Math.exp(-3 * dt));
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.lerp(_tmpColor, 1 - Math.exp(-3 * dt));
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

    const targetEye = this.crouching ? CROUCH_EYE_HEIGHT : EYE_HEIGHT;
    const eyeSpeed = targetEye < this.eyeHeightSmooth ? 26 : 12;
    this.eyeHeightSmooth += (targetEye - this.eyeHeightSmooth) * Math.min(1, dt * eyeSpeed);
    this.camera.position.set(
      this.playerPos.x + sx,
      this.playerPos.y + this.eyeHeightSmooth + Math.abs(Math.sin(this.walkBobPhase)) * 0.04 + sy,
      this.playerPos.z,
    );
    _euler.set(this.pitch, this.yaw, this.cineRoll, 'YXZ');
    this.camera.quaternion.setFromEuler(_euler);
  }

  private syncSkyboxToCamera() {
    this.world.skyboxMesh.position.copy(this.camera.position);
    this.world.skyboxMesh.visible =
      !this.isPh() &&
      !this.combat.isFallingInPit &&
      this.currentZone !== 'hell' &&
      this.camera.position.y > -80;
    const phSkyVisible = this.isPh() && PH_SKY_ZONES.has(this.currentPhZone);
    this.phSkyMesh.visible = phSkyVisible;
    this.phSunMesh.visible = phSkyVisible;
    this.phCloudGroup.visible = phSkyVisible;
    if (phSkyVisible) {
      this.phSkyMesh.position.copy(this.camera.position);
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.phSkyMat.uniforms.horizon.value.copy(this.scene.fog.color);
      }
      const deadWorld = !!this.phProgression.dynamicFlags['ph_dead_world'];
      this.phSkyMat.uniforms.zenith.value.setHex(deadWorld ? 0x4a4a52 : 0x5d7fa8);
      this.phSunMesh.position.copy(this.camera.position).addScaledVector(PH_SUN_DIR, 200);
      this.phCloudGroup.position.copy(this.camera.position);
      this.phCloudGroup.rotation.y = performance.now() * 0.000006;
    }
  }

  /** La lumière principale suit le joueur ; direction/couleur = source dans le ciel du monde actif. */
  private updateKeyLight() {
    if (!this.keyLight.castShadow) return;
    const ph = this.isPh();
    const dir = ph ? PH_SUN_DIR : PROTO_SUN_DIR;
    const center = this.phase === 'title' ? this.camera.position : this.playerPos;
    this.keyLight.color.setHex(ph ? 0xffd9a0 : 0xcdd8f2);
    this.keyLight.intensity = ph ? 5 : 4;
    this.hemi.intensity = ph ? 0.55 : 0.3;
    this.keyLight.position.copy(center).addScaledVector(dir, 60);
    this.keyLightTarget.position.copy(center);
  }

  private isBossEncounterVisible(enemy: ActiveEnemy) {
    if (this.isPh()) {
      return enemy.spec.id === 'ph_demon_xl' && this.playerPos.z < -174 && this.playerPos.y < 0;
    }
    if (enemy.spec.id === 'miniboss_sentinel') {
      const inCourtyard = this.playerPos.x > -13.5 && this.playerPos.x < 13.5 && this.playerPos.z > -61 && this.playerPos.z < -31.5;
      const inWestWing = this.playerPos.x > -28 && this.playerPos.x < -13.5 && this.playerPos.z > -54 && this.playerPos.z < -38;
      const inEastWing = this.playerPos.x > 13.5 && this.playerPos.x < 28 && this.playerPos.z > -54 && this.playerPos.z < -38;
      return (inCourtyard || inWestWing || inEastWing) && this.playerPos.y > -1 && this.playerPos.y < 7;
    }
    if (enemy.spec.id === 'demon_gatekeeper') {
      return this.playerPos.y < -200 && this.playerPos.z > 96 && this.playerPos.z < 126;
    }
    return false;
  }

  private pushHudSnapshot() {
    const near = this.isPlayableActive()
      ? findNearestInteractable(this.playerPos, this.getActiveInteractables())
      : null;
    const boss = this.enemies
      .filter((e) => (e.spec.kind === 'miniboss' || e.spec.kind === 'demon') && e.state !== 'dead')
      .filter((e) => this.isBossEncounterVisible(e))
      .sort((a, b) => a.pos.distanceTo(this.playerPos) - b.pos.distanceTo(this.playerPos))[0];

    this.onHudUpdate({
      phase: this.phase,
      worldMode: this.worldMode,
      hp: Math.round(this.combat.hp),
      maxHp: this.combat.maxHp,
      mana: Math.round(this.combat.mana),
      maxMana: this.combat.maxMana,
      hasMagicStaff: this.progression.hasMagicStaff,
      hasMace: this.progression.hasMace,
      hasChestKey: this.progression.hasChestKey,
      hasPickaxe: this.isPh() && this.phProgression.hasPickaxe,
      hasRayStaff: this.isPh() && this.phProgression.hasRayStaff,
      hasBow: this.isPh() && this.phProgression.hasBow,
      phItems: this.isPh()
        ? {
            pickaxe: this.phProgression.hasPickaxe,
            templeKey: this.phProgression.hasTempleKey,
            obsidianBoots: this.phProgression.hasObsidianBoots,
            doubleJump: this.phProgression.hasDoubleJump,
            divingSuit: this.phProgression.hasDivingSuit,
            rayStaff: this.phProgression.hasRayStaff,
                        bow: this.phProgression.hasBow,
                        excalibur: this.phProgression.hasExcalibur,
                      }
        : null,
      activeNoteId: this.activeNoteId,
      phFade: this.phFade,
      oxygen: this.isPh() && (this.playerInWater || this.oxygen < 100) ? Math.round(this.oxygen) : null,
      rightWeapon: this.combat.rightWeapon,
      isBlocking: this.combat.isBlocking,
      isSprinting: this.combat.isSprinting,
      zone: this.isPh() ? this.currentPhZone : this.currentZone,
      zoneLabel: this.isPh() ? PH_ZONE_LABELS[this.currentPhZone] : ZONE_LABELS[this.currentZone],
      activeCheckpoint: this.isPh() ? this.phProgression.activeCheckpoint : this.progression.activeCheckpoint,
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
        this.updateBoomerang(dt);
        this.updateArrows(dt);
      }
      this.updateAnimationsAndWorld(dt, elapsed);
      this.updateParticles(dt);

      this.hudSyncTimer += dt;
      if (this.hudSyncTimer >= 0.1) {
        this.hudSyncTimer = 0;
        this.pushHudSnapshot();
      }
      // sauvegarde aventure toutes les 3 s (phase playing uniquement — jamais en playtest éditeur)
      this.phSaveTimer += rawDt; // temps réel — la sauvegarde ne dépend pas du framerate
      if (this.phSaveTimer >= 3) {
        this.phSaveTimer = 0;
        if (this.isPh()) this.savePhProgression();
        else this.saveProtoProgression();
      }
    } else if (this.phase === 'editor') {
      if (this.editorMode === 'playtest') {
        if (this.hitstopTimer > 0) {
          this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
        } else {
          this.updatePlayer(dt);
          this.updateEnemies(dt, elapsed);
          this.updateFireballs(dt);
          this.updateBoomerang(dt);
          this.updateArrows(dt);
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
    this.updateKeyLight();
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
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
    if (this.phWorld) {
      disposePhWorld(this.scene, this.phWorld);
      this.phWorld = null;
    }
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
