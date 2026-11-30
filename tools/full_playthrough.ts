/**
 * Playthrough automatisé — marche réelle sans téléportation.
 * Simule le joueur avec la vraie physique du jeu (resolvePlayerPhysics),
 * suit des waypoints, valide la chaîne complète des items.
 * Usage: npx tsx tools/full_playthrough.ts
 */
import { buildPhColliders, buildPhInteractables, buildPhHazardVolumes } from '../src/game/princehouse/phLayout';
import { resolvePlayerPhysics } from '../src/game/physics';
import type { Vec3 } from '../src/game/types';

const X = 1000;
const boxes = buildPhColliders();
const interactables = buildPhInteractables();
const hazards = buildPhHazardVolumes();

const flags: Record<string, boolean> = {};
const prog = {
  drawbridgeLowered: false,
  bouldersDestroyed: false,
  miniBossDefeated: false,
  dynamicFlags: flags,
};

interface Walker {
  pos: Vec3;
  vel: Vec3;
  grounded: boolean;
  canDoubleJump: boolean;
  airJumpUsed: boolean;
}

const walker: Walker = {
  pos: { x: X + 0, y: 11.5, z: -34 },
  vel: { x: 0, y: 0, z: 0 },
  grounded: false,
  canDoubleJump: false,
  airJumpUsed: false,
};

function inWater(p: Vec3): boolean {
  return hazards.some(
    (h) =>
      h.type === 'water' &&
      p.x >= h.minX && p.x <= h.maxX &&
      p.y >= h.minY && p.y <= h.maxY &&
      p.z >= h.minZ && p.z <= h.maxZ,
  );
}

const SPEED = 6.6;
const DT = 1 / 60;

/** Marche vers la cible. Retourne true si atteinte, false si bloqué (timeout). */
function walkTo(target: Vec3, timeoutSec = 30, label = '', jumpAtZ?: number): boolean {
  let time = 0;
  let stuckTime = 0;
  let lastX = walker.pos.x;
  let lastZ = walker.pos.z;
  let jumpCooldown = 0;
  let airtime = 0;
  while (time < timeoutSec) {
    const dx = target.x - walker.pos.x;
    const dz = target.z - walker.pos.z;
    const dist = Math.hypot(dx, dz);
    const dy = Math.abs(target.y - walker.pos.y);
    if (dist < 0.9 && dy < 2.5) return true;
    if (walker.pos.y < target.y - 45) {
      console.log(`  X CHUTE profonde vers ${label} — pos y=${walker.pos.y.toFixed(0)}`);
      return false;
    }

    const len = Math.max(0.001, dist);
    walker.vel.x = (dx / len) * SPEED;
    walker.vel.z = (dz / len) * SPEED;

    const water = inWater(walker.pos);
    if (water) {
      const dyT = target.y - walker.pos.y;
      walker.vel.y = Math.max(-2.5, Math.min(3.2, dyT * 2.5));
    }

    jumpCooldown -= DT;
    // pas de saut si plafond bas au-dessus (sinon on se cogne et on reste bloqué)
    let headroomOk = true;
    for (const b of boxes) {
      if (!b.solid || b.rampDirection) continue;
      if (
        walker.pos.x + 0.32 < b.minX || walker.pos.x - 0.32 > b.maxX ||
        walker.pos.z + 0.32 < b.minZ || walker.pos.z - 0.32 > b.maxZ
      ) continue;
      if (b.minY > walker.pos.y + 1.75 && b.minY < walker.pos.y + 3.4) {
        headroomOk = false;
        break;
      }
    }
    if (!water && walker.grounded && stuckTime > 0.4 && jumpCooldown <= 0 && headroomOk) {
      walker.vel.y = 9.2;
      jumpCooldown = 0.8;
    }
    airtime = walker.grounded ? 0 : airtime + DT;
    if (!water && walker.canDoubleJump && !walker.grounded && airtime > 0.2 && walker.vel.y < 0 && !walker.airJumpUsed) {
      walker.vel.y = 8.4;
      walker.airJumpUsed = true;
    }
    // saut proactif au bord du vide si demandé — prioritaire, sans cooldown
    if (
      !water &&
      walker.grounded &&
      jumpAtZ !== undefined &&
      Math.abs(walker.pos.z - jumpAtZ) < 1.2 &&
      Math.abs(target.z - walker.pos.z) > 3 &&
      headroomOk
    ) {
      walker.vel.y = 9.2; // vraie vélocité de saut du jeu
      walker.airJumpUsed = false;
    }

    const res = resolvePlayerPhysics(walker.pos, walker.vel, DT, boxes, prog, water ? 5.5 : 22);
    walker.pos = res.pos;
    walker.vel.y = res.vel.y;
    walker.grounded = res.grounded;
    if (walker.grounded) walker.airJumpUsed = false;

    const moved = Math.hypot(walker.pos.x - lastX, walker.pos.z - lastZ);
    lastX = walker.pos.x;
    lastZ = walker.pos.z;
    if (moved < SPEED * DT * 0.25 && dist > 1.0) {
      stuckTime += DT;
    } else {
      stuckTime = Math.max(0, stuckTime - DT * 2);
    }
    time += DT;
  }
  console.log(
    `  X BLOQUE vers ${label} (${(target.x - X).toFixed(0)},${target.y.toFixed(0)},${target.z.toFixed(0)}) — pos (${(walker.pos.x - X).toFixed(1)},${walker.pos.y.toFixed(1)},${walker.pos.z.toFixed(1)})`,
  );
  return false;
}

function wp(x: number, y: number, z: number): Vec3 {
  return { x: X + x, y, z };
}

function reach(itemId: string): boolean {
  const it = interactables.find((i) => i.id === itemId);
  if (!it) {
    console.log(`  X interactable ${itemId} introuvable`);
    return false;
  }
  const dx = it.position.x - walker.pos.x;
  const dz = it.position.z - walker.pos.z;
  const dy = it.position.y - walker.pos.y;
  const dist = Math.hypot(dx, dz);
  if (dist <= it.radius + 0.5 && Math.abs(dy) < 3) {
    console.log(`  OK ${itemId} a portee`);
    return true;
  }
  console.log(
    `  X ${itemId} hors de portee: dist=${dist.toFixed(1)} dy=${dy.toFixed(1)} pos joueur (${(walker.pos.x - X).toFixed(1)},${walker.pos.y.toFixed(1)},${walker.pos.z.toFixed(1)})`,
  );
  return false;
}

function seg(name: string, steps: [Vec3, string, number?][], endItem?: string): boolean {
  console.log(`\n== ${name} ==`);
  let ok = true;
  for (const [target, label, jumpAtZ] of steps) {
    const good = walkTo(target, 35, label, jumpAtZ);
    if (!good) ok = false;
  }
  if (endItem) {
    if (!reach(endItem)) ok = false;
  }
  const p = walker.pos;
  console.log(`  position: (${(p.x - X).toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)})`);
  return ok;
}

const results: [string, boolean][] = [];
function report(name: string, ok: boolean) {
  results.push([name, ok]);
  console.log(`${ok ? 'OK' : 'XX'} ${name}`);
}

// --- 1. descente de la tour ---
report(
  'Descente tour',
  seg('Descente de la tour', [
    [wp(2.5, 11.4, -36.5), 'vers rampe B'],
    [wp(4.3, 11.4, -38), 'haut rampe B'],
    [wp(4.3, 6, -30), 'bas rampe B'],
    [wp(0, 6, -31), 'etage mid'],
    [wp(-4.3, 6, -37.5), 'haut rampe A'],
    [wp(-4.3, 0, -30), 'bas rampe A'],
    [wp(0, 0, -30), 'rdc centre'],
    [wp(0, 0, -25), 'sortie sud'],
  ]),
);

// --- 2. plaines, mine, pioche ---
report(
  'Mine + pioche',
  seg('Plaines vers mine', [
    [wp(-20, 0, -10), 'chemin ouest'],
    [wp(-48, 0, -6), 'entree canyon'],
    [wp(-70, 0, -4), 'canyon'],
    [wp(-82, 0, -4), 'haut descente'],
    [wp(-95, -5, -4), 'bas descente'],
    [wp(-107, -5, -5), 'galerie'],
    [wp(-105, -5, -20), 'puits'],
    [wp(-110, -5, -2), 'centre galerie'],
    [wp(-115, -5, -2), 'vers ouverture ouest'],
    [wp(-117, -5, -2), 'ouverture ouest'],
    [wp(-123, -7, -2), 'rampe profonde'],
    [wp(-134, -8, -3), 'salle pioche'],
  ], 'ph_item_pickaxe'),
);

// --- 3. sortie mine ---
report(
  'Sortie mine',
  seg('Remontee mine', [
    [wp(-123, -7, -2), 'rampe profonde'],
    [wp(-117, -5, -2), 'ouverture ouest'],
    [wp(-107, -5, -5), 'galerie'],
    [wp(-95, -5, -4), 'bas descente'],
    [wp(-82, 0, -4), 'haut descente'],
    [wp(-48, 0, -6), 'plaines'],
  ]),
);

console.log('\n== Eboulement detruit (pioche, logique validee en tests) ==');
flags['ph_rockslide_south'] = true;

report(
  'Montagnes + tombeau + cle',
  seg('Vers tombeau', [
    [wp(4, 0, 50), 'vers col sud'],
    [wp(4, 0, 66), 'col sud'],
    [wp(7, 0, 88), 'terrasse 1'],
    [wp(10, 2, 103), 'rampe A'],
    [wp(7, 3, 117), 'terrasse 2'],
    [wp(49, 0, 86), 'entree fissure nord-est'],
    [wp(48.5, 0, 90), 'couloir nord'],
    [wp(47, 0, 95), 'couloir ouest'],
    [wp(44, 0, 96), 'couloir ouest 2'],
    [wp(46, 0, 99.5), 'vers escalier'],
    [wp(46, -4, 106), 'escalier tombeau'],
    [wp(48, -7, 124), 'hall'],
    [wp(48, -7, 144), 'salle sarcophage'],
    [wp(47.3, -7, 147.4), 'pied sarcophage'],
  ], 'ph_item_templekey'),
);

// --- 4. foret, temple, bottes ---
report(
  'Foret devant temple',
  seg('Vers temple', [
    [wp(46, -4, 106), 'remontee escalier'],
    [wp(46, 0, 99.5), 'haut escalier'],
    [wp(44, 0, 96), 'couloir ouest'],
    [wp(48.5, 0, 90), 'couloir nord'],
    [wp(49, 0, 86), 'sortie fissure'],
    [wp(20, 0, 88), 'terrasse retour'],
    [wp(7, 0, 88), 'redescente montagnes'],
    [wp(4, 0, 66), 'col'],
    [wp(20, 0, 20), 'plaines'],
    [wp(60, 0, 11), 'lisiere foret'],
    [wp(85, 0, 11), 'foret'],
    [wp(104, 0, 11), 'devant porte temple'],
  ]),
);

console.log('\n== Porte temple ouverte (cle) ==');
flags['ph_temple_door'] = true;

report(
  'Bottes obsidienne',
  seg('Interieur temple', [
    [wp(112, 0, 11), 'hall temple'],
    [wp(122, 0, 11), 'vers bottes'],
    [wp(124.3, 0, 11), 'piedestal'],
  ], 'ph_item_boots'),
);

// --- 5. volcan ---
report(
  'Grotte volcanique',
  seg('Traversee volcan', [
    [wp(85, 0, 11), 'retour foret'],
    [wp(20, 0, 20), 'plaines'],
    [wp(4, 0, 66), 'col sud'],
    [wp(7, 0, 88), 'terrasse 1'],
    [wp(10, 1, 103), 'rampe montagne est'],
    [wp(30, 1.3, 103), 'rampe montagne est 2'],
    [wp(41, 1.3, 103), 'bouche tunnel'],
    [wp(48, 2.4, 103), 'rampe entree'],
    [wp(56, 3, 103), 'tunnel'],
    [wp(66, 3, 103), 'haut descente'],
    [wp(75, -5, 103), 'bas descente'],
    [wp(80, -5.4, 103), 'chemin basalte 1'],
    [wp(85, -5.4, 99), 'chemin basalte 2'],
    [wp(89.5, -5.4, 97), 'chemin basalte 3'],
    [wp(94, -5.4, 101), 'chemin basalte 4'],
    [wp(97.5, -5.4, 104), 'chemin basalte 5'],
    [wp(99, -5.4, 106), 'rive est'],
    [wp(86, -5.4, 112), 'vers sortie sud'],
    [wp(86, 0, 129), 'rampe sortie'],
    [wp(86, 6, 150), 'haut sortie'],
    [wp(86, 6, 160), 'rebord pont'],
  ]),
);

// --- 6. pont : sans puis avec double saut ---
console.log('\n== Pont — tentative SANS double saut ==');
{
  walker.pos = { x: X + 86, y: 6.05, z: 168 };
  walker.vel = { x: 0, y: 0, z: 0 };
  walker.canDoubleJump = false;
  const crossed = walkTo(wp(86, 7.8, 192), 12, 'traversee sans double saut');
  report('Pont bloque sans double saut', !crossed);
  walker.pos = { x: X + 86, y: 6.05, z: 168 };
  walker.vel = { x: 0, y: 0, z: 0 };
}
console.log('\n== Pont — traversee AVEC double saut ==');
walker.canDoubleJump = true;
report(
  'Pont franchi avec double saut',
  seg('Traversee pont', [
    [wp(86, 7.8, 192), 'pont sud', 173.4],
    [wp(86, 7.8, 203), 'rive sud'],
  ]),
);

// --- 7. marais, station, scaphandre ---
report(
  'Marais + station + scaphandre',
  seg('Vers station', [
    [wp(86, 5, 215), 'descente marais'],
    [wp(86, 0, 226), 'bas marais'],
    [wp(90, 0, 240), 'lisiere station'],
    [wp(106, 0, 250), 'flanc est station'],
    [wp(96.5, 0, 262), 'devant porte sud'],
    [wp(96.5, 0, 257), 'entree station'],
    [wp(96, 0, 254), 'hall station'],
    [wp(94, 0, 252), 'porte labo'],
    [wp(95.8, 0, 246.2), 'labo'],
  ], 'ph_item_diving'),
);

// --- 8. phare, baton de rayon ---
report(
  'Phare + baton de rayon',
  seg('Vers phare', [
    [wp(94, 0, 252), 'cloison retour'],
    [wp(96, 0, 254.5), 'hall retour'],
    [wp(96.5, 0, 257), 'porte sud'],
    [wp(96.5, 0, 262), 'sortie station'],
    [wp(88, 0, 263), 'rive grand bassin'],
    [wp(84, -2, 270), 'entree eau'],
    [wp(77, -8, 280), 'fond entree phare'],
    [wp(73, -9, 281), 'interieur phare'],
    [wp(72, -8, 282.5), 'sud bas'],
    [wp(72, -3, 282.5), 'colonne sud mid'],
    [wp(72, 2, 282.5), 'colonne sud haut'],
    [wp(72, 5.8, 282.5), 'surface trou sud'],
    [wp(72, 5.8, 279), 'salle superieure'],
  ], 'ph_item_raystaff'),
);

// --- 9. retour nord ---
console.log('\n== Retour nord ==');
report(
  'Retour plaines',
  seg('Retour vers glace', [
    [wp(72, 5.8, 282.5), 'trou sud inverse'],
    [wp(72, -3, 282.5), 'descente colonne'],
    [wp(72, -9, 282.5), 'sud bas inverse'],
    [wp(72, -9.5, 281), 'fond phare'],
    [wp(74.5, -9, 280), 'devant ouverture'],
    [wp(77, -9, 280), 'sortie phare'],
    [wp(80, -6, 274), 'remontee bassin'],
    [wp(84, -1, 270), 'sortie eau'],
    [wp(88, 0, 262), 'rive'],
    [wp(86, 0, 226), 'bas marais'],
    [wp(86, 5, 215), 'montee'],
    [wp(86, 7.8, 203), 'rive sud pont'],
    [wp(86, 7.8, 192), 'pont sud'],
    [wp(86, 6, 170), 'pont nord', 180.6],
    [wp(86, 6, 160), 'rebord'],
    [wp(86, 0, 129), 'redescente volcan'],
    [wp(97.5, -5.4, 104), 'basalte retour'],
    [wp(80, -5.4, 103), 'rive ouest'],
    [wp(75, -5, 103), 'bas descente'],
    [wp(66, 3, 103), 'haut descente'],
    [wp(48, 2.4, 103), 'rampe entree inverse'],
    [wp(30, 1.3, 103), 'rampe montagne ouest'],
    [wp(10, 1, 103), 'rampe montagne ouest 2'],
    [wp(7, 0, 88), 'montagnes'],
    [wp(4, 0, 66), 'col'],
    [wp(4, 0, 30), 'remontee col'],
    [wp(10, 0, -15), 'traversee plaines'],
    [wp(12, 0, -44), 'contournement tour est'],
    [wp(6, 0, -58), 'plaines nord'],
  ]),
);

console.log('\n== Iceberg fondu (baton de rayon) ==');
flags['ph_iceberg_block'] = true;
flags['ph_demon_gate'] = true;

report(
  'Glace + sanctuaire + coeur',
  seg('Vers le coeur du monde', [
    [wp(0, 0, -72), 'arche glace'],
    [wp(0, 0, -90), 'devant iceberg'],
    [wp(0, 0, -104), 'passage iceberg'],
    [wp(0, 2, -113), 'terrasse glace 1'],
    [wp(0, 4, -123), 'terrasse glace 2'],
    [wp(0, 6, -134), 'parvis sanctuaire'],
    [wp(0, 6, -144), 'entree sanctuaire'],
    [wp(0, -3, -157), 'couloir'],
    [wp(0, -12, -172), 'bas couloir'],
    [wp(0, -12, -180), 'salle du coeur'],
    [wp(0, -11, -206.2), 'autel'],
  ]),
);

console.log('\n== Finale ==');
const finOk = reach('ph_heart_choice');
report('Interactions finales a portee', finOk);

console.log('\n\n========== BILAN ==========');
let pass = 0;
let fail = 0;
for (const [name, ok] of results) {
  console.log(`${ok ? 'OK' : 'XX'} ${name}`);
  if (ok) pass++;
  else fail++;
}
console.log(`\n${pass} reussis, ${fail} echoues`);
