import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/**
 * Kit d'armes authored dans Blender (tools/build_ph_weapons.py → weapons.glb).
 * Chaque racine du GLB porte le nom de l'arme: sword, mace, staff, shield,
 * pickaxe, raystaff, bow, boomerang, arrow.
 *
 * Conventions (après conversion glTF Y-up):
 *  - la poignée est à l'origine, l'arme pointe vers +Y
 *  - le bouclier fait face à +Z (vers le joueur)
 *  - la flèche pointe vers +Z (compatible avec Object3D.lookAt)
 */
export const WEAPON_KIT_URL = '/assets/weapons/weapons.glb';

export type WeaponKitName =
  | 'sword'
  | 'excalibur'
  | 'mace'
  | 'staff'
  | 'shield'
  | 'pickaxe'
  | 'raystaff'
  | 'bow'
  | 'boomerang'
  | 'arrow';

const templates = new Map<string, THREE.Object3D>();
let ready = false;
let loading: Promise<boolean> | null = null;

/** Noms Blender des gemmes animées (`rotation.y` dans engine.update). */
export const ORB_NODE: Record<string, string> = {
  staff: 'staff_orb',
  raystaff: 'ray_orb',
};

function prepare(root: THREE.Object3D) {
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!(mesh as THREE.Mesh).isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    const source = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const cloned = source.map((material) => {
      const mat = (material as THREE.MeshStandardMaterial).clone();
      mat.flatShading = true;
      mat.needsUpdate = true;
      return mat;
    });
    mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0];
  });
}

/** Charge le kit une seule fois. Résout `true` quand les templates sont prêts. */
export function ensureWeaponKit(): Promise<boolean> {
  if (ready) return Promise.resolve(true);
  if (loading) return loading;
  loading = new Promise<boolean>((resolve) => {
    new GLTFLoader().load(
      WEAPON_KIT_URL,
      (gltf) => {
        for (const child of [...gltf.scene.children]) {
          prepare(child);
          templates.set(child.name, child);
        }
        ready = templates.has('sword');
        if (!ready) console.warn('[weaponKit] GLB chargé sans racine "sword"');
        resolve(ready);
      },
      undefined,
      (error) => {
        console.warn('[weaponKit] échec du chargement', error);
        resolve(false);
      },
    );
  });
  return loading;
}

export function isWeaponKitReady(): boolean {
  return ready;
}

/** Clone indépendant d'une arme (géométries/matériaux partagés). */
export function createWeaponObject(name: WeaponKitName): THREE.Object3D | null {
  const template = templates.get(name);
  if (!template) return null;
  const clone = template.clone(true);
  clone.position.set(0, 0, 0);
  clone.rotation.set(0, 0, 0);
  clone.scale.set(1, 1, 1);
  return clone;
}

/** Recadrage FPS par arme (le modèle est centré sur la poignée). */
const FRAMING: Record<string, { scale: number; offset: [number, number, number]; rotY?: number }> = {
  sword: { scale: 0.9, offset: [0, 0.03, -0.05] },
  excalibur: { scale: 0.78, offset: [0, 0.04, -0.02] },
  mace: { scale: 0.92, offset: [0, 0.02, -0.04] },
  staff: { scale: 0.9, offset: [0, 0.02, -0.05] },
  // bouclier retourné : le joueur voit le dos (poignée + attaches)
  shield: { scale: 0.55, offset: [0.015, -0.02, 0.0], rotY: Math.PI },
  pickaxe: { scale: 0.95, offset: [0, 0.0, -0.03] },
  raystaff: { scale: 0.9, offset: [0, 0.02, -0.05] },
  // arc : ventre vers -Z (avant), corde vers le joueur — orientation FPS classique
  bow: { scale: 0.92, offset: [0, 0.0, 0.0], rotY: Math.PI / 2 },
  boomerang: { scale: 1.0, offset: [0, 0, 0] },
  arrow: { scale: 1.0, offset: [0, 0, 0] },
};

/**
 * Remplace le contenu d'un rig de vue par le mesh Blender.
 * Conserve la position/rotation animées par engine.
 */
export function swapRigMesh(rig: THREE.Object3D, name: WeaponKitName): boolean {
  const model = createWeaponObject(name);
  if (!model) return false;
  const framing = FRAMING[name];
  model.scale.setScalar(framing.scale);
  model.position.set(framing.offset[0], framing.offset[1], framing.offset[2]);
  model.rotation.y = framing.rotY ?? 0;
  rig.clear();
  rig.add(model);
  const orbName = ORB_NODE[name];
  if (orbName) {
    const orb = model.getObjectByName(orbName);
    if (orb) rig.userData.orb = orb;
  }
  return true;
}
