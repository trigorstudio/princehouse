import type { AabbBox, BoxActivationState, InteractableItem, Vec3 } from './types';

export const PLAYER_RADIUS = 0.45;
export const PLAYER_HEIGHT = 1.75;
export const EYE_HEIGHT = 1.55;
export const CROUCH_HEIGHT = 1.05;
export const CROUCH_EYE_HEIGHT = 0.85;

export function isBoxActive(box: AabbBox, prog: BoxActivationState): boolean {
  if (!box.solid) return false;
  if (!box.tag) return true;
  if (box.tag === 'drawbridge_raised') return !prog.drawbridgeLowered;
  if (box.tag === 'drawbridge_lowered') return prog.drawbridgeLowered;
  if (box.tag === 'boulders') return !prog.bouldersDestroyed;
  if (box.tag === 'boss_gate') return !prog.miniBossDefeated;
  if (box.tag === 'demon_gate') return !prog.demonDefeated;
  // Generic dynamic tags driven by progression.dynamicFlags (Prince House & custom content).
  // '!flag' inverts the logic: active only once the flag is set.
  const flags = prog.dynamicFlags;
  if (box.tag.startsWith('!')) {
    return Boolean(flags?.[box.tag.slice(1)]);
  }
  return !flags?.[box.tag];
}

/**
 * Computes the effective surface height of an AABB box at (x, z), supporting sloped stairs/ramps.
 */
export function getBoxTopAt(box: AabbBox, xOrZ: number, z?: number): number {
  if (!box.rampDirection) return box.maxY;
  if (box.rampDirection === 'east_up' || box.rampDirection === 'west_up') {
    const x = xOrZ;
    const spanX = Math.max(0.001, box.maxX - box.minX);
    const tx = Math.max(0, Math.min(1, (x - box.minX) / spanX));
    // east_up : haut à maxX (est) ; west_up : haut à minX (ouest)
    if (box.rampDirection === 'east_up') {
      return box.minY * (1 - tx) + box.maxY * tx;
    }
    return box.maxY * (1 - tx) + box.minY * tx;
  }
  const zv = z ?? xOrZ;
  const span = Math.max(0.001, box.maxZ - box.minZ);
  const t = Math.max(0, Math.min(1, (zv - box.minZ) / span));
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
  prog: BoxActivationState,
  gravity = 22,
  height = PLAYER_HEIGHT,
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
      if (bodyBaseY + stepAllowance >= top || bodyBaseY + height <= b.minY) {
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
      const top = getBoxTopAt(b, nextX, nextZ);
      // Floor support if player's feet were above or within step-up range of top
      if (pos.y + stepAllowance >= top && top > bestFloorY) {
        bestFloorY = top;
      }
      // Ceiling check
      if (!b.rampDirection && pos.y + height <= b.minY + 0.1 && nextY + height > b.minY) {
        nextY = b.minY - height;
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
  prog: BoxActivationState,
  gravity = 22,
  height = PLAYER_HEIGHT,
): { pos: Vec3; vel: Vec3; grounded: boolean } {
  const horizontalSpeed = Math.hypot(vel.x, vel.z);
  const maxTravelPerStep = PLAYER_RADIUS * 0.45;
  const stepCount = Math.max(1, Math.min(10, Math.ceil((horizontalSpeed * dt) / maxTravelPerStep)));
  const stepDt = dt / stepCount;
  let curPos = pos;
  let curVel = vel;
  let grounded = false;
  for (let i = 0; i < stepCount; i++) {
    const step = resolvePlayerPhysicsStep(curPos, curVel, stepDt, boxes, prog, gravity, height);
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

/** Flaques de lave de l'enfer (x, z, largeur, profondeur) — miroir de build_blender_assets.py. */
export const HELL_LAVA_POOLS: ReadonlyArray<{ x: number; z: number; w: number; d: number }> = [
  // Salle des limaces
  { x: -12, z: 74, w: 5, d: 4 },
  { x: 8, z: 76, w: 4, d: 5 },
  { x: -2, z: 70, w: 4, d: 3 },
  { x: 14, z: 82, w: 4, d: 4 },
  { x: -14, z: 84, w: 5, d: 4 },
  // Arene du demon
  { x: -17, z: 103, w: 5, d: 4 },
  { x: 16, z: 108, w: 6, d: 5 },
  { x: -16, z: 119, w: 6, d: 4 },
  { x: 17, z: 122, w: 4, d: 4 },
  { x: -18, z: 98, w: 3, d: 3 },
];

/**
 * Brule uniquement dans une flaque de lave reelle (ou sous le monde, lave abyssale).
 * Le sol d'obsidienne a y=-220 est parfaitement safe.
 */
export function isStandingInHellLava(pos: Vec3, grounded: boolean): boolean {
  if (!grounded || pos.y > -200) return false;
  if (pos.y < -222) return true;
  return HELL_LAVA_POOLS.some(
    (p) => Math.abs(pos.x - p.x) < p.w / 2 && Math.abs(pos.z - p.z) < p.d / 2,
  );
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
  prog: BoxActivationState,
  maxDrop = 1.25,
  maxStep = 0.4,
): boolean {
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (!isBoxActive(b, prog)) continue;
    if (x + 0.28 >= b.minX && x - 0.28 <= b.maxX && z + 0.28 >= b.minZ && z - 0.28 <= b.maxZ) {
      const top = getBoxTopAt(b, x, z);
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
  prog: BoxActivationState,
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


/**
 * Rayon contre AABB (méthode slab). Retourne la distance t le long du rayon, ou null.
 */
export function rayIntersectAabb(
  origin: { x: number; y: number; z: number },
  dir: { x: number; y: number; z: number },
  box: AabbBox,
): number | null {
  let tmin = -Infinity;
  let tmax = Infinity;
  const axes: Array<[number, number, number, number]> = [
    [origin.x, dir.x, box.minX, box.maxX],
    [origin.y, dir.y, box.minY, box.maxY],
    [origin.z, dir.z, box.minZ, box.maxZ],
  ];
  for (const [o, d, mn, mx] of axes) {
    if (Math.abs(d) < 1e-9) {
      if (o < mn || o > mx) return null;
      continue;
    }
    let t1 = (mn - o) / d;
    let t2 = (mx - o) / d;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  if (tmax < 0) return null;
  return tmin >= 0 ? tmin : 0;
}

/**
 * Rayon contre sphère. Retourne la distance t de la première intersection, ou null.
 */
export function rayIntersectSphere(
  origin: { x: number; y: number; z: number },
  dir: { x: number; y: number; z: number },
  center: { x: number; y: number; z: number },
  radius: number,
): number | null {
  const ox = center.x - origin.x;
  const oy = center.y - origin.y;
  const oz = center.z - origin.z;
  const tca = ox * dir.x + oy * dir.y + oz * dir.z;
  const d2 = ox * ox + oy * oy + oz * oz - tca * tca;
  const r2 = radius * radius;
  if (d2 > r2) return null;
  const thc = Math.sqrt(r2 - d2);
  const t0 = tca - thc;
  if (t0 >= 0) return t0;
  const t1 = tca + thc;
  return t1 >= 0 ? 0 : null;
}
