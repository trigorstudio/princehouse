import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { BuiltPhWorld } from './phBuilder';
import { PH_TOWER } from './phLayout';

/**
 * Charge les meshes du monde Prince House exportés depuis Blender
 * (public/assets/env/ph_*.glb, générés par tools/ph_blender_gen.py).
 * Les GLB sont en coordonnées LOCALES monde (y-up après conversion glTF) :
 * ils sont ajoutés dans phWorld.root, déjà positionné à +1000 en X.
 *
 * Contrats dynamiques :
 *  - objets nommés `destr_<id>` → destructibleMeshes (visibilité togglée à la destruction)
 *  - flammes (bougie, brasero) ajoutées en procédural car animées
 */
export async function loadPhGlbWorld(phWorld: BuiltPhWorld): Promise<void> {
  const loader = new GLTFLoader();
  const files = ['ph_tower.glb', 'ph_plains.glb', 'ph_decor.glb', 'ph_dynamic.glb', 'ph_mine.glb', 'ph_mountains.glb', 'ph_tomb.glb', 'ph_forest.glb', 'ph_temple.glb', 'ph_volcano.glb', 'ph_bridge.glb', 'ph_ruins.glb', 'ph_swamp.glb', 'ph_ice.glb'];

  const results = await Promise.all(
    files.map(
      (f) =>
        new Promise<THREE.Group | null>((resolve) => {
          loader.load(
            `assets/env/${f}`,
            (gltf) => resolve(gltf.scene),
            undefined,
            (err) => {
              console.warn(`[ph] GLB manquant ou invalide: ${f}`, err);
              resolve(null);
            },
          );
        }),
    ),
  );

  for (const glbScene of results) {
    if (!glbScene) continue;
    glbScene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        // style PS1 : flat shading sur les matériaux importés
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          m.side = THREE.DoubleSide;
          if (m instanceof THREE.MeshStandardMaterial) {
            m.flatShading = true;
            // look PS1 : textures pixelisées (NearestFilter), pas de mipmaps flous
            for (const tex of [m.map, m.emissiveMap]) {
              if (tex) {
                tex.magFilter = THREE.NearestFilter;
                tex.minFilter = THREE.NearestFilter;
                tex.generateMipmaps = false;
                tex.needsUpdate = true;
              }
            }
            m.needsUpdate = true;
          }
        }
      }
      if (obj.name.startsWith('destr_')) {
        const id = obj.name.slice('destr_'.length);
        phWorld.destructibleMeshes.set(id, obj as THREE.Group);
      }
      if (obj.name.startsWith('item_')) {
        const id = obj.name.slice('item_'.length);
        phWorld.pickupMeshes.set(id, obj);
      }
      if (obj.name.startsWith('door_')) {
        const id = obj.name.slice('door_'.length);
        phWorld.doorMeshes.set(id, obj);
      }
    });
    phWorld.root.add(glbScene);
  }

  // --- Flammes procédurales (animées) : bougie chambre + brasero checkpoint ---
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffb84d });
  const zmin = PH_TOWER.cz - 6;
  const candleFlame = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), flameMat);
  candleFlame.position.set(-4.4, PH_TOWER.bedroomFloorY + 1.35, zmin + 1.6);
  phWorld.root.add(candleFlame);
  phWorld.flameMeshes.push(candleFlame);

  const candleLight = new THREE.PointLight(0xffa04d, 2.2, 9, 1.6);
  candleLight.position.set(-4.2, PH_TOWER.bedroomFloorY + 1.7, zmin + 1.8);
  phWorld.root.add(candleLight);
  phWorld.torchLights.push(candleLight);

  const brazierFlame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.8, 6), new THREE.MeshBasicMaterial({ color: 0xff9030 }));
  brazierFlame.position.set(0, 1.6, -18);
  phWorld.root.add(brazierFlame);
  phWorld.flameMeshes.push(brazierFlame);
  const brazierLight = new THREE.PointLight(0xff8030, 2.6, 12, 1.5);
  brazierLight.position.set(0, 2.2, -18);
  phWorld.root.add(brazierLight);
  phWorld.torchLights.push(brazierLight);

  // --- Lumières des lanternes de la mine + brasero de la galerie ---
  const lanternSpots: Array<[number, number, number]> = [
    [-89.5, -1.0, -4],
    [-106, -2.0, -2],
    [-134, -4.0, -3],
  ];
  for (const [lx, ly, lz] of lanternSpots) {
    const l = new THREE.PointLight(0xffa848, 2.4, 11, 1.4);
    l.position.set(lx, ly, lz);
    phWorld.root.add(l);
    phWorld.torchLights.push(l);
  }
  // brasero checkpoint de la mine (galerie, x-99 z2) — flamme + lumière
  const mineBrazierFlame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.8, 6), new THREE.MeshBasicMaterial({ color: 0xff9030 }));
  mineBrazierFlame.position.set(-99, -3.6, 2);
  phWorld.root.add(mineBrazierFlame);
  phWorld.flameMeshes.push(mineBrazierFlame);
  const mineBrazierLight = new THREE.PointLight(0xff8030, 2.6, 12, 1.5);
  mineBrazierLight.position.set(-99, -3.2, 2);
  phWorld.root.add(mineBrazierLight);
  phWorld.torchLights.push(mineBrazierLight);

  // sceau rougeoyant sur la porte du sanctuaire — disparaît à la mort du démon
  const demonSeal = new THREE.Mesh(
    new THREE.PlaneGeometry(8.4, 9.5),
    new THREE.MeshBasicMaterial({ color: 0xff2a10, transparent: true, opacity: 0.42, side: THREE.DoubleSide }),
  );
  demonSeal.name = 'ph_demon_seal';
  demonSeal.position.set(0, -8, -197);
  phWorld.root.add(demonSeal);

  // --- Cierges du tombeau (lumières chaudes) ---
  const tombCandles: Array<[number, number, number]> = [
    [38.8, -5.8, 116], [57.2, -5.8, 116], [38.8, -5.8, 132], [57.2, -5.8, 132], [48, -5.2, 148],
  ];
  for (const [cx, cy, cz] of tombCandles) {
    const l = new THREE.PointLight(0xffb060, 2.0, 10, 1.4);
    l.position.set(cx, cy, cz);
    phWorld.root.add(l);
    phWorld.torchLights.push(l);
  }
  // lumière du brasero du tombeau
  const tombBrazierLight = new THREE.PointLight(0xff8030, 2.4, 11, 1.5);
  tombBrazierLight.position.set(42, -5.6, 118);
  phWorld.root.add(tombBrazierLight);
  phWorld.torchLights.push(tombBrazierLight);
  const tombBrazierFlame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.8, 6), new THREE.MeshBasicMaterial({ color: 0xff9030 }));
  tombBrazierFlame.position.set(42, -6.0, 118);
  phWorld.root.add(tombBrazierFlame);
  phWorld.flameMeshes.push(tombBrazierFlame);

  // --- Lueur de la lave volcanique + brasero du volcan ---
  const lavaGlow1 = new THREE.PointLight(0xff5010, 3.2, 26, 1.2);
  lavaGlow1.position.set(88, -3.5, 104);
  phWorld.root.add(lavaGlow1);
  phWorld.torchLights.push(lavaGlow1);
  const lavaGlow2 = new THREE.PointLight(0xff6020, 2.4, 18, 1.2);
  lavaGlow2.position.set(80, -3.5, 98);
  phWorld.root.add(lavaGlow2);
  phWorld.torchLights.push(lavaGlow2);
  const vcBrazierLight = new THREE.PointLight(0xff8030, 2.4, 11, 1.5);
  vcBrazierLight.position.set(58, 4.5, 103);
  phWorld.root.add(vcBrazierLight);
  phWorld.torchLights.push(vcBrazierLight);
  const vcBrazierFlame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.8, 6), new THREE.MeshBasicMaterial({ color: 0xff9030 }));
  vcBrazierFlame.position.set(58, 3.9, 103);
  phWorld.root.add(vcBrazierFlame);
  phWorld.flameMeshes.push(vcBrazierFlame);

  // --- Colliders automatiques du decor : chaque mesh visible devient solide ---
  // Sautes : structures existantes (collider_id), items/destructibles/portes (logique dediee),
  // eau/ciel/chemins plats, fog gate (traversable par design), petits decals (< 0.45m de haut).
  phWorld.root.updateMatrixWorld(true);
  const existing = new Set(phWorld.colliders.map((c) => c.id));
  // Meshes dynamiques exclus : destructibles (brisables), portes, pickups — sinon murs invisibles apres destruction
  const dynamicRoots = new Set<THREE.Object3D>();
  for (const [, m] of phWorld.destructibleMeshes) dynamicRoots.add(m);
  for (const [, m] of phWorld.doorMeshes) dynamicRoots.add(m);
  for (const [, m] of phWorld.pickupMeshes) dynamicRoots.add(m);
  const isDynamicPart = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (dynamicRoots.has(cur)) return true;
      cur = cur.parent;
    }
    return false;
  };
  const skipName = /water|ocean|foam|sky|fog|veil|flame|letter|_note|foggate|world_heart|redveil|demon_seal/i;
  const bbox = new THREE.Box3();
  const size = new THREE.Vector3();
  let autoCount = 0;
  phWorld.root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.userData.collider_id) return;
    const name = obj.name || '';
    if (name.startsWith('item_') || name.startsWith('destr_') || name.startsWith('door_')) return;
    if (skipName.test(name)) return;
    if (isDynamicPart(obj)) return;
    bbox.setFromObject(obj);
    if (bbox.isEmpty()) return;
    bbox.getSize(size);
    // Seuil bas 0.12 : les meubles sont souvent en pieces fines (plateau 0.1m, pietement 0.4m).
    // La physique auto-step jusqu'a 0.45m — carpets/decals rasants restent franchissables.
    if (size.y < 0.12 || size.y > 120) return;
    // Meshes hauts (arbres...) : bbox resserree sur la partie BASSE (sous minY+2.3) —
    // un arbre ne bloque que par son tronc, pas par son feuillage (murs invisibles sinon)
    if (size.y > 2.6) {
      const posAttr = (obj as THREE.Mesh).geometry.getAttribute('position');
      if (posAttr) {
        const lowBox = new THREE.Box3();
        const v = new THREE.Vector3();
        const yCut = bbox.min.y + 2.3;
        for (let vi = 0; vi < posAttr.count; vi++) {
          v.fromBufferAttribute(posAttr, vi);
          obj.localToWorld(v);
          if (v.y <= yCut) lowBox.expandByPoint(v);
        }
        if (!lowBox.isEmpty()) {
          lowBox.max.y = bbox.max.y;
          const lowSize = new THREE.Vector3();
          lowBox.getSize(lowSize);
          if (lowSize.x > 0.05 && lowSize.z > 0.05) bbox.copy(lowBox);
        }
      }
    }
    // Rochers ronds != boites : la bbox d'une sphere/butte depasse largement le visible.
    // - gros elements (> 4m, buttes/collines) : pas de collider (sinon murs invisibles qui murent les passages)
    // - petits : bbox horizontale retrecie x0.75 vers le centre (epouse la forme ronde)
    const cx = (bbox.min.x + bbox.max.x) / 2;
    const cz = (bbox.min.z + bbox.max.z) / 2;
    // Petit decor (< 2.5m : meubles, cailloux) : bbox exacte. Gros (roches, buttes) : inscrit 0.45
    const widthXZ = Math.max(bbox.max.x - bbox.min.x, bbox.max.z - bbox.min.z);
    const shrink = widthXZ < 2.5 ? 1.0 : 0.45;
    const hx = (bbox.max.x - bbox.min.x) / 2 * shrink;
    const hz = (bbox.max.z - bbox.min.z) / 2 * shrink;
    bbox.min.x = cx - hx; bbox.max.x = cx + hx;
    bbox.min.z = cz - hz; bbox.max.z = cz + hz;
    const id = `auto_${name || 'mesh'}_${autoCount}`;
    if (existing.has(id)) return;
    phWorld.colliders.push({
      id,
      minX: bbox.min.x, maxX: bbox.max.x,
      minY: bbox.min.y, maxY: bbox.max.y,
      minZ: bbox.min.z, maxZ: bbox.max.z,
      solid: true,
    });
    autoCount++;
  });
  console.info(`[ph] ${autoCount} colliders de decor ajoutes automatiquement`);
}
