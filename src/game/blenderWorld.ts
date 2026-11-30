import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { WorldObjectEntry } from './worldBuilder';

export interface BlenderEnvironmentAsset {
  id: string;
  label: string;
  url: string;
}

export interface BlenderEnvironmentLoadResult {
  roots: THREE.Object3D[];
  terrainMeshes: THREE.Object3D[];
  worldObjects: WorldObjectEntry[];
  disposables: Array<{ dispose: () => void }>;
  errors: string[];
}

export const BLENDER_ENVIRONMENT_ASSETS: BlenderEnvironmentAsset[] = [
  { id: 'bridge', label: 'Pont & sentiers extérieurs', url: '/assets/env/env_bridge.glb' },
  { id: 'castle', label: 'Château', url: '/assets/env/env_castle.glb' },
  { id: 'wilds', label: 'Montagnes, marais & grotte', url: '/assets/env/env_wilds.glb' },
  { id: 'hell', label: 'Enfer', url: '/assets/env/env_hell.glb' },
  { id: 'expansion', label: 'Forêt & côte du phare', url: '/assets/env/env_expansion.glb' },
];

function formatWorldLabel(raw: string): string {
  return raw
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function prepareTexture(texture: THREE.Texture) {
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
}

function prepareMaterial(
  material: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  seen: Set<string>,
  seenTextures: Set<string>,
) {
  if (seen.has(material.uuid)) return;
  seen.add(material.uuid);
  material.side = THREE.DoubleSide;
  if ('flatShading' in material) {
    (material as THREE.MeshStandardMaterial).flatShading = true;
  }
  if (material instanceof THREE.MeshStandardMaterial) {
    for (const texture of [material.map, material.emissiveMap]) {
      if (!texture) continue;
      prepareTexture(texture);
      if (!seenTextures.has(texture.uuid)) {
        seenTextures.add(texture.uuid);
        disposables.push(texture);
      }
    }
    if (material.emissive.getHex() !== 0) {
      material.fog = false;
      material.emissiveIntensity = Math.max(material.emissiveIntensity, 1.2);
    }
    material.needsUpdate = true;
  }
  disposables.push(material);
}

export async function loadBlenderEnvironment(scene: THREE.Scene): Promise<BlenderEnvironmentLoadResult> {
  const loader = new GLTFLoader();
  const roots: THREE.Object3D[] = [];
  const terrainMeshes: THREE.Object3D[] = [];
  const worldObjects: WorldObjectEntry[] = [];
  const disposables: Array<{ dispose: () => void }> = [];
  const errors: string[] = [];
  const seenGeometries = new Set<string>();
  const seenMaterials = new Set<string>();
  const seenTextures = new Set<string>();

  const settled = await Promise.allSettled(
    BLENDER_ENVIRONMENT_ASSETS.map((asset) => loader.loadAsync(asset.url)),
  );

  settled.forEach((result, index) => {
    const asset = BLENDER_ENVIRONMENT_ASSETS[index];
    if (result.status === 'rejected') {
      errors.push(`${asset.id}: ${result.reason instanceof Error ? result.reason.message : String(result.reason)}`);
      return;
    }

    const root = result.value.scene;
    root.name = `blender_env_${asset.id}`;
    root.userData.environmentAssetId = asset.id;

    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.receiveShadow = true;
      obj.castShadow = true;
      terrainMeshes.push(obj);

      if (!seenGeometries.has(obj.geometry.uuid)) {
        seenGeometries.add(obj.geometry.uuid);
        disposables.push(obj.geometry);
      }
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const material of materials) {
        prepareMaterial(material, disposables, seenMaterials, seenTextures);
      }

      const colliderId = typeof obj.userData.collider_id === 'string' ? obj.userData.collider_id : undefined;
      if (colliderId) {
        const id = `blender_${colliderId}`;
        obj.userData.editorWorldId = id;
        worldObjects.push({
          id,
          label: `${asset.label} — ${formatWorldLabel(colliderId)}`,
          object: obj,
          basePos: { x: obj.position.x, y: obj.position.y, z: obj.position.z },
          colliderId,
        });
      }
    });

    scene.add(root);
    roots.push(root);
  });

  return { roots, terrainMeshes, worldObjects, disposables, errors };
}

export function disposeBlenderEnvironment(result: BlenderEnvironmentLoadResult) {
  for (const root of result.roots) {
    root.parent?.remove(root);
  }
  for (const disposable of result.disposables) {
    disposable.dispose();
  }
}
