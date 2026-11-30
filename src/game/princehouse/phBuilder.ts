import * as THREE from 'three';
import type { Ps1Textures } from '../textures';
import { createBrazierModel, createTableAndNoteModel } from '../models';
import {
  buildPhColliders,
  buildPhDestructibles,
  buildPhDiscoverySpots,
  buildPhEnemySpawns,
  buildPhHazardVolumes,
  buildPhInteractables,
  PH_TOWER,
  type PhDestructible,
  type PhDiscoverySpot,
  type PhHazardVolume,
} from './phLayout';
import type { EnemySpawnSpec } from '../worldLayout';
import type { AabbBox, InteractableItem } from '../types';
import { PH_OFFSET_X } from './phTypes';

export interface BuiltPhWorld {
  root: THREE.Group;
  colliders: AabbBox[];
  interactables: InteractableItem[];
  enemySpawns: EnemySpawnSpec[];
  hazardVolumes: PhHazardVolume[];
  destructibles: PhDestructible[];
  discoverySpots: PhDiscoverySpot[];
  destructibleMeshes: Map<string, THREE.Group>;
  doorMeshes: Map<string, THREE.Object3D>;
  pickupMeshes: Map<string, THREE.Object3D>;
  flameMeshes: THREE.Object3D[];
  torchLights: THREE.PointLight[];
  disposables: Array<{ dispose: () => void }>;
}

function makeTiledMaterial(
  tex: THREE.CanvasTexture,
  repeatX: number,
  repeatY: number,
  color = 0xffffff,
  roughness = 0.88,
  metalness = 0.05,
): THREE.MeshStandardMaterial {
  const cloned = tex.clone();
  cloned.needsUpdate = true;
  cloned.repeat.set(repeatX, repeatY);
  cloned.magFilter = THREE.NearestFilter;
  cloned.minFilter = THREE.NearestFilter;
  cloned.generateMipmaps = false;
  return new THREE.MeshStandardMaterial({
    map: cloned,
    color,
    roughness,
    metalness,
    flatShading: true,
  });
}

export function buildPhWorld(scene: THREE.Scene, tex: Ps1Textures): BuiltPhWorld {
  const root = new THREE.Group();
  root.position.set(PH_OFFSET_X, 0, 0);
  scene.add(root);

  const disposables: Array<{ dispose: () => void }> = [];
  const flameMeshes: THREE.Object3D[] = [];
  const torchLights: THREE.PointLight[] = [];
  const destructibleMeshes = new Map<string, THREE.Group>();
  const doorMeshes = new Map<string, THREE.Object3D>();
  const pickupMeshes = new Map<string, THREE.Object3D>();

  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    if ('map' in m && m.map) {
      disposables.push(m.map as THREE.Texture);
    }
    return m;
  };
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };

  const stoneMat = trackMat(makeTiledMaterial(tex.castleStone, 2.5, 2.5));
  const stoneDarkMat = trackMat(makeTiledMaterial(tex.castleStone, 2.5, 2.5, 0x8f8a96));
  const woodMat = trackMat(makeTiledMaterial(tex.woodPlanks, 2, 2, 0xffffff, 0.82));
  const grassMat = trackMat(makeTiledMaterial(tex.grassTop, 24, 24, 0xa8b878, 0.95));
  const dirtMat = trackMat(makeTiledMaterial(tex.dirt, 3, 3, 0xb59a78, 0.95));
  const rockMat = trackMat(makeTiledMaterial(tex.mountainRock, 3, 3, 0x9a8fa8, 0.95));
  const carpetMat = trackMat(makeTiledMaterial(tex.crimsonCarpet, 1.5, 1.5, 0xffffff, 0.9));

  const addBox = (
    parent: THREE.Object3D,
    mat: THREE.Material,
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    castShadow = false,
  ): THREE.Mesh => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(cx, cy, cz);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // ==========================================================================
  // TOUR DU PRINCE (centre local 0,-34) — mêmes dimensions que les colliders
  // ==========================================================================
  const tower = new THREE.Group();
  root.add(tower);
  const zc = PH_TOWER.cz;
  const zmin = zc - 6;
  const zmax = zc + 6;

  // Murs RDC (y 0..5.4) avec embrasure de porte sud
  addBox(tower, stoneMat, -3.55, 2.7, zmax - 0.4, 4.9, 5.4, 0.8, true);
  addBox(tower, stoneMat, 3.55, 2.7, zmax - 0.4, 4.9, 5.4, 0.8, true);
  addBox(tower, stoneMat, 0, 4.4, zmax - 0.4, 2.2, 2.0, 0.8, true);
  addBox(tower, stoneMat, 0, 2.7, zmin + 0.4, 12, 5.4, 0.8, true);
  addBox(tower, stoneMat, -5.6, 2.7, zc, 0.8, 5.4, 12, true);
  addBox(tower, stoneMat, 5.6, 2.7, zc, 0.8, 5.4, 12, true);
  // Murs étage 1 (y 5.4..10.8)
  addBox(tower, stoneMat, 0, 8.1, zmin + 0.4, 12, 5.4, 0.8, true);
  addBox(tower, stoneMat, 0, 8.1, zmax - 0.4, 12, 5.4, 0.8, true);
  addBox(tower, stoneMat, -5.6, 8.1, zc, 0.8, 5.4, 12, true);
  addBox(tower, stoneMat, 5.6, 8.1, zc, 0.8, 5.4, 12, true);
  // Murs chambre (y 10.8..15.8)
  addBox(tower, stoneMat, 0, 13.3, zmin + 0.4, 12, 5.0, 0.8, true);
  addBox(tower, stoneMat, 0, 13.3, zmax - 0.4, 12, 5.0, 0.8, true);
  addBox(tower, stoneMat, -5.6, 13.3, zc, 0.8, 5.0, 12, true);
  addBox(tower, stoneMat, 5.6, 13.3, zc, 0.8, 5.0, 12, true);

  // Encadrement de porte sud (bois sombre)
  addBox(tower, woodMat, -1.25, 1.7, zmax - 0.35, 0.3, 3.4, 0.9);
  addBox(tower, woodMat, 1.25, 1.7, zmax - 0.35, 0.3, 3.4, 0.9);
  addBox(tower, woodMat, 0, 3.5, zmax - 0.35, 2.8, 0.3, 0.9);

  // Dalles (pierre étage 1, bois chambre, pierre toit)
  addBox(tower, stoneDarkMat, 0.9, 5.7, zc, 8.6, 0.6, 10.4);
  addBox(tower, woodMat, -0.9, 11.1, zc, 8.6, 0.6, 10.4);
  addBox(tower, stoneMat, 0, 16.1, zc, 10.4, 0.6, 10.4);
  // Sol intérieur RDC pierre (visuel fin au-dessus du plateau)
  addBox(tower, stoneDarkMat, 0, 0.03, zc, 10.4, 0.08, 10.4);

  // Créneaux du toit
  for (let i = 0; i < 5; i++) {
    addBox(tower, stoneMat, -5.2 + i * 2.6, 16.9, zmin + 0.4, 1.3, 1.1, 0.8);
    addBox(tower, stoneMat, -5.2 + i * 2.6, 16.9, zmax - 0.4, 1.3, 1.1, 0.8);
    addBox(tower, stoneMat, -5.6, 16.9, zmin + 1.7 + i * 2.2, 0.8, 1.1, 1.1);
    addBox(tower, stoneMat, 5.6, 16.9, zmin + 1.7 + i * 2.2, 0.8, 1.1, 1.1);
  }

  // Marches visuelles le long des deux rampes d'escalier
  const buildStairSteps = (ramp: { minX: number; maxX: number; minZ: number; maxZ: number; lowY: number; highY: number }) => {
    const span = ramp.maxZ - ramp.minZ;
    const rise = ramp.highY - ramp.lowY;
    const steps = Math.max(8, Math.round(rise / 0.34));
    const stepD = span / steps;
    const w = ramp.maxX - ramp.minX;
    const cx = (ramp.minX + ramp.maxX) / 2;
    for (let i = 0; i < steps; i++) {
      // north_up : haut au nord (minZ), bas au sud (maxZ)
      const z0 = ramp.maxZ - (i + 0.5) * stepD;
      const topY = ramp.lowY + ((i + 1) / steps) * rise;
      addBox(tower, stoneDarkMat, cx, topY - 0.5 * (rise / steps) - 0.22, z0, w, 0.44 + (rise / steps), stepD * 1.02);
    }
  };
  buildStairSteps(PH_TOWER.rampA);
  buildStairSteps(PH_TOWER.rampB);

  // --- Chambre du prince : lit, table + lettre, tapis, bougie ---
  // Lit (bois + couverture rouge) contre le mur nord-ouest
  const bed = new THREE.Group();
  bed.position.set(-2.9, PH_TOWER.bedroomFloorY, zmin + 2.3);
  tower.add(bed);
  addBox(bed, woodMat, 0, 0.28, 0, 2.1, 0.56, 3.4);
  const blanketMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7a1e2e, roughness: 0.92, flatShading: true }));
  addBox(bed, blanketMat, 0, 0.62, 0.3, 2.0, 0.22, 2.5);
  const pillowMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd8cdb4, roughness: 0.95, flatShading: true }));
  addBox(bed, pillowMat, 0, 0.66, -1.3, 1.5, 0.26, 0.8);
  addBox(bed, woodMat, 0, 0.9, -1.75, 2.1, 1.2, 0.18);

  // Tapis au centre de la chambre
  const rug = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.0, 2.0, 0.05, 10)), carpetMat);
  rug.position.set(-0.5, PH_TOWER.bedroomFloorY + 0.03, zc);
  rug.receiveShadow = true;
  tower.add(rug);

  // Table + lettre froissée (modèle existant du château, réutilisé)
  const tableNote = createTableAndNoteModel(tex);
  tableNote.position.set(3.4, PH_TOWER.bedroomFloorY, -37.6);
  tableNote.rotation.y = Math.PI * 0.5;
  tableNote.traverse((c) => {
    if (c instanceof THREE.Mesh) disposables.push(c.geometry as unknown as { dispose: () => void });
  });
  tower.add(tableNote);

  // Bougie sur la table de nuit + lumière chaude
  const candleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe8ddc0, roughness: 0.7, flatShading: true }));
  const candleFlameMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffb84d }));
  addBox(tower, woodMat, -4.4, PH_TOWER.bedroomFloorY + 0.45, zmin + 1.6, 0.9, 0.9, 0.9);
  const candle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.07, 0.09, 0.34, 6)), candleMat);
  candle.position.set(-4.4, PH_TOWER.bedroomFloorY + 1.07, zmin + 1.6);
  tower.add(candle);
  const cflame = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.09, 0)), candleFlameMat);
  cflame.position.set(-4.4, PH_TOWER.bedroomFloorY + 1.35, zmin + 1.6);
  tower.add(cflame);
  flameMeshes.push(cflame);
  const candleLight = new THREE.PointLight(0xffa04d, 2.2, 9, 1.6);
  candleLight.position.set(-4.2, PH_TOWER.bedroomFloorY + 1.7, zmin + 1.8);
  tower.add(candleLight);
  torchLights.push(candleLight);

  // Fenêtres factices de la chambre (cadres bois + ciel émissif, mur sud et est)
  const skyGlowMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x8a9cc8 }));
  const winS = addBox(tower, skyGlowMat, 0, 13.6, zmax - 0.82, 1.4, 2.0, 0.1);
  winS.receiveShadow = false;
  addBox(tower, woodMat, 0, 13.6, zmax - 0.78, 1.7, 2.3, 0.06);
  const winE = addBox(tower, skyGlowMat, 5.18, 13.6, zc, 0.1, 2.0, 1.4);
  winE.receiveShadow = false;

  // ==========================================================================
  // PLAINES — terrain, chemins, collines, arbres, landmarks
  // ==========================================================================

  // Sol herbeux (une dalle géante, légèrement au-dessus du collider)
  const ground = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(124, 1, 130)), grassMat);
  ground.position.set(0, -0.49, -3);
  ground.receiveShadow = true;
  root.add(ground);

  // Chemins de terre (visuels plats, sans collider)
  const addPath = (cx: number, cz: number, w: number, d: number, rotY = 0) => {
    const p = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, 0.05, d)), dirtMat);
    p.position.set(cx, 0.028, cz);
    p.rotation.y = rotY;
    p.receiveShadow = true;
    root.add(p);
  };
  addPath(0, -13, 2.6, 30); // tour → centre
  addPath(0, 20, 2.6, 36); // centre → sud
  addPath(4, 44, 2.4, 20, -0.1); // vers le col sud
  addPath(-24, -2, 44, 2.4, 0.08); // centre → ouest (mine)
  addPath(26, 2, 46, 2.4, -0.06); // centre → est (forêt)
  addPath(-12, -44, 2.2, 26, 0.5); // vers arche de glace
  addPath(28, -24, 2.0, 30, -0.7); // vers plateau des ruines

  // Collines rocheuses de ceinture (blocs irréguliers)
  const hillPositions: Array<[number, number, number, number]> = [];
  for (let i = 0; i < 12; i++) hillPositions.push([-56 + i * 10, -64.5, 5 + (i % 3), 4]);
  for (let i = 0; i < 10; i++) hillPositions.push([-58.5, -60 + i * 12, 4 + (i % 4), 4.5]);
  for (let i = 0; i < 10; i++) hillPositions.push([58.5, -60 + i * 12, 4 + ((i + 2) % 4), 4.5]);
  for (let i = 0; i < 11; i++) {
    const x = -56 + i * 10.5;
    if (x > -2 && x < 10) continue; // ouverture du col sud
    hillPositions.push([x, 59.5, 5 + ((i + 1) % 3), 4]);
  }
  for (const [hx, hz, hh, hw] of hillPositions) {
    const hill = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(hw, 0)), rockMat);
    hill.position.set(hx, hh * 0.32, hz);
    hill.scale.set(1.4, hh / hw, 1.1);
    hill.rotation.y = (hx * 13.7 + hz * 7.3) % 3;
    hill.castShadow = true;
    hill.receiveShadow = true;
    root.add(hill);
  }

  // Arbres des plaines (tronc cylindre + feuillage cônes low-poly)
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 0.95, flatShading: true }));
  const leafMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2e4a24, roughness: 0.95, flatShading: true }));
  const treeSpots: Array<[number, number, number]> = [
    [-14, -8, 1.1], [16, -18, 0.9], [-30, 16, 1.2], [24, 18, 1.0], [-8, 30, 0.9],
    [36, -8, 1.1], [-38, -20, 1.0], [12, 52, 0.8], [-20, 44, 1.1], [40, 30, 0.9],
    [-44, 30, 1.0], [8, -40, 1.2], [-34, -38, 0.9], [48, 6, 1.0], [30, 44, 1.1],
    [-48, -34, 0.8], [52, -22, 1.0], [-4, 12, 0.7],
  ];
  for (const [tx, tz, ts] of treeSpots) {
    const tree = new THREE.Group();
    tree.position.set(tx, 0, tz);
    tree.scale.setScalar(ts);
    const trunk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.34, 2.2, 6)), trunkMat);
    trunk.position.y = 1.1;
    trunk.castShadow = true;
    tree.add(trunk);
    for (let tier = 0; tier < 3; tier++) {
      const cone = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(1.7 - tier * 0.42, 1.6, 7)),
        leafMat,
      );
      cone.position.y = 2.4 + tier * 1.05;
      cone.rotation.y = tier * 0.8;
      cone.castShadow = true;
      tree.add(cone);
    }
    tree.rotation.y = (tx * 3.1 + tz * 1.7) % 6.28;
    root.add(tree);
  }

  // Rochers épars
  for (const [rx, rz, rs] of [[-18, 24, 1.2], [22, -30, 0.9], [-40, 8, 1.5], [10, 26, 0.7], [34, 34, 1.1], [-26, -30, 1.0]] as Array<[number, number, number]>) {
    const rock = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(rs, 0)), rockMat);
    rock.position.set(rx, rs * 0.4, rz);
    rock.rotation.set(0.4, rx % 3, 0.2);
    rock.castShadow = true;
    rock.receiveShadow = true;
    root.add(rock);
  }

  // Pierre levée centrale au carrefour
  const menhir = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 4.2, 0.9)), stoneDarkMat);
  menhir.position.set(2.8, 2.1, 2.5);
  menhir.rotation.y = 0.4;
  menhir.rotation.z = 0.06;
  menhir.castShadow = true;
  root.add(menhir);

  // --- Landmark : entrée de la mine (ouest) — bouche sombre ensevelie ---
  const caveMouthMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x060508 }));
  const mineHill = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(9, 0)), rockMat);
  mineHill.position.set(-56, 2.2, -6);
  mineHill.scale.set(1.1, 0.75, 1.3);
  mineHill.castShadow = true;
  root.add(mineHill);
  const mouth = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(2.4, 8)), caveMouthMat);
  mouth.position.set(-47.6, 1.9, -6);
  mouth.rotation.y = Math.PI * 0.5;
  root.add(mouth);
  // rochers éboulés devant la bouche
  for (const [ox, oy, oz, s] of [[-47.9, 0.7, -7.2, 1.1], [-47.8, 0.5, -4.9, 0.9], [-47.9, 1.5, -6.1, 1.0]] as Array<[number, number, number, number]>) {
    const r = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(s, 0)), rockMat);
    r.position.set(ox, oy, oz);
    root.add(r);
  }

  // --- Landmark : mur d'arbres de la forêt ancienne (est) ---
  for (let i = 0; i < 9; i++) {
    const tree = new THREE.Group();
    tree.position.set(50 + (i % 3) * 3.5, 0, -2 + i * 2.8);
    tree.scale.setScalar(1.5);
    const trunk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.3, 0.45, 3.0, 6)), trunkMat);
    trunk.position.y = 1.5;
    tree.add(trunk);
    for (let tier = 0; tier < 3; tier++) {
      const cone = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(2.3 - tier * 0.5, 2.2, 7)), leafMat);
      cone.position.y = 3.4 + tier * 1.4;
      tree.add(cone);
    }
    root.add(tree);
  }

  // --- Landmark : arche de glace du nord ---
  const iceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9fd4e8,
      roughness: 0.25,
      metalness: 0.15,
      flatShading: true,
      emissive: 0x1a3a55,
      emissiveIntensity: 0.35,
    }),
  );
  addBox(root, iceMat, -23.5, 3.2, -60, 2.4, 6.4, 2.4, true);
  addBox(root, iceMat, -16.5, 3.2, -60, 2.4, 6.4, 2.4, true);
  addBox(root, iceMat, -20, 6.9, -60, 9.4, 1.8, 2.6, true);
  // glaçons suspendus
  for (let i = 0; i < 4; i++) {
    const icicle = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.3, 1.4 + (i % 2) * 0.7, 5)), iceMat);
    icicle.position.set(-22.6 + i * 1.7, 5.4, -60);
    icicle.rotation.x = Math.PI;
    root.add(icicle);
  }

  // --- Landmark : plateau de l'observatoire (nord-est) ---
  const plateau = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(10, 13, 12, 9)), rockMat);
  plateau.position.set(45, 6, -42);
  plateau.castShadow = true;
  plateau.receiveShadow = true;
  root.add(plateau);
  // ruine au sommet : colonnade brisée visible de loin
  const columnMat = trackMat(makeTiledMaterial(tex.castleStone, 1.5, 1.5, 0xc8c2d4));
  for (let i = 0; i < 5; i++) {
    const col = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.55, 0.65, 3.2 + (i % 2) * 1.6, 6)), columnMat);
    const a = (i / 5) * Math.PI * 2;
    col.position.set(45 + Math.cos(a) * 4.5, 13.2 + (i % 2) * 0.8, -42 + Math.sin(a) * 4.5);
    col.castShadow = true;
    root.add(col);
  }

  // --- Éboulement du col sud (destructible) ---
  const destructibles = buildPhDestructibles();
  for (const d of destructibles) {
    const g = new THREE.Group();
    g.position.set(d.center.x - PH_OFFSET_X, 0, d.center.z);
    const count = 7;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const r = new THREE.Mesh(
        trackGeo(new THREE.IcosahedronGeometry(1.1 + (i % 3) * 0.5, 0)),
        rockMat,
      );
      r.position.set(Math.cos(a) * 1.6, 0.8 + (i % 3) * 1.1, Math.sin(a) * 1.2);
      r.rotation.set(i * 0.7, i * 1.3, i * 0.4);
      r.castShadow = true;
      g.add(r);
    }
    root.add(g);
    destructibleMeshes.set(d.id, g);
  }

  // --- Brasero checkpoint des plaines (à la sortie de la tour) ---
  const brazier = createBrazierModel(tex, true);
  brazier.position.set(2.5, 0, -18);
  brazier.traverse((c) => {
    if (c instanceof THREE.Mesh) disposables.push(c.geometry as unknown as { dispose: () => void });
  });
  root.add(brazier);
  if (brazier.userData.flameGroup) {
    brazier.userData.flameGroup.traverse((f: THREE.Object3D) => flameMeshes.push(f));
  }
  if (brazier.userData.light) {
    torchLights.push(brazier.userData.light);
  }

  return {
    root,
    colliders: buildPhColliders(),
    interactables: buildPhInteractables(),
    enemySpawns: buildPhEnemySpawns(),
    hazardVolumes: buildPhHazardVolumes(),
    destructibles,
    discoverySpots: buildPhDiscoverySpots(),
    destructibleMeshes,
    doorMeshes,
    pickupMeshes,
    flameMeshes,
    torchLights,
    disposables,
  };
}

/**
 * Variante sans meshes procéduraux : données pures + root vide.
 * Les visuels sont fournis par les GLB Blender via loadPhGlbWorld,
 * qui injecte les meshes dynamiques dans les maps de cette structure.
 */
export function buildPhDataOnly(scene: THREE.Scene): BuiltPhWorld {
  const root = new THREE.Group();
  root.position.set(PH_OFFSET_X, 0, 0);
  scene.add(root);
  return {
    root,
    colliders: buildPhColliders(),
    interactables: buildPhInteractables(),
    enemySpawns: buildPhEnemySpawns(),
    hazardVolumes: buildPhHazardVolumes(),
    destructibles: buildPhDestructibles(),
    discoverySpots: buildPhDiscoverySpots(),
    destructibleMeshes: new Map<string, THREE.Group>(),
    doorMeshes: new Map<string, THREE.Object3D>(),
    pickupMeshes: new Map<string, THREE.Object3D>(),
    flameMeshes: [],
    torchLights: [],
    disposables: [],
  };
}

export function disposePhWorld(scene: THREE.Scene, world: BuiltPhWorld) {
  scene.remove(world.root);
  for (const d of world.disposables) {
    d.dispose();
  }
}
