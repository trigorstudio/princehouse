import type {
  AabbBox,
  EditorMarker,
  EditorStroke,
  EnemyKind,
  PropKind,
  RightHandWeapon,
  Vec3,
} from './types';
import { CHECKPOINT_POSITIONS } from './rules';
import type { EnemySpawnSpec } from './worldLayout';

export const LEVEL_STORAGE_KEY = 'haunted_castle_custom_level_v1';
export const PH_LEVEL_STORAGE_KEY = 'prince_house_custom_level_v1';

export interface PlacedProp {
  id: string;
  kind: PropKind;
  position: Vec3;
  rotationY: number;
  scale: number;
}

export interface CustomEnemyPlacement {
  id: string;
  kind: EnemyKind;
  position: Vec3;
  rotationY?: number;
}

export interface WorldObjectOverride {
  dx: number;
  dy: number;
  dz: number;
  rotationY: number;
  scale: number;
  deleted?: boolean;
}

export interface CustomLevelData {
  version: 1;
  playerSpawn: Vec3;
  startingWeapon: RightHandWeapon;
  removedDefaultEnemyIds: string[];
  replacedDefaultEnemies: Record<string, EnemyKind>;
  enemyPositions: Record<string, Vec3>;
  enemyRotations: Record<string, number>;
  customEnemies: CustomEnemyPlacement[];
  props: PlacedProp[];
  worldObjectOverrides: Record<string, WorldObjectOverride>;
  markers: EditorMarker[];
  strokes: EditorStroke[];
}

export interface PropCatalogItem {
  kind: PropKind;
  label: string;
  halfW: number;
  height: number;
  halfD: number;
  solid: boolean;
  color: string;
}

export const PROP_CATALOG: PropCatalogItem[] = [
  { kind: 'rock', label: 'Cailloux', halfW: 0.75, height: 1.1, halfD: 0.75, solid: true, color: '#6b6575' },
  { kind: 'concrete_block', label: 'Bloc béton', halfW: 1.0, height: 1.5, halfD: 1.0, solid: true, color: '#838791' },
  { kind: 'dirt_block', label: 'Bloc terre', halfW: 1.0, height: 1.5, halfD: 1.0, solid: true, color: '#6b4a2b' },
  { kind: 'grass_block', label: 'Bloc herbe', halfW: 1.0, height: 1.5, halfD: 1.0, solid: true, color: '#3b7a38' },
  { kind: 'barrel', label: 'Tonneau', halfW: 0.48, height: 1.1, halfD: 0.48, solid: true, color: '#7d4d25' },
  { kind: 'crate', label: 'Caisse', halfW: 0.55, height: 1.1, halfD: 0.55, solid: true, color: '#9c6e38' },
  { kind: 'torch', label: 'Torche', halfW: 0.2, height: 1.6, halfD: 0.2, solid: false, color: '#ff8a24' },
];

export interface EnemyCatalogItem {
  kind: EnemyKind;
  label: string;
  aerial: boolean;
  maxHp: number;
  damage: number;
  patrolRadius: number;
  defaultName?: string;
}

export const ENEMY_CATALOG: EnemyCatalogItem[] = [
  { kind: 'skeleton', label: 'Squelette', aerial: false, maxHp: 55, damage: 14, patrolRadius: 3.5 },
  { kind: 'crow', label: 'Corbeau', aerial: true, maxHp: 35, damage: 11, patrolRadius: 3.2 },
  { kind: 'bat', label: 'Chauve-souris', aerial: true, maxHp: 30, damage: 10, patrolRadius: 3.6 },
  { kind: 'fireslug', label: 'Limace de feu', aerial: false, maxHp: 75, damage: 20, patrolRadius: 4.5 },
  {
    kind: 'miniboss',
    label: 'Mini-Boss',
    aerial: false,
    maxHp: 220,
    damage: 24,
    patrolRadius: 6.0,
    defaultName: "Gardien d'Obsidienne",
  },
  {
    kind: 'demon',
    label: 'Démon',
    aerial: false,
    maxHp: 460,
    damage: 30,
    patrolRadius: 8.0,
    defaultName: 'Démon des Profondeurs',
  },
];

export function getEnemyMeta(kind: EnemyKind): EnemyCatalogItem {
  return ENEMY_CATALOG.find((e) => e.kind === kind) ?? ENEMY_CATALOG[0];
}

export function getPropMeta(kind: PropKind): PropCatalogItem {
  return PROP_CATALOG.find((p) => p.kind === kind) ?? PROP_CATALOG[0];
}

export function isAerialEnemy(kind: EnemyKind): boolean {
  return getEnemyMeta(kind).aerial;
}

export function createDefaultLevelData(mode: 'niveau0' | 'prince' = 'niveau0'): CustomLevelData {
  return {
    version: 1,
    // prince : plaines devant la tour (coords monde +1000) ; niveau0 : pont du château
    playerSpawn: mode === 'prince' ? { x: 1000, y: 0, z: -20 } : { ...CHECKPOINT_POSITIONS.bridge },
    startingWeapon: 'sword',
    removedDefaultEnemyIds: [],
    replacedDefaultEnemies: {},
    enemyPositions: {},
    enemyRotations: {},
    customEnemies: [],
    props: [],
    worldObjectOverrides: {},
    markers: [],
    strokes: [],
  };
}

export function buildPropCollider(prop: PlacedProp): AabbBox | null {
  const meta = getPropMeta(prop.kind);
  if (!meta.solid) return null;
  const s = prop.scale || 1;
  const hw = meta.halfW * s;
  const hd = meta.halfD * s;
  const h = meta.height * s;
  return {
    id: `prop_col_${prop.id}`,
    minX: prop.position.x - hw,
    maxX: prop.position.x + hw,
    minY: prop.position.y,
    maxY: prop.position.y + h,
    minZ: prop.position.z - hd,
    maxZ: prop.position.z + hd,
    solid: true,
  };
}

export function buildEffectiveEnemySpawns(
  defaultSpawns: readonly EnemySpawnSpec[],
  levelData: CustomLevelData,
): Array<EnemySpawnSpec & { isDefault: boolean; rotationY?: number }> {
  const removed = new Set(levelData.removedDefaultEnemyIds);
  const result: Array<EnemySpawnSpec & { isDefault: boolean; rotationY?: number }> = [];

  for (const spec of defaultSpawns) {
    if (removed.has(spec.id)) continue;
    const replacedKind = levelData.replacedDefaultEnemies[spec.id];
    const overridePos = levelData.enemyPositions?.[spec.id];
    const overrideRot = levelData.enemyRotations?.[spec.id];

    if (replacedKind && replacedKind !== spec.kind) {
      const meta = getEnemyMeta(replacedKind);
      const pos = overridePos ? { ...overridePos } : { ...spec.position };
      // Adjust vertical height cleanly when swapping between ground and aerial enemies (only if no custom position override)
      if (!overridePos) {
        if (!isAerialEnemy(spec.kind) && meta.aerial) {
          pos.y += 2.0;
        } else if (isAerialEnemy(spec.kind) && !meta.aerial) {
          pos.y = Math.max(0, pos.y - 2.0);
        }
      }
      result.push({
        id: spec.id,
        kind: replacedKind,
        position: pos,
        patrolRadius: meta.patrolRadius,
        maxHp: meta.maxHp,
        damage: meta.damage,
        name: meta.defaultName,
        isDefault: true,
        rotationY: overrideRot,
      });
    } else {
      result.push({
        ...spec,
        position: overridePos ? { ...overridePos } : { ...spec.position },
        isDefault: true,
        rotationY: overrideRot,
      });
    }
  }

  for (const custom of levelData.customEnemies) {
    const meta = getEnemyMeta(custom.kind);
    result.push({
      id: custom.id,
      kind: custom.kind,
      position: { ...custom.position },
      patrolRadius: meta.patrolRadius,
      maxHp: meta.maxHp,
      damage: meta.damage,
      name: meta.defaultName,
      isDefault: false,
      rotationY: custom.rotationY,
    });
  }

  return result;
}

export function serializeLevelData(data: CustomLevelData): string {
  return JSON.stringify(data, null, 2);
}

export function parseLevelData(raw: string): CustomLevelData | null {
  try {
    const parsed = JSON.parse(raw) as Partial<CustomLevelData>;
    if (!parsed || typeof parsed !== 'object') return null;
    const def = createDefaultLevelData();
    const validVec = (v: unknown): v is Vec3 =>
      Boolean(
        v &&
          typeof v === 'object' &&
          typeof (v as Vec3).x === 'number' &&
          typeof (v as Vec3).y === 'number' &&
          typeof (v as Vec3).z === 'number',
      );
    return {
      version: 1,
      playerSpawn: validVec(parsed.playerSpawn) ? parsed.playerSpawn : def.playerSpawn,
      startingWeapon:
        parsed.startingWeapon === 'staff'
          ? 'staff'
          : parsed.startingWeapon === 'mace'
          ? 'mace'
          : 'sword',
      removedDefaultEnemyIds: Array.isArray(parsed.removedDefaultEnemyIds)
        ? parsed.removedDefaultEnemyIds.filter((s): s is string => typeof s === 'string')
        : [],
      replacedDefaultEnemies:
        parsed.replacedDefaultEnemies && typeof parsed.replacedDefaultEnemies === 'object'
          ? (parsed.replacedDefaultEnemies as Record<string, EnemyKind>)
          : {},
      enemyPositions:
        parsed.enemyPositions && typeof parsed.enemyPositions === 'object'
          ? (parsed.enemyPositions as Record<string, Vec3>)
          : {},
      enemyRotations:
        parsed.enemyRotations && typeof parsed.enemyRotations === 'object'
          ? (parsed.enemyRotations as Record<string, number>)
          : {},
      customEnemies: Array.isArray(parsed.customEnemies)
        ? parsed.customEnemies.filter((e) => e && typeof e.id === 'string' && validVec(e.position))
        : [],
      props: Array.isArray(parsed.props)
        ? parsed.props.filter((p) => p && typeof p.id === 'string' && validVec(p.position))
        : [],
      worldObjectOverrides:
        parsed.worldObjectOverrides && typeof parsed.worldObjectOverrides === 'object'
          ? (parsed.worldObjectOverrides as Record<string, WorldObjectOverride>)
          : {},
      markers: Array.isArray(parsed.markers) ? parsed.markers : [],
      strokes: Array.isArray(parsed.strokes) ? parsed.strokes : [],
    };
  } catch {
    return null;
  }
}

export function loadSavedLevelData(key: string = LEVEL_STORAGE_KEY, mode: 'niveau0' | 'prince' = 'niveau0'): CustomLevelData {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return createDefaultLevelData(mode);
    return parseLevelData(raw) ?? createDefaultLevelData(mode);
  } catch {
    return createDefaultLevelData(mode);
  }
}

export function saveLevelDataToStorage(data: CustomLevelData, key: string = LEVEL_STORAGE_KEY): void {
  try {
    window.localStorage.setItem(key, serializeLevelData(data));
  } catch {
    // Ignore quota/private-mode storage errors
  }
}

export function clearSavedLevelData(key: string = LEVEL_STORAGE_KEY): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}
