import type { KeyboardLayout, RightHandWeapon } from './types';

export interface MovementIntent {
  forward: number; // +1 forward, -1 backward
  strafe: number;  // +1 right, -1 left
}

/**
 * Computes normalized XZ movement intent from a set of lowercase keys (`e.key.toLowerCase()`
 * or arrow key names like `'arrowup'`) respecting either French AZERTY or English QWERTY.
 *
 * AZERTY: Z = forward, S = backward, Q = strafe left, D = strafe right
 * QWERTY: W = forward, S = backward, A = strafe left, D = strafe right
 * Arrow keys always work regardless of layout.
 */
export function getMovementIntent(
  pressedKeys: ReadonlySet<string>,
  layout: KeyboardLayout,
): MovementIntent {
  let forward = 0;
  let strafe = 0;

  const forwardKey = layout === 'azerty' ? 'z' : 'w';
  const leftKey = layout === 'azerty' ? 'q' : 'a';

  if (pressedKeys.has(forwardKey) || pressedKeys.has('arrowup')) {
    forward += 1;
  }
  if (pressedKeys.has('s') || pressedKeys.has('arrowdown')) {
    forward -= 1;
  }
  if (pressedKeys.has('d') || pressedKeys.has('arrowright')) {
    strafe += 1;
  }
  if (pressedKeys.has(leftKey) || pressedKeys.has('arrowleft')) {
    strafe -= 1;
  }

  return { forward, strafe };
}

/**
 * Computes normalized world XZ direction from movement intent & camera yaw.
 * Falls back to camera forward (-sin(yaw), -cos(yaw)) if intent is neutral.
 */
export function computeMoveDirectionXZ(
  intent: MovementIntent,
  yaw: number,
): { x: number; z: number } {
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  const rawX = -sinY * intent.forward + cosY * intent.strafe;
  const rawZ = -cosY * intent.forward - sinY * intent.strafe;
  const len = Math.hypot(rawX, rawZ);
  if (len > 0.001) {
    return { x: rawX / len, z: rawZ / len };
  }
  return { x: -sinY, z: -cosY };
}

/**
 * Cycles right-hand weapon on scroll wheel through unlocked weapons.
 * Base order: Sword / Mace / Magic Staff / Boomerang / Pickaxe / Ray Staff — missing ones are skipped.
 */
export function cycleRightWeapon(
  current: RightHandWeapon,
  hasMagicStaff: boolean,
  deltaY: number,
  hasMace = false,
  extras?: { hasPickaxe?: boolean; hasRayStaff?: boolean; hasBoomerang?: boolean; hasBow?: boolean; hasExcalibur?: boolean },
): RightHandWeapon {
  const unlocked: RightHandWeapon[] = ['sword'];
  if (hasMace) unlocked.push('mace');
  if (hasMagicStaff) unlocked.push('staff');
  if (extras?.hasBoomerang) unlocked.push('boomerang');
  if (extras?.hasBow) unlocked.push('bow');
  if (extras?.hasPickaxe) unlocked.push('pickaxe');
  if (extras?.hasRayStaff) unlocked.push('raystaff');
  if (extras?.hasExcalibur) unlocked.push('excalibur');

  if (unlocked.length <= 1 || deltaY === 0) {
    return unlocked.includes(current) ? current : 'sword';
  }
  const idx = unlocked.indexOf(current);
  const baseIdx = idx >= 0 ? idx : 0;
  const step = deltaY > 0 ? 1 : -1;
  return unlocked[(baseIdx + step + unlocked.length) % unlocked.length];
}

export function getControlHints(layout: KeyboardLayout): {
  move: string;
  sprint: string;
  jump: string;
  interact: string;
  leftHand: string;
  rightHand: string;
  switchWeapon: string;
} {
  return {
    move: layout === 'azerty' ? 'ZQSD / Flèches' : 'WASD / Flèches',
    sprint: 'Maj (maintenir)',
    jump: 'Espace',
    interact: 'E',
    leftHand: 'Clic Gauche (Bouclier)',
    rightHand: 'Clic Droit (Main Droite)',
    switchWeapon: 'Molette (Épée / Bâton)',
  };
}

export function hasArrowMovementKey(pressedKeys: ReadonlySet<string>): boolean {
  return (
    pressedKeys.has('arrowup') ||
    pressedKeys.has('arrowdown') ||
    pressedKeys.has('arrowleft') ||
    pressedKeys.has('arrowright')
  );
}

/**
 * Computes progressive speed multiplier while holding keyboard arrow keys.
 * Short taps remain 1.0x for precision, then smoothly accelerate the longer keys are held.
 */
export function computeArrowAccelerationMultiplier(
  holdDurationSec: number,
  mode: 'freecam' | 'player',
): number {
  const t = Math.max(0, holdDurationSec);
  if (mode === 'freecam') {
    const ramp = Math.min(1, Math.max(0, t - 0.15) / 2.2);
    return 1 + 3.5 * Math.pow(ramp, 1.35);
  }
  const ramp = Math.min(1, Math.max(0, t - 0.25) / 1.8);
  return 1 + 0.9 * Math.pow(ramp, 1.3);
}

