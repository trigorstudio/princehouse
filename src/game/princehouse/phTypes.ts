import type { PhItemId, PhProgression, Vec3 } from '../types';

/**
 * Prince House world: zones du nouveau monde.
 * Le monde entier est décalé de +1000 en X pour cohabiter avec Niveau 0 dans la même scène.
 */
export const PH_OFFSET_X = 1000;

export type PhZoneId =
  | 'ph_tower'
  | 'ph_plains'
  | 'ph_mine'
  | 'ph_mountains'
  | 'ph_tomb'
  | 'ph_forest'
  | 'ph_temple'
  | 'ph_volcano'
  | 'ph_bridge'
  | 'ph_ruins'
  | 'ph_swamp'
  | 'ph_station'
  | 'ph_lighthouse'
  | 'ph_ice'
  | 'ph_sanctum'
  | 'ph_heart'
  | 'ph_void';

export const PH_ZONE_LABELS: Record<PhZoneId, string> = {
  ph_tower: 'Tour du Prince',
  ph_plains: 'Les Plaines',
  ph_mine: 'Mine Abandonnée',
  ph_mountains: 'Montagnes',
  ph_tomb: 'Tombeau',
  ph_forest: 'Forêt Ancienne',
  ph_temple: 'Temple de la Forêt',
  ph_volcano: 'Grotte Volcanique',
  ph_bridge: 'Pont Antique',
  ph_ruins: 'Ruines Célestes',
  ph_swamp: 'Marais',
  ph_station: 'Station de Recherche',
  ph_lighthouse: 'Phare Englouti',
  ph_ice: 'Royaume de Glace',
  ph_sanctum: 'Sanctuaire Ancien',
  ph_heart: 'Cœur du Monde',
  ph_void: 'Les Confins',
};

export const PH_ZONE_FOG_COLORS: Record<PhZoneId, number> = {
  ph_tower: 0x1a1626,
  ph_plains: 0x9fb8d4,
  ph_mine: 0x14100c,
  ph_mountains: 0x8fa8c8,
  ph_tomb: 0x100e14,
  ph_forest: 0x6a8a6e,
  ph_temple: 0x8a7a60,
  ph_volcano: 0x2e0f06,
  ph_bridge: 0x8aa0c0,
  ph_ruins: 0x9aa8c8,
  ph_swamp: 0x6a8a70,
  ph_station: 0x8aa0a8,
  ph_lighthouse: 0x081420,
  ph_ice: 0xc0d8e8,
  ph_sanctum: 0x120e1e,
  ph_heart: 0x2b0a12,
  ph_void: 0x0a0a12,
};

export function createInitialPhProgression(): PhProgression {
  return {
    drawbridgeLowered: false,
    bouldersDestroyed: false,
    miniBossDefeated: false,
    hasPickaxe: false,
    hasTempleKey: false,
    hasObsidianBoots: false,
    hasDoubleJump: false,
    hasDivingSuit: false,
    hasRayStaff: false,
    hasBow: false,
    hasExcalibur: false,
    dynamicFlags: {},
    activeCheckpoint: 'ph_bedroom',
    mageDefeated: false,
  };
}

export interface PhItemMeta {
  id: PhItemId;
  label: string;
  short: string;
  pickupBanner: string;
}

export const PH_ITEM_META: Record<PhItemId, PhItemMeta> = {
  pickaxe: {
    id: 'pickaxe',
    label: 'Pioche',
    short: 'Pioche',
    pickupBanner: 'Pioche obtenue ! Elle peut briser les éboulements de rochers. (Touche 5 / Molette)',
  },
  templeKey: {
    id: 'templeKey',
    label: 'Clé du temple',
    short: 'Clé',
    pickupBanner: 'Clé du temple obtenue ! La porte du temple de la Forêt ancienne peut s’ouvrir.',
  },
  obsidianBoots: {
    id: 'obsidianBoots',
    label: 'Bottes d’obsidienne',
    short: 'Bottes',
    pickupBanner: 'Bottes d’obsidienne obtenues ! La lave et les sols brûlants ne vous blessent plus.',
  },
  doubleJump: {
    id: 'doubleJump',
    label: 'Double saut',
    short: 'Saut×2',
    pickupBanner: 'Double saut obtenu ! Sautez une seconde fois en plein air.',
  },
  divingSuit: {
    id: 'divingSuit',
    label: 'Scaphandre',
    short: 'Scaph.',
    pickupBanner: 'Scaphandre obtenu ! Respirez sous l’eau et traversez les gaz toxiques.',
  },
  rayStaff: {
    id: 'rayStaff',
    label: 'Bâton de rayon',
    short: 'Rayon',
    pickupBanner: 'Bâton de rayon obtenu ! Un rayon d’énergie qui fait fondre la glace. (Touche 6 / Molette)',
  },
  bow: {
      id: 'bow',
      label: 'Arc du chasseur',
      short: 'Arc',
      pickupBanner: 'Arc du chasseur obtenu ! Ses flèches portent deux fois plus loin que le boomerang. (Touche 7 / Molette)',
    },
    excalibur: {
      id: 'excalibur',
      label: 'Excalibur',
      short: 'Excal.',
      pickupBanner: 'EXCALIBUR ! L’épée des rois sort de la pierre. Dégâts +85 %. (Touche 8 / Molette)',
    },
  };

/** Positions des points de sauvegarde Prince House (coordonnées monde, offset inclus). */
export const PH_CHECKPOINT_POSITIONS: Record<string, Vec3> = {
  ph_bedroom: { x: PH_OFFSET_X + 0, y: 11.45, z: -34 },
  ph_plains: { x: PH_OFFSET_X + 0, y: 0.05, z: -18 },
  ph_mine: { x: PH_OFFSET_X - 99, y: -4.95, z: 2 },
  ph_tomb: { x: PH_OFFSET_X + 42, y: -6.95, z: 118 },
  ph_forest: { x: PH_OFFSET_X + 100, y: 0.05, z: 11 },
  ph_volcano: { x: PH_OFFSET_X + 58, y: 3.05, z: 103 },
  ph_ruins: { x: PH_OFFSET_X + 48.5, y: 12.05, z: -38.5 },
  ph_swamp: { x: PH_OFFSET_X + 86, y: 0.05, z: 228 },
  ph_ice: { x: PH_OFFSET_X + 6, y: 0.05, z: -80 },
};
