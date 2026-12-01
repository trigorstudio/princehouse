export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover' | 'note' | 'victory' | 'editor';

export type KeyboardLayout = 'azerty' | 'qwerty';

export type WorldMode = 'niveau0' | 'princehouse';

export type RightHandWeapon = 'sword' | 'staff' | 'mace' | 'pickaxe' | 'raystaff' | 'boomerang' | 'bow' | 'excalibur';

export type ZoneId =
  | 'bridge'
  | 'sidepath'
  | 'westpath'
  | 'mace_shrine'
  | 'courtyard'
  | 'bedroom'
  | 'library'
  | 'upper_room'
  | 'mountains'
  | 'swamp'
  | 'forest'
  | 'coast'
  | 'cave'
  | 'falling'
  | 'hell';

export type CheckpointId = string;

export type FootstepSurface = 'stone' | 'grass' | 'mud' | 'obsidian';

export type EnemyKind = 'skeleton' | 'crow' | 'bat' | 'miniboss' | 'fireslug' | 'demon';

export type PropKind =
  | 'rock'
  | 'concrete_block'
  | 'dirt_block'
  | 'grass_block'
  | 'barrel'
  | 'crate'
  | 'torch';

export type EditorMode = 'freecam' | 'playtest';

export type EditorTool = 'select' | 'move' | 'marker' | 'draw' | 'place_player';

export interface EditorMarker {
  id: string;
  /** Normalized viewport coordinates 0..1 */
  x: number;
  y: number;
  label?: string;
}

export interface EditorStroke {
  id: string;
  color: string;
  points: Array<{ x: number; y: number }>;
}

export type SelectedEditorEntity =
  | { type: 'enemy'; id: string; kind: EnemyKind; isDefault: boolean; position: Vec3; rotationY: number }
  | { type: 'prop'; id: string; kind: PropKind; position: Vec3; rotationY: number; scale: number }
  | { type: 'world'; id: string; label: string; position: Vec3; rotationY: number; scale: number }
  | { type: 'spawn'; id: 'player_spawn'; position: Vec3 };

export type EnemyAiPolicy = 'chaser_duelist' | 'flying_swooper' | 'boss_sentinel' | 'lava_leaper';

export type EnemyActionState = 'idle' | 'patrol' | 'chase' | 'windup' | 'attack' | 'recover' | 'dead';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface AabbBox {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  /** Solid wall/obstacle that blocks horizontal movement & supports walking on top */
  solid: boolean;
  /**
   * Optional condition tag so dynamic objects can toggle.
   * Castle built-ins: drawbridge_raised / drawbridge_lowered / boulders / boss_gate.
   * Any other tag is generic: the box is active unless progression.dynamicFlags[tag] is true.
   * Prefix '!' inverts: active only when dynamicFlags[tagWithoutBang] is true.
   */
  tag?: string;
  /** Optional ramp slope: floor Y interpolates from minY at z=minZ to maxY at z=maxZ */
  rampDirection?: 'north_up' | 'south_up' | 'east_up' | 'west_up';
}

export type PhItemId =
  | 'pickaxe'
  | 'templeKey'
  | 'obsidianBoots'
  | 'doubleJump'
  | 'divingSuit'
  | 'rayStaff'
  | 'bow'
  | 'excalibur';

export interface InteractableItem {
  id: string;
  kind: 'checkpoint' | 'lever' | 'note' | 'book' | 'chest' | 'portal' | 'mace_pickup' | 'boomerang_chest' | 'ph_item' | 'ph_door' | 'ph_chest' | 'ph_excalibur';
  position: Vec3;
  radius: number;
  label: string;
  bookColor?: 'red' | 'blue' | 'green' | 'yellow' | 'purple';
  checkpointId?: CheckpointId;
  /** Registry key for readable notes (lore sheets) */
  noteId?: string;
  /** Prince House major item granted by ph_item pickups */
  phItem?: PhItemId;
  /** Prince House door identifier, matched with its collider tag */
  phDoorId?: string;
}

/** Minimal progression shape required by physics for dynamic collider activation. */
export interface BoxActivationState {
  drawbridgeLowered: boolean;
  bouldersDestroyed: boolean;
  miniBossDefeated: boolean;
  demonDefeated?: boolean;
  dynamicFlags?: Record<string, boolean>;
}

export interface ProgressionState {
  drawbridgeLowered: boolean;
  miniBossDefeated: boolean;
  demonDefeated: boolean;
  hasReadNote: boolean;
  hasChestKey: boolean;
  chestOpened: boolean;
  hasMagicStaff: boolean;
  hasMace: boolean;
  hasBoomerang: boolean;
  campfireLit: boolean;
  bouldersDestroyed: boolean;
  hellRelicClaimed: boolean;
  activeCheckpoint: CheckpointId;
  dynamicFlags?: Record<string, boolean>;
}

/** Prince House adventure progression: the six major items + dynamic world flags. */
export interface PhProgression {
  drawbridgeLowered: boolean;
  bouldersDestroyed: boolean;
  miniBossDefeated: boolean;
  hasPickaxe: boolean;
  hasTempleKey: boolean;
  hasObsidianBoots: boolean;
  hasDoubleJump: boolean;
  hasDivingSuit: boolean;
  hasRayStaff: boolean;
  hasBow: boolean;
  /** Épée légendaire arrachée à la pierre de la forêt (100 âmes). */
  hasExcalibur: boolean;
  dynamicFlags: Record<string, boolean>;
  activeCheckpoint: CheckpointId;
  mageDefeated: boolean;
}

export interface PlayerCombatState {
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  rightWeapon: RightHandWeapon;
  isBlocking: boolean;
  isSprinting: boolean;
  isFallingInPit: boolean;
  fallTimer: number;
  deaths: number;
  kills: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  worldMode: WorldMode;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  hasMagicStaff: boolean;
  hasMace: boolean;
  hasChestKey: boolean;
  hasPickaxe: boolean;
  hasRayStaff: boolean;
  hasBow: boolean;
  phItems: Record<PhItemId, boolean> | null;
  activeNoteId: string | null;
  /** Prince House : fondu au noir de l'épilogue (0..1). */
  phFade: number;
  oxygen: number | null;
  rightWeapon: RightHandWeapon;
  isBlocking: boolean;
  isSprinting: boolean;
  zone: string;
  zoneLabel: string;
  activeCheckpoint: CheckpointId;
  interactPrompt: string | null;
  bannerMessage: string | null;
  bossHp: number | null;
  bossMaxHp: number | null;
  bossName: string | null;
  isFallingInPit: boolean;
  fallRemainingSec: number;
  pointerLocked: boolean;
  keyboardLayout: KeyboardLayout;
  muted: boolean;
  progression: ProgressionState;
  kills: number;
  deaths: number;
  elapsedSec: number;
  // Editor state
  editorMode: EditorMode;
  editorTool: EditorTool;
  editorStartingWeapon: RightHandWeapon;
  selectedEntity: SelectedEditorEntity | null;
  editorPropCount: number;
  editorEnemyCount: number;
  editorSpawnPos: Vec3;
}
