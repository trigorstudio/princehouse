import test from 'node:test';
import assert from 'node:assert/strict';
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
  DIVE_ATTACK_DAMAGE_MULTIPLIER,
  DIVE_ATTACK_FALL_SPEED,
  LUNGE_LANDING_DURATION,
  LUNGE_SPEED,
  SPRINT_SPEED,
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
  findNearestInteractable,
  isInCaveTrapPit,
  isInOceanWater,
  isStandingInHellLava,
  resolveEnemyCollision,
  resolvePlayerPhysics,
} from './physics';
import { buildInteractables, buildWorldColliders, buildEnemySpawns } from './worldLayout';
import { SoundEngine } from './audio';
import {
  buildEffectiveEnemySpawns,
  buildPropCollider,
  createDefaultLevelData,
  isAerialEnemy,
  parseLevelData,
  serializeLevelData,
} from './levelData';

test('AZERTY and QWERTY keyboard movement mapping and directional lunge vector', () => {
  const azertyKeys = new Set(['z', 'q']);
  const azMove = getMovementIntent(azertyKeys, 'azerty');
  assert.equal(azMove.forward, 1);
  assert.equal(azMove.strafe, -1);

  const qwertyKeys = new Set(['w', 'd']);
  const qwMove = getMovementIntent(qwertyKeys, 'qwerty');
  assert.equal(qwMove.forward, 1);
  assert.equal(qwMove.strafe, 1);

  const arrowKeys = new Set(['arrowdown', 'arrowleft']);
  assert.deepEqual(getMovementIntent(arrowKeys, 'azerty'), { forward: -1, strafe: -1 });

  // Diagonal movement vector at yaw = 0 should be normalized (-0.707, -0.707)
  const dir = computeMoveDirectionXZ(azMove, 0);
  assert.ok(Math.abs(Math.hypot(dir.x, dir.z) - 1) < 1e-6);
  assert.ok(dir.x < -0.6 && dir.z < -0.6);
});

test('Scroll wheel weapon switching cycles unlocked Sword, Mace, and Magic Staff', () => {
  assert.equal(cycleRightWeapon('sword', false, 100), 'sword');
  assert.equal(cycleRightWeapon('sword', true, 100), 'staff');
  assert.equal(cycleRightWeapon('staff', true, -100), 'sword');
  assert.equal(cycleRightWeapon('sword', false, 100, true), 'mace');
  assert.equal(cycleRightWeapon('mace', false, 100, true), 'sword');
  assert.equal(cycleRightWeapon('sword', true, 100, true), 'mace');
  assert.equal(cycleRightWeapon('mace', true, 100, true), 'staff');
  assert.equal(cycleRightWeapon('staff', true, 100, true), 'sword');
  assert.equal(cycleRightWeapon('staff', true, 100, true, { hasBoomerang: true }), 'boomerang');
  assert.equal(cycleRightWeapon('boomerang', true, 100, true, { hasBoomerang: true }), 'sword');
});

test('Basic attack step pushes forward then fades out', () => {
  const start = computeAttackStepVelocity(0, ATTACK_STEP_DURATION);
  assert.ok(Math.abs(start.x) < 1e-6);
  assert.ok(start.z < -4);

  const middle = computeAttackStepVelocity(0, ATTACK_STEP_DURATION * 0.5);
  assert.ok(middle.z < 0);
  assert.ok(Math.abs(middle.z) < Math.abs(start.z));

  const sidewaysFacing = computeAttackStepVelocity(Math.PI / 2, ATTACK_STEP_DURATION);
  assert.ok(sidewaysFacing.x < -4);
  assert.ok(Math.abs(sidewaysFacing.z) < 1e-6);

  assert.deepEqual(computeAttackStepVelocity(0, 0), { x: 0, z: 0 });
});

test('Aerial hit bounce and dive attack damage rules', () => {
  assert.ok(AERIAL_HIT_BOUNCE_VELOCITY > 4.5);
  assert.ok(AERIAL_HIT_CHAIN_WINDOW >= 0.5);
  assert.ok(DIVE_ATTACK_FALL_SPEED > SPRINT_SPEED);

  assert.equal(computeDiveAttackDamage('sword'), 28 * DIVE_ATTACK_DAMAGE_MULTIPLIER);
  assert.equal(computeDiveAttackDamage('mace'), 48 * DIVE_ATTACK_DAMAGE_MULTIPLIER);
  assert.equal(computeDiveAttackDamage('pickaxe'), 18 * DIVE_ATTACK_DAMAGE_MULTIPLIER);
});

test('Lunge landing slide blends landing speed toward normal movement speed', () => {
  const start = { x: 0, z: -LUNGE_SPEED };
  const target = { x: 0, z: -6.6 };

  const initial = computeLungeLandingSlideVelocity(start, target, LUNGE_LANDING_DURATION);
  assert.ok(Math.abs(initial.z - start.z) < 1e-6);

  const middle = computeLungeLandingSlideVelocity(start, target, LUNGE_LANDING_DURATION * 0.5);
  assert.ok(Math.abs(middle.z - (start.z + target.z) / 2) < 1e-6);

  const end = computeLungeLandingSlideVelocity(start, target, 0);
  assert.ok(Math.abs(end.z - target.z) < 1e-6);
});

test('Mana regeneration, fireball consumption, frontal-only shield block, and sprint lunge rules', () => {
  assert.equal(tickMana(40, 100, false, 2), 40);
  assert.equal(tickMana(40, 100, true, 2), 55);

  const denied = tryConsumeFireballMana(10, true);
  assert.equal(denied.ok, false);

  const cast = tryConsumeFireballMana(60, true);
  assert.equal(cast.ok, true);
  assert.equal(cast.nextMana, 35);

  // Facing -Z (yaw = 0): attacker at z = -3 is in front, attacker at z = +3 is behind
  const playerPos = { x: 0, y: 0, z: 0 };
  const frontAttacker = { x: 0, y: 0, z: -3 };
  const rearAttacker = { x: 0, y: 0, z: 3 };
  assert.equal(isAttackFromFront(playerPos, 0, frontAttacker), true);
  assert.equal(isAttackFromFront(playerPos, 0, rearAttacker), false);

  assert.equal(calculateIncomingDamage(20, false, false, true), 20);
  assert.equal(calculateIncomingDamage(20, true, false, true), 0); // Frontal attack blocked 100%
  assert.equal(calculateIncomingDamage(20, true, false, false), 20); // Rear attack bypasses shield
  assert.equal(calculateIncomingDamage(20, true, true, true), 20); // Lava hazard bypasses shield

  // Sprint lunge must be significantly faster than sprint speed
  assert.ok(LUNGE_SPEED >= SPRINT_SPEED * 2);

  // Sprinting disables shield defense
  const sprintingState = resolveSprintAndBlock({
    shiftHeld: true,
    sprintLockedUntilRelease: false,
    hasMoveInput: true,
    wantsBlock: true,
    isFallingInPit: false,
  });
  assert.equal(sprintingState.isSprinting, true);
  assert.equal(sprintingState.isBlocking, false);

  // Attacking during sprint locks sprint until Shift release, allowing shield again
  const postAttackLocked = resolveSprintAndBlock({
    shiftHeld: true,
    sprintLockedUntilRelease: true,
    hasMoveInput: true,
    wantsBlock: true,
    isFallingInPit: false,
  });
  assert.equal(postAttackLocked.isSprinting, false);
  assert.equal(postAttackLocked.isBlocking, true);
});

test('Checkpoint rest heals & respawns enemies; death returns to active checkpoint', () => {
  const prog = createInitialProgression();
  const combat = { ...createInitialPlayerCombat(), hp: 30, mana: 15 };

  const rested = restAtCheckpoint(combat, prog, 'courtyard');
  assert.equal(rested.combat.hp, 100);
  assert.equal(rested.combat.mana, 100);
  assert.equal(rested.progression.activeCheckpoint, 'courtyard');
  assert.equal(rested.respawnEnemies, true);

  const afterDeath = respawnAtActiveCheckpoint(
    { ...rested.combat, hp: 0, isFallingInPit: true },
    rested.progression,
  );
  assert.equal(afterDeath.combat.hp, 100);
  assert.equal(afterDeath.combat.deaths, 1);
  assert.equal(afterDeath.combat.isFallingInPit, false);
  assert.equal(afterDeath.spawnPos.z, -40);
  assert.equal(afterDeath.respawnEnemies, true);
});

test('World physics: bridge spawn grounded, raised drawbridge blocks, lowered allows courtyard entry', () => {
  const boxes = buildWorldColliders();
  const prog = createInitialProgression();

  // Player on bridge at (0, 0.1, 2) settles to y=0
  const spawnStep = resolvePlayerPhysics({ x: 0, y: 0.1, z: 2 }, { x: 0, y: 0, z: 0 }, 0.05, boxes, prog);
  assert.equal(spawnStep.grounded, true);
  assert.equal(spawnStep.pos.y, 0);

  // Walking north against raised drawbridge at z = -23.7 cannot pass z = -24.0
  const blocked = resolvePlayerPhysics({ x: 0, y: 0, z: -23.7 }, { x: 0, y: 0, z: -10 }, 0.05, boxes, prog);
  assert.ok(blocked.pos.z >= -24.1, `Expected player to be blocked by raised drawbridge, got z=${blocked.pos.z}`);

  // Once lever lowers drawbridge, player walks cleanly across z = -27
  const progLowered = { ...prog, drawbridgeLowered: true };
  const crossed = resolvePlayerPhysics({ x: 0, y: 0, z: -27 }, { x: 0, y: 0, z: -5 }, 0.05, boxes, progLowered);
  assert.equal(crossed.grounded, true);
  assert.equal(crossed.pos.y, 0);
});

test('World physics: mountain boulders block until destroyed, cave pit triggers fall, hell islands stay safe', () => {
  const boxes = buildWorldColliders();
  const prog = createInitialProgression();

  // Blocked by boulders at z = 36.5
  const blocked = resolvePlayerPhysics({ x: 0, y: 0, z: 36.5 }, { x: 0, y: 0, z: 10 }, 0.05, boxes, prog);
  assert.ok(blocked.pos.z <= 36.85, `Expected player blocked by boulders, got z=${blocked.pos.z}`);

  // Destroyed boulders allow passage
  const cleared = resolvePlayerPhysics(
    { x: 0, y: 0, z: 38.5 },
    { x: 0, y: 0, z: 5 },
    0.05,
    boxes,
    { ...prog, bouldersDestroyed: true },
  );
  assert.equal(cleared.grounded, true);

  // Cave pit detection
  assert.equal(isInCaveTrapPit({ x: 0, y: 0, z: 87 }), true);
  assert.equal(isInCaveTrapPit({ x: 0, y: 0, z: 80 }), false);

  // Hell island vs lava detection
  assert.equal(isStandingInHellLava({ x: 0, y: -220, z: 87 }, true), false);
  assert.equal(isStandingInHellLava({ x: -12, y: -220, z: 74 }, true), true);
  assert.equal(isStandingInHellLava({ x: 0, y: -223, z: 87 }, true), true);
  assert.equal(isStandingInHellLava({ x: -12, y: -220, z: 74 }, false), false);

  // Zone detection
  assert.equal(detectZone({ x: -22, y: 0, z: -46 }, false), 'bedroom');
  assert.equal(detectZone({ x: 24, y: 0, z: -46 }, false), 'library');
  assert.equal(detectZone({ x: 0, y: 4.5, z: -76 }, false), 'upper_room');
  assert.equal(detectZone({ x: 0, y: -220, z: 87 }, false), 'hell');
});

test('Interactables proximity finds bedroom note, green book, and side-path lever reachability', () => {
  const interactables = buildInteractables();
  const boxes = buildWorldColliders();
  const prog = createInitialProgression();

  const nearNote = findNearestInteractable({ x: -22, y: 0, z: -45.2 }, interactables);
  assert.equal(nearNote?.id, 'bedroom_note');

  const nearGreenBook = findNearestInteractable({ x: 25.4, y: 0, z: -46.0 }, interactables);
  assert.equal(nearGreenBook?.id, 'book_green');

  // Simulate walking from side_jump_platform -> step 1 -> step 2 -> lever platform
  let pos = { x: 8.0, y: 0.15, z: -21.0 };
  const dt = 0.05;
  // Walk East to x ~ 17.5
  for (let i = 0; i < 45; i++) {
    const step = resolvePlayerPhysics(pos, { x: 5.0, y: 0, z: -0.5 }, dt, boxes, prog);
    pos = step.pos;
  }
  assert.ok(pos.x > 16.0, `Expected player to walk onto east cliff path, got x=${pos.x}`);

  // Walk North along x ~ 17.5 to z ~ -34.5 without hitting any wall!
  for (let i = 0; i < 65; i++) {
    const step = resolvePlayerPhysics(pos, { x: 0, y: 0, z: -5.5 }, dt, boxes, prog);
    pos = step.pos;
  }
  assert.ok(pos.z < -33.0, `Expected player to reach lever platform north of castle wall, got z=${pos.z}`);
  const nearLever = findNearestInteractable(pos, interactables);
  assert.equal(nearLever?.id, 'drawbridge_lever');
});

test('Level Editor data: aerial vs ground enemies, prop colliders, spawn overrides, and JSON roundtrip', () => {
  assert.equal(isAerialEnemy('bat'), true);
  assert.equal(isAerialEnemy('crow'), true);
  assert.equal(isAerialEnemy('skeleton'), false);
  assert.equal(isAerialEnemy('fireslug'), false);
  assert.equal(isAerialEnemy('miniboss'), false);

  const concreteCol = buildPropCollider({
    id: 'p1',
    kind: 'concrete_block',
    position: { x: 2, y: 0, z: -4 },
    rotationY: 0,
    scale: 1,
  });
  assert.ok(concreteCol !== null);
  assert.equal(concreteCol.minX, 1);
  assert.equal(concreteCol.maxY, 1.5);

  const torchCol = buildPropCollider({
    id: 'p2',
    kind: 'torch',
    position: { x: 0, y: 0, z: 0 },
    rotationY: 0,
    scale: 1,
  });
  assert.equal(torchCol, null);

  const defaults = buildEnemySpawns();
  const data = createDefaultLevelData();
  data.startingWeapon = 'mace';
  data.removedDefaultEnemyIds = [defaults[0].id];
  data.replacedDefaultEnemies = { [defaults[1].id]: 'bat' };
  data.enemyPositions = { [defaults[2].id]: { x: 2.5, y: 0, z: 10 } };
  data.enemyRotations = { [defaults[2].id]: 1.57 };
  data.worldObjectOverrides = {
    world_brazier_bridge: { dx: 1.5, dy: 0, dz: -2, rotationY: 0.785, scale: 1.2 },
  };
  data.customEnemies = [{ id: 'custom_bat_1', kind: 'bat', position: { x: 1, y: 3, z: -2 }, rotationY: 0.5 }];
  data.markers = [{ id: 'm1', x: 0.4, y: 0.5 }];
  data.strokes = [{ id: 's1', color: '#ff3b3b', points: [{ x: 0.1, y: 0.2 }, { x: 0.3, y: 0.4 }] }];

  const effective = buildEffectiveEnemySpawns(defaults, data);
  assert.equal(effective.find((e) => e.id === defaults[0].id), undefined);
  const replaced = effective.find((e) => e.id === defaults[1].id);
  assert.equal(replaced?.kind, 'bat');
  assert.ok((replaced?.position.y ?? 0) > defaults[1].position.y);
  const moved = effective.find((e) => e.id === defaults[2].id);
  assert.deepEqual(moved?.position, { x: 2.5, y: 0, z: 10 });
  assert.equal(moved?.rotationY, 1.57);
  assert.ok(effective.some((e) => e.id === 'custom_bat_1' && e.kind === 'bat'));

  const json = serializeLevelData(data);
  const parsed = parseLevelData(json);
  assert.ok(parsed !== null);
  assert.equal(parsed.startingWeapon, 'mace');
  assert.equal(parsed.markers.length, 1);
  assert.equal(parsed.strokes.length, 1);
  assert.equal(parsed.customEnemies.length, 1);
  assert.equal(parsed.worldObjectOverrides.world_brazier_bridge.dx, 1.5);
});

test('West detour path reaches Mace Shrine behind castle and enemy collision blocks through rocks/walls', () => {
  const boxes = buildWorldColliders();
  const interactables = buildInteractables();
  const prog = createInitialProgression();

  assert.equal(detectZone({ x: -22, y: 0.15, z: -24 }, false), 'westpath');
  assert.equal(detectZone({ x: -1.8, y: 0.45, z: -89.5 }, false), 'mace_shrine');

  // Walk from West bridge opening (-6, 0, -17) across West detour to behind castle (-1.8, 0.45, -89.5)
  let pos = { x: -6.0, y: 0.15, z: -17.0 };
  const dt = 0.05;
  for (let i = 0; i < 25; i++) {
    pos = resolvePlayerPhysics(pos, { x: -3.5, y: 0, z: -3.5 }, dt, boxes, prog).pos;
  }
  for (let i = 0; i < 75; i++) {
    pos = resolvePlayerPhysics(pos, { x: -5.5, y: 0, z: 0 }, dt, boxes, prog).pos;
  }
  assert.ok(pos.x < -29.0, `Expected player to reach west_path_2, got x=${pos.x}, y=${pos.y}, z=${pos.z}`);

  for (let i = 0; i < 250; i++) {
    pos = resolvePlayerPhysics(pos, { x: 0, y: 0, z: -5.5 }, dt, boxes, prog).pos;
  }
  assert.ok(pos.z <= -86.5 && pos.z >= -92.5, `Expected player behind castle on west_back_path, got z=${pos.z}`);

  // A visible tree trunk now physically blocks the straight line at x=-8,z=-90; walk around it southwards.
  for (let i = 0; i < 6; i++) {
    pos = resolvePlayerPhysics(pos, { x: 0, y: 0, z: -5.5 }, dt, boxes, prog).pos;
  }
  for (let i = 0; i < 100; i++) {
    pos = resolvePlayerPhysics(pos, { x: 5.5, y: 0, z: 0 }, dt, boxes, prog).pos;
  }
  const nearMace = findNearestInteractable(pos, interactables);
  assert.equal(nearMace?.id, 'mace_shrine_pickup');

  // Enemy obstacle collision: rock placed at (0, 0, -6) must block skeleton walking north from (0, 0, -4.5)
  const rockCol = buildPropCollider({
    id: 'rock_block',
    kind: 'rock',
    position: { x: 0, y: 0, z: -6 },
    rotationY: 0,
    scale: 1,
  });
  assert.ok(rockCol !== null);
  const boxesWithRock = [...boxes, rockCol];

  const skelBlocked = resolveEnemyCollision(
    { x: 0, y: 0, z: -4.6 },
    { x: 0, y: 0, z: -5.5 },
    0.48,
    1.85,
    boxesWithRock,
    prog,
    { isAerial: false, checkCliffEdge: true },
  );
  assert.equal(skelBlocked.blocked, true);
  assert.ok(
    skelBlocked.pos.z >= rockCol.maxZ + 0.47,
    `Skeleton should be blocked outside rock maxZ (${rockCol.maxZ}), got z=${skelBlocked.pos.z}`,
  );

  // Aerial enemy cannot fly through tall castle wall
  const crowBlocked = resolveEnemyCollision(
    { x: -13.0, y: 2.0, z: -36.0 },
    { x: -14.2, y: 2.0, z: -36.0 },
    0.5,
    0.75,
    boxesWithRock,
    prog,
    { isAerial: true },
  );
  assert.equal(crowBlocked.blocked, true);
  assert.ok(crowBlocked.pos.x >= -13.05, `Crow should not clip into courtyard west wall, got x=${crowBlocked.pos.x}`);
});

test('Holding keyboard arrow keys progressively accelerates movement speed', () => {
  assert.equal(hasArrowMovementKey(new Set(['z', 'd'])), false);
  assert.equal(hasArrowMovementKey(new Set(['arrowup'])), true);
  assert.equal(hasArrowMovementKey(new Set(['arrowleft'])), true);

  const fc0 = computeArrowAccelerationMultiplier(0, 'freecam');
  const fc1 = computeArrowAccelerationMultiplier(0.8, 'freecam');
  const fc2 = computeArrowAccelerationMultiplier(2.4, 'freecam');
  assert.equal(fc0, 1);
  assert.ok(fc1 > fc0, `Expected freecam speed at 0.8s (${fc1}) > 1`);
  assert.ok(fc2 > fc1 && fc2 >= 4.4, `Expected freecam speed at 2.4s (${fc2}) > ${fc1}`);

  const pl0 = computeArrowAccelerationMultiplier(0, 'player');
  const pl1 = computeArrowAccelerationMultiplier(1.0, 'player');
  const pl2 = computeArrowAccelerationMultiplier(2.2, 'player');
  assert.equal(pl0, 1);
  assert.ok(pl1 > pl0, `Expected player speed at 1.0s (${pl1}) > 1`);
  assert.ok(pl2 > pl1 && pl2 >= 1.85, `Expected player speed at 2.2s (${pl2}) > ${pl1}`);
});

test('Bridge merlons block jumping and high-speed lunge cannot tunnel through masonry', () => {
  const boxes = buildWorldColliders();
  const prog = createInitialProgression();

  // At z=-22.6 there is a visible west bridge merlon. Even airborne, the player cannot cross it.
  const jumped = resolvePlayerPhysics(
    { x: -3.25, y: 1.2, z: -22.6 },
    { x: -8, y: 0, z: 0 },
    1 / 60,
    boxes,
    prog,
  );
  assert.ok(jumped.pos.x > -3.75, `Expected airborne player blocked before west merlon, got x=${jumped.pos.x}`);

  // Sprint-lunge speed is substepped: one low-FPS tick must not tunnel through the same thin brick.
  const lunged = resolvePlayerPhysics(
    { x: -3.2, y: 1.2, z: -22.6 },
    { x: -24, y: 0, z: 0 },
    0.05,
    boxes,
    prog,
  );
  assert.ok(lunged.pos.x > -3.75, `Expected lunge blocked before west merlon, got x=${lunged.pos.x}`);

  const impulse = computeMeleeImpactImpulse(false, true);
  assert.ok(impulse.enemy > 5.5);
  assert.ok(impulse.player > 0);
});

test('Forest expansion terrain rises in terraces, tree trunks block, and coast precipice falls into lethal ocean', () => {
  const boxes = buildWorldColliders();
  const prog = createInitialProgression();

  assert.equal(detectZone({ x: -25, y: 0, z: 60 }, false), 'forest');
  assert.equal(detectZone({ x: 25, y: 0, z: 60 }, false), 'coast');

  // The first west forest ramp is a true walkable slope: halfway up it is 0.6m high.
  let pos = { x: -27, y: 2, z: 77 };
  let vel = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < 35; i++) {
    const step = resolvePlayerPhysics(pos, vel, 0.05, boxes, prog);
    pos = step.pos;
    vel = step.vel;
  }
  assert.ok(Math.abs(pos.y - 0.6) < 0.08, `Expected forest ramp height around 0.6, got y=${pos.y}`);

  // Upper terrace exists and supports the player at its authored height.
  pos = { x: -60, y: 6, z: 122 };
  vel = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < 35; i++) {
    const step = resolvePlayerPhysics(pos, vel, 0.05, boxes, prog);
    pos = step.pos;
    vel = step.vel;
  }
  assert.ok(Math.abs(pos.y - 3.6) < 0.08, `Expected high forest floor at y=3.6, got y=${pos.y}`);

  // A visible forest tree trunk is solid rather than decorative.
  const tree = boxes.find((box) => box.id === 'forest_tree_trunk_0');
  assert.ok(tree, 'Expected deterministic forest tree collider');
  const treeCenterX = (tree.minX + tree.maxX) / 2;
  const treeCenterZ = (tree.minZ + tree.maxZ) / 2;
  const treeBlocked = resolvePlayerPhysics(
    { x: tree.minX - 0.5, y: 0, z: treeCenterZ },
    { x: 8, y: 0, z: 0 },
    0.05,
    boxes,
    prog,
  );
  assert.ok(
    treeBlocked.pos.x < tree.minX - 0.2 && treeBlocked.pos.x < treeCenterX,
    `Expected tree trunk to block player, got x=${treeBlocked.pos.x}`,
  );

  // In a gap between edge rocks, the coast precipice does not have an invisible wall.
  pos = { x: 50.5, y: 0.1, z: 70 };
  for (let i = 0; i < 45; i++) {
    pos = resolvePlayerPhysics(pos, { x: 5.5, y: 0, z: 0 }, 0.05, boxes, prog).pos;
  }
  assert.ok(pos.x > 52.2, `Expected player to pass beyond the visible cliff edge, got x=${pos.x}`);
  assert.ok(pos.y < -1.2, `Expected player to start falling from precipice, got y=${pos.y}`);

  assert.equal(isInOceanWater({ x: 60, y: -7.8, z: 70 }), true);
  assert.equal(isInOceanWater({ x: 30, y: -7.8, z: 70 }), false);
});

test('Lunge hit impulse pushes both enemy and player in opposite directions', () => {
  const swordLunge = computeMeleeImpactImpulse(false, true);
  const maceLunge = computeMeleeImpactImpulse(true, true);

  assert.ok(swordLunge.enemy > 7.5);
  assert.ok(swordLunge.player > 4.0);
  assert.ok(maceLunge.enemy > swordLunge.enemy);
  assert.ok(maceLunge.player > swordLunge.player);
  assert.ok(swordLunge.enemy > swordLunge.player);
});

test('Footstep surfaces match zones and procedural sound methods are safe without browser AudioContext', () => {
  assert.equal(getFootstepSurface({ x: 0, y: 0, z: 2 }, false), 'stone');
  assert.equal(getFootstepSurface({ x: -25, y: 0, z: 60 }, false), 'grass');
  assert.equal(getFootstepSurface({ x: 25, y: 0, z: 60 }, false), 'grass');
  assert.equal(getFootstepSurface({ x: 0, y: 0, z: 60 }, false), 'mud');
  assert.equal(getFootstepSurface({ x: 0, y: -220, z: 87 }, false), 'obsidian');

  const sound = new SoundEngine();
  assert.equal(sound.isMuted(), false);
  sound.playFootstep('stone', 1);
  sound.playFootstep('grass', 1);
  sound.playFootstep('mud', 1);
  sound.playFootstep('obsidian', 1);
  sound.playLanding('stone', 8);
  sound.playEnemyAttack('skeleton');
  sound.playEnemyHurt('skeleton');
  sound.playEnemyDeath('miniboss');
  sound.playLavaSizzle();
  sound.playSplash();
  sound.startExplorationMusic();
  assert.equal(sound.isExplorationMusicPlaying(), false);
  sound.pauseExplorationMusic();
  sound.dispose();
});

// ============================================================================
// Prince House — monde, tags dynamiques, armes, rayons
// ============================================================================

test('Prince House: generic dynamic collider tags deactivate once progression flag set', async () => {
  const { isBoxActive } = await import('./physics');
  const rockBox = {
    id: 'test_rock',
    minX: 0, maxX: 2, minY: 0, maxY: 2, minZ: 0, maxZ: 2,
    solid: true,
    tag: 'ph_rockslide_south',
  };
  const prog = {
    drawbridgeLowered: false,
    bouldersDestroyed: false,
    miniBossDefeated: false,
    dynamicFlags: {} as Record<string, boolean>,
  };
  assert.equal(isBoxActive(rockBox, prog), true);
  prog.dynamicFlags['ph_rockslide_south'] = true;
  assert.equal(isBoxActive(rockBox, prog), false);

  // Tag inversé '!' : actif seulement quand le flag est posé
  const invBox = { ...rockBox, tag: '!ph_door_open' };
  assert.equal(isBoxActive(invBox, { ...prog, dynamicFlags: {} }), false);
  assert.equal(isBoxActive(invBox, { ...prog, dynamicFlags: { ph_door_open: true } }), true);
});

test('Prince House: bow joins the weapon wheel between boomerang and pickaxe', () => {
  assert.equal(cycleRightWeapon('sword', false, 100, false, { hasBow: true }), 'bow');
  assert.equal(cycleRightWeapon('bow', false, 100, false, { hasBow: true }), 'sword');
  assert.equal(
    cycleRightWeapon('bow', false, 100, false, { hasBow: true, hasPickaxe: true }),
    'pickaxe',
  );
  assert.equal(
    cycleRightWeapon('sword', false, 100, false, { hasBow: true, hasBoomerang: true }),
    'boomerang',
  );
  assert.equal(cycleRightWeapon('sword', false, 100, false, {}), 'sword');
});

test('Prince House: weapon wheel cycles pickaxe and raystaff when unlocked', () => {
  assert.equal(cycleRightWeapon('sword', false, 100, false, { hasPickaxe: true }), 'pickaxe');
  assert.equal(cycleRightWeapon('pickaxe', false, 100, false, { hasPickaxe: true }), 'sword');
  assert.equal(
    cycleRightWeapon('sword', false, 100, false, { hasPickaxe: true, hasRayStaff: true }),
    'pickaxe',
  );
  assert.equal(
    cycleRightWeapon('pickaxe', false, 100, false, { hasPickaxe: true, hasRayStaff: true }),
    'raystaff',
  );
  assert.equal(
    cycleRightWeapon('raystaff', false, 100, false, { hasPickaxe: true, hasRayStaff: true }),
    'sword',
  );
  const allWeapons = { hasPickaxe: true, hasRayStaff: true, hasBoomerang: true };
  assert.equal(cycleRightWeapon('sword', true, 100, true, allWeapons), 'mace');
  assert.equal(cycleRightWeapon('mace', true, 100, true, allWeapons), 'staff');
  assert.equal(cycleRightWeapon('staff', true, 100, true, allWeapons), 'boomerang');
  assert.equal(cycleRightWeapon('boomerang', true, 100, true, allWeapons), 'pickaxe');
  assert.equal(cycleRightWeapon('pickaxe', true, 100, true, allWeapons), 'raystaff');
  assert.equal(cycleRightWeapon('raystaff', true, 100, true, allWeapons), 'sword');
  // Sans extras : comportement château inchangé
  assert.equal(cycleRightWeapon('sword', false, 100), 'sword');
});

test('Prince House: world colliders — bedroom spawn grounded, plains walkable, rockslide blocks pass', async () => {
  const { buildPhColliders, detectPhZone, buildPhDestructibles } = await import('./princehouse/phLayout');
  const { PH_OFFSET_X } = await import('./princehouse/phTypes');
  const colliders = buildPhColliders();

  // Le sol existe sous le point d'apparition de la chambre (étage supérieur de la tour)
  const prog = {
    drawbridgeLowered: false,
    bouldersDestroyed: false,
    miniBossDefeated: false,
    dynamicFlags: {} as Record<string, boolean>,
  };
  const res = resolvePlayerPhysics(
    { x: PH_OFFSET_X + 0, y: 11.6, z: -34 },
    { x: 0, y: 0, z: 0 },
    0.1,
    colliders,
    prog,
  );
  assert.ok(res.pos.y > 10.8, `bedroom floor should hold the player (got y=${res.pos.y})`);

  // Plaines : marche au niveau du sol
  // Simulation par frames réalistes (le moteur cap dt à 0.05)
  let plainsPos = { x: PH_OFFSET_X + 10, y: 0.3, z: 10 };
  let plainsVel = { x: 0, y: -1, z: 0 };
  let plains = { pos: plainsPos, vel: plainsVel, grounded: false };
  for (let i = 0; i < 10; i++) {
    plains = resolvePlayerPhysics(plains.pos, plains.vel, 0.05, colliders, prog);
  }
  assert.ok(Math.abs(plains.pos.y) < 0.2, `plains ground near y=0 (got ${plains.pos.y})`);

  // L'éboulement bloque le col sud tant qu'il n'est pas détruit
  const passRes = resolvePlayerPhysics(
    { x: PH_OFFSET_X + 4, y: 0.1, z: 55 },
    { x: 0, y: 0, z: 8 },
    0.5,
    colliders,
    prog,
  );
  assert.ok(passRes.pos.z < 59, `rockslide should block the pass (got z=${passRes.pos.z})`);

  // Une fois le flag posé, le passage est libre jusqu'au fond du col
  prog.dynamicFlags['ph_rockslide_south'] = true;
  const passRes2 = resolvePlayerPhysics(
    { x: PH_OFFSET_X + 4, y: 0.1, z: 55 },
    { x: 0, y: 0, z: 8 },
    0.5,
    colliders,
    prog,
  );
  assert.ok(passRes2.pos.z > 58.5, `destroyed rockslide should open the pass (got z=${passRes2.pos.z})`);

  // Zones détectées
  assert.equal(detectPhZone({ x: PH_OFFSET_X + 0, y: 12, z: -34 }), 'ph_tower');
  assert.equal(detectPhZone({ x: PH_OFFSET_X + 20, y: 0, z: 10 }), 'ph_plains');

  // Destructible du col présent
  const destr = buildPhDestructibles();
  assert.ok(destr.some((d) => d.tag === 'ph_rockslide_south' && d.requiredTool === 'pickaxe'));
});

test('Prince House: lethal sanctum gas covers the mage staircase', async () => {
  const { buildPhHazardVolumes } = await import('./princehouse/phLayout');
  const { PH_OFFSET_X } = await import('./princehouse/phTypes');
  const fog = buildPhHazardVolumes().find((v) => v.id === 'ph_gas_sanctum');
  assert.ok(fog);
  assert.equal(fog.type, 'gas');
  assert.equal(fog.lethal, true);

  const containsHead = (x: number, footY: number, z: number) => {
    const headY = footY + 1.2;
    return x >= fog.minX && x <= fog.maxX && headY >= fog.minY && headY <= fog.maxY && z >= fog.minZ && z <= fog.maxZ;
  };
  assert.ok(containsHead(PH_OFFSET_X, 4.2, -145));
  assert.ok(containsHead(PH_OFFSET_X, 1.2, -150));
  assert.ok(containsHead(PH_OFFSET_X, -10.8, -170));
  assert.equal(containsHead(PH_OFFSET_X, 6, -141), false);
  assert.equal(containsHead(PH_OFFSET_X, -12, -180), false);

  const swampGas = buildPhHazardVolumes().find((v) => v.id === 'ph_gas_se');
  assert.ok(swampGas);
  assert.notEqual(swampGas.lethal, true);
});

test('Prince House: tower stairs ramp carries player from ground floor to mid floor', async () => {
  const { buildPhColliders } = await import('./princehouse/phLayout');
  const { PH_OFFSET_X } = await import('./princehouse/phTypes');
  const colliders = buildPhColliders();
  const prog = {
    drawbridgeLowered: false,
    bouldersDestroyed: false,
    miniBossDefeated: false,
    dynamicFlags: {} as Record<string, boolean>,
  };

  // Marche sur la rampe ouest (milieu de la montée) : le joueur reste sur la pente
  const mid = resolvePlayerPhysics(
    { x: PH_OFFSET_X - 4.3, y: 3.4, z: -33.8 },
    { x: 0, y: 0, z: 0 },
    0.1,
    colliders,
    prog,
  );
  assert.ok(mid.pos.y > 2.2 && mid.pos.y < 4.2, `ramp slope should hold player mid-way (got y=${mid.pos.y})`);

  // En haut de la rampe, surface proche de l'étage y=6.0
  const top = resolvePlayerPhysics(
    { x: PH_OFFSET_X - 4.3, y: 6.3, z: -38.5 },
    { x: 0, y: 0, z: 0 },
    0.1,
    colliders,
    prog,
  );
  assert.ok(top.pos.y > 5.5, `ramp top should reach floor 2 (got y=${top.pos.y})`);
});

test('Ray casting: AABB slab test and sphere test hit and miss correctly', async () => {
  const { rayIntersectAabb, rayIntersectSphere } = await import('./physics');
  const box = {
    id: 'b',
    minX: -1, maxX: 1, minY: -1, maxY: 1, minZ: 9, maxZ: 11,
    solid: true,
  };
  const hit = rayIntersectAabb({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, box);
  assert.ok(hit !== null && Math.abs(hit - 9) < 0.001);
  const miss = rayIntersectAabb({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, box);
  assert.equal(miss, null);

  const sphereHit = rayIntersectSphere({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, { x: 0.3, y: 0, z: 10 }, 1);
  assert.ok(sphereHit !== null && sphereHit > 8.5 && sphereHit < 10);
  const sphereMiss = rayIntersectSphere({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, { x: 3, y: 0, z: 10 }, 1);
  assert.equal(sphereMiss, null);
});
