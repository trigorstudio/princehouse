export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover' | 'note' | 'victory' | 'editor';

export type KeyboardLayout = 'azerty' | 'qwerty';

export type RightHandWeapon = 'sword' | 'staff' | 'mace';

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

export type CheckpointId = 'bridge' | 'courtyard';

export type FootstepSurface = 'stone' | 'grass' | 'mud' | 'obsidian';

export type EnemyKind = 'skeleton' | 'crow' | 'bat' | 'miniboss' | 'fireslug';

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
  /** Optional condition tag so dynamic objects like drawbridge or boulders can toggle */
  tag?: 'drawbridge_raised' | 'drawbridge_lowered' | 'boulders' | 'boss_gate';
  /** Optional ramp slope: floor Y interpolates from minY at z=minZ to maxY at z=maxZ */
  rampDirection?: 'north_up' | 'south_up';
}

export interface InteractableItem {
  id: string;
  kind: 'checkpoint' | 'lever' | 'note' | 'book' | 'chest' | 'portal' | 'mace_pickup';
  position: Vec3;
  radius: number;
  label: string;
  bookColor?: 'red' | 'blue' | 'green' | 'yellow' | 'purple';
  checkpointId?: CheckpointId;
}

export interface ProgressionState {
  drawbridgeLowered: boolean;
  miniBossDefeated: boolean;
  hasReadNote: boolean;
  hasChestKey: boolean;
  chestOpened: boolean;
  hasMagicStaff: boolean;
  hasMace: boolean;
  bouldersDestroyed: boolean;
  hellRelicClaimed: boolean;
  activeCheckpoint: CheckpointId;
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
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  hasMagicStaff: boolean;
  hasMace: boolean;
  hasChestKey: boolean;
  rightWeapon: RightHandWeapon;
  isBlocking: boolean;
  isSprinting: boolean;
  zone: ZoneId;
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
