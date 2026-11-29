import type { AabbBox, InteractableItem, ProgressionState, Vec3 } from './types';

export const PLAYER_RADIUS = 0.45;
export const PLAYER_HEIGHT = 1.75;
export const EYE_HEIGHT = 1.55;

export function isBoxActive(box: AabbBox, prog: ProgressionState): boolean {
  if (!box.solid) return false;
  if (box.tag === 'drawbridge_raised') return !prog.drawbridgeLowered;
  if (box.tag === 'drawbridge_lowered') return prog.drawbridgeLowered;
  if (box.tag === 'boulders') return !prog.bouldersDestroyed;
  if (box.tag === 'boss_gate') return !prog.miniBossDefeated;
  return true;
}

/**
 * Computes the effective surface height of an AABB box at (x, z), supporting sloped stairs/ramps.
 */
export function getBoxTopAt(box: AabbBox, z: number): number {
  if (!box.rampDirection) return box.maxY;
  const span = Math.max(0.001, box.maxZ - box.minZ);
  const t = Math.max(0, Math.min(1, (z - box.minZ) / span));
  if (box.rampDirection === 'north_up') {
    // At minZ (north) height is maxY; at maxZ (south) height is minY
    return box.maxY * (1 - t) + box.minY * t;
  }
  return box.minY * (1 - t) + box.maxY * t;
}

/**
 * Resolves 3D FPS player cylinder movement against active AABB floors, ramps, and walls.
 */
function resolvePlayerPhysicsStep(
  pos: Vec3,
  vel: Vec3,
  dt: number,
  boxes: readonly AabbBox[],
  prog: ProgressionState,
  gravity = 22,
): { pos: Vec3; vel: Vec3; grounded: boolean } {
  let nextX = pos.x + vel.x * dt;
  let nextZ = pos.z + vel.z * dt;
  let nextVy = vel.y - gravity * dt;
  let nextY = pos.y + nextVy * dt;

  const activeBoxes: AabbBox[] = [];
  for (let i = 0; i < boxes.length; i++) {
    if (isBoxActive(boxes[i], prog)) {
      activeBoxes.push(boxes[i]);
    }
  }

  // Horizontal collision resolution (step-up tolerance of 0.45m for smooth stairs/lip entry)
  const stepAllowance = 0.45;
  const bodyBaseY = Math.min(pos.y, nextY);
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < activeBoxes.length; i++) {
      const b = activeBoxes[i];
      if (b.rampDirection) continue; // Ramps act as walkable floor slopes, not horizontal walls
      const top = b.maxY;
      // Only collide horizontally if player's body vertically overlaps this obstacle above step allowance
      if (bodyBaseY + stepAllowance >= top || bodyBaseY + PLAYER_HEIGHT <= b.minY) {
        continue;
      }
      const closestX = Math.max(b.minX, Math.min(nextX, b.maxX));
      const closestZ = Math.max(b.minZ, Math.min(nextZ, b.maxZ));
      const dx = nextX - closestX;
      const dz = nextZ - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < PLAYER_RADIUS * PLAYER_RADIUS) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = PLAYER_RADIUS - dist;
          nextX += (dx / dist) * push;
          nextZ += (dz / dist) * push;
        } else {
          // Inside box: push out along shallowest axis
          const penLeft = Math.abs(nextX - b.minX);
          const penRight = Math.abs(b.maxX - nextX);
          const penFront = Math.abs(nextZ - b.minZ);
          const penBack = Math.abs(b.maxZ - nextZ);
          const minPen = Math.min(penLeft, penRight, penFront, penBack);
          if (minPen === penLeft) nextX = b.minX - PLAYER_RADIUS;
          else if (minPen === penRight) nextX = b.maxX + PLAYER_RADIUS;
          else if (minPen === penFront) nextZ = b.minZ - PLAYER_RADIUS;
          else nextZ = b.maxZ + PLAYER_RADIUS;
        }
      }
    }
  }

  // Vertical floor & ceiling resolution
  let grounded = false;
  let bestFloorY = -9999;

  for (let i = 0; i < activeBoxes.length; i++) {
    const b = activeBoxes[i];
    // Check XZ overlap with player radius (slightly generous 0.35m for edge footing)
    if (
      nextX + 0.32 >= b.minX &&
      nextX - 0.32 <= b.maxX &&
      nextZ + 0.32 >= b.minZ &&
      nextZ - 0.32 <= b.maxZ
    ) {
      const top = getBoxTopAt(b, nextZ);
      // Floor support if player's feet were above or within step-up range of top
      if (pos.y + stepAllowance >= top && top > bestFloorY) {
        bestFloorY = top;
      }
      // Ceiling check
      if (!b.rampDirection && pos.y + PLAYER_HEIGHT <= b.minY + 0.1 && nextY + PLAYER_HEIGHT > b.minY) {
        nextY = b.minY - PLAYER_HEIGHT;
        if (nextVy > 0) nextVy = 0;
      }
    }
  }

  if (bestFloorY > -9000 && nextY <= bestFloorY + 0.05 && nextVy <= 0) {
    nextY = bestFloorY;
    nextVy = 0;
    grounded = true;
  }

  return {
    pos: { x: nextX, y: nextY, z: nextZ },
    vel: { x: vel.x, y: nextVy, z: vel.z },
    grounded,
  };
}

/**
 * Resolves player movement in fixed small horizontal steps.
 * This prevents high-speed sprint lunges from tunneling through thin bridge masonry at low frame rates.
 */
export function resolvePlayerPhysics(
  pos: Vec3,
  vel: Vec3,
  dt: number,
  boxes: readonly AabbBox[],
  prog: ProgressionState,
  gravity = 22,
): { pos: Vec3; vel: Vec3; grounded: boolean } {
  const horizontalSpeed = Math.hypot(vel.x, vel.z);
  const maxTravelPerStep = PLAYER_RADIUS * 0.45;
  const stepCount = Math.max(1, Math.min(10, Math.ceil((horizontalSpeed * dt) / maxTravelPerStep)));
  const stepDt = dt / stepCount;
  let curPos = pos;
  let curVel = vel;
  let grounded = false;
  for (let i = 0; i < stepCount; i++) {
    const step = resolvePlayerPhysicsStep(curPos, curVel, stepDt, boxes, prog, gravity);
    curPos = step.pos;
    curVel = step.vel;
    grounded = step.grounded;
  }
  return { pos: curPos, vel: curVel, grounded };
}

/**
 * Checks whether the player has fallen into the Cave Trap Pit (x: 0, z: 87, r: 3.1).
 */
export function isInCaveTrapPit(pos: Vec3): boolean {
  const dx = pos.x - 0;
  const dz = pos.z - 87;
  return pos.y > -2 && pos.y < 1.2 && dx * dx + dz * dz < 2.9 * 2.9;
}

/**
 * Checks if player is standing directly on Hell's lava floor (y <= -220.25) rather than safe obsidian islands.
 */
export function isStandingInHellLava(pos: Vec3, grounded: boolean): boolean {
  return grounded && pos.y < -220.25;
}

/**
 * Checks whether the player has reached the ocean surface east of the coastal precipice.
 * The visible water plane sits at y=-8; touching it is lethal like the abyss.
 */
export function isInOceanWater(pos: Vec3): boolean {
  return pos.x >= 54 && pos.x <= 108 && pos.z >= 48 && pos.z <= 126 && pos.y <= -7.75 && pos.y > -80;
}

/**
 * Finds the closest interactable within reach of the player.
 */
export function findNearestInteractable(
  playerPos: Vec3,
  interactables: readonly InteractableItem[],
): InteractableItem | null {
  let best: InteractableItem | null = null;
  let bestDistSq = Infinity;
  for (let i = 0; i < interactables.length; i++) {
    const item = interactables[i];
    const dx = playerPos.x - item.position.x;
    const dy = (playerPos.y + 1.0) - item.position.y;
    const dz = playerPos.z - item.position.z;
    const dSq = dx * dx + dy * dy + dz * dz;
    if (dSq <= item.radius * item.radius && dSq < bestDistSq) {
      bestDistSq = dSq;
      best = item;
    }
  }
  return best;
}

/**
 * Sphere-to-sphere overlap test for fireball explosions and melee reach.
 */
export function distanceSq3D(a: Vec3, b: Vec3): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return dx * dx + dy * dy + dz * dz;
}

/**
 * Checks whether a solid floor/ramp collider exists beneath (x, y, z) within drop/step tolerance.
 */
export function hasFloorSupportAt(
  x: number,
  y: number,
  z: number,
  boxes: readonly AabbBox[],
  prog: ProgressionState,
  maxDrop = 1.25,
  maxStep = 0.4,
): boolean {
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (!isBoxActive(b, prog)) continue;
    if (x + 0.28 >= b.minX && x - 0.28 <= b.maxX && z + 0.28 >= b.minZ && z - 0.28 <= b.maxZ) {
      const top = getBoxTopAt(b, z);
      if (top <= y + maxStep && top >= y - maxDrop) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Resolves enemy horizontal movement against active AABB obstacles (rocks, walls, crates, blocks, etc.),
 * preventing enemies from clipping through props or terrain walls.
 */
export function resolveEnemyCollision(
  prevPos: Vec3,
  desiredPos: Vec3,
  radius: number,
  height: number,
  boxes: readonly AabbBox[],
  prog: ProgressionState,
  options?: { isAerial?: boolean; checkCliffEdge?: boolean },
): { pos: Vec3; blocked: boolean; pushX: number; pushZ: number } {
  const isAerial = Boolean(options?.isAerial);
  const checkCliffEdge = Boolean(options?.checkCliffEdge);
  const stepAllowance = isAerial ? 0.05 : 0.28;

  let nextX = desiredPos.x;
  let nextY = desiredPos.y;
  let nextZ = desiredPos.z;
  let blocked = false;

  const activeWalls: AabbBox[] = [];
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (isBoxActive(b, prog) && !b.rampDirection) {
      activeWalls.push(b);
    }
  }

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < activeWalls.length; i++) {
      const b = activeWalls[i];
      if (nextY + stepAllowance >= b.maxY || nextY + height <= b.minY) {
        continue;
      }
      const closestX = Math.max(b.minX, Math.min(nextX, b.maxX));
      const closestZ = Math.max(b.minZ, Math.min(nextZ, b.maxZ));
      const dx = nextX - closestX;
      const dz = nextZ - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        blocked = true;
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          nextX += (dx / dist) * push;
          nextZ += (dz / dist) * push;
        } else {
          const penLeft = Math.abs(nextX - b.minX);
          const penRight = Math.abs(b.maxX - nextX);
          const penFront = Math.abs(nextZ - b.minZ);
          const penBack = Math.abs(b.maxZ - nextZ);
          const minPen = Math.min(penLeft, penRight, penFront, penBack);
          if (minPen === penLeft) nextX = b.minX - radius;
          else if (minPen === penRight) nextX = b.maxX + radius;
          else if (minPen === penFront) nextZ = b.minZ - radius;
          else nextZ = b.maxZ + radius;
        }
      }
    }
  }

  if (checkCliffEdge && !isAerial) {
    const hadSupport = hasFloorSupportAt(prevPos.x, prevPos.y, prevPos.z, boxes, prog);
    if (hadSupport && !hasFloorSupportAt(nextX, prevPos.y, nextZ, boxes, prog)) {
      blocked = true;
      if (hasFloorSupportAt(nextX, prevPos.y, prevPos.z, boxes, prog)) {
        nextZ = prevPos.z;
      } else if (hasFloorSupportAt(prevPos.x, prevPos.y, nextZ, boxes, prog)) {
        nextX = prevPos.x;
      } else {
        nextX = prevPos.x;
        nextZ = prevPos.z;
      }
    }
  }

  return {
    pos: { x: nextX, y: nextY, z: nextZ },
    blocked,
    pushX: nextX - desiredPos.x,
    pushZ: nextZ - desiredPos.z,
  };
}

