import * as THREE from 'three';
import type { Ps1Textures } from './textures';
import type { BookSlotSpec } from './worldLayout';
import type { PropKind } from './types';

export function createSwordViewModel(): THREE.Group {
  const g = new THREE.Group();

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xc8d0db,
    roughness: 0.25,
    metalness: 0.85,
    flatShading: true,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xb88b32,
    roughness: 0.35,
    metalness: 0.8,
    flatShading: true,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x3b2214,
    roughness: 0.88,
    metalness: 0.05,
    flatShading: true,
  });

  // Grip
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.18, 6), gripMat);
  grip.position.y = -0.14;
  g.add(grip);

  // Pommel
  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), brassMat);
  pommel.position.y = -0.25;
  g.add(pommel);

  // Crossguard
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.036, 0.05), brassMat);
  guard.position.y = -0.04;
  g.add(guard);

  // Blade (tapered faceted PS1 broadsword)
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.68, 0.018), steelMat);
  blade.position.y = 0.31;
  g.add(blade);

  // Blade tip
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.14, 4), steelMat);
  tip.rotation.y = Math.PI / 4;
  tip.position.y = 0.72;
  g.add(tip);

  return g;
}

export function createMaceViewModel(tex: Ps1Textures): THREE.Group {
  const g = new THREE.Group();

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x5c6370,
    roughness: 0.35,
    metalness: 0.85,
    flatShading: true,
  });
  const spikeMat = new THREE.MeshStandardMaterial({
    color: 0xb0b8c4,
    roughness: 0.25,
    metalness: 0.9,
    flatShading: true,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc29238,
    roughness: 0.35,
    metalness: 0.8,
    flatShading: true,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: tex.woodPlanks,
    color: 0xffffff,
    roughness: 0.86,
    flatShading: true,
  });

  // Heavy Oak Shaft
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.62, 6), woodMat);
  shaft.position.y = 0.08;
  g.add(shaft);

  // Brass Pommel & Collar
  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.044, 0), brassMat);
  pommel.position.y = -0.24;
  g.add(pommel);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.07, 6), brassMat);
  collar.position.y = 0.36;
  g.add(collar);

  // Heavy Flanged Iron Morningstar Head
  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.115, 0), ironMat);
  head.position.y = 0.49;
  g.add(head);

  // Radial Iron Spikes
  const spikeDirs: Array<[number, number, number]> = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 0, 1],
    [0, 0, -1],
    [0, 1, 0],
  ];
  for (const [dx, dy, dz] of spikeDirs) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.11, 4), spikeMat);
    spike.position.set(dx * 0.14, 0.49 + dy * 0.14, dz * 0.14);
    if (dx !== 0) spike.rotation.z = dx > 0 ? -Math.PI / 2 : Math.PI / 2;
    if (dz !== 0) spike.rotation.x = dz > 0 ? Math.PI / 2 : -Math.PI / 2;
    g.add(spike);
  }

  return g;
}

export function createStaffViewModel(tex: Ps1Textures): THREE.Group {
  const g = new THREE.Group();

  const woodMat = new THREE.MeshStandardMaterial({
    map: tex.woodPlanks,
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0.05,
    flatShading: true,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd4a437,
    roughness: 0.28,
    metalness: 0.85,
    flatShading: true,
  });
  const orbMat = new THREE.MeshStandardMaterial({
    color: 0xff4e1a,
    emissive: 0xff3b08,
    emissiveIntensity: 1.5,
    roughness: 0.15,
    metalness: 0.1,
    flatShading: true,
  });

  // Twisted low-poly staff shaft
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.95, 6), woodMat);
  shaft.position.y = 0.12;
  g.add(shaft);

  // Crown collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.035, 0.08, 6), goldMat);
  collar.position.y = 0.6;
  g.add(collar);

  // 3 Claw prongs holding the fire gem
  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3;
    const prong = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.16, 0.02), goldMat);
    prong.position.set(Math.cos(angle) * 0.065, 0.69, Math.sin(angle) * 0.065);
    prong.rotation.z = -Math.cos(angle) * 0.25;
    prong.rotation.x = Math.sin(angle) * 0.25;
    g.add(prong);
  }

  // Glowing Fire Orb
  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.072, 0), orbMat);
  orb.position.y = 0.72;
  g.add(orb);
  g.userData.orb = orb;

  return g;
}

export function createShieldViewModel(tex: Ps1Textures): THREE.Group {
  const g = new THREE.Group();

  const oakMat = new THREE.MeshStandardMaterial({
    map: tex.woodPlanks,
    color: 0xd8c6b2,
    roughness: 0.82,
    metalness: 0.08,
    flatShading: true,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x737985,
    roughness: 0.35,
    metalness: 0.8,
    flatShading: true,
  });
  const crestMat = new THREE.MeshStandardMaterial({
    color: 0xa82828,
    roughness: 0.65,
    metalness: 0.15,
    flatShading: true,
  });

  // Main Heater Shield body
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.54, 0.045), oakMat);
  g.add(body);

  // Iron rim bars
  const topRim = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.04, 0.06), ironMat);
  topRim.position.y = 0.27;
  g.add(topRim);

  const leftRim = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.56, 0.06), ironMat);
  leftRim.position.x = -0.21;
  g.add(leftRim);

  const rightRim = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.56, 0.06), ironMat);
  rightRim.position.x = 0.21;
  g.add(rightRim);

  // Heraldic crest cross + central iron boss
  const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.38, 0.055), crestMat);
  g.add(vBar);
  const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.055), crestMat);
  hBar.position.y = 0.05;
  g.add(hBar);

  const boss = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), ironMat);
  boss.position.set(0, 0.05, 0.035);
  g.add(boss);

  return g;
}

export function createSkeletonModel(tex: Ps1Textures): THREE.Group {
  const g = new THREE.Group();
  const boneMat = new THREE.MeshStandardMaterial({
    map: tex.bone,
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.05,
    flatShading: true,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x160e10,
    emissive: 0xaa2020,
    emissiveIntensity: 0.9,
    roughness: 0.5,
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0x9aa3ad,
    roughness: 0.32,
    metalness: 0.85,
    flatShading: true,
  });

  const bodyRoot = new THREE.Group();
  g.add(bodyRoot);

  // Legs
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.75, 0.14), boneMat);
  leftLeg.position.set(-0.18, 0.375, 0);
  bodyRoot.add(leftLeg);

  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.75, 0.14), boneMat);
  rightLeg.position.set(0.18, 0.375, 0);
  bodyRoot.add(rightLeg);

  // Pelvis & Spine
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.24), boneMat);
  pelvis.position.y = 0.82;
  bodyRoot.add(pelvis);

  const ribcage = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.52, 0.28), boneMat);
  ribcage.position.y = 1.18;
  bodyRoot.add(ribcage);

  // Skull + glowing sockets
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 0.36), boneMat);
  skull.position.y = 1.68;
  bodyRoot.add(skull);

  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.05), darkMat);
  eyeL.position.set(-0.08, 1.71, 0.17);
  bodyRoot.add(eyeL);
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.05), darkMat);
  eyeR.position.set(0.08, 1.71, 0.17);
  bodyRoot.add(eyeR);

  // Left Shield Arm
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.55, 0.13), boneMat);
  leftArm.position.set(-0.36, 1.16, 0.08);
  bodyRoot.add(leftArm);

  // Right Sword Arm (pivoted at shoulder for swing telegraph!)
  const swordPivot = new THREE.Group();
  swordPivot.position.set(0.36, 1.38, 0);
  const armMesh = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.52, 0.13), boneMat);
  armMesh.position.y = -0.22;
  swordPivot.add(armMesh);
  const swordBlade = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.72, 0.03), bladeMat);
  swordBlade.position.set(0, -0.46, 0.32);
  swordBlade.rotation.x = Math.PI / 2;
  swordPivot.add(swordBlade);
  bodyRoot.add(swordPivot);

  g.userData = {
    bodyRoot,
    leftLeg,
    rightLeg,
    swordPivot,
  };
  return g;
}

export function createCrowModel(): THREE.Group {
  const g = new THREE.Group();
  const featherMat = new THREE.MeshStandardMaterial({
    color: 0x1a1922,
    roughness: 0.7,
    metalness: 0.15,
    flatShading: true,
  });
  const beakMat = new THREE.MeshStandardMaterial({
    color: 0xc29338,
    roughness: 0.45,
    metalness: 0.1,
    flatShading: true,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xff2a2a,
    emissive: 0xff2020,
    emissiveIntensity: 1.4,
  });

  const bodyRoot = new THREE.Group();
  g.add(bodyRoot);

  // Torso
  const torso = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.65, 5), featherMat);
  torso.rotation.x = Math.PI / 2;
  torso.position.y = 0.35;
  bodyRoot.add(torso);

  // Head + Beak + Eyes
  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), featherMat);
  head.position.set(0, 0.48, 0.32);
  bodyRoot.add(head);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.24, 4), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.46, 0.54);
  bodyRoot.add(beak);

  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), eyeMat);
  eyeL.position.set(-0.11, 0.52, 0.42);
  bodyRoot.add(eyeL);
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), eyeMat);
  eyeR.position.set(0.11, 0.52, 0.42);
  bodyRoot.add(eyeR);

  // Flapping wings
  const wingLPivot = new THREE.Group();
  wingLPivot.position.set(-0.16, 0.4, 0.05);
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.04, 0.34), featherMat);
  wingL.position.x = -0.36;
  wingLPivot.add(wingL);
  bodyRoot.add(wingLPivot);

  const wingRPivot = new THREE.Group();
  wingRPivot.position.set(0.16, 0.4, 0.05);
  const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.04, 0.34), featherMat);
  wingR.position.x = 0.36;
  wingRPivot.add(wingR);
  bodyRoot.add(wingRPivot);

  // Tail fan
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.35), featherMat);
  tail.position.set(0, 0.34, -0.44);
  tail.rotation.x = 0.2;
  bodyRoot.add(tail);

  g.userData = { bodyRoot, wingLPivot, wingRPivot };
  return g;
}

export function createBatModel(): THREE.Group {
  const g = new THREE.Group();
  const furMat = new THREE.MeshStandardMaterial({
    color: 0x3b2a4d,
    roughness: 0.75,
    metalness: 0.1,
    flatShading: true,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: 0x241930,
    roughness: 0.8,
    flatShading: true,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xffd02a,
    emissive: 0xff9900,
    emissiveIntensity: 1.5,
  });

  const bodyRoot = new THREE.Group();
  g.add(bodyRoot);

  // Fuzzy low-poly bat body
  const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), furMat);
  torso.scale.set(0.95, 1.15, 0.9);
  torso.position.y = 0.35;
  bodyRoot.add(torso);

  // Pointed bat ears
  const earL = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 4), furMat);
  earL.position.set(-0.12, 0.62, 0.06);
  earL.rotation.z = 0.25;
  bodyRoot.add(earL);

  const earR = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 4), furMat);
  earR.position.set(0.12, 0.62, 0.06);
  earR.rotation.z = -0.25;
  bodyRoot.add(earR);

  // Glowing yellow eyes
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.05), eyeMat);
  eyeL.position.set(-0.08, 0.42, 0.2);
  bodyRoot.add(eyeL);
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.05), eyeMat);
  eyeR.position.set(0.08, 0.42, 0.2);
  bodyRoot.add(eyeR);

  // Scalloped bat wings
  const wingLPivot = new THREE.Group();
  wingLPivot.position.set(-0.18, 0.38, 0);
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.035, 0.42), wingMat);
  wingL.position.x = -0.4;
  wingLPivot.add(wingL);
  bodyRoot.add(wingLPivot);

  const wingRPivot = new THREE.Group();
  wingRPivot.position.set(0.18, 0.38, 0);
  const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.035, 0.42), wingMat);
  wingR.position.x = 0.4;
  wingRPivot.add(wingR);
  bodyRoot.add(wingRPivot);

  g.userData = { bodyRoot, wingLPivot, wingRPivot };
  return g;
}

export function createMiniBossModel(tex: Ps1Textures): THREE.Group {
  const g = new THREE.Group();
  const armorMat = new THREE.MeshStandardMaterial({
    map: tex.obsidian,
    color: 0xffffff,
    roughness: 0.35,
    metalness: 0.75,
    flatShading: true,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x9e7428,
    roughness: 0.3,
    metalness: 0.85,
    flatShading: true,
  });
  const capeMat = new THREE.MeshStandardMaterial({
    map: tex.crimsonCarpet,
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.05,
    flatShading: true,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0xff2200,
    emissive: 0xff2200,
    emissiveIntensity: 1.6,
  });

  const bodyRoot = new THREE.Group();
  g.add(bodyRoot);

  // Heavy greaves
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.05, 0.36), armorMat);
  legL.position.set(-0.34, 0.525, 0);
  bodyRoot.add(legL);
  const legR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.05, 0.36), armorMat);
  legR.position.set(0.34, 0.525, 0);
  bodyRoot.add(legR);

  // Armored Cuirass + Crimson Cape
  const torso = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 0.62), armorMat);
  torso.position.y = 1.6;
  bodyRoot.add(torso);

  const cape = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.65, 0.08), capeMat);
  cape.position.set(0, 1.25, -0.35);
  cape.rotation.x = 0.08;
  bodyRoot.add(cape);

  // Spiked Pauldrons
  const pauldronL = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34, 0), trimMat);
  pauldronL.position.set(-0.72, 2.02, 0);
  bodyRoot.add(pauldronL);
  const pauldronR = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34, 0), trimMat);
  pauldronR.position.set(0.72, 2.02, 0);
  bodyRoot.add(pauldronR);

  // Horned Greathelm + Glowing Visor
  const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.55, 6), armorMat);
  helm.position.y = 2.45;
  bodyRoot.add(helm);

  const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.42, 4), trimMat);
  hornL.position.set(-0.28, 2.75, 0);
  hornL.rotation.z = 0.55;
  bodyRoot.add(hornL);
  const hornR = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.42, 4), trimMat);
  hornR.position.set(0.28, 2.75, 0);
  hornR.rotation.z = -0.55;
  bodyRoot.add(hornR);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.1), visorMat);
  visor.position.set(0, 2.45, 0.27);
  bodyRoot.add(visor);

  // Giant Greatsword Arm Pivot
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0.75, 1.95, 0);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.78, 0.24), armorMat);
  arm.position.y = -0.32;
  weaponPivot.add(arm);
  const greatsword = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.75, 0.06), trimMat);
  greatsword.position.set(0, -0.68, 0.78);
  greatsword.rotation.x = Math.PI / 2;
  weaponPivot.add(greatsword);
  bodyRoot.add(weaponPivot);

  g.userData = { bodyRoot, leftLeg: legL, rightLeg: legR, swordPivot: weaponPivot };
  return g;
}

export function createFireSlugModel(tex: Ps1Textures): THREE.Group {
  const g = new THREE.Group();
  const magmaMat = new THREE.MeshStandardMaterial({
    map: tex.lava,
    color: 0xffffff,
    emissive: 0xd9380b,
    emissiveIntensity: 0.75,
    roughness: 0.55,
    metalness: 0.1,
    flatShading: true,
  });
  const crustMat = new THREE.MeshStandardMaterial({
    map: tex.obsidian,
    color: 0x3b1f1a,
    roughness: 0.85,
    metalness: 0.15,
    flatShading: true,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xffee55,
    emissive: 0xffaa00,
    emissiveIntensity: 1.6,
  });

  const bodyRoot = new THREE.Group();
  g.add(bodyRoot);

  // Segmented slug body (3 chunky PS1 segments)
  const front = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), magmaMat);
  front.scale.set(1.1, 0.85, 1.2);
  front.position.set(0, 0.45, 0.45);
  bodyRoot.add(front);

  const mid = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 0), crustMat);
  mid.scale.set(1.15, 0.9, 1.2);
  mid.position.set(0, 0.5, -0.15);
  bodyRoot.add(mid);

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.9, 5), magmaMat);
  tail.rotation.x = -Math.PI / 2;
  tail.position.set(0, 0.35, -0.85);
  bodyRoot.add(tail);

  // Dorsal glowing magma crest
  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.35, 0.85), magmaMat);
  crest.position.set(0, 0.88, 0.05);
  bodyRoot.add(crest);

  // Twin eyestalks
  const stalkL = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.36, 5), crustMat);
  stalkL.position.set(-0.24, 0.92, 0.75);
  stalkL.rotation.z = 0.25;
  bodyRoot.add(stalkL);
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), eyeMat);
  eyeL.position.set(-0.3, 1.1, 0.78);
  bodyRoot.add(eyeL);

  const stalkR = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.36, 5), crustMat);
  stalkR.position.set(0.24, 0.92, 0.75);
  stalkR.rotation.z = -0.25;
  bodyRoot.add(stalkR);
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), eyeMat);
  eyeR.position.set(0.3, 1.1, 0.78);
  bodyRoot.add(eyeR);

  g.userData = { bodyRoot };
  return g;
}

export function createBrazierModel(tex: Ps1Textures, active: boolean): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    map: tex.castleStone,
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.05,
    flatShading: true,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x353842,
    roughness: 0.45,
    metalness: 0.8,
    flatShading: true,
  });
  const flameMat = new THREE.MeshStandardMaterial({
    color: 0xff8c1a,
    emissive: 0xff5500,
    emissiveIntensity: 1.8,
    roughness: 0.2,
    flatShading: true,
  });

  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 0.85, 6), stoneMat);
  ped.position.y = 0.425;
  g.add(ped);

  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.35, 0.38, 6), ironMat);
  bowl.position.y = 1.02;
  g.add(bowl);

  const flameGroup = new THREE.Group();
  flameGroup.position.y = 1.25;
  const f1 = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.85, 5), flameMat);
  f1.position.y = 0.3;
  flameGroup.add(f1);
  const f2 = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.65, 4), flameMat);
  f2.position.set(0.12, 0.25, 0.1);
  flameGroup.add(f2);
  flameGroup.visible = active;
  g.add(flameGroup);

  const light = new THREE.PointLight(0xff7722, active ? 3.5 : 0, 14, 1.6);
  light.position.y = 1.8;
  g.add(light);

  g.userData = { flameGroup, light };
  return g;
}

export function createLeverModel(tex: Ps1Textures): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    map: tex.castleStone,
    color: 0xffffff,
    roughness: 0.85,
    flatShading: true,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x5c626e,
    roughness: 0.38,
    metalness: 0.8,
    flatShading: true,
  });
  const handleMat = new THREE.MeshStandardMaterial({
    color: 0xb82e2e,
    emissive: 0x440808,
    roughness: 0.5,
    flatShading: true,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.7, 0.85), stoneMat);
  base.position.y = 0.35;
  g.add(base);

  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.28, 0.4), ironMat);
  bracket.position.y = 0.82;
  g.add(bracket);

  const armPivot = new THREE.Group();
  armPivot.position.y = 0.85;
  armPivot.rotation.x = -0.55; // Initially tilted forward/unpulled
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.95, 5), ironMat);
  stick.position.y = 0.45;
  armPivot.add(stick);
  const knob = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), handleMat);
  knob.position.y = 0.95;
  armPivot.add(knob);
  g.add(armPivot);

  g.userData = { armPivot };
  return g;
}

export function createChestModel(tex: Ps1Textures): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    map: tex.woodPlanks,
    color: 0xffffff,
    roughness: 0.82,
    flatShading: true,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd9a838,
    roughness: 0.28,
    metalness: 0.85,
    flatShading: true,
  });

  // Stone Dais
  const dais = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 0.35, 1.8),
    new THREE.MeshStandardMaterial({ map: tex.castleStone, color: 0xffffff, roughness: 0.85, flatShading: true }),
  );
  dais.position.y = 0.175;
  g.add(dais);

  // Chest Base
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.65, 0.9), woodMat);
  base.position.y = 0.675;
  g.add(base);

  // Gold lock plate
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.08), goldMat);
  lock.position.set(0, 0.82, 0.47);
  g.add(lock);

  // Hinged Lid
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 1.0, -0.45);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.3, 0.94), woodMat);
  lid.position.set(0, 0.15, 0.45);
  lidPivot.add(lid);
  const bandL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.98), goldMat);
  bandL.position.set(-0.45, 0.15, 0.45);
  lidPivot.add(bandL);
  const bandR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.98), goldMat);
  bandR.position.set(0.45, 0.15, 0.45);
  lidPivot.add(bandR);
  g.add(lidPivot);

  // Glowing Staff preview inside chest (visible when opened)
  const glowOrb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    new THREE.MeshStandardMaterial({ color: 0xff5511, emissive: 0xff3300, emissiveIntensity: 1.5 }),
  );
  glowOrb.position.set(0, 1.15, 0);
  glowOrb.visible = false;
  g.add(glowOrb);

  g.userData = { lidPivot, glowOrb };
  return g;
}

export function createTableAndNoteModel(tex: Ps1Textures): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    map: tex.woodPlanks,
    color: 0xffffff,
    roughness: 0.85,
    flatShading: true,
  });
  const paperMat = new THREE.MeshStandardMaterial({
    map: tex.paperNote,
    color: 0xffffff,
    roughness: 0.92,
    flatShading: true,
  });
  const candleMat = new THREE.MeshStandardMaterial({
    color: 0xe3d8bd,
    roughness: 0.7,
    flatShading: true,
  });

  // Table top + 4 legs
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 1.4), woodMat);
  top.position.y = 0.95;
  g.add(top);

  const offsets = [
    [-0.85, -0.5],
    [0.85, -0.5],
    [-0.85, 0.5],
    [0.85, 0.5],
  ];
  for (const [lx, lz] of offsets) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.92, 0.16), woodMat);
    leg.position.set(lx, 0.46, lz);
    g.add(leg);
  }

  // Paper Note on table
  const note = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.02, 0.62), paperMat);
  note.position.set(0.1, 1.03, 0.08);
  note.rotation.y = 0.2;
  g.add(note);

  // Candlestick
  const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.24, 6), candleMat);
  candle.position.set(-0.55, 1.14, -0.25);
  g.add(candle);
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.05, 0.14, 4),
    new THREE.MeshStandardMaterial({ color: 0xffaa22, emissive: 0xff7700, emissiveIntensity: 1.6 }),
  );
  flame.position.set(-0.55, 1.32, -0.25);
  g.add(flame);

  return g;
}

export function createBackBookshelfModel(
  tex: Ps1Textures,
  bookSlots: BookSlotSpec[],
): { group: THREE.Group; bookMeshes: Map<string, THREE.Mesh> } {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({
    map: tex.woodPlanks,
    color: 0xffffff,
    roughness: 0.85,
    flatShading: true,
  });
  const shelfTexMat = new THREE.MeshStandardMaterial({
    map: tex.bookshelf,
    color: 0xffffff,
    roughness: 0.82,
    flatShading: true,
  });

  // Tall wooden bookcase backing
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.0, 7.6), frameMat);
  cabinet.position.set(27.15, 2.0, -46);
  g.add(cabinet);

  const booksFace = new THREE.Mesh(new THREE.BoxGeometry(0.15, 3.6, 7.1), shelfTexMat);
  booksFace.position.set(26.55, 2.0, -46);
  g.add(booksFace);

  // 5 Interactive colored books protruding out of the middle shelf
  const bookMeshes = new Map<string, THREE.Mesh>();
  for (const slot of bookSlots) {
    const bMat = new THREE.MeshStandardMaterial({
      color: slot.hex,
      roughness: 0.65,
      metalness: 0.1,
      flatShading: true,
    });
    const book = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.62, 0.18), bMat);
    book.position.set(slot.position.x + 0.15, slot.position.y, slot.position.z);
    g.add(book);
    bookMeshes.set(slot.id, book);
  }

  return { group: g, bookMeshes };
}

export function createBoulderClusterModel(tex: Ps1Textures): THREE.Group {
  const g = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({
    map: tex.mountainRock,
    color: 0x8f749c,
    roughness: 0.9,
    metalness: 0.08,
    flatShading: true,
  });
  const specs = [
    { x: -3.2, y: 1.4, z: 0, r: 2.1 },
    { x: -0.6, y: 1.9, z: 0.4, r: 2.4 },
    { x: 2.2, y: 1.5, z: -0.3, r: 2.2 },
    { x: 4.1, y: 1.2, z: 0.2, r: 1.7 },
    { x: 0.8, y: 3.1, z: 0, r: 1.6 },
  ];
  for (const s of specs) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s.r, 0), rockMat);
    rock.position.set(s.x, s.y, s.z);
    rock.rotation.set(s.x * 0.4, s.y * 0.7, 0.2);
    g.add(rock);
  }
  return g;
}

export function createHellRelicModel(tex: Ps1Textures): THREE.Group {
  const g = new THREE.Group();
  const obsMat = new THREE.MeshStandardMaterial({
    map: tex.obsidian,
    color: 0xffffff,
    roughness: 0.45,
    metalness: 0.4,
    flatShading: true,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf0b840,
    emissive: 0x8a4800,
    emissiveIntensity: 0.7,
    roughness: 0.2,
    metalness: 0.9,
    flatShading: true,
  });

  const altar = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.1, 1.0, 6), obsMat);
  altar.position.y = 0.5;
  g.add(altar);

  const crown = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.11, 5, 6), goldMat);
  crown.rotation.x = Math.PI / 2;
  crown.position.y = 1.65;
  g.add(crown);

  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.24, 0),
    new THREE.MeshStandardMaterial({ color: 0xff2a1a, emissive: 0xff2200, emissiveIntensity: 1.6 }),
  );
  gem.position.y = 1.65;
  g.add(gem);

  const light = new THREE.PointLight(0xff8822, 4, 16, 1.5);
  light.position.y = 2.0;
  g.add(light);

  g.userData = { crown, gem };
  return g;
}

export function createPropModel(kind: PropKind, tex: Ps1Textures): THREE.Group {
  const g = new THREE.Group();

  if (kind === 'rock') {
    const mat = new THREE.MeshStandardMaterial({
      map: tex.mountainRock,
      color: 0xa499b5,
      roughness: 0.9,
      flatShading: true,
    });
    const main = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), mat);
    main.scale.set(1.05, 0.8, 1.0);
    main.position.y = 0.55;
    g.add(main);
    const side = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), mat);
    side.position.set(0.45, 0.3, 0.25);
    g.add(side);
  } else if (kind === 'concrete_block') {
    const mat = new THREE.MeshStandardMaterial({
      map: tex.concrete,
      color: 0xffffff,
      roughness: 0.85,
      flatShading: true,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.5, 2.0), mat);
    mesh.position.y = 0.75;
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    g.add(mesh);
  } else if (kind === 'dirt_block') {
    const mat = new THREE.MeshStandardMaterial({
      map: tex.dirt,
      color: 0xffffff,
      roughness: 0.94,
      flatShading: true,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.5, 2.0), mat);
    mesh.position.y = 0.75;
    mesh.receiveShadow = true;
    g.add(mesh);
  } else if (kind === 'grass_block') {
    const sideMat = new THREE.MeshStandardMaterial({ map: tex.grassSide, roughness: 0.9, flatShading: true });
    const topMat = new THREE.MeshStandardMaterial({ map: tex.grassTop, roughness: 0.9, flatShading: true });
    const botMat = new THREE.MeshStandardMaterial({ map: tex.dirt, roughness: 0.94, flatShading: true });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.5, 2.0), [
      sideMat,
      sideMat,
      topMat,
      botMat,
      sideMat,
      sideMat,
    ]);
    mesh.position.y = 0.75;
    mesh.receiveShadow = true;
    g.add(mesh);
  } else if (kind === 'barrel') {
    const woodMat = new THREE.MeshStandardMaterial({
      map: tex.woodPlanks,
      color: 0xffffff,
      roughness: 0.85,
      flatShading: true,
    });
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x3b404a,
      roughness: 0.4,
      metalness: 0.8,
      flatShading: true,
    });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 1.08, 8), woodMat);
    body.position.y = 0.54;
    g.add(body);
    const hoop1 = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.09, 8), ironMat);
    hoop1.position.y = 0.25;
    g.add(hoop1);
    const hoop2 = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.09, 8), ironMat);
    hoop2.position.y = 0.84;
    g.add(hoop2);
  } else if (kind === 'crate') {
    const crateMat = new THREE.MeshStandardMaterial({
      map: tex.crate,
      color: 0xffffff,
      roughness: 0.84,
      flatShading: true,
    });
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), crateMat);
    box.position.y = 0.55;
    box.receiveShadow = true;
    box.castShadow = true;
    g.add(box);
  } else if (kind === 'torch') {
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x2f323b,
      roughness: 0.45,
      metalness: 0.75,
      flatShading: true,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      map: tex.woodPlanks,
      color: 0xffffff,
      roughness: 0.85,
      flatShading: true,
    });
    const flameMat = new THREE.MeshStandardMaterial({
      color: 0xff9d2e,
      emissive: 0xff5a00,
      emissiveIntensity: 1.9,
      flatShading: true,
    });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.16, 6), ironMat);
    base.position.y = 0.08;
    g.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.25, 5), woodMat);
    pole.position.y = 0.72;
    g.add(pole);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.08, 0.16, 6), ironMat);
    cup.position.y = 1.38;
    g.add(cup);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.44, 4), flameMat);
    flame.position.y = 1.65;
    g.add(flame);
    g.userData.flame = flame;
  }

  return g;
}

export function createPlayerSpawnMarkerModel(): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x243b4d,
    emissive: 0x10405a,
    emissiveIntensity: 0.7,
    flatShading: true,
  });
  const gemMat = new THREE.MeshStandardMaterial({
    color: 0x3be8ff,
    emissive: 0x19a8ff,
    emissiveIntensity: 1.5,
    flatShading: true,
  });
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.14, 8), baseMat);
  pad.position.y = 0.07;
  g.add(pad);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), gemMat);
  gem.position.y = 1.1;
  g.add(gem);
  g.userData.gem = gem;
  return g;
}

export function createMacePedestalModel(tex: Ps1Textures): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    map: tex.castleStone,
    color: 0xffffff,
    roughness: 0.85,
    flatShading: true,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xc29238,
    roughness: 0.3,
    metalness: 0.85,
    flatShading: true,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.35, 1.7), stoneMat);
  base.position.y = 0.175;
  g.add(base);

  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 0.85, 6), stoneMat);
  pillar.position.y = 0.72;
  g.add(pillar);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 1.1), trimMat);
  cap.position.y = 1.18;
  g.add(cap);

  const maceObj = createMaceViewModel(tex);
  maceObj.scale.setScalar(1.55);
  maceObj.position.set(0, 1.78, 0);
  maceObj.rotation.z = -0.35;
  g.add(maceObj);

  const light = new THREE.PointLight(0xffb84d, 3.0, 12, 1.6);
  light.position.y = 2.1;
  g.add(light);

  g.userData = { maceObj, light };
  return g;
}

export interface XyzGizmoRig {
  group: THREE.Group;
  hitTargets: THREE.Mesh[];
  setHoveredAxis: (axis: 'x' | 'y' | 'z' | null) => void;
  dispose: () => void;
}

export function createXyzGizmoModel(): XyzGizmoRig {
  const group = new THREE.Group();
  group.renderOrder = 1000;

  const hitTargets: THREE.Mesh[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const axisDefs: Array<{
    axis: 'x' | 'y' | 'z';
    baseColor: number;
    hoverColor: number;
    rotZ: number;
    rotX: number;
  }> = [
    { axis: 'x', baseColor: 0xff3b3b, hoverColor: 0xffd24a, rotZ: -Math.PI / 2, rotX: 0 },
    { axis: 'y', baseColor: 0x35e862, hoverColor: 0xffd24a, rotZ: 0, rotX: 0 },
    { axis: 'z', baseColor: 0x3b8eff, hoverColor: 0xffd24a, rotZ: 0, rotX: Math.PI / 2 },
  ];

  const axisMaterials: Record<'x' | 'y' | 'z', THREE.MeshBasicMaterial> = {
    x: new THREE.MeshBasicMaterial({
      color: 0xff3b3b,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      opacity: 0.95,
    }),
    y: new THREE.MeshBasicMaterial({
      color: 0x35e862,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      opacity: 0.95,
    }),
    z: new THREE.MeshBasicMaterial({
      color: 0x3b8eff,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      opacity: 0.95,
    }),
  };

  const centerMat = new THREE.MeshBasicMaterial({
    color: 0xf7e7be,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    opacity: 0.95,
  });
  const centerGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  const centerCube = new THREE.Mesh(centerGeo, centerMat);
  centerCube.renderOrder = 1001;
  group.add(centerCube);
  disposables.push(centerGeo, centerMat);

  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  disposables.push(hitMat);

  for (const def of axisDefs) {
    const mat = axisMaterials[def.axis];
    disposables.push(mat);

    const pivot = new THREE.Group();
    pivot.rotation.set(def.rotX, 0, def.rotZ);

    const shaftGeo = new THREE.CylinderGeometry(0.036, 0.036, 1.15, 8);
    const shaft = new THREE.Mesh(shaftGeo, mat);
    shaft.position.y = 0.62;
    shaft.renderOrder = 1000;
    shaft.userData.gizmoAxis = def.axis;
    pivot.add(shaft);

    const headGeo = new THREE.ConeGeometry(0.115, 0.3, 8);
    const head = new THREE.Mesh(headGeo, mat);
    head.position.y = 1.32;
    head.renderOrder = 1000;
    head.userData.gizmoAxis = def.axis;
    pivot.add(head);

    const hitGeo = new THREE.CylinderGeometry(0.19, 0.19, 1.55, 8);
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.y = 0.8;
    hitMesh.userData.gizmoAxis = def.axis;
    pivot.add(hitMesh);

    hitTargets.push(hitMesh, shaft, head);
    disposables.push(shaftGeo, headGeo, hitGeo);
    group.add(pivot);
  }

  const setHoveredAxis = (axis: 'x' | 'y' | 'z' | null) => {
    for (const def of axisDefs) {
      axisMaterials[def.axis].color.setHex(axis === def.axis ? def.hoverColor : def.baseColor);
    }
  };

  return {
    group,
    hitTargets,
    setHoveredAxis,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

