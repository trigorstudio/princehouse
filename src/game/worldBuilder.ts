import * as THREE from 'three';
import type { Ps1Textures } from './textures';
import {
  createBackBookshelfModel,
  createBoulderClusterModel,
  createBrazierModel,
  createChestModel,
  createHellRelicModel,
  createLeverModel,
  createMacePedestalModel,
  createTableAndNoteModel,
} from './models';
import { BOOK_SLOTS, HELL_ISLANDS, buildWorldColliders } from './worldLayout';
import type { AabbBox } from './types';

export interface WorldObjectEntry {
  id: string;
  label: string;
  object: THREE.Object3D;
  basePos: { x: number; y: number; z: number };
  colliderId?: string;
}

export interface BuiltWorld {
  colliders: AabbBox[];
  drawbridgePivot: THREE.Group;
  leverGroup: THREE.Group;
  chestGroup: THREE.Group;
  bouldersGroup: THREE.Group;
  bossSealMesh: THREE.Mesh;
  bridgeBrazier: THREE.Group;
  courtyardBrazier: THREE.Group;
  campfire?: THREE.Group;
  campfireBrazier?: THREE.Group;
  forestChest?: THREE.Group;
  macePedestal: THREE.Group;
  bookMeshes: Map<string, THREE.Mesh>;
  hellRelic: THREE.Group;
  lavaMesh: THREE.Mesh;
  swampWaterMesh: THREE.Mesh;
  flameMeshes: THREE.Object3D[];
  torchLights: THREE.PointLight[];
  terrainMeshes: THREE.Object3D[];
  worldObjects: WorldObjectEntry[];
  skyboxMesh: THREE.Mesh;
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

export function buildWorldCoreScene(scene: THREE.Scene, tex: Ps1Textures): BuiltWorld {
  const colliders = buildWorldColliders();
  const disposables: Array<{ dispose: () => void }> = [];
  const flameMeshes: THREE.Object3D[] = [];
  const torchLights: THREE.PointLight[] = [];
  const terrainMeshes: THREE.Object3D[] = [];
  const worldObjects: WorldObjectEntry[] = [];
  let worldObjSeq = 0;

  const registerWorldObject = (
    object: THREE.Object3D,
    label: string,
    customId?: string,
    colliderId?: string,
  ) => {
    const id = customId ?? `world_obj_${++worldObjSeq}`;
    object.userData.editorWorldId = id;
    object.traverse((c) => {
      c.userData.editorWorldId = id;
    });
    worldObjects.push({
      id,
      label,
      object,
      basePos: { x: object.position.x, y: object.position.y, z: object.position.z },
      colliderId,
    });
    return id;
  };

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

  const woodMat = trackMat(makeTiledMaterial(tex.woodPlanks, 2, 2, 0xffffff, 0.82));
  const swampWaterMat = trackMat(makeTiledMaterial(tex.swampWater, 6, 6, 0xffffff, 0.25, 0.1));
  const lavaMat = trackMat(makeTiledMaterial(tex.lava, 12, 12, 0xffffff, 0.4, 0.0));
  const ironMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b404a, roughness: 0.4, metalness: 0.8, flatShading: true }),
  );

  const moonMesh = new THREE.Mesh(
    trackGeo(new THREE.IcosahedronGeometry(3.8, 0)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xe6dec8, fog: false })),
  );
  moonMesh.position.set(-28, 34, -105);
  scene.add(moonMesh);

  const addWallTorch = (x: number, y: number, z: number, withLight = false, index = 0) => {
    const torchGroup = new THREE.Group();
    torchGroup.position.set(x, y, z);
    const bracket = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.05, 0.04, 0.5, 5)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.8, flatShading: true })),
    );
    torchGroup.add(bracket);
    const flame = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.14, 0.38, 4)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xff9429,
          emissive: 0xff5a00,
          emissiveIntensity: 1.8,
          flatShading: true,
        }),
      ),
    );
    flame.position.set(0, 0.35, 0);
    torchGroup.add(flame);
    flameMeshes.push(flame);
    if (withLight) {
      const pl = new THREE.PointLight(0xff7d26, 2.6, 15, 1.6);
      pl.position.set(0, 0.45, 0);
      torchGroup.add(pl);
      torchLights.push(pl);
    }
    scene.add(torchGroup);
    registerWorldObject(torchGroup, 'Torche murale', `world_torch_${index}`);
  };

  const torchSpecs: Array<[number, number, number, boolean]> = [
    [-3.8, 1.3, -10, false], [3.8, 1.3, -10, false],
    [-4.0, 1.4, -14.5, false], [-4.0, 1.4, -19.5, false],
    [4.0, 1.4, -18.4, false], [4.0, 1.4, -23.0, false],
    [-3.8, 1.3, 12, false], [3.8, 1.3, 12, false],
    [6.2, 1.5, -21.0, false], [13.3, 1.8, -22.5, false],
    [18.5, 2.5, -29.0, false], [18.8, 3.0, -35.2, true],
    [-7.5, 1.2, -17.5, false], [-18.0, 1.3, -24.5, false],
    [-32.8, 1.4, -36.0, false], [-32.8, 1.4, -56.0, false],
    [-32.5, 1.5, -78.0, false], [-16.0, 1.6, -91.2, false],
    [-4.2, 1.6, -91.2, false], [-4.2, 2.8, -33.2, false],
    [4.2, 2.8, -33.2, false], [-4.2, 2.8, -59.2, true],
    [4.2, 2.8, -59.2, false], [-22.0, 2.4, -53.5, true],
    [22.0, 2.4, -53.0, true],
  ];
  torchSpecs.forEach(([x, y, z, light], i) => addWallTorch(x, y, z, light, i));

  const drawbridgePivot = new THREE.Group();
  drawbridgePivot.position.set(0, 0, -32);
  const dbMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.6, 0.45, 8.0)), woodMat);
  dbMesh.position.set(0, -0.225, 4.0);
  dbMesh.receiveShadow = true;
  dbMesh.castShadow = true;
  drawbridgePivot.add(dbMesh);
  terrainMeshes.push(dbMesh);
  const barL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.25, 0.55, 8.0)), ironMat);
  barL.position.set(-3.5, -0.2, 4.0);
  drawbridgePivot.add(barL);
  const barR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.25, 0.55, 8.0)), ironMat);
  barR.position.set(3.5, -0.2, 4.0);
  drawbridgePivot.add(barR);
  const graffitiMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: tex.evilSmileGraffiti,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  const graffitiMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4.6, 3.8)), graffitiMat);
  graffitiMesh.position.set(0, -0.465, 4.4);
  graffitiMesh.rotation.x = Math.PI / 2;
  drawbridgePivot.add(graffitiMesh);
  drawbridgePivot.rotation.x = -Math.PI * 0.47;
  scene.add(drawbridgePivot);
  registerWorldObject(drawbridgePivot, 'Pont-Levis & Graffiti', 'world_drawbridge');

  const leverGroup = createLeverModel(tex);
  leverGroup.position.set(17.5, 1.3, -34.8);
  scene.add(leverGroup);
  registerWorldObject(leverGroup, 'Levier du Pont-Levis', 'world_lever');

  const leverBeacon = new THREE.Mesh(
    trackGeo(new THREE.OctahedronGeometry(0.45, 0)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff5522,
        emissive: 0xff3300,
        emissiveIntensity: 1.8,
        flatShading: true,
      }),
    ),
  );
  leverBeacon.position.set(17.5, 3.6, -35.8);
  scene.add(leverBeacon);
  flameMeshes.push(leverBeacon);
  registerWorldObject(leverBeacon, 'Balise du Levier', 'world_lever_beacon');

  const bridgeBrazier = createBrazierModel(tex, true);
  bridgeBrazier.position.set(-2.5, 0, 0);
  scene.add(bridgeBrazier);
  flameMeshes.push(bridgeBrazier.userData.flameGroup);
  registerWorldObject(bridgeBrazier, 'Brasero du Pont', 'world_brazier_bridge', 'bridge_brazier_col');

  const courtyardBrazier = createBrazierModel(tex, false);
  courtyardBrazier.position.set(-5.5, 0, -40);
  scene.add(courtyardBrazier);
  flameMeshes.push(courtyardBrazier.userData.flameGroup);
  registerWorldObject(courtyardBrazier, 'Brasero du Château', 'world_brazier_courtyard', 'courtyard_brazier_col');

  const macePedestal = createMacePedestalModel(tex);
  macePedestal.position.set(-1.8, 0.45, -89.5);
  scene.add(macePedestal);
  registerWorldObject(macePedestal, 'Autel de la Massue', 'world_mace_pedestal', 'mace_shrine_pedestal');

  const bossSealMesh = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(6.2, 4.4, 0.35)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x992020,
        emissive: 0x660a0a,
        emissiveIntensity: 0.9,
        transparent: true,
        opacity: 0.72,
        flatShading: true,
      }),
    ),
  );
  bossSealMesh.position.set(0, 2.2, -59.7);
  scene.add(bossSealMesh);

  const tableAndNote = createTableAndNoteModel(tex);
  tableAndNote.position.set(-22.0, 0, -46.0);
  scene.add(tableAndNote);
  registerWorldObject(tableAndNote, 'Table & Feuille', 'world_table_note', 'bedroom_table');

  const { group: backShelf, bookMeshes } = createBackBookshelfModel(tex, BOOK_SLOTS);
  scene.add(backShelf);
  registerWorldObject(backShelf, 'Bibliothèque Secrète', 'world_library_bookshelf', 'library_back_shelf');

  const chestGroup = createChestModel(tex);
  chestGroup.position.set(0, 4.5, -77.4);
  scene.add(chestGroup);
  registerWorldObject(chestGroup, 'Coffre au Trésor', 'world_upper_chest', 'upper_chest_box');
  const campfire = new THREE.Group();
  const logMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4a3220, roughness: 0.95, flatShading: true }));
  for (let i = 0; i < 4; i++) {
    const log = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.09, 0.11, 1.5, 5)), logMat);
    const a = (i / 4) * Math.PI;
    log.position.set(Math.cos(a) * 0.32, 0.22, Math.sin(a) * 0.32);
    log.rotation.set(Math.cos(a) * 0.9, 0, Math.sin(a) * 0.9 + Math.PI / 2);
    campfire.add(log);
  }
  const campfireFlame = new THREE.Group();
  const flameCore = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.28, 0.85, 6)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xff8830 })),
  );
  flameCore.position.y = 0.55;
  campfireFlame.add(flameCore);
  const campfireLight = new THREE.PointLight(0xff7733, 0, 9, 1.6);
  campfireLight.position.y = 1.1;
  campfire.add(campfireFlame, campfireLight);
  campfireFlame.visible = false;
  campfire.userData.flameGroup = campfireFlame;
  campfire.userData.light = campfireLight;
  campfire.position.set(47, 0.05, 92);
  scene.add(campfire);
  flameMeshes.push(campfireFlame);
  registerWorldObject(campfire, 'Feu de Camp', 'world_campfire', 'campfire_col');

  const campfireBrazier = createBrazierModel(tex, true);
  campfireBrazier.position.set(44, 0, 92);
  scene.add(campfireBrazier);
  flameMeshes.push(campfireBrazier.userData.flameGroup);
  registerWorldObject(campfireBrazier, 'Brasero du Camp', 'world_campfire_brazier', 'campfire_brazier_col');

  const forestChest = createChestModel(tex);
  forestChest.position.set(-61, 3.6, 134.5);
  forestChest.rotation.y = Math.PI;
  scene.add(forestChest);
  registerWorldObject(forestChest, 'Coffre de la Foret', 'world_forest_chest', 'forest_chest_box');


  const bouldersGroup = createBoulderClusterModel(tex);
  bouldersGroup.position.set(0, 0, 38.5);
  scene.add(bouldersGroup);
  registerWorldObject(bouldersGroup, 'Gros Rochers', 'world_boulders', 'mountain_blocking_boulders');

  const swampWaterMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(36, 26)), swampWaterMat);
  swampWaterMesh.rotation.x = -Math.PI / 2;
  swampWaterMesh.position.set(0, -0.22, 63);
  scene.add(swampWaterMesh);

  lavaMat.emissive = new THREE.Color(0xd93008);
  lavaMat.emissiveIntensity = 0.85;
  const lavaMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(48, 48)), lavaMat);
  lavaMesh.rotation.x = -Math.PI / 2;
  lavaMesh.position.set(0, -220.45, 88.5);
  scene.add(lavaMesh);

  const hellLight = new THREE.PointLight(0xff4411, 5.5, 45, 1.2);
  hellLight.position.set(0, -210, 88);
  scene.add(hellLight);

  const hellRelic = createHellRelicModel(tex);
  hellRelic.position.set(0, -219.6, 130);
  scene.add(hellRelic);

  const skyGeo = trackGeo(new THREE.BoxGeometry(240, 240, 240));
  const skyMats = tex.skyboxFaces.map((faceTex) => {
    const mat = new THREE.MeshBasicMaterial({
      map: faceTex,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
      depthTest: true,
    });
    disposables.push(mat);
    return mat;
  });
  const skyboxMesh = new THREE.Mesh(skyGeo, skyMats);
  skyboxMesh.renderOrder = -10;
  skyboxMesh.frustumCulled = false;
  scene.add(skyboxMesh);

  return {
    colliders,
    drawbridgePivot,
    leverGroup,
    chestGroup,
    bouldersGroup,
    bossSealMesh,
    bridgeBrazier,
    courtyardBrazier,
    campfire,
    campfireBrazier,
    forestChest,
    macePedestal,
    bookMeshes,
    hellRelic,
    lavaMesh,
    swampWaterMesh,
    flameMeshes,
    torchLights,
    terrainMeshes,
    worldObjects,
    skyboxMesh,
    disposables,
  };
}

export function buildWorldScene(scene: THREE.Scene, tex: Ps1Textures): BuiltWorld {
  const colliders = buildWorldColliders();
  const disposables: Array<{ dispose: () => void }> = [];
  const flameMeshes: THREE.Object3D[] = [];
  const torchLights: THREE.PointLight[] = [];
  const terrainMeshes: THREE.Object3D[] = [];
  const worldObjects: WorldObjectEntry[] = [];
  let worldObjSeq = 0;

  const registerWorldObject = (
    object: THREE.Object3D,
    label: string,
    customId?: string,
    colliderId?: string,
  ) => {
    const id = customId ?? `world_obj_${++worldObjSeq}`;
    object.userData.editorWorldId = id;
    object.traverse((c) => {
      c.userData.editorWorldId = id;
    });
    worldObjects.push({
      id,
      label,
      object,
      basePos: { x: object.position.x, y: object.position.y, z: object.position.z },
      colliderId,
    });
    return id;
  };

  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    if ('map' in m && m.map && m.map !== tex.castleStone && m.map !== tex.bridgeCobble) {
      disposables.push(m.map as THREE.Texture);
    }
    return m;
  };

  const stoneMat = trackMat(makeTiledMaterial(tex.castleStone, 2, 2));
  const cobbleMat = trackMat(makeTiledMaterial(tex.bridgeCobble, 2, 8));
  const woodMat = trackMat(makeTiledMaterial(tex.woodPlanks, 2, 2, 0xffffff, 0.82));
  const carpetMat = trackMat(makeTiledMaterial(tex.crimsonCarpet, 1, 4, 0xffffff, 0.92));
  const mountainMat = trackMat(makeTiledMaterial(tex.mountainRock, 3, 3, 0xffffff, 0.92));
  const mudMat = trackMat(makeTiledMaterial(tex.swampMud, 3, 3, 0xffffff, 0.95));
  const obsidianMat = trackMat(makeTiledMaterial(tex.obsidian, 2, 2, 0xffffff, 0.55, 0.35));

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    receiveShadow = true,
    castShadow = false,
    label = 'Bloc du monde',
    colliderId?: string,
  ) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    disposables.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = receiveShadow;
    mesh.castShadow = castShadow;
    scene.add(mesh);
    terrainMeshes.push(mesh);
    registerWorldObject(mesh, label, undefined, colliderId);
    return mesh;
  };

  const addWallTorch = (x: number, y: number, z: number, withLight = false) => {
    const torchGroup = new THREE.Group();
    torchGroup.position.set(x, y, z);

    const bracket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.04, 0.5, 5),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.8, flatShading: true })),
    );
    torchGroup.add(bracket);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.14, 0.38, 4),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xff9429,
          emissive: 0xff5a00,
          emissiveIntensity: 1.8,
          flatShading: true,
        }),
      ),
    );
    flame.position.set(0, 0.35, 0);
    torchGroup.add(flame);
    flameMeshes.push(flame);

    if (withLight) {
      const pl = new THREE.PointLight(0xff7d26, 2.6, 15, 1.6);
      pl.position.set(0, 0.45, 0);
      torchGroup.add(pl);
      torchLights.push(pl);
    }
    scene.add(torchGroup);
    registerWorldObject(torchGroup, 'Torche murale');
  };

  // =========================================================================
  // 1. GRAND BRIDGE, TWILIGHT SKY & ABYSS PILLARS
  // =========================================================================
  // Moon & distant PS1 star specks high in the northern sky
  const moonMesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(3.8, 0),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xe6dec8,
        fog: false,
      }),
    ),
  );
  moonMesh.position.set(-28, 34, -105);
  scene.add(moonMesh);

  addBox(8, 2, 48, 0, -1, 0, cobbleMat, true, false);
  // Bridge support piers plunging into fog
  for (let pz = -20; pz <= 20; pz += 10) {
    addBox(2.2, 28, 2.4, -3.2, -16, pz, stoneMat, false, false);
    addBox(2.2, 28, 2.4, 3.2, -16, pz, stoneMat, false, false);
  }
  // Massive Castle & Cliff Rock Foundation so castle never appears floating
  addBox(60, 26, 56, 0, -15, -59, stoneMat, false, false);
  addBox(16, 26, 22, 13.0, -15, -28, mountainMat, false, false);
  // Bridge parapets (West opens at z: -19.5..-14.5 for West detour; East opens at z: -23.0..-18.4 for lever)
  addBox(0.7, 1.0, 4.5, -4.05, 0.5, -21.75, stoneMat, true, true, 'Parapet Ouest Nord', 'bridge_rail_west_north');
  addBox(0.7, 1.0, 38.5, -4.05, 0.5, 4.75, stoneMat, true, true, 'Parapet Ouest Sud', 'bridge_rail_west_south');
  addBox(0.7, 1.0, 1.0, 4.05, 0.5, -23.5, stoneMat, true, true, 'Parapet Est Nord', 'bridge_rail_east_north');
  addBox(0.7, 1.0, 42.4, 4.05, 0.5, 2.8, stoneMat, true, true, 'Parapet Est Sud', 'bridge_rail_east_south');

  // Bridge torches (including beacon torches framing both West and East jump gaps)
  addWallTorch(-3.8, 1.3, -10, false);
  addWallTorch(3.8, 1.3, -10, false);
  addWallTorch(-4.0, 1.4, -14.5, false);
  addWallTorch(-4.0, 1.4, -19.5, false);
  addWallTorch(4.0, 1.4, -18.4, false);
  addWallTorch(4.0, 1.4, -23.0, false);
  addWallTorch(-3.8, 1.3, 12, false);
  addWallTorch(3.8, 1.3, 12, false);

  // Checkpoint 1: Bridge Brazier (active from start)
  const bridgeBrazier = createBrazierModel(tex, true);
  bridgeBrazier.position.set(-2.5, 0, 0);
  scene.add(bridgeBrazier);
  flameMeshes.push(bridgeBrazier.userData.flameGroup);
  registerWorldObject(bridgeBrazier, 'Brasero du Pont', 'world_brazier_bridge', 'bridge_brazier_col');

  // =========================================================================
  // 2. DRAWBRIDGE & SIDE CLIFF PATH TO LEVER
  // =========================================================================
  const drawbridgePivot = new THREE.Group();
  drawbridgePivot.position.set(0, 0, -32);
  const dbMesh = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.45, 8.0), woodMat);
  dbMesh.position.set(0, -0.225, 4.0);
  dbMesh.receiveShadow = true;
  dbMesh.castShadow = true;
  drawbridgePivot.add(dbMesh);
  terrainMeshes.push(dbMesh);
  // Iron chain bars on drawbridge
  const ironMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b404a, roughness: 0.4, metalness: 0.8, flatShading: true }));
  const barL = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.55, 8.0), ironMat);
  barL.position.set(-3.5, -0.2, 4.0);
  drawbridgePivot.add(barL);
  const barR = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.55, 8.0), ironMat);
  barR.position.set(3.5, -0.2, 4.0);
  drawbridgePivot.add(barR);

  // Machiavellian Smile Graffiti on the closed bridge gate (Marker #1!)
  const graffitiMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: tex.evilSmileGraffiti,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  const graffitiMesh = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 3.8), graffitiMat);
  graffitiMesh.position.set(0, -0.465, 4.4);
  graffitiMesh.rotation.x = Math.PI / 2;
  drawbridgePivot.add(graffitiMesh);

  // Initially raised upright blocking gate!
  drawbridgePivot.rotation.x = -Math.PI * 0.47;
  scene.add(drawbridgePivot);
  registerWorldObject(drawbridgePivot, 'Pont-Levis & Graffiti', 'world_drawbridge');

  // Side platform & rising cliff path curving around East castle tower
  addBox(5.8, 3.2, 5.5, 8.3, -1.45, -21.25, stoneMat, true, false, 'Plateforme Est', 'side_jump_platform');
  addBox(9.2, 3.5, 6.0, 15.2, -1.25, -22.0, stoneMat, true, false, 'Sentier Est 1', 'side_path_step_1');
  addBox(4.8, 3.9, 8.0, 17.4, -1.05, -27.5, stoneMat, true, false, 'Sentier Est 2', 'side_path_step_2');
  addBox(5.0, 4.3, 5.3, 17.5, -0.85, -34.15, stoneMat, true, false, 'Plateforme Levier', 'side_lever_platform');

  // Beacon torches along the side path & bright crimson/gold signal at the Lever!
  addWallTorch(6.2, 1.5, -21.0, false);
  addWallTorch(13.3, 1.8, -22.5, false);
  addWallTorch(18.5, 2.5, -29.0, false);
  addWallTorch(18.8, 3.0, -35.2, false);

  const leverGroup = createLeverModel(tex);
  leverGroup.position.set(17.5, 1.3, -34.8);
  scene.add(leverGroup);
  registerWorldObject(leverGroup, 'Levier du Pont-Levis', 'world_lever');

  // Glowing beacon stone behind lever so player spots it from the bridge!
  const leverBeacon = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.45, 0),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff5522,
        emissive: 0xff3300,
        emissiveIntensity: 1.8,
        flatShading: true,
      }),
    ),
  );
  leverBeacon.position.set(17.5, 3.6, -35.8);
  scene.add(leverBeacon);
  flameMeshes.push(leverBeacon);
  registerWorldObject(leverBeacon, 'Balise du Levier', 'world_lever_beacon');

  // =========================================================================
  // 2B. WEST DETOUR PATH AROUND CASTLE TO THE MACE SHRINE
  // =========================================================================
  addBox(6.5, 2.4, 6.5, -8.25, -1.2, -17.25, stoneMat, true, false, 'Plateforme Ouest', 'west_jump_platform');
  addBox(23.7, 2.4, 8.5, -22.35, -1.05, -23.75, stoneMat, true, false, 'Sentier Ouest 1', 'west_path_1');
  addBox(5.0, 2.5, 34.5, -31.7, -1.0, -44.75, stoneMat, true, false, 'Sentier Ouest 2', 'west_path_2');
  addBox(6.7, 2.6, 31.0, -30.85, -0.95, -77.0, stoneMat, true, false, 'Sentier Ouest 3', 'west_path_3');
  addBox(32.0, 2.7, 7.0, -12.0, -0.9, -89.5, stoneMat, true, false, 'Parvis Sanctuaire Massue', 'west_back_path');

  // Supporting cliff foundation underneath West path
  addBox(12, 24, 72, -31.5, -14, -56, mountainMat, false, false, 'Falaise Ouest');
  addBox(36, 24, 12, -14, -14, -90, mountainMat, false, false, 'Falaise Nord-Ouest');

  // Torches guiding the player along the West detour behind the castle
  addWallTorch(-7.5, 1.2, -17.5, false);
  addWallTorch(-18.0, 1.3, -24.5, false);
  addWallTorch(-32.8, 1.4, -36.0, false);
  addWallTorch(-32.8, 1.4, -56.0, false);
  addWallTorch(-32.5, 1.5, -78.0, false);
  addWallTorch(-16.0, 1.6, -91.2, false);
  addWallTorch(-4.2, 1.6, -91.2, false);

  const macePedestal = createMacePedestalModel(tex);
  macePedestal.position.set(-1.8, 0.45, -89.5);
  scene.add(macePedestal);
  registerWorldObject(macePedestal, 'Autel de la Massue', 'world_mace_pedestal', 'mace_shrine_pedestal');

  // =========================================================================
  // 3. CASTLE GATEHOUSE, COURTYARD, BEDROOM, LIBRARY & UPPER ROOM
  // =========================================================================
  // Gatehouse façade & towers framing the castle silhouette from spawn!
  addBox(11.2, 8.5, 1.8, -9.4, 4.25, -32.2, stoneMat, true, true);
  addBox(11.2, 8.5, 1.8, 9.4, 4.25, -32.2, stoneMat, true, true);
  addBox(8.0, 4.2, 1.8, 0, 6.6, -32.2, stoneMat, true, true);
  // Twin tall castle gate towers (clear skyline landmark!)
  addBox(4.5, 15, 4.5, -12.5, 7.5, -32.5, stoneMat, true, true);
  addBox(4.5, 15, 4.5, 12.5, 7.5, -32.5, stoneMat, true, true);
  // Tower spire roofs
  const spireMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b1d26, roughness: 0.78, flatShading: true }));
  const spireL = new THREE.Mesh(new THREE.ConeGeometry(3.4, 5.0, 4), spireMat);
  spireL.rotation.y = Math.PI / 4;
  spireL.position.set(-12.5, 17.5, -32.5);
  scene.add(spireL);
  const spireR = new THREE.Mesh(new THREE.ConeGeometry(3.4, 5.0, 4), spireMat);
  spireR.rotation.y = Math.PI / 4;
  spireR.position.set(12.5, 17.5, -32.5);
  scene.add(spireR);

  // Courtyard floor & walls
  addBox(28, 2, 28, 0, -1, -46, cobbleMat, true, false);
  // Royal crimson carpet leading toward stairs
  addBox(3.4, 0.04, 24, 0, 0.02, -46, carpetMat, true, false);
  // Courtyard corner pillars
  for (const [px, pz] of [[-11, -35], [11, -35], [-11, -57], [11, -57]]) {
    addBox(1.8, 7.5, 1.8, px, 3.75, pz, stoneMat, true, true, 'Pilier de la Cour', `courtyard_pillar_${px}_${pz}`);
  }
  // West wall (doorway z: -48.5..-43.5)
  addBox(1.5, 7, 11.5, -14.25, 3.5, -54.25, stoneMat, true, false);
  addBox(1.5, 7, 11.5, -14.25, 3.5, -37.75, stoneMat, true, false);
  addBox(1.5, 2.5, 5.5, -14.25, 5.75, -46, stoneMat, true, false);
  // East wall (doorway z: -48.5..-43.5)
  addBox(1.5, 7, 11.5, 14.25, 3.5, -54.25, stoneMat, true, false);
  addBox(1.5, 7, 11.5, 14.25, 3.5, -37.75, stoneMat, true, false);
  addBox(1.5, 2.5, 5.5, 14.25, 5.75, -46, stoneMat, true, false);
  // North wall (stair doorway x: -3.2..+3.2)
  addBox(11.8, 9, 1.5, -9.1, 4.5, -60.25, stoneMat, true, false);
  addBox(11.8, 9, 1.5, 9.1, 4.5, -60.25, stoneMat, true, false);
  addBox(6.6, 4.5, 1.5, 0, 6.75, -60.25, stoneMat, true, false);

  // Courtyard torches (2 lights within budget)
  addWallTorch(-4.2, 2.8, -33.2, false);
  addWallTorch(4.2, 2.8, -33.2, false);
  addWallTorch(-4.2, 2.8, -59.2, true);
  addWallTorch(4.2, 2.8, -59.2, false);

  // Magic Iron Seal across stairs until Mini-Boss defeated
  const bossSealMesh = new THREE.Mesh(
    new THREE.BoxGeometry(6.2, 4.4, 0.35),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x992020,
        emissive: 0x660a0a,
        emissiveIntensity: 0.9,
        transparent: true,
        opacity: 0.72,
        flatShading: true,
      }),
    ),
  );
  bossSealMesh.position.set(0, 2.2, -59.7);
  scene.add(bossSealMesh);

  // Checkpoint 2: Courtyard Brazier (starts unlit until Mini-Boss defeated!)
  const courtyardBrazier = createBrazierModel(tex, false);
  courtyardBrazier.position.set(-5.5, 0, -40);
  scene.add(courtyardBrazier);
  flameMeshes.push(courtyardBrazier.userData.flameGroup);
  registerWorldObject(courtyardBrazier, 'Brasero du Château', 'world_brazier_courtyard', 'courtyard_brazier_col');

  // WEST WING: BEDROOM
  addBox(14.5, 2, 16, -20.75, -1, -46, woodMat, true, false);
  addBox(14.5, 0.6, 16, -20.75, 6.3, -46, stoneMat, false, false); // Ceiling
  addBox(1.2, 6, 18, -28.4, 3, -46, stoneMat, true, false);
  addBox(14.5, 6, 1.2, -20.75, 3, -54.4, stoneMat, true, false);
  addBox(14.5, 6, 1.2, -20.75, 3, -37.6, stoneMat, true, false);
  // Crimson rug + Medieval Bed
  addBox(5.5, 0.04, 4.5, -21.5, 0.02, -46, carpetMat, true, false);
  addBox(2.4, 0.65, 3.8, -26.0, 0.325, -51.0, woodMat, true, false);
  addBox(2.2, 0.3, 3.4, -26.0, 0.8, -51.0, carpetMat, true, false);
  // Table with Paper Note
  const tableAndNote = createTableAndNoteModel(tex);
  tableAndNote.position.set(-22.0, 0, -46.0);
  scene.add(tableAndNote);
  registerWorldObject(tableAndNote, 'Table & Feuille', 'world_table_note', 'bedroom_table');
  addWallTorch(-22.0, 2.4, -53.5, true);

  // EAST WING: LIBRARY
  addBox(14.5, 2, 16, 20.75, -1, -46, woodMat, true, false);
  addBox(14.5, 0.6, 16, 20.75, 6.3, -46, stoneMat, false, false);
  addBox(1.2, 6, 18, 28.4, 3, -46, stoneMat, true, false);
  addBox(14.5, 6, 1.2, 20.75, 3, -54.4, stoneMat, true, false);
  addBox(14.5, 6, 1.2, 20.75, 3, -37.6, stoneMat, true, false);
  addBox(7.0, 0.04, 5.0, 21.5, 0.02, -46, carpetMat, true, false);
  // Side decorative bookshelves
  const shelfMat = trackMat(makeTiledMaterial(tex.bookshelf, 3, 2));
  addBox(6.0, 3.8, 0.9, 20.5, 1.9, -53.2, shelfMat, true, false);
  addBox(6.0, 3.8, 0.9, 20.5, 1.9, -38.8, shelfMat, true, false);
  // Back Bookshelf with 5 interactive colored books!
  const { group: backShelf, bookMeshes } = createBackBookshelfModel(tex, BOOK_SLOTS);
  scene.add(backShelf);
  addWallTorch(22.0, 2.4, -53.0, true);

  // GRAND STAIRS & UPPER ROOM
  const numSteps = 12;
  for (let i = 0; i < numSteps; i++) {
    const t = (i + 1) / numSteps;
    const stepH = t * 4.5;
    const stepZ = -59.5 - (i + 0.5) * (9.5 / numSteps);
    addBox(6.4, stepH, 9.5 / numSteps + 0.05, 0, stepH / 2, stepZ, stoneMat, true, false);
  }
  addBox(1.0, 9, 10, -3.7, 4.5, -64, stoneMat, true, false);
  addBox(1.0, 9, 10, 3.7, 4.5, -64, stoneMat, true, false);

  // Upper Room
  addBox(15, 2, 14, 0, 3.5, -76, stoneMat, true, false);
  addBox(15, 0.6, 14, 0, 10.3, -76, stoneMat, false, false);
  addBox(1.2, 6, 15, -7.9, 7.2, -76, stoneMat, true, false);
  addBox(1.2, 6, 15, 7.9, 7.2, -76, stoneMat, true, false);
  addBox(16, 6, 1.2, 0, 7.2, -83.4, stoneMat, true, false);
  addBox(5.2, 6, 1.0, -5.8, 7.2, -69.0, stoneMat, true, false);
  addBox(5.2, 6, 1.0, 5.8, 7.2, -69.0, stoneMat, true, false);
  addBox(4.0, 0.04, 10, 0, 4.52, -74.5, carpetMat, true, false);
  // Stained-glass window glow behind chest
  const windowGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 3.8),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b66b5,
        emissive: 0x284b99,
        emissiveIntensity: 0.9,
      }),
    ),
  );
  windowGlow.position.set(0, 7.4, -82.7);
  scene.add(windowGlow);

  const chestGroup = createChestModel(tex);
  chestGroup.position.set(0, 4.5, -77.4);
  scene.add(chestGroup);
  registerWorldObject(chestGroup, 'Coffre au Trésor', 'world_upper_chest', 'upper_chest_box');

  // =========================================================================
  // 4. STRANGE MOUNTAINS & DESTRUCTIBLE BOULDERS (South: z: +24..+50)
  // =========================================================================
  addBox(32, 2, 26, 0, -1, 37, mountainMat, true, false);
  // Twisted jagged canyon cliffs on left and right
  const peakSpecs = [
    [-10, 29, 6, 14],
    [-9, 38, 5.5, 16],
    [-11, 46, 6, 13],
    [10, 29, 6, 15],
    [9.5, 38, 5.8, 17],
    [11, 46, 6.5, 14],
    [-14, 34, 7, 20],
    [14, 34, 7, 21],
  ];
  for (const [px, pz, pr, ph] of peakSpecs) {
    const peak = new THREE.Mesh(new THREE.ConeGeometry(pr, ph, 5), mountainMat);
    peak.position.set(px, ph * 0.45, pz);
    peak.rotation.y = px * 0.3;
    peak.rotation.z = (px > 0 ? -1 : 1) * 0.08;
    scene.add(peak);
    registerWorldObject(peak, 'Pic rocheux');
  }
  // Eerie glowing purple mountain crystals
  const crystalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa766ff,
      emissive: 0x6a2ec4,
      emissiveIntensity: 1.1,
      flatShading: true,
    }),
  );
  for (const [cx, cz] of [[-5.0, 28], [5.0, 32], [-4.8, 43]]) {
    const crys = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), crystalMat);
    crys.scale.set(0.7, 2.2, 0.7);
    crys.position.set(cx, 1.1, cz);
    scene.add(crys);
    registerWorldObject(crys, 'Cristal étrange');
  }

  // Blocking Boulders at z = 38.5
  const bouldersGroup = createBoulderClusterModel(tex);
  bouldersGroup.position.set(0, 0, 38.5);
  scene.add(bouldersGroup);
  registerWorldObject(bouldersGroup, 'Gros Rochers', 'world_boulders', 'mountain_blocking_boulders');

  // =========================================================================
  // 5. SWAMP (z: +50..+76)
  // =========================================================================
  const swampWaterMat = trackMat(makeTiledMaterial(tex.swampWater, 6, 6, 0xffffff, 0.25, 0.1));
  const swampWaterMesh = new THREE.Mesh(new THREE.PlaneGeometry(36, 26), swampWaterMat);
  swampWaterMesh.rotation.x = -Math.PI / 2;
  swampWaterMesh.position.set(0, -0.22, 63);
  scene.add(swampWaterMesh);

  // Raised dry mud paths
  addBox(7.0, 1.0, 7.5, 0, -0.5, 53.25, mudMat, true, false);
  addBox(7.5, 1.0, 8.0, -2.25, -0.5, 60.0, mudMat, true, false);
  addBox(7.0, 1.0, 8.0, 1.5, -0.5, 67.0, mudMat, true, false);
  addBox(7.0, 1.0, 6.5, 0, -0.5, 73.25, mudMat, true, false);

  // Twisted dead swamp trees
  const barkMat = trackMat(makeTiledMaterial(tex.woodPlanks, 1, 2, 0x6b604e, 0.92));
  for (const [tx, tz] of [[-8, 55], [7.5, 58], [-9, 68], [8, 70]]) {
    const tree = new THREE.Group();
    tree.position.set(tx, -0.2, tz);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.55, 4.5, 5), barkMat);
    trunk.position.y = 2.25;
    trunk.rotation.z = tx > 0 ? -0.1 : 0.12;
    tree.add(trunk);
    const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 2.4, 4), barkMat);
    b1.position.set(0.7, 3.6, 0.2);
    b1.rotation.z = -0.7;
    tree.add(b1);
    const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.18, 2.0, 4), barkMat);
    b2.position.set(-0.6, 3.2, -0.3);
    b2.rotation.z = 0.8;
    tree.add(b2);
    scene.add(tree);
  }

  // =========================================================================
  // 6. CAVE & 10-SECOND TRAP SHAFT (z: +76..+93)
  // =========================================================================
  addBox(14, 2, 8.1, 0, -1, 80.05, mountainMat, true, false);
  addBox(14, 2, 3.6, 0, -1, 91.7, mountainMat, true, false);
  addBox(4.1, 2, 5.8, -4.95, -1, 87.0, mountainMat, true, false);
  addBox(4.1, 2, 5.8, 4.95, -1, 87.0, mountainMat, true, false);
  // Cave walls & arch roof
  addBox(1.8, 6.5, 18, -7.7, 3.2, 85, mountainMat, true, false);
  addBox(1.8, 6.5, 18, 7.7, 3.2, 85, mountainMat, true, false);
  addBox(17, 6.5, 1.8, 0, 3.2, 94.1, mountainMat, true, false);
  addBox(17, 1.5, 18, 0, 6.8, 85, mountainMat, false, false);
  addBox(11.8, 10, 1.5, -10.1, 4.5, 76.2, mountainMat, true, false);
  addBox(11.8, 10, 1.5, 10.1, 4.5, 76.2, mountainMat, true, false);
  addBox(9.0, 5.0, 1.5, 0, 7.5, 76.2, mountainMat, true, false);

  // Vertical Pit Shaft (y: -212 to 0, centered at x:0, z:87) so 10s fall has rushing rock walls!
  const shaftMat = trackMat(makeTiledMaterial(tex.obsidian, 4, 32, 0xc4776c, 0.9));
  const shaftGeo = new THREE.CylinderGeometry(3.8, 4.6, 214, 8, 1, true);
  shaftMat.side = THREE.BackSide;
  disposables.push(shaftGeo);
  const shaftMesh = new THREE.Mesh(shaftGeo, shaftMat);
  shaftMesh.position.set(0, -108, 87);
  scene.add(shaftMesh);

  // Glowing magma vein rings down the pit shaft for speed sensation during the 10-second fall!
  const ringMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff4400,
      emissive: 0xff3300,
      emissiveIntensity: 1.4,
      flatShading: true,
    }),
  );
  for (let ry = -12; ry >= -205; ry -= 16) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.85, 0.16, 4, 8), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, ry, 87);
    scene.add(ring);
  }

  // =========================================================================
  // 7. HELL ARENA (y = -220)
  // =========================================================================
  const lavaMat = trackMat(makeTiledMaterial(tex.lava, 12, 12, 0xffffff, 0.4, 0.0));
  lavaMat.emissive = new THREE.Color(0xd93008);
  lavaMat.emissiveIntensity = 0.85;
  const lavaMesh = new THREE.Mesh(new THREE.PlaneGeometry(48, 48), lavaMat);
  lavaMesh.rotation.x = -Math.PI / 2;
  lavaMesh.position.set(0, -220.45, 88.5);
  scene.add(lavaMesh);

  // Obsidian stepping islands
  for (const isl of HELL_ISLANDS) {
    addBox(isl.rx * 2, 2.0, isl.rz * 2, isl.x, isl.y - 1.0, isl.z, obsidianMat, true, false);
  }

  // Hell boundary volcanic walls + ceiling glow
  addBox(2.5, 26, 49, -24.75, -209, 88.5, obsidianMat, false, false);
  addBox(2.5, 26, 49, 24.75, -209, 88.5, obsidianMat, false, false);
  addBox(52, 26, 2.5, 0, -209, 64.25, obsidianMat, false, false);
  addBox(52, 26, 2.5, 0, -209, 112.75, obsidianMat, false, false);

  // Hell ambient light so lava & slugs glow vividly
  const hellLight = new THREE.PointLight(0xff4411, 5.5, 45, 1.2);
  hellLight.position.set(0, -210, 88);
  scene.add(hellLight);

  // Hell Relic & Return Portal
  const hellRelic = createHellRelicModel(tex);
  hellRelic.position.set(0, -219.6, 103.5);
  scene.add(hellRelic);

  // =========================================================================
  // 7. RETRO PS1 GOTHIC SKYBOX
  // =========================================================================
  const skyGeo = new THREE.BoxGeometry(240, 240, 240);
  disposables.push(skyGeo);
  const skyMats = tex.skyboxFaces.map((faceTex) => {
    const mat = new THREE.MeshBasicMaterial({
      map: faceTex,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
      depthTest: true,
    });
    disposables.push(mat);
    return mat;
  });
  const skyboxMesh = new THREE.Mesh(skyGeo, skyMats);
  skyboxMesh.renderOrder = -10;
  skyboxMesh.frustumCulled = false;
  scene.add(skyboxMesh);

  return {
    colliders,
    drawbridgePivot,
    leverGroup,
    chestGroup,
    bouldersGroup,
    bossSealMesh,
    bridgeBrazier,
    courtyardBrazier,
    macePedestal,
    bookMeshes,
    hellRelic,
    lavaMesh,
    swampWaterMesh,
    flameMeshes,
    torchLights,
    terrainMeshes,
    worldObjects,
    skyboxMesh,
    disposables,
  };
}

