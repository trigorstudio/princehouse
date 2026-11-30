/**
 * Exporte les données structurelles Prince House vers JSON pour le générateur Blender.
 * Usage: npx tsx tools/export_ph_layout.ts
 * Les coordonnées sont converties en LOCALES (offset +1000 retiré) : Blender construit
 * autour de l'origine, le jeu repositionne le tout à +1000 en X au chargement.
 */
import { writeFileSync } from 'node:fs';
import {
  buildPhColliders,
  buildPhDestructibles,
  buildPhDiscoverySpots,
  buildPhEnemySpawns,
  buildPhHazardVolumes,
  buildPhInteractables,
  PH_TOWER,
} from '../src/game/princehouse/phLayout';
import { PH_CHECKPOINT_POSITIONS, PH_OFFSET_X } from '../src/game/princehouse/phTypes';

const X = PH_OFFSET_X;

const colliders = buildPhColliders().map((b) => ({
  id: b.id,
  minX: b.minX - X,
  maxX: b.maxX - X,
  minY: b.minY,
  maxY: b.maxY,
  minZ: b.minZ,
  maxZ: b.maxZ,
  rampDirection: b.rampDirection ?? null,
  tag: b.tag ?? null,
}));

const data = {
  generatedAt: new Date().toISOString(),
  colliders,
  interactables: buildPhInteractables().map((it) => ({
    ...it,
    position: { ...it.position, x: it.position.x - X },
  })),
  destructibles: buildPhDestructibles().map((d) => ({
    ...d,
    center: { ...d.center, x: d.center.x - X },
  })),
  enemySpawns: buildPhEnemySpawns().map((s) => ({
    ...s,
    position: { ...s.position, x: s.position.x - X },
  })),
  hazardVolumes: buildPhHazardVolumes().map((h) => ({
    ...h,
    minX: h.minX - X,
    maxX: h.maxX - X,
  })),
  discoverySpots: buildPhDiscoverySpots().map((s) => ({ ...s, x: s.x - X })),
  checkpoints: Object.fromEntries(
    Object.entries(PH_CHECKPOINT_POSITIONS).map(([k, v]) => [k, { ...v, x: v.x - X }]),
  ),
  tower: PH_TOWER,
};

writeFileSync('tools/ph_layout_export.json', JSON.stringify(data, null, 2));
console.log(`Exporté: ${colliders.length} colliders → tools/ph_layout_export.json`);
