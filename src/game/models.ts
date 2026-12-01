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

export interface SkeletonModelOptions {
  /** Charbonised bone palette for the elite executioner variant. */
  black?: boolean;
  /** Held weapon in the right hand (default sword). */
  weapon?: 'sword' | 'axe';
}

export function createSkeletonModel(tex: Ps1Textures, options: SkeletonModelOptions = {}): THREE.Group {
  const isBlack = options.black === true;
  const weapon = options.weapon ?? 'sword';
  const g = new THREE.Group();
  const boneMat = new THREE.MeshStandardMaterial({
    map: tex.bone,
    color: isBlack ? 0x1b171c : 0xffffff,
    emissive: isBlack ? 0x1a0608 : 0x000000,
    emissiveIntensity: isBlack ? 0.55 : 1,
    roughness: isBlack ? 0.62 : 0.78,
    metalness: isBlack ? 0.25 : 0.05,
    flatShading: true,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x160e10,
    emissive: isBlack ? 0xff2a12 : 0xaa2020,
    emissiveIntensity: isBlack ? 1.8 : 0.9,
    roughness: 0.5,
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: isBlack ? 0x2a2c33 : 0x9aa3ad,
    roughness: 0.38,
    metalness: 0.9,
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

  // Right Weapon Arm (pivoted at shoulder for swing telegraph!)
  const swordPivot = new THREE.Group();
  swordPivot.position.set(0.36, 1.38, 0);
  const armMesh = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.52, 0.13), boneMat);
  armMesh.position.y = -0.22;
  swordPivot.add(armMesh);

  if (weapon === 'axe') {
    // Heavy war axe, canted outward so the blade reads clearly from the front.
    const axeSteel = new THREE.MeshStandardMaterial({
      color: isBlack ? 0xa9b1bf : 0xb4bcc6,
      emissive: isBlack ? 0x2b2f36 : 0x000000,
      emissiveIntensity: isBlack ? 1 : 1,
      roughness: 0.5,
      metalness: 0.45,
      flatShading: true,
    });
    const axeEdge = new THREE.MeshStandardMaterial({
      color: isBlack ? 0xff6b34 : 0xe9eef5,
      emissive: isBlack ? 0xc0290a : 0x000000,
      emissiveIntensity: isBlack ? 1.5 : 1,
      roughness: 0.3,
      metalness: 0.5,
      flatShading: true,
    });
    const shaftMat = isBlack
      ? new THREE.MeshStandardMaterial({ color: 0x2a2427, roughness: 0.7, metalness: 0.35, flatShading: true })
      : new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 0.85, metalness: 0.1, flatShading: true });

    const axeGroup = new THREE.Group();
    axeGroup.rotation.set(-0.55, 0.45, 0.12);
    swordPivot.add(axeGroup);

    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 1.05), shaftMat);
    shaft.position.set(0, -0.44, 0.26);
    axeGroup.add(shaft);
    // Broad flat blade so the axe silhouette reads at PS1 resolution.
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.18), axeSteel);
    collar.position.set(0, -0.44, 0.62);
    axeGroup.add(collar);
    const axeHead = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.08), axeSteel);
    axeHead.position.set(0, -0.5, 0.68);
    axeGroup.add(axeHead);
    const axeEdgeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.1), axeEdge);
    axeEdgeMesh.position.set(0, -0.66, 0.7);
    axeGroup.add(axeEdgeMesh);
    const axeSpike = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.22), axeSteel);
    axeSpike.position.set(0, -0.28, 0.66);
    axeGroup.add(axeSpike);
  } else {
    const swordBlade = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.72, 0.03), bladeMat);
    swordBlade.position.set(0, -0.46, 0.32);
    swordBlade.rotation.x = Math.PI / 2;
    swordPivot.add(swordBlade);
  }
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


export function createPickaxeViewModel(tex: Ps1Textures): THREE.Group {
  const g = new THREE.Group();

  const woodMat = new THREE.MeshStandardMaterial({
    map: tex.woodPlanks,
    color: 0xd8b890,
    roughness: 0.85,
    metalness: 0.05,
    flatShading: true,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x8a95a4,
    roughness: 0.3,
    metalness: 0.85,
    flatShading: true,
  });

  // Manche — légèrement fuselé, pommeau en bas
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.034, 0.66, 6), woodMat);
  shaft.position.y = 0.06;
  g.add(shaft);
  const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.045, 0.05, 6), woodMat);
  pommel.position.y = -0.26;
  g.add(pommel);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.14, 6), new THREE.MeshStandardMaterial({ color: 0x4a2e1a, roughness: 0.9, flatShading: true }));
  grip.position.y = -0.12;
  g.add(grip);

  // Tête dans l'axe de visée : bec avant recourbé + panne plate arrière
  const headBar = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.055, 0.3), steelMat);
  headBar.position.set(0, 0.42, -0.01);
  g.add(headBar);

  // bec avant : bras incliné puis pointe qui plonge
  const beakArm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.16), steelMat);
  beakArm.position.set(0, 0.4, -0.2);
  beakArm.rotation.x = -0.4;
  g.add(beakArm);
  const beakTip = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.17, 5), steelMat);
  beakTip.position.set(0, 0.335, -0.27);
  beakTip.rotation.x = 2.35;
  g.add(beakTip);

  // panne arrière : bras incliné + lame plate verticale
  const adzeArm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.13), steelMat);
  adzeArm.position.set(0, 0.405, 0.14);
  adzeArm.rotation.x = 0.55;
  g.add(adzeArm);
  const adze = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.022), steelMat);
  adze.position.set(0, 0.355, 0.205);
  adze.rotation.x = 0.85;
  g.add(adze);

  // Collier de serrage
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.038, 0.06, 6), steelMat);
  collar.position.y = 0.36;
  g.add(collar);

  return g;
}

export function createRayStaffViewModel(tex: Ps1Textures): THREE.Group {
  const g = new THREE.Group();

  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x2e3440,
    roughness: 0.35,
    metalness: 0.85,
    flatShading: true,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc29238,
    roughness: 0.3,
    metalness: 0.85,
    flatShading: true,
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x66e0ff,
    emissive: 0x22aaff,
    emissiveIntensity: 1.8,
    roughness: 0.1,
    metalness: 0.1,
    flatShading: true,
  });

  // Corps principal du bâton (tube métallique)
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.9, 6), darkMetal);
  shaft.position.y = 0.1;
  g.add(shaft);

  // Anneaux laiton
  for (const y of [-0.2, 0.16, 0.44]) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.035, 6), brassMat);
    ring.position.y = y;
    g.add(ring);
  }

  // Cristal émetteur du rayon
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), crystalMat);
  crystal.position.y = 0.62;
  crystal.scale.y = 1.5;
  g.add(crystal);
  g.userData.orb = crystal;

  // Ailettes de focalisation
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.14, 0.05), brassMat);
    fin.position.set(Math.cos(angle) * 0.06, 0.56, Math.sin(angle) * 0.06);
    fin.rotation.y = -angle;
    g.add(fin);
  }

  return g;
}

export function createDemonModel(_tex: Ps1Textures): THREE.Group {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0x7a1a10, roughness: 0.85, metalness: 0.05, flatShading: true });
  const darkSkin = new THREE.MeshStandardMaterial({ color: 0x420c06, roughness: 0.9, metalness: 0.02, flatShading: true });
  const hornMat = new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 0.6, flatShading: true });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffcf3a, emissive: 0xff9a1a, emissiveIntensity: 1.8 });
  const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  mk(new THREE.BoxGeometry(0.62, 1.15, 0.52), darkSkin, -0.38, 0.58, 0);
  mk(new THREE.BoxGeometry(0.62, 1.15, 0.52), darkSkin, 0.38, 0.58, 0);
  mk(new THREE.BoxGeometry(1.7, 1.55, 1.05), skin, 0, 1.9, 0);
  mk(new THREE.BoxGeometry(1.15, 0.95, 0.92), skin, 0, 3.12, 0);
  const hornL = mk(new THREE.ConeGeometry(0.21, 1.2, 5), hornMat, -0.62, 3.9, 0);
  hornL.rotation.z = 0.55;
  const hornR = mk(new THREE.ConeGeometry(0.21, 1.2, 5), hornMat, 0.62, 3.9, 0);
  hornR.rotation.z = -0.55;
  mk(new THREE.BoxGeometry(0.5, 1.75, 0.5), skin, -1.18, 1.95, 0);
  mk(new THREE.BoxGeometry(0.5, 1.75, 0.5), skin, 1.18, 1.95, 0);
  const clawL = mk(new THREE.ConeGeometry(0.16, 0.6, 4), hornMat, -1.18, 0.85, 0.18);
  clawL.rotation.x = Math.PI;
  const clawR = mk(new THREE.ConeGeometry(0.16, 0.6, 4), hornMat, 1.18, 0.85, 0.18);
  clawR.rotation.x = Math.PI;
  mk(new THREE.BoxGeometry(0.2, 0.12, 0.06), eyeMat, -0.28, 3.2, 0.48);
  mk(new THREE.BoxGeometry(0.2, 0.12, 0.06), eyeMat, 0.28, 3.2, 0.48);
  g.traverse((c) => {
    c.castShadow = true;
  });
  return g;
}

/** Mage Noir — boss final de l'aventure : robe flottante sombre, capuche, yeux violets, baton orbe. */
export function createBlackmageModel(_tex: Ps1Textures): THREE.Group {
  const g = new THREE.Group();
  const robe = new THREE.MeshStandardMaterial({ color: 0x16102a, roughness: 0.9, flatShading: true });
  const robeDark = new THREE.MeshStandardMaterial({ color: 0x0c081a, roughness: 0.95, flatShading: true });
  const trim = new THREE.MeshStandardMaterial({ color: 0x5a2a8a, roughness: 0.6, emissive: 0x3a1a6a, emissiveIntensity: 0.5, flatShading: true });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xc060ff, emissive: 0xa040ff, emissiveIntensity: 2.2 });
  const orbMat = new THREE.MeshStandardMaterial({ color: 0x8a40ff, emissive: 0x7a30ff, emissiveIntensity: 2.8 });
  const staffMat = new THREE.MeshStandardMaterial({ color: 0x241812, roughness: 0.8, flatShading: true });
  const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  // robe en cone evase (pas de jambes — le mage flotte)
  const skirt = mk(new THREE.ConeGeometry(1.05, 2.6, 7), robeDark, 0, 1.3, 0);
  skirt.rotation.y = 0.3;
  // torse
  mk(new THREE.BoxGeometry(1.25, 1.35, 0.85), robe, 0, 2.9, 0);
  // epaules pointues
  const epL = mk(new THREE.ConeGeometry(0.34, 0.8, 4), robeDark, -0.85, 3.6, 0);
  epL.rotation.z = 0.35;
  const epR = mk(new THREE.ConeGeometry(0.34, 0.8, 4), robeDark, 0.85, 3.6, 0);
  epR.rotation.z = -0.35;
  // capuche pointue + visage d'ombre
  mk(new THREE.BoxGeometry(0.85, 0.8, 0.8), robe, 0, 4.05, 0);
  const hood = mk(new THREE.ConeGeometry(0.62, 1.1, 5), robeDark, 0, 4.7, -0.05);
  hood.rotation.x = -0.15;
  mk(new THREE.BoxGeometry(0.55, 0.4, 0.1), robeDark, 0, 4.0, 0.42);
  // yeux violets brillants dans l'ombre de la capuche
  mk(new THREE.BoxGeometry(0.12, 0.09, 0.05), eyeMat, -0.16, 4.05, 0.46);
  mk(new THREE.BoxGeometry(0.12, 0.09, 0.05), eyeMat, 0.16, 4.05, 0.46);
  // liseret violet au bas de la robe
  const band = mk(new THREE.TorusGeometry(0.98, 0.07, 4, 7), trim, 0, 0.35, 0);
  band.rotation.x = Math.PI / 2;
  // bras droit tenant le baton, bras gauche leve en incantation
  mk(new THREE.BoxGeometry(0.35, 1.2, 0.35), robe, -0.95, 2.85, 0.1);
  const armR = mk(new THREE.BoxGeometry(0.35, 1.2, 0.35), robe, 0.95, 3.0, 0.15);
  armR.rotation.z = -0.3;
  // baton noir + orbe violette
  const staff = mk(new THREE.CylinderGeometry(0.06, 0.08, 3.2, 5), staffMat, 1.35, 2.6, 0.35);
  staff.rotation.z = -0.12;
  const orb = mk(new THREE.SphereGeometry(0.24, 6, 5), orbMat, 1.55, 4.25, 0.42);
  const orbRing = mk(new THREE.TorusGeometry(0.34, 0.04, 4, 8), trim, 1.55, 4.25, 0.42);
  orbRing.rotation.x = 0.6;
  g.traverse((c) => {
    c.castShadow = true;
  });
  return g;
}

/** Arc de chasse : limbs en bois, corde claire, tenu verticalement devant la caméra. */
export function createBowViewModel(): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.8, flatShading: true });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3a2718, roughness: 0.9, flatShading: true });
  const stringMat = new THREE.MeshBasicMaterial({ color: 0xd9d2bd });

  // Limbs : demi-cercle vertical (ouverture vers la gauche, corde à gauche)
  const limb = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.022, 4, 12, Math.PI), wood);
  limb.rotation.z = -Math.PI / 2;
  g.add(limb);
  // Poignée (sur la partie ventrue, côté droit)
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.17, 6), dark);
  grip.position.x = 0.3;
  g.add(grip);
  // Corde tendue entre les deux extrémités
  const chord = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.68, 4), stringMat);
  g.add(chord);
  // Repose-flèche : petit ergot horizontal
  const rest = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.03), dark);
  rest.position.set(0.12, 0, 0.02);
  g.add(rest);

  g.rotation.set(-0.15, 0.35, 0.12);
  return g;
}

/** Flèche projetée par l'arc (hampe + pointe), orientée vers +Z. */
export function createArrowMesh(): THREE.Group {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 0.86, 5),
    new THREE.MeshStandardMaterial({ color: 0x8a6a3f, roughness: 0.8, flatShading: true }),
  );
  shaft.rotation.x = Math.PI / 2;
  g.add(shaft);
  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(0.05, 0.14, 5),
    new THREE.MeshStandardMaterial({ color: 0xcfd6dd, metalness: 0.6, roughness: 0.35, flatShading: true }),
  );
  tip.rotation.x = Math.PI / 2;
  tip.position.z = 0.48;
  g.add(tip);
  const fletchMat = new THREE.MeshStandardMaterial({ color: 0xd9d2bd, roughness: 0.9, flatShading: true, side: THREE.DoubleSide });
  for (const a of [0, Math.PI / 2]) {
    const fin = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.16), fletchMat);
    fin.position.z = -0.36;
    fin.rotation.z = a;
    g.add(fin);
  }
  return g;
}

export function createBoomerangViewModel(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xc8a860, roughness: 0.7, flatShading: true });
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 4, 10, Math.PI * 1.2), mat);
  arc.rotation.z = Math.PI * 0.4;
  g.add(arc);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 5, 4), mat);
  knob.position.set(0, -0.1, 0);
  g.add(knob);
  g.rotation.x = -0.5;
  return g;
}

/** Repli procédural d'Excalibur (le GLB Blender le remplace au chargement). */
export function createExcaliburViewModel(): THREE.Group {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0x8fa8c8, metalness: 0.45, roughness: 0.3, flatShading: true });
  const gold = new THREE.MeshStandardMaterial({ color: 0xe8c548, metalness: 0.5, roughness: 0.28, flatShading: true });
  const ruby = new THREE.MeshStandardMaterial({ color: 0xc01a1a, emissive: 0x6a0a0a, roughness: 0.2, flatShading: true });
  const sapphire = new THREE.MeshStandardMaterial({ color: 0x2a3fd0, emissive: 0x101a66, roughness: 0.2, flatShading: true });

  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.74, 0.026), steel);
  blade.position.y = 0.45;
  g.add(blade);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.063, 0.14, 4), steel);
  tip.rotation.y = Math.PI / 4;
  tip.position.y = 0.88;
  g.add(tip);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.045, 0.05), gold);
  guard.position.y = 0.03;
  g.add(guard);
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 4), gold);
    wing.rotation.z = s * -1.1;
    wing.position.set(s * 0.17, 0.08, 0);
    g.add(wing);
  }
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.030, 0.16, 6), gold);
  grip.position.y = -0.09;
  g.add(grip);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), ruby);
  gem.position.set(0, -0.09, -0.03);
  g.add(gem);
  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), sapphire);
  pommel.position.y = -0.21;
  g.add(pommel);
  return g;
}

/**
 * Squelette d'un chevalier mort, assis contre un arbre, une note sur les genoux.
 * L'arbre est inclus pour garantir le décor quel que soit l'emplacement.
 */
export function createSkeletonSittingModel(tex: Ps1Textures): THREE.Group {
  const g = new THREE.Group();
  const bone = new THREE.MeshStandardMaterial({
    map: tex.bone,
    color: 0xe8dfc8,
    roughness: 0.85,
    metalness: 0.02,
    flatShading: true,
  });
  const boneDark = new THREE.MeshStandardMaterial({ color: 0x8c8270, roughness: 0.9, flatShading: true });
  const bark = new THREE.MeshStandardMaterial({ color: 0x4a3324, roughness: 0.95, flatShading: true });
  const leaves = new THREE.MeshStandardMaterial({ color: 0x2f5133, roughness: 0.95, flatShading: true });
  const rag = new THREE.MeshStandardMaterial({ color: 0x5a3a34, roughness: 0.95, flatShading: true });
  const paper = new THREE.MeshStandardMaterial({
    color: 0xe8dcc0,
    emissive: 0x2a2418,
    roughness: 0.9,
    flatShading: true,
    side: THREE.DoubleSide,
  });

  // ---- arbre ----
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.30, 2.9, 7), bark);
  trunk.position.y = 1.45;
  g.add(trunk);
  for (const [r, h, y] of [
    [1.05, 1.5, 2.7],
    [0.78, 1.25, 3.5],
    [0.5, 1.0, 4.2],
  ] as Array<[number, number, number]>) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), leaves);
    cone.position.y = y;
    cone.rotation.y = y;
    g.add(cone);
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    const root = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.5), bark);
    root.position.set(Math.cos(a) * 0.3, 0.06, Math.sin(a) * 0.3);
    root.rotation.y = -a;
    g.add(root);
  }

  // ---- squelette assis, dos au tronc ----
  const sk = new THREE.Group();
  sk.position.set(0, 0, 0.42);
  // face à la lisière (+Z local) : le passant le voit de face
  sk.rotation.y = 0;
  g.add(sk);

  // bassin posé au sol
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.22), bone);
  pelvis.position.y = 0.30;
  sk.add(pelvis);

  // colonne affaissée
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.46, 0.16), bone);
  spine.position.set(0, 0.58, -0.05);
  spine.rotation.x = -0.32;
  sk.add(spine);

  // côtes
  for (let i = 0; i < 3; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.34 - i * 0.05, 0.05, 0.16), boneDark);
    rib.position.set(0, 0.62 + i * 0.09, -0.02);
    rib.rotation.x = -0.32;
    sk.add(rib);
  }

  // crâne penché sur la poitrine
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.26), bone);
  skull.position.set(0, 0.90, 0.02);
  skull.rotation.x = 0.45;
  sk.add(skull);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.07, 0.20), bone);
  jaw.position.set(0, 0.78, 0.10);
  jaw.rotation.x = 0.45;
  sk.add(jaw);
  for (const sx of [-0.07, 0.07]) {
    const socket = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.03), new THREE.MeshStandardMaterial({ color: 0x14100c, roughness: 1 }));
    socket.position.set(sx, 0.94, 0.15);
    sk.add(socket);
  }

  // jambes tendues vers l'avant
  for (const side of [-1, 1]) {
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.44), bone);
    thigh.position.set(side * 0.11, 0.26, 0.24);
    thigh.rotation.x = 0.08;
    sk.add(thigh);
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.42), bone);
    shin.position.set(side * 0.12, 0.20, 0.62);
    sk.add(shin);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.07, 0.16), boneDark);
    foot.position.set(side * 0.12, 0.12, 0.86);
    sk.add(foot);
    // bras ballants
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.42, 0.09), bone);
    arm.position.set(side * 0.24, 0.50, -0.02);
    arm.rotation.z = side * 0.14;
    sk.add(arm);
  }

  // lambeaux de cape
  const cape = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.5), rag);
  cape.position.set(0, 0.10, 0.1);
  cape.rotation.x = -0.1;
  sk.add(cape);

  // la note posée sur les genoux
  const note = new THREE.Mesh(new THREE.PlaneGeometry(0.20, 0.27), paper);
  note.position.set(0.02, 0.30, 0.44);
  note.rotation.x = -Math.PI / 2 + 0.35;
  note.rotation.z = 0.12;
  sk.add(note);
  const noteSeal = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.01, 0.05), boneDark);
  noteSeal.position.set(0.02, 0.315, 0.40);
  sk.add(noteSeal);

  g.traverse((o) => {
    o.castShadow = true;
    o.receiveShadow = true;
  });
  g.userData.noteMesh = note;
  return g;
}

/**
 * La pierre d'Excalibur : bloc de granit fissuré où l'épée est plantée.
 * Retourne le socle et le point d'ancrage de l'épée (`userData.bladeAnchor`).
 */
export function createExcaliburStoneModel(tex: Ps1Textures): THREE.Group {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({
    map: tex.castleStone,
    color: 0xd8dde4,
    roughness: 0.85,
    metalness: 0.02,
    flatShading: true,
  });
  const stoneDark = new THREE.MeshStandardMaterial({
    color: 0x6d747e,
    roughness: 0.9,
    metalness: 0.02,
    flatShading: true,
  });
  const moss = new THREE.MeshStandardMaterial({ color: 0x4a6b3a, roughness: 0.95, flatShading: true });
  const rune = new THREE.MeshStandardMaterial({
    color: 0x6fd0ff,
    emissive: 0x1a6a9a,
    emissiveIntensity: 1.2,
    roughness: 0.4,
    flatShading: true,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 0.26, 7), stone);
  base.position.y = 0.13;
  g.add(base);

  const body = new THREE.Mesh(new THREE.DodecahedronGeometry(0.52, 0), stoneDark);
  body.position.y = 0.62;
  body.scale.set(1.0, 1.15, 0.9);
  body.rotation.y = 0.4;
  g.add(body);

  const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34, 0), stone);
  crown.position.set(0.06, 1.02, -0.04);
  crown.scale.set(1.05, 0.7, 0.95);
  crown.rotation.set(0.2, 0.9, 0.1);
  g.add(crown);

  // fissure et mousse
  const crack = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.06), new THREE.MeshStandardMaterial({ color: 0x2b2f35, roughness: 1 }));
  crack.position.set(0, 0.95, 0.42);
  crack.rotation.x = 0.12;
  g.add(crack);

  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const patch = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.16), moss);
    patch.position.set(Math.cos(a) * 0.42, 0.28 + (i % 2) * 0.12, Math.sin(a) * 0.40);
    patch.rotation.y = a;
    g.add(patch);
  }

  // runes gravées sur le socle
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.10, 0.02), rune);
    r.position.set(Math.cos(a) * 0.68, 0.14, Math.sin(a) * 0.68);
    r.rotation.y = -a + Math.PI / 2;
    g.add(r);
  }

  g.traverse((c) => {
    c.castShadow = true;
    c.receiveShadow = true;
  });

  // ancrage de l'épée plantée dans la pierre
  const bladeAnchor = new THREE.Group();
  bladeAnchor.position.set(0, 1.42, 0.02);
  bladeAnchor.rotation.z = 0.06;
  g.add(bladeAnchor);
  g.userData.bladeAnchor = bladeAnchor;

  return g;
}
