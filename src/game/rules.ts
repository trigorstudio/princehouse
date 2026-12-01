import type {
  CheckpointId,
  FootstepSurface,
  PlayerCombatState,
  ProgressionState,
  RightHandWeapon,
  Vec3,
  ZoneId,
} from './types';

export const FIREBALL_MANA_COST = 25;
export const MANA_REGEN_PER_SEC = 7.5;
export const SHIELD_BLOCK_MITIGATION = 0; // Shield blocks 100% of enemy attack damage

export const WALK_SPEED = 6.6;
export const BLOCK_SPEED = 4.2;
export const SPRINT_SPEED = 10.6;
export const LUNGE_SPEED = 24.0;
export const LUNGE_DURATION = 0.30;
export const LUNGE_LANDING_DURATION = 0.20;
export const ATTACK_STEP_DURATION = 0.14;
export const ATTACK_STEP_SPEED = 4.4;
export const SWORD_BASE_DAMAGE = 28;
export const SWORD_LUNGE_DAMAGE = 44;
/** Excalibur : l'épée de la forêt, nettement plus forte que l'épée de départ. */
export const EXCALIBUR_BASE_DAMAGE = 52;
export const EXCALIBUR_LUNGE_DAMAGE = 84;
export const MACE_BASE_DAMAGE = 48;
export const MACE_LUNGE_DAMAGE = 72;
export const AERIAL_HIT_BOUNCE_VELOCITY = 5.8;
export const AERIAL_HIT_CHAIN_WINDOW = 0.65;
export const DIVE_ATTACK_FALL_SPEED = 16.0;
export const DIVE_ATTACK_DOWNWARD_ACCEL = 48.0;
export const DIVE_ATTACK_HORIZONTAL_CONTROL = 0.35;
export const DIVE_ATTACK_DAMAGE_MULTIPLIER = 2.0;
export const DIVE_ATTACK_RADIUS = 2.1;
export const DIVE_ATTACK_GROUND_HOLD_DURATION = 0.24;
export const DIVE_ATTACK_SLOW_DURATION = 0.1;
export const DIVE_ATTACK_SLOW_MULTIPLIER = 0.35;
export const SHIELD_FRONT_MIN_DOT = 0.2; // ~157 deg frontal arc (~78.5 deg each side)

export function computeDiveAttackDamage(weapon: RightHandWeapon): number {
  const base =
    weapon === 'mace'
      ? MACE_BASE_DAMAGE
      : weapon === 'pickaxe'
      ? 18
      : weapon === 'excalibur'
      ? EXCALIBUR_BASE_DAMAGE
      : SWORD_BASE_DAMAGE;
  return base * DIVE_ATTACK_DAMAGE_MULTIPLIER;
}

export function computeMeleeImpactImpulse(isMace: boolean, isLunge: boolean): { enemy: number; player: number } {
  return {
    enemy: isMace ? (isLunge ? 11.0 : 8.5) : isLunge ? 8.0 : 5.5,
    player: isLunge ? (isMace ? 5.4 : 4.4) : isMace ? 2.4 : 1.8,
  };
}

export function computeAttackStepVelocity(yaw: number, timer: number): { x: number; z: number } {
  if (timer <= 0) return { x: 0, z: 0 };
  const fade = Math.min(1, timer / ATTACK_STEP_DURATION);
  const speed = ATTACK_STEP_SPEED * fade;
  return {
    x: -Math.sin(yaw) * speed,
    z: -Math.cos(yaw) * speed,
  };
}

export function computeLungeLandingSlideVelocity(
  start: { x: number; z: number },
  target: { x: number; z: number },
  timer: number,
): { x: number; z: number } {
  const progress = 1 - Math.max(0, Math.min(1, timer / LUNGE_LANDING_DURATION));
  const eased = progress * progress * (3 - 2 * progress);
  return {
    x: start.x + (target.x - start.x) * eased,
    z: start.z + (target.z - start.z) * eased,
  };
}

export const CHECKPOINT_POSITIONS: Record<CheckpointId, Vec3> = {
  bridge: { x: 0, y: 0, z: 2 },
  courtyard: { x: 0, y: 0, z: -40 },
  campfire: { x: 42.2, y: 0, z: 92 },
};

export const ZONE_LABELS: Record<ZoneId, string> = {
  bridge: 'Grand Pont du Château',
  sidepath: 'Sentier de la Falaise',
  westpath: 'Sentier Ouest du Château',
  mace_shrine: 'Sanctuaire de la Massue',
  courtyard: 'Cour du Château',
  bedroom: 'Chambre du Gardien',
  library: 'Bibliothèque Ancienne',
  upper_room: 'Salle Supérieure du Trésor',
  mountains: 'Montagnes Étranges',
  swamp: 'Marais Putride',
  forest: 'Grande Forêt de Terre',
  coast: 'Précipice du Phare',
  cave: 'Grotte Maudite',
  falling: 'Abîme Sans Fond',
  hell: 'Les Profondeurs Infernales',
};

export function createInitialProgression(): ProgressionState {
  return {
    drawbridgeLowered: false,
    miniBossDefeated: false,
    demonDefeated: false,
    hasReadNote: false,
    hasChestKey: false,
    chestOpened: false,
    hasMagicStaff: false,
    hasMace: false,
    hasBoomerang: false,
    campfireLit: false,
    bouldersDestroyed: false,
    hellRelicClaimed: false,
    activeCheckpoint: 'bridge',
  };
}

export function createInitialPlayerCombat(): PlayerCombatState {
  return {
    hp: 100,
    maxHp: 100,
    mana: 100,
    maxMana: 100,
    rightWeapon: 'sword',
    isBlocking: false,
    isSprinting: false,
    isFallingInPit: false,
    fallTimer: 0,
    deaths: 0,
    kills: 0,
  };
}

/**
 * Resolves sprint and shield-block states:
 * - Holding Shift while moving sprints (unless locked until Shift release after a sprint attack).
 * - Defending with the shield is impossible while sprinting.
 */
export function resolveSprintAndBlock(params: {
  shiftHeld: boolean;
  sprintLockedUntilRelease: boolean;
  hasMoveInput: boolean;
  wantsBlock: boolean;
  isFallingInPit: boolean;
}): { isSprinting: boolean; isBlocking: boolean } {
  const isSprinting =
    params.shiftHeld &&
    !params.sprintLockedUntilRelease &&
    params.hasMoveInput &&
    !params.isFallingInPit;
  return {
    isSprinting,
    isBlocking: isSprinting ? false : params.wantsBlock,
  };
}

/**
 * Returns true if an attacker at `attackerPos` is in front of the player facing `playerYaw`.
 * Attacks from behind (or outside the frontal shield arc) cannot be blocked by the shield.
 */
export function isAttackFromFront(
  playerPos: Vec3,
  playerYaw: number,
  attackerPos: Vec3,
  minDot = SHIELD_FRONT_MIN_DOT,
): boolean {
  const dx = attackerPos.x - playerPos.x;
  const dz = attackerPos.z - playerPos.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.001) return true;
  const forwardX = -Math.sin(playerYaw);
  const forwardZ = -Math.cos(playerYaw);
  const dot = forwardX * (dx / dist) + forwardZ * (dz / dist);
  return dot >= minDot;
}

/**
 * Regenerates mana smoothly over time once the Magic Staff is acquired.
 */
export function tickMana(
  mana: number,
  maxMana: number,
  hasMagicStaff: boolean,
  dt: number,
): number {
  if (!hasMagicStaff) return mana;
  return Math.min(maxMana, mana + MANA_REGEN_PER_SEC * dt);
}

/**
 * Checks whether the player can cast a fireball and returns the updated mana pool.
 */
export function tryConsumeFireballMana(
  mana: number,
  hasMagicStaff: boolean,
): { ok: boolean; nextMana: number } {
  if (!hasMagicStaff || mana < FIREBALL_MANA_COST) {
    return { ok: false, nextMana: mana };
  }
  return { ok: true, nextMana: mana - FIREBALL_MANA_COST };
}

/**
 * Computes incoming damage considering left-hand shield block.
 * Shield blocks 100% of frontal enemy attacks; attacks from behind or hazards bypass the shield.
 */
export function calculateIncomingDamage(
  rawDamage: number,
  isBlocking: boolean,
  isHazard = false,
  isFrontalHit = true,
): number {
  if (rawDamage <= 0) return 0;
  if (isHazard) return rawDamage;
  if (isBlocking && isFrontalHit) {
    return Math.round(rawDamage * SHIELD_BLOCK_MITIGATION);
  }
  return rawDamage;
}

/**
 * Activates a checkpoint brazier: heals player to full HP & Mana, sets active checkpoint,
 * and signals that all defeated enemies should respawn.
 */
export function restAtCheckpoint(
  combat: PlayerCombatState,
  progression: ProgressionState,
  checkpointId: CheckpointId,
): {
  combat: PlayerCombatState;
  progression: ProgressionState;
  respawnEnemies: boolean;
} {
  return {
    combat: {
      ...combat,
      hp: combat.maxHp,
      mana: combat.maxMana,
    },
    progression: {
      ...progression,
      activeCheckpoint: checkpointId,
    },
    respawnEnemies: true,
  };
}

/**
 * Handles player death: increments death counter, restores full HP/Mana, cancels pit fall,
 * and returns spawn coordinates for the active checkpoint.
 */
export function respawnAtActiveCheckpoint(
  combat: PlayerCombatState,
  progression: ProgressionState,
): {
  combat: PlayerCombatState;
  spawnPos: Vec3;
  respawnEnemies: boolean;
} {
  const cp = progression.activeCheckpoint;
  return {
    combat: {
      ...combat,
      hp: combat.maxHp,
      mana: combat.maxMana,
      isBlocking: false,
      isSprinting: false,
      isFallingInPit: false,
      fallTimer: 0,
      deaths: combat.deaths + 1,
    },
    spawnPos: { ...CHECKPOINT_POSITIONS[cp] },
    respawnEnemies: true,
  };
}

/**
 * Determines which named zone the player currently occupies based on world position.
 */
export function detectZone(pos: Vec3, isFallingInPit: boolean): ZoneId {
  if (isFallingInPit) return 'falling';
  if (pos.y < -80) return 'hell';
  if (pos.z < -84.5 && pos.y < 3.5) return 'mace_shrine';
  if (pos.z < -65 && pos.y >= 2.5) return 'upper_room';
  if (pos.x < -13.5 && pos.x > -28.6 && pos.z <= -36 && pos.z >= -56) return 'bedroom';
  if (pos.x > 13.5 && pos.z <= -36 && pos.z >= -56) return 'library';
  if (pos.x < -15.5 && pos.z <= -13 && pos.z >= -88) return 'westpath';
  if (pos.x < -4.2 && pos.z <= -13 && pos.z >= -31) return 'westpath';
  if (pos.z <= -31 && pos.x >= -15 && pos.x <= 15) return 'courtyard';
  if (pos.x > 4.2 && pos.z <= -16) return 'sidepath';
  if (pos.z >= 48 && pos.x <= -15 && pos.x >= -73) return 'forest';
  if (pos.z >= 48 && pos.x >= 15 && pos.x <= 62) return 'coast';
  if (pos.z >= 75) return 'cave';
  if (pos.z >= 49) return 'swamp';
  if (pos.z >= 24) return 'mountains';
  return 'bridge';
}

/**
 * Maps the player's current zone to the dominant footstep surface material.
 */
export function getFootstepSurface(pos: Vec3, isFallingInPit: boolean): FootstepSurface {
  const zone = detectZone(pos, isFallingInPit);
  if (zone === 'forest' || zone === 'coast') return 'grass';
  if (zone === 'swamp') return 'mud';
  if (zone === 'hell' || zone === 'falling') return 'obsidian';
  return 'stone';
}
