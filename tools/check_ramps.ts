// Vérificateur : pour chaque rampe, clearance verticale le long de sa surface.
// Signale tout point où un plafond (box non-rampe) passe à moins de 2.2m de la surface.
import { buildPhColliders } from '../src/game/princehouse/phLayout';
import { PH_OFFSET_X } from "../src/game/princehouse/phTypes";
import { getBoxTopAt } from '../src/game/physics';

const boxes = buildPhColliders();
const ramps = boxes.filter((b) => b.rampDirection);
const solids = boxes.filter((b) => !b.rampDirection && b.solid);

let problems = 0;
for (const r of ramps) {
  const steps = 24;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = r.minX + (r.maxX - r.minX) * t;
    for (let j = 0; j <= 4; j++) {
      const tz = j / 4;
      const z = r.minZ + (r.maxZ - r.minZ) * tz;
      // échantillonne aussi en z pour les rampes x et inversement
      const samples: [number, number][] =
        r.rampDirection === 'east_up' || r.rampDirection === 'west_up'
          ? [[x, (r.minZ + r.maxZ) / 2]]
          : [[(r.minX + r.maxX) / 2, z]];
      for (const [sx, sz] of samples) {
        const surf = getBoxTopAt(r, sx, sz);
        for (const b of solids) {
          if (b === r) continue;
          if (sx < b.minX - 0.2 || sx > b.maxX + 0.2 || sz < b.minZ - 0.2 || sz > b.maxZ + 0.2) continue;
          // plafond au-dessus de la surface mais trop bas
          if (b.minY > surf + 0.3 && b.minY < surf + 2.2) {
            console.log(
              `BAS: ${r.id} @(${(sx - PH_OFFSET_X).toFixed(1)},${sz.toFixed(1)}) surface=${surf.toFixed(2)} — plafond ${b.id} minY=${b.minY.toFixed(2)} clearance=${(b.minY - surf).toFixed(2)}`,
            );
            problems++;
          }
        }
      }
    }
  }
}
console.log(problems === 0 ? 'OK — toutes les rampes passables debout' : `${problems} points bas`);
