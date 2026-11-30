import type { AabbBox, FootstepSurface, InteractableItem, Vec3 } from '../types';
import type { EnemySpawnSpec } from '../worldLayout';
import { PH_OFFSET_X } from './phTypes';
import type { PhZoneId } from './phTypes';

/**
 * Prince House — données du monde (collision + gameplay).
 * Tout est authored en coordonnées LOCALES (x,z autour de 0),
 * puis décalé de +1000 en X à l'export pour cohabiter avec Niveau 0.
 *
 * Convention : -Z = Nord (la tour du prince), +Z = Sud (montagnes).
 */

export interface PhHazardVolume {
  id: string;
  type: 'lava' | 'water' | 'gas';
  lethal?: boolean;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface PhDestructible {
  id: string;
  kind: 'rockslide' | 'iceberg' | 'debris' | 'window';
  /** centre + dimensions du bloc destructible (coordonnées monde) */
  center: Vec3;
  size: Vec3;
  hp: number;
  /** tag du collider associé — devient inactif quand dynamicFlags[tag] = true */
  tag: string;
  requiredTool: 'pickaxe' | 'raystaff' | 'impact';
  label: string;
  destroyBanner: string;
}

export interface PhDiscoverySpot {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  banner: string;
}

const X = PH_OFFSET_X;

function centerBox(
  boxes: AabbBox[],
  id: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  extra?: Partial<AabbBox>,
) {
  boxes.push({
    id,
    minX: X + x - w / 2,
    maxX: X + x + w / 2,
    minY: y - h / 2,
    maxY: y + h / 2,
    minZ: z - d / 2,
    maxZ: z + d / 2,
    solid: true,
    ...extra,
  });
}

function rawBox(boxes: AabbBox[], b: AabbBox) {
  boxes.push({ ...b, minX: b.minX + X, maxX: b.maxX + X });
}

// ============================================================================
// TOUR DU PRINCE — centre local (0, -34), extérieur x∈[-6,6], z∈[-40,-28]
// Rez-de-chaussée y0 (surface 0), étage 1 surface y6.0, chambre surface y11.4
// ============================================================================

export const PH_TOWER = {
  cx: 0,
  cz: -34,
  // Rampe escalier RDC → étage 1 (le long du mur ouest, monte vers le nord)
  rampA: { minX: -5.2, maxX: -3.4, minZ: -38.9, maxZ: -28.9, lowY: 0, highY: 6.0 },
  // Rampe étage 1 → chambre (le long du mur est, monte vers le nord)
  rampB: { minX: 3.4, maxX: 5.2, minZ: -38.9, maxZ: -28.9, lowY: 6.0, highY: 11.4 },
  bedroomFloorY: 11.4,
  midFloorY: 6.0,
};

export const PH_PLAYER_SPAWN: Vec3 = { x: X + 0, y: 11.5, z: -34 };

function buildTowerColliders(boxes: AabbBox[]) {
  const zc = PH_TOWER.cz; // -34
  const zmin = zc - 6; // -40 (nord)
  const zmax = zc + 6; // -28 (sud)

  // --- Murs rez-de-chaussée (y 0..5.4) : porte sud centrée x∈[-1.1,1.1], hauteur 3.4 ---
  // mur sud ouest de la porte
  centerBox(boxes, 'ph_tower_walls_s1', -3.55, 2.7, zmax - 0.4, 4.9, 5.4, 0.8);
  // mur sud est de la porte
  centerBox(boxes, 'ph_tower_walls_s2', 3.55, 2.7, zmax - 0.4, 4.9, 5.4, 0.8);
  // linteau au-dessus de la porte
  centerBox(boxes, 'ph_tower_walls_s3', 0, 4.4, zmax - 0.4, 2.2, 2.0, 0.8);
  // mur nord / ouest / est pleins
  centerBox(boxes, 'ph_tower_walls_n1', 0, 2.7, zmin + 0.4, 12, 5.4, 0.8);
  centerBox(boxes, 'ph_tower_walls_w1', -5.6, 2.7, zc, 0.8, 5.4, 12);
  centerBox(boxes, 'ph_tower_walls_e1', 5.6, 2.7, zc, 0.8, 5.4, 12);

  // --- Murs étage 1 (y 5.4..10.8) : pleins ---
  centerBox(boxes, 'ph_tower_walls2_n', 0, 8.1, zmin + 0.4, 12, 5.4, 0.8);
  centerBox(boxes, 'ph_tower_walls2_s', 0, 8.1, zmax - 0.4, 12, 5.4, 0.8);
  centerBox(boxes, 'ph_tower_walls2_w', -5.6, 8.1, zc, 0.8, 5.4, 12);
  centerBox(boxes, 'ph_tower_walls2_e', 5.6, 8.1, zc, 0.8, 5.4, 12);

  // --- Murs chambre (y 10.8..15.8) : pleins ---
  // — mur nord percé d'une fenêtre cassable : ouverture x-0.8..+0.8, y12.2..14.2 —
  centerBox(boxes, 'ph_tower_walls3_n_west', -3.6, 13.3, zmin + 0.4, 4.8, 5.0, 0.8);
  centerBox(boxes, 'ph_tower_walls3_n_east', 3.6, 13.3, zmin + 0.4, 4.8, 5.0, 0.8);
  centerBox(boxes, 'ph_tower_walls3_n_lintel', 0, 15.2, zmin + 0.4, 2.4, 1.2, 0.8);
  centerBox(boxes, 'ph_tower_walls3_n_sill', 0, 11.55, zmin + 0.4, 2.4, 0.3, 0.8);
  // vitre : bloque l'ouverture tant que non brisée (tag dynamique)
  centerBox(boxes, 'ph_window_glass', 0, 13.15, zmin + 0.4, 2.4, 2.9, 0.8, { tag: 'ph_window_bedroom' });
  centerBox(boxes, 'ph_tower_walls3_s', 0, 13.3, zmax - 0.4, 12, 5.0, 0.8);
  centerBox(boxes, 'ph_tower_walls3_w', -5.6, 13.3, zc, 0.8, 5.0, 12);
  centerBox(boxes, 'ph_tower_walls3_e', 5.6, 13.3, zc, 0.8, 5.0, 12);

  // --- Dalle étage 1 (y 5.4..6.0) : couvre tout l'intérieur SAUF la cage d'escalier ouest ---
  // intérieur x∈[-5.2,5.2], z∈[-39.2,-28.8] ; cage ouverte x∈[-5.2,-3.4]
  centerBox(boxes, 'ph_tower_floor2', 0.9, 5.7, zc, 8.6, 0.6, 10.4);

  // --- Dalle chambre (y 10.8..11.4) : couvre tout SAUF la cage d'escalier est x∈[3.4,5.2] ---
  centerBox(boxes, 'ph_tower_floor3', -0.9, 11.1, zc, 8.6, 0.6, 10.4);

  // --- Dalle toit (y 15.8..16.4) : pleine ---
  centerBox(boxes, 'ph_tower_roof', 0, 16.1, zc, 10.4, 0.6, 10.4);

  // --- Rampes d'escalier (colliders lisses, les marches visuelles suivent la même pente) ---
  const ra = PH_TOWER.rampA;
  rawBox(boxes, {
    id: 'ph_tower_ramp_a',
    minX: ra.minX,
    maxX: ra.maxX,
    minY: ra.lowY - 0.6,
    maxY: ra.highY,
    minZ: ra.minZ,
    maxZ: ra.maxZ,
    solid: true,
    rampDirection: 'north_up',
  });
  const rb = PH_TOWER.rampB;
  rawBox(boxes, {
    id: 'ph_tower_ramp_b',
    minX: rb.minX,
    maxX: rb.maxX,
    minY: rb.lowY - 0.6,
    maxY: rb.highY,
    minZ: rb.minZ,
    maxZ: rb.maxZ,
    solid: true,
    rampDirection: 'north_up',
  });
}

// ============================================================================
// PLAINES — plateau x∈[-62,62], z∈[-68,62], surface y=0, ceinture de collines
// ============================================================================

/**
 * Coffre du chasseur (arc) — posé au SOMMET du piton violet des plaines
 * (masse rocheuse plate y=8 qui borde le royaume de glace, x -26..-14,
 * z -66..-58).
 * Coordonnées LOCALES (le monde est décalé de +1000 en X).
 */
export const PH_BOW_CHEST = { x: -20, y: 8, z: -62 };

function buildPlainsColliders(boxes: AabbBox[]) {
  // Plateau principal (une seule grosse dalle)
  centerBox(boxes, 'ph_plains_ground', 0, -0.5, -3, 124, 1, 130);

  // Ceinture de collines (murs rocheux y 0..7)
  // Nord
  centerBox(boxes, 'ph_ic_passage_floor', 0, -0.25, -67, 8, 0.5, 8);
  centerBox(boxes, 'ph_ring_north_w', -33, 3.5, -66, 58, 7, 5);
  centerBox(boxes, 'ph_ring_north_e', 33, 3.5, -66, 58, 7, 5);
  // Ouest — ouverture du passage mine à z∈[-8,0] (linteau au-dessus)
  centerBox(boxes, 'ph_ring_west_n', -60, 3.5, -38, 5, 7, 60);
  centerBox(boxes, 'ph_ring_west_s', -60, 3.5, 31, 5, 7, 62);
  centerBox(boxes, 'ph_ring_west_lintel', -60, 5.2, -4, 5, 3.6, 8);
  // Est — ouverture de la forêt z∈[2,14] (linteau au-dessus)
  centerBox(boxes, 'ph_ring_east_n', 60, 3.5, -34.5, 5, 7, 67);
  centerBox(boxes, 'ph_ring_east_s', 60, 3.5, 39.5, 5, 7, 45);
  centerBox(boxes, 'ph_ring_east_lintel', 60, 5.2, 8, 5, 3.6, 12);
  // Sud — ouverture du col x∈[1,7] bloquée par l'éboulement
  centerBox(boxes, 'ph_ring_south_w', -30.5, 3.5, 60, 63, 7, 5);
  centerBox(boxes, 'ph_ring_south_e', 34.5, 3.5, 60, 55, 7, 5);

  // Éboulement du col sud (destructible à la pioche) — tag dynamique
  centerBox(boxes, 'ph_rockslide_south_block', 4, 2.5, 60, 6, 5, 5, { tag: 'ph_rockslide_south' });

  // Butte rocheuse de l'ouest — deux masses flanquant le passage de la mine
  centerBox(boxes, 'ph_mine_hill_n', -54, 4, -12, 14, 8, 8);
  centerBox(boxes, 'ph_mine_hill_s', -54, 4, 4, 14, 8, 8);


  // Arche de glace du nord (passage vers le Royaume de glace, bloqué)
  centerBox(boxes, 'ph_ice_arch', -20, 4, -62, 12, 8, 8);

  // Tour jumelle du mage noir — ruine décorative (lore, entrée condamnée).
  // Tag technique : le générateur Blender ne redessine pas cette boîte (la ruine
  // est modélisée dans ph_blender_gen.py) et le flag n'est jamais posé → la
  // tour reste toujours solide, on ne peut pas entrer dedans.
  centerBox(boxes, 'ph_twin_tower_block', -20, 5.5, -30, 10.8, 13, 10.8, { tag: 'ph_twin_tower_solid' });

  // Coffre du chasseur (contient l'arc), au sommet du piton violet
  centerBox(boxes, 'ph_chest_bow_block', PH_BOW_CHEST.x, PH_BOW_CHEST.y + 0.44, PH_BOW_CHEST.z, 1.5, 0.88, 0.95);

  // Plateau rocheux de l'observatoire — masse autour du tunnel (creux intérieur)
  // le tunnel x∈[35,47] z∈[-44,-40] monte en rampe ; la masse est traitée par buildRuinsColliders
}

// ============================================================================
// MINE ABANDONNÉE — canyon extérieur x∈[-84,-57.5] z∈[-16,8] (à ciel ouvert),
// puis tunnels souterrains : rampe x∈[-96,-84], grande galerie x∈[-118,-96],
// salle du puits effondré (nord), couloir profond, salle de la pioche x∈[-142,-128]
// ============================================================================

function buildMineColliders(boxes: AabbBox[]) {
  // --- Canyon extérieur (transition plaines → bouche de mine), ciel ouvert ---
  // sol du canyon
  centerBox(boxes, 'ph_canyon_floor', -70.75, -0.5, -4, 26.5, 1, 24);
  // parois nord / sud du canyon
  centerBox(boxes, 'ph_canyon_wall_n', -70.75, 3.5, -14.5, 26.5, 7, 3);
  centerBox(boxes, 'ph_canyon_wall_s', -70.75, 3.5, 6.5, 26.5, 7, 3);
  // paroi ouest du canyon x∈[-84,-81] — bouche de la mine z∈[-6,-2], hauteur 2.5
  centerBox(boxes, 'ph_canyon_wall_w_n', -82.5, 3.5, -11, 3, 7, 10);
  centerBox(boxes, 'ph_canyon_wall_w_s', -82.5, 3.5, 3, 3, 7, 10);
  centerBox(boxes, 'ph_canyon_wall_w_lintel', -82.5, 4.75, -4, 3, 4.5, 4);

  // --- Tunnel d'entrée : rampe descendante vers l'ouest x∈[-96,-84], z∈[-6,-2] ---
  // haut à l'est (x-84, y0), bas à l'ouest (x-96, y-5)
  rawBox(boxes, {
    id: 'ph_mine_ramp_in',
    minX: -96,
    maxX: -84,
    minY: -5.6,
    maxY: 0,
    minZ: -6,
    maxZ: -2,
    solid: true,
    rampDirection: 'east_up',
  });
  // parois du tunnel (suivent la descente, assez hautes pour couvrir la pente)
  centerBox(boxes, 'ph_mine_tunnel_wall_n', -90, -2, -6.35, 12.7, 8, 0.7);
  centerBox(boxes, 'ph_mine_tunnel_wall_s', -90, -2, -1.65, 12.7, 8, 0.7);
  // plafond du tunnel
  centerBox(boxes, 'ph_mine_tunnel_roof_a', -86.75, 3.0, -4, 3.5, 1.4, 5.4);
  centerBox(boxes, 'ph_mine_tunnel_roof_b', -90.25, 1.2, -4, 3.5, 1.4, 5.4);
  centerBox(boxes, 'ph_mine_tunnel_roof_c', -93.75, -0.7, -4, 3.5, 1.4, 5.4);
  // jonction sol tunnel/galerie : dalle de raccord x∈[-97,-96] à y-5
  centerBox(boxes, 'ph_mine_link_floor', -96.5, -5.5, -4, 1, 1, 4);

  // --- Grande galerie : x∈[-118,-96], z∈[-16,6], sol y-5, plafond y1 ---
  centerBox(boxes, 'ph_mine_gallery_floor', -107, -5.5, -5, 22, 1, 22);
  centerBox(boxes, 'ph_mine_gallery_roof', -107, 1.5, -5, 22, 1, 22);
  // mur nord — ouverture x∈[-108,-102] vers la salle du puits
  centerBox(boxes, 'ph_mine_gallery_wn', -114.5, -2, -16.35, 7, 7, 0.7);
  centerBox(boxes, 'ph_mine_gallery_wn2', -99, -2, -16.35, 6, 7, 0.7);
  centerBox(boxes, 'ph_mine_gallery_wn_lintel', -105, 0.3, -16.35, 6, 2.6, 0.7);
  // mur sud plein
  centerBox(boxes, 'ph_mine_gallery_ws', -107, -2, 6.35, 22, 7, 0.7);
  // mur est — ouverture du tunnel z∈[-6,-2]
  centerBox(boxes, 'ph_mine_gallery_we', -96.35, -2, -11, 0.7, 7, 10);
  centerBox(boxes, 'ph_mine_gallery_we2', -96.35, -2, 2, 0.7, 7, 8);
  centerBox(boxes, 'ph_mine_gallery_we_lintel', -96.35, 0.3, -4, 0.7, 2.6, 4);
  // mur ouest — ouverture du couloir profond z∈[-4,0]
  centerBox(boxes, 'ph_mine_gallery_ww', -118.35, -2, -10, 0.7, 7, 12);
  centerBox(boxes, 'ph_mine_gallery_ww2', -118.35, -2, 3, 0.7, 7, 6);
  centerBox(boxes, 'ph_mine_gallery_ww_lintel', -118.35, 0.3, -2, 0.7, 2.6, 4);

  // --- Salle du puits effondré (nord) : x∈[-110,-100], z∈[-30,-16], sol y-5 ---
  centerBox(boxes, 'ph_mine_shaft_floor', -105, -5.5, -23, 10, 1, 14);
  centerBox(boxes, 'ph_mine_shaft_roof', -105, 0.5, -23, 10, 1, 14);
  centerBox(boxes, 'ph_mine_shaft_ww', -110.35, -2.5, -23, 0.7, 6, 14);
  centerBox(boxes, 'ph_mine_shaft_we', -99.65, -2.5, -23, 0.7, 6, 14);
  // fond nord — éboulis (visuel rochers)
  centerBox(boxes, 'ph_mine_shaft_wn', -105, -2.5, -30.35, 10, 6, 0.7);

  // --- Couloir profond : x∈[-128,-118], z∈[-4,0], rampe descendante y-5 → y-8 ---
  rawBox(boxes, {
    id: 'ph_mine_ramp_deep',
    minX: -128,
    maxX: -118,
    minY: -8.6,
    maxY: -5,
    minZ: -4,
    maxZ: 0,
    solid: true,
    rampDirection: 'east_up',
  });
  centerBox(boxes, 'ph_mine_deep_wall_n', -123, -5.5, -4.35, 10.7, 7, 0.7);
  centerBox(boxes, 'ph_mine_deep_wall_s', -123, -5.5, 0.35, 10.7, 7, 0.7);
  centerBox(boxes, 'ph_mine_deep_roof', -123, -1.4, -2, 10.7, 1.4, 5.4);

  // --- Salle de la pioche : x∈[-142,-128], z∈[-10,4], sol y-8, plafond y-2 ---
  centerBox(boxes, 'ph_mine_final_floor', -135, -9.1, -3, 14, 1, 14);
  centerBox(boxes, 'ph_mine_final_roof', -135, -1.5, -3, 14, 1, 14);
  // mur est — ouverture du couloir z∈[-4,0]
  centerBox(boxes, 'ph_mine_final_we', -128.35, -5, -7, 0.7, 6, 6);
  centerBox(boxes, 'ph_mine_final_we2', -128.35, -5, 2, 0.7, 6, 4);
  centerBox(boxes, 'ph_mine_final_we_lintel', -128.35, -2.8, -2, 0.7, 1.6, 4);
  // autres murs pleins
  centerBox(boxes, 'ph_mine_final_ww', -142.35, -5, -3, 0.7, 6, 14);
  centerBox(boxes, 'ph_mine_final_wn', -135, -5, -10.35, 14, 6, 0.7);
  centerBox(boxes, 'ph_mine_final_ws', -135, -5, 4.35, 14, 6, 0.7);
}

// ============================================================================
// MONTAGNES — col z∈[62,78], bassin en terrasses z∈[78,155] x∈[-28,42]
// terrasse1 y0 (z78-98), rampe z98-108, terrasse2 y3 (z108-126),
// rampe z126-134, terrasse3 y6 (z134-155). Grotte volcanique : bouche est (stub).
// Passage secret du tombeau : fissure est x∈[38,50] z∈[86,100].
// ============================================================================

function buildMountainsColliders(boxes: AabbBox[]) {
  // --- Col d'accès z∈[62,78] x∈[-2,10], sol y0, parois rocheuses ---
  centerBox(boxes, 'ph_mt_pass_floor', 4, -0.5, 70, 12, 1, 16);
  centerBox(boxes, 'ph_mt_pass_wall_w', -3.5, 4, 70, 3, 8, 16);
  centerBox(boxes, 'ph_mt_pass_wall_e', 11.5, 4, 70, 3, 8, 16);

  // --- Terrasse 1 : z∈[78,98] x∈[-28,42], sol y0 ---
  centerBox(boxes, 'ph_mt_t1_floor', 7, -0.5, 88, 70, 1, 20);
  // --- Rampe A : z∈[98,108], monte vers le sud y0 → y3 ---
  rawBox(boxes, {
    id: 'ph_mt_ramp_a',
    minX: -28,
    maxX: 42,
    minY: -1,
    maxY: 3,
    minZ: 98,
    maxZ: 108,
    solid: true,
    rampDirection: 'south_up',
  });
  // --- Terrasse 2 : z∈[108,126], sol y3 ---
  centerBox(boxes, 'ph_mt_t2_floor', 7, 2.5, 117, 70, 1, 18);
  // --- Rampe B : z∈[126,134], y3 → y6 ---
  rawBox(boxes, {
    id: 'ph_mt_ramp_b',
    minX: -28,
    maxX: 42,
    minY: 2,
    maxY: 6,
    minZ: 126,
    maxZ: 134,
    solid: true,
    rampDirection: 'south_up',
  });
  // --- Terrasse 3 : z∈[134,155], sol y6 ---
  centerBox(boxes, 'ph_mt_t3_floor', 10, 5.5, 144.5, 64, 1, 21);

  // --- Falaises périmétriques ---
  // ouest x∈[-30,-27], monte avec les terrasses
  centerBox(boxes, 'ph_mt_cliff_w', -29, 6, 110, 4, 20, 92);
  // est x∈[42,46] — bouche de la grotte volcanique z∈[100,106] à y3 (terrasse2)
  centerBox(boxes, 'ph_mt_cliff_e_n', 44, 8, 74, 4, 24, 24);
  centerBox(boxes, 'ph_mt_cliff_e_s', 44, 8, 139, 4, 24, 42);
  centerBox(boxes, 'ph_mt_cliff_e_lintel', 44, 12.5, 103, 4, 15, 6);
  // sud z∈[155,160]
  centerBox(boxes, 'ph_mt_cliff_s', 7, 10, 157.5, 76, 28, 5);
  // comble nord au-dessus du col (z∈[62,78] au-dessus y8) — masque la transition
  centerBox(boxes, 'ph_mt_pass_roofline_w', -12, 6, 70, 14, 12, 18);
  centerBox(boxes, 'ph_mt_pass_roofline_e', 20, 6, 70, 14, 12, 18);

  // --- Grotte volcanique : couloir stub x∈[42,54] z∈[101,105], sol y3 ---
  rawBox(boxes, {
    id: 'ph_vc_stub_floor',
    minX: 42,
    maxX: 54,
    minY: 1.0,
    maxY: 3.0,
    minZ: 101,
    maxZ: 105,
    solid: true,
    rampDirection: 'east_up',
  });
  centerBox(boxes, 'ph_vc_stub_roof', 48, 6.5, 103, 12, 1, 4);
  centerBox(boxes, 'ph_vc_stub_wall_n', 48, 4.5, 100.65, 12, 4, 0.7);
  centerBox(boxes, 'ph_vc_stub_wall_s', 48, 4.5, 105.35, 12, 4, 0.7);

  // --- Passage secret du tombeau : fissure dans la falaise est ---
  // entrée z∈[88,92] x∈[40,48] depuis terrasse1, virage sud x∈[46,50] z∈[92,100]
  centerBox(boxes, 'ph_tb_path_floor', 45, -0.5, 94, 10, 1, 14);
  // murs de la fissure
  centerBox(boxes, 'ph_tb_path_wall_n', 44, 2.5, 87.65, 8, 6, 0.7);
  centerBox(boxes, 'ph_tb_path_wall_s1', 42.5, 2.5, 92.35, 5, 6, 0.7);
  centerBox(boxes, 'ph_tb_path_wall_e', 50.35, 2.5, 94, 0.7, 6, 14);
  centerBox(boxes, 'ph_tb_path_wall_w1', 39.65, 2.5, 94.5, 0.7, 6, 9);
  centerBox(boxes, 'ph_tb_path_roof', 45, 3.9, 94, 11, 1, 14);
  // rocher masquant l'entrée de la fissure côté terrasse (visuel destructible futur — non, simple décor)
  // la fissure reste ouverte mais discrète : linteau bas y2.5 à l'entrée x40
  centerBox(boxes, 'ph_tb_path_lintel', 40.3, 3.1, 90, 0.8, 2.4, 4);
}

// ============================================================================
// TOMBEAU — souterrain sous les montagnes, entrée x∈[44,48] z∈[100,112]
// rampe descendante vers le sud (y0 → y-7), salle des piliers z∈[112,136],
// salle du sarcophage z∈[136,152]. Item : Clé du temple.
// ============================================================================

function buildTombColliders(boxes: AabbBox[]) {
  // --- Rampe d'entrée : z∈[100,112] x∈[44,48], descend vers le sud ---
  rawBox(boxes, {
    id: 'ph_tomb_ramp_in',
    minX: 44,
    maxX: 48,
    minY: -7.6,
    maxY: 0,
    minZ: 100,
    maxZ: 112,
    solid: true,
    rampDirection: 'north_up',
  });
  // murs et plafond de la descente
  centerBox(boxes, 'ph_tomb_stair_wall_w', 43.65, -3.5, 106, 0.7, 8, 12);
  centerBox(boxes, 'ph_tomb_stair_wall_e', 48.35, -3.5, 106, 0.7, 8, 12);
  centerBox(boxes, 'ph_tomb_stair_roof', 46, 2.4, 107, 5.4, 1.2, 10);
  // bouche en surface : petit cadre ouvert z∈[99,100.5] — pas de collider toit à l'entrée

  // --- Salle des piliers : x∈[36,60] z∈[112,136], sol y-7, plafond y-1 ---
  centerBox(boxes, 'ph_tomb_hall_floor', 48, -7.5, 124, 24, 1, 24);
  centerBox(boxes, 'ph_tomb_hall_roof', 48, -0.5, 124, 24, 1, 24);
  // mur nord — ouverture de la descente x∈[44,48]
  centerBox(boxes, 'ph_tomb_hall_wn', 40, -4, 112.35, 8, 6, 0.7);
  centerBox(boxes, 'ph_tomb_hall_wn2', 54, -4, 112.35, 12, 6, 0.7);
  centerBox(boxes, 'ph_tomb_hall_wn_lintel', 46, -1.9, 112.35, 4, 1.8, 0.7);
  // mur sud — ouverture vers salle du sarcophage x∈[45,51]
  centerBox(boxes, 'ph_tomb_hall_ws', 40.5, -4, 136.35, 9, 6, 0.7);
  centerBox(boxes, 'ph_tomb_hall_ws2', 55.5, -4, 136.35, 9, 6, 0.7);
  centerBox(boxes, 'ph_tomb_hall_ws_lintel', 48, -1.9, 136.35, 6, 1.8, 0.7);
  // murs est/ouest pleins
  centerBox(boxes, 'ph_tomb_hall_we', 60.35, -4, 124, 0.7, 6, 24);
  centerBox(boxes, 'ph_tomb_hall_ww', 35.65, -4, 124, 0.7, 6, 24);

  // --- Salle du sarcophage : x∈[40,56] z∈[136,152], sol y-7 ---
  centerBox(boxes, 'ph_tomb_sarco_floor', 48, -7.5, 144, 16, 1, 16);
  centerBox(boxes, 'ph_tomb_sarco_roof', 48, -0.5, 144, 16, 1, 16);
  centerBox(boxes, 'ph_tomb_sarco_we', 56.35, -4, 144, 0.7, 6, 16);
  centerBox(boxes, 'ph_tomb_sarco_ww', 39.65, -4, 144, 0.7, 6, 16);
  centerBox(boxes, 'ph_tomb_sarco_ws', 48, -4, 152.35, 16, 6, 0.7);
}

// ============================================================================
// FORÊT ANCIENNE — x∈[62,150] z∈[-30,50], sol y0. Temple de pierre x∈[108,132]
// z∈[0,22] : hall + sanctuaire, porte verrouillée (Clé du temple).
// ============================================================================

function buildForestColliders(boxes: AabbBox[]) {
  // sol forestier
  centerBox(boxes, 'ph_forest_floor', 106, -0.5, 10, 88, 1, 80);
  // murs périmétriques (falaises + ronces)
  centerBox(boxes, 'ph_forest_wall_n', 106, 4, -28.5, 88, 8, 3);
  centerBox(boxes, 'ph_forest_wall_s', 106, 4, 48.5, 88, 8, 3);
  centerBox(boxes, 'ph_forest_wall_e', 148.5, 4, 10, 3, 8, 80);
  // mur ouest côté plaines (hors ouverture) — léger retrait x62 pour éviter double paroi
  centerBox(boxes, 'ph_forest_wall_w_n', 63.5, 4, -14, 3, 8, 32);
  centerBox(boxes, 'ph_forest_wall_w_s', 63.5, 4, 32, 3, 8, 32);

  // bosquets impénétrables intérieurs (structure en clairières)
  centerBox(boxes, 'ph_forest_thicket_1', 82, 3, -18, 18, 6, 12);
  centerBox(boxes, 'ph_forest_thicket_2', 92, 3, 30, 22, 6, 14);
  centerBox(boxes, 'ph_forest_thicket_3', 120, 3, -16, 20, 6, 16);
  centerBox(boxes, 'ph_forest_thicket_4', 136, 3, 32, 16, 6, 12);
}

function buildTempleColliders(boxes: AabbBox[]) {
  // --- Temple : x∈[108,132] z∈[0,22], murs y0..6, porte ouest z∈[9,13] ---
  // mur ouest — segments autour de la porte
  centerBox(boxes, 'ph_temple_ww_n', 108.35, 3, 4.5, 0.7, 6, 9);
  centerBox(boxes, 'ph_temple_ww_s', 108.35, 3, 17.5, 0.7, 6, 9);
  centerBox(boxes, 'ph_temple_ww_lintel', 108.35, 4.6, 11, 0.7, 2.8, 4);
  // PORTE verrouillée — collider dynamique tag ph_temple_door
  centerBox(boxes, 'ph_temple_door_block', 108.35, 1.6, 11, 0.7, 3.2, 4, { tag: 'ph_temple_door' });
  // autres murs extérieurs
  centerBox(boxes, 'ph_temple_wn', 120, 3, 0.35, 24, 6, 0.7);
  centerBox(boxes, 'ph_temple_ws', 120, 3, 21.65, 24, 6, 0.7);
  centerBox(boxes, 'ph_temple_we', 131.65, 3, 11, 0.7, 6, 22);
  // toit
  centerBox(boxes, 'ph_temple_roof', 120, 6.5, 11, 24, 1, 22);

  // --- Cloison intérieure x∈[120] — ouverture z∈[9,13] vers le sanctuaire ---
  centerBox(boxes, 'ph_temple_inner_n', 120, 3, 4.5, 0.7, 6, 9);
  centerBox(boxes, 'ph_temple_inner_s', 120, 3, 17.5, 0.7, 6, 9);
  centerBox(boxes, 'ph_temple_inner_lintel', 120, 4.6, 11, 0.7, 2.8, 4);

  // sol intérieur pierre (fin, par-dessus la dalle forêt)
  centerBox(boxes, 'ph_temple_floor', 120, 0.05, 11, 23, 0.12, 21);

  // piédestal des bottes dans le sanctuaire
  centerBox(boxes, 'ph_temple_pedestal', 126, 0.4, 11, 1.4, 0.8, 1.4);
}

export function buildPhColliders(): AabbBox[] {
  const boxes: AabbBox[] = [];
  buildPlainsColliders(boxes);
  buildTowerColliders(boxes);
  buildMineColliders(boxes);
  buildMountainsColliders(boxes);
  buildTombColliders(boxes);
  buildForestColliders(boxes);
  buildTempleColliders(boxes);
  buildVolcanoColliders(boxes);
  buildBridgeColliders(boxes);
  // Épilogue "monde mort" : les chemins des plaines se bouchent (sauf le nord vers la glace).
  // Tags '!ph_dead_world' = colliders actifs seulement quand le flag est posé.
  centerBox(boxes, 'ph_end_block_mine', -56, 6, -3, 6, 14, 18, { tag: '!ph_dead_world' });
  centerBox(boxes, 'ph_end_block_col', 5, 7, 67, 22, 16, 10, { tag: '!ph_dead_world' });
  centerBox(boxes, 'ph_end_block_forest', 60, 6, 12, 10, 14, 56, { tag: '!ph_dead_world' });
  buildRuinsColliders(boxes);
  buildSwampColliders(boxes);
  buildIceColliders(boxes);
  return boxes;
}

// ============================================================================
// ROYAUME DE GLACE — nord z∈[-160,-70], x∈[-40,40], sol y0.
// Iceberg destructible au z-100 (bâton de rayon), route des glaciers derrière,
// sanctuaire au z-150 menant au Cœur du monde.
// ============================================================================

/**
 * Piles de pics de glace destructibles (rayon ardent).
 * Source unique : coords locales + échelle — utilisée par les colliders ET
 * par buildPhDestructibles pour que boîte de collision et visuel coïncident.
 */
export const PH_ICE_SPIKES: ReadonlyArray<readonly [number, number, number]> = [
  [-15, -80, 1.2], [18, -86, 0.9], [-25, -95, 1.5], [28, -100, 1.1], [-8, -108, 0.8],
  [14, -120, 1.0], [-18, -125, 1.3], [8, -88, 0.7], [-30, -115, 1.0], [24, -132, 1.1],
];

function buildIceColliders(boxes: AabbBox[]) {
  // sol neigeux — plaques (trou pour crevasses décoratives)
  centerBox(boxes, 'ph_ic_ground_main', 0, -0.25, -106, 80, 0.5, 72);
  centerBox(boxes, 'ph_ic_ground_strip_w', -22.5, -0.25, -151, 35, 0.5, 18);
  centerBox(boxes, 'ph_ic_ground_strip_e', 22.5, -0.25, -151, 35, 0.5, 18); // x -40..40 z -70..-160
  // falaises périphériques
  centerBox(boxes, 'ph_ic_cliff_w', -43, 6, -115, 6, 14, 90);
  centerBox(boxes, 'ph_ic_cliff_e', 43, 6, -115, 6, 14, 90);
  centerBox(boxes, 'ph_ic_cliff_n_w', -25, 8, -163, 40, 18, 6);
  centerBox(boxes, 'ph_ic_cliff_n_e', 25, 8, -163, 40, 18, 6);
  centerBox(boxes, 'ph_ic_cliff_n_top', 0, 13.9, -163, 10, 6.2, 6);
  // falaises latérales côté plaines z-70 — laisse passage arche x -4..4
  centerBox(boxes, 'ph_ic_cliff_s1', -22, 5, -68, 36, 12, 5);
  centerBox(boxes, 'ph_ic_cliff_s2', 22, 5, -68, 36, 12, 5);

  // masse de l'iceberg (collider dynamique — disparaît à la fonte).
  // Une seule grosse boîte débordait de plusieurs mètres : les rochers sont des
  // sphères, larges au milieu (couverture du visuel : x 992..1007, z -107..-88)
  // mais bien plus étroites à hauteur de joueur. Empreinte mesurée sur le mesh
  // entre y0.6 et y2.2 : x 994..1006, z -104..-92. On la découpe en 4 tranches
  // (même tag) pour ne pas bloquer 4 m avant la glace visible.
  const ICE = 'ph_iceberg_block';
  centerBox(boxes, 'ph_ic_iceberg_n', -1, 5, -102, 5, 12, 2, { tag: ICE });
  centerBox(boxes, 'ph_ic_iceberg_c', 0, 5, -99, 12, 12, 4, { tag: ICE });
  centerBox(boxes, 'ph_ic_iceberg_s1', 0, 5, -95.5, 10, 12, 3, { tag: ICE });
  centerBox(boxes, 'ph_ic_iceberg_s2', -2, 2.5, -93.7, 3, 7, 0.6, { tag: ICE });

  // piles de pics de glace (destructibles au rayon) — un collider par pile,
  // supprimé avec le tag quand la glace fond. Taille = empreinte mesurée du
  // visuel à hauteur de joueur (3.6 x 4.3), pas la boîte de config.
  PH_ICE_SPIKES.forEach(([sx, sz], i) => {
    centerBox(boxes, `ph_ic_spike_${i}`, sx, 1.45, sz - 0.1, 3.6, 3.9, 4.3, { tag: `ph_icespike_${i}` });
  });

  // --- route des glaciers : au-delà de l'iceberg z-100, montée par terrasses vers le sanctuaire ---
  // terrasse 1 z -108..-118 y2
  centerBox(boxes, 'ph_ic_terr1', 0, 1.5, -113, 20, 1, 10);
  rawBox(boxes, {
    id: 'ph_ic_ramp1',
    minX: -6,
    maxX: 6,
    minY: -0.5,
    maxY: 2,
    minZ: -108,
    maxZ: -102,
    solid: true,
    rampDirection: 'north_up',
  });
  // terrasse 2 z -118..-128 y4
  centerBox(boxes, 'ph_ic_terr2', 0, 3.5, -123, 18, 1, 10);
  rawBox(boxes, {
    id: 'ph_ic_ramp2',
    minX: -5,
    maxX: 5,
    minY: 1.5,
    maxY: 4,
    minZ: -118,
    maxZ: -113,
    solid: true,
    rampDirection: 'north_up',
  });
  // terrasse 3 z -128..-140 y6 — parvis du sanctuaire
  centerBox(boxes, 'ph_ic_terr3', 0, 5.5, -136, 34, 1, 16);
  // arène du boss : parapets latéraux — le parvis élargi sert d'arène dédiée
  centerBox(boxes, 'ph_ic_arena_wall_w', -16.8, 7.2, -136, 1.4, 4.4, 16);
  centerBox(boxes, 'ph_ic_arena_wall_e', 16.8, 7.2, -136, 1.4, 4.4, 16);

  // --- sanctuaire : entrée z-140, couloir descendant vers le Cœur y6 → y-20 ---
  // façade
  centerBox(boxes, 'ph_sa_front_w', -8, 11, -141, 8, 12, 2);
  centerBox(boxes, 'ph_sa_front_e', 8, 11, -141, 8, 12, 2);
  centerBox(boxes, 'ph_sa_lintel', 0, 14, -141, 8.5, 4, 2); // linteau au-dessus ouverture x-4..4
  // (le sceau du demon est au fond de l'arene, z-197 — la descente est libre)
  // couloir de descente x -5..5 z -142..-172 : rampe y6 → y-12
  rawBox(boxes, {
    id: 'ph_sa_ramp',
    minX: -5,
    maxX: 5,
    minY: -12,
    maxY: 6,
    minZ: -172,
    maxZ: -142,
    solid: true,
    rampDirection: 'south_up',
  });
  centerBox(boxes, 'ph_sa_wall_w', -5.7, -2, -157, 1.4, 22, 32);
  centerBox(boxes, 'ph_sa_wall_e', 5.7, -2, -157, 1.4, 22, 32);
  centerBox(boxes, 'ph_sa_roof', 0, 10.2, -157, 12, 1.5, 32);
  centerBox(boxes, 'ph_sa_backfill_w', -5, 2, -174.5, 3, 30, 3);
  centerBox(boxes, 'ph_sa_backfill_e', 5, 2, -174.5, 3, 30, 3);
  centerBox(boxes, 'ph_sa_backfill_top', 0, 6.5, -174.5, 7, 21, 3);

  // --- salle du Cœur x -12..12 z -196..-174, sol y-12 ---
    centerBox(boxes, 'ph_sa_heart_floor', 0, -12.5, -184, 24, 1, 24);
  centerBox(boxes, 'ph_sa_heart_wall_w', -12.6, -5, -185, 1.2, 16, 22);
  centerBox(boxes, 'ph_sa_heart_wall_e', 12.6, -5, -185, 1.2, 16, 22);
  // (ancien mur sud supprime : l'arene s'ouvre sur le sceau z-197 puis la salle du coeur)
  centerBox(boxes, 'ph_sa_heart_wall_n1', -8, -5, -173.7, 9, 16, 1.2);
  centerBox(boxes, 'ph_sa_heart_wall_n2', 8, -5, -173.7, 9, 16, 1.2);
  centerBox(boxes, 'ph_sa_heart_lintel', 0, -0.5, -173.7, 7, 7, 1.2); // dessus ouverture x-3..3 y-9..-4
  centerBox(boxes, 'ph_sa_heart_roof', 0, 3.5, -185, 24, 1, 22);
  // --- fond de l'arene z-197 : mur + sceau du demon (s'ouvre a sa mort) ---
  centerBox(boxes, 'ph_sa_arena_back_w', -7.5, -5, -197, 9, 16, 1.2);
  centerBox(boxes, 'ph_sa_arena_back_e', 7.5, -5, -197, 9, 16, 1.2);
  centerBox(boxes, 'ph_sa_arena_back_lintel', 0, -1, -197, 6, 8, 1.2);
  centerBox(boxes, 'ph_sa_demon_gate', 0, -8, -197, 6, 8, 1.2, { tag: 'ph_demon_gate' });
  centerBox(boxes, 'ph_sa_seal_threshold', 0, -12.5, -196.5, 6, 1, 1);
  // --- salle du Coeur x -8..8 z -198..-214, sol y-12 (derriere le sceau) ---
  centerBox(boxes, 'ph_sa_chamber_floor', 0, -12.5, -206, 18, 1, 18);
  centerBox(boxes, 'ph_sa_chamber_wall_w', -8.6, -5, -206, 1.2, 16, 18);
  centerBox(boxes, 'ph_sa_chamber_wall_e', 8.6, -5, -206, 1.2, 16, 18);
  centerBox(boxes, 'ph_sa_chamber_wall_s', 0, -5, -214.4, 18, 16, 1.2);
  centerBox(boxes, 'ph_sa_chamber_roof', 0, 3.5, -206, 18, 1, 18);
  // autel du cœur au fond de la salle
  centerBox(boxes, 'ph_sa_altar', 0, -11, -208, 4, 2, 3);
}

// ============================================================================
// MARAIS — x∈[55,115] z∈[206,300], sol y0.
// Descente du pont en rampe, bassins d'eau profonde, gaz toxique,
// station de recherche au est, phare englouti dans le grand bassin.
// ============================================================================

function buildSwampColliders(boxes: AabbBox[]) {
  // --- descente depuis le pont sud (z 204..224, y6 → y0) ---
  rawBox(boxes, {
    id: 'ph_sw_descent_ramp',
    minX: 80,
    maxX: 92,
    minY: -0.6,
    maxY: 7.8,
    minZ: 206,
    maxZ: 224,
    solid: true,
    rampDirection: 'north_up',
  });
  // murs de la descente
  centerBox(boxes, 'ph_sw_descent_wall_w', 79.5, 3, 215, 1, 9, 18);
  centerBox(boxes, 'ph_sw_descent_wall_e', 92.5, 3, 215, 1, 9, 18);

  // --- plaques du sol marécageux (y -0.5..0) ---
  centerBox(boxes, 'ph_sw_ground_east', 100.5, -0.25, 262, 29, 0.5, 76); // x 86..115 z 224..300
  centerBox(boxes, 'ph_sw_ground_north', 70.5, -0.25, 232, 31, 0.5, 16); // x 55..86 z 224..240
  centerBox(boxes, 'ph_sw_ground_mid', 82, -0.25, 252, 8, 0.5, 24); // x 78..86 z 240..264
  centerBox(boxes, 'ph_sw_ground_west', 58.5, -0.25, 252, 7, 0.5, 24); // x 55..62 z 240..264
  centerBox(boxes, 'ph_sw_ground_btwn', 70, -0.25, 260, 16, 0.5, 8); // x 62..78 z 256..264
  centerBox(boxes, 'ph_sw_ground_southwest', 58.5, -0.25, 282, 7, 0.5, 32); // hmm — couvert par grand bassin ; bande x55..58.5 z264..296
  // falaises périphériques
  centerBox(boxes, 'ph_sw_cliff_w', 52, 5, 262, 6, 12, 80); // x 49..55
  centerBox(boxes, 'ph_sw_cliff_e', 118, 5, 262, 6, 12, 80); // x 115..121
  centerBox(boxes, 'ph_sw_cliff_s', 85, 5, 301, 72, 12, 6); // z 298..304
  // falaise nord-est comblant hors descente
  centerBox(boxes, 'ph_sw_cliff_ne', 105, 5, 218, 22, 12, 28); // x 94..116 z 204..232
  centerBox(boxes, 'ph_sw_cliff_nw', 64, 5, 215, 26, 12, 22); // x 51..77 z 204..226 (laisse rampe x80..92)

  // --- petit bassin x 62..78 z 240..256 : fond y-5, parois ---
  centerBox(boxes, 'ph_sw_pond1_floor', 70, -5.25, 248, 16, 0.5, 16);
  centerBox(boxes, 'ph_sw_pond1_wall_n', 70, -2.5, 239.75, 16, 5.5, 0.5);
  centerBox(boxes, 'ph_sw_pond1_wall_s', 70, -2.5, 256.25, 16, 5.5, 0.5);
  centerBox(boxes, 'ph_sw_pond1_wall_w', 61.75, -2.5, 248, 0.5, 5.5, 16);
  centerBox(boxes, 'ph_sw_pond1_wall_e', 78.25, -2.5, 248, 0.5, 5.5, 16);

  // --- grand bassin x 58..86 z 264..296 : fond y-12, parois ---
  centerBox(boxes, 'ph_sw_pond2_floor', 72, -12.25, 280, 28, 0.5, 32);
  centerBox(boxes, 'ph_sw_pond2_wall_n', 72, -6, 263.75, 28, 12.5, 0.5);
  centerBox(boxes, 'ph_sw_pond2_wall_s', 72, -6, 296.25, 28, 12.5, 0.5);
  centerBox(boxes, 'ph_sw_pond2_wall_w', 57.75, -6, 280, 0.5, 12.5, 32);
  centerBox(boxes, 'ph_sw_pond2_wall_e', 86.25, -6, 280, 0.5, 12.5, 32);

  // --- station de recherche x 90..104 z 240..260 ---
  // murs extérieurs h5, entrée sud x 95..98 z 260
  centerBox(boxes, 'ph_st_wall_n', 97, 2.5, 240.4, 14, 5, 0.8);
  centerBox(boxes, 'ph_st_wall_w', 90.4, 2.5, 250, 0.8, 5, 20);
  centerBox(boxes, 'ph_st_wall_e', 103.6, 2.5, 250, 0.8, 5, 20);
  centerBox(boxes, 'ph_st_wall_s1', 92.5, 2.5, 259.6, 5, 5, 0.8); // sud ouest de la porte
  centerBox(boxes, 'ph_st_wall_s2', 101, 2.5, 259.6, 6, 5, 0.8); // sud est de la porte
  centerBox(boxes, 'ph_st_door_lintel', 96.5, 4.3, 259.6, 3.2, 1.4, 0.8); // linteau au-dessus porte x95..98
  // cloison intérieure z252 avec porte x 93..96
  centerBox(boxes, 'ph_st_part_w', 91.5, 2.5, 252, 3, 5, 0.7);
  centerBox(boxes, 'ph_st_part_e', 99.75, 2.5, 252, 8.5, 5, 0.7);
  centerBox(boxes, 'ph_st_part_lintel', 94.5, 4.3, 252, 3.2, 1.4, 0.7);
  // toit partiel (moitié nord effondrée — ouvert ciel)
  centerBox(boxes, 'ph_st_roof', 97, 5.2, 251, 14, 0.6, 18);
  // escalier vers sous-sol inondé : rampe x 99..103 z 242..246 descend y0 → y-4 (north_up haut au nord)
  rawBox(boxes, {
    id: 'ph_st_down_ramp',
    minX: 99,
    maxX: 103,
    minY: -4.6,
    maxY: 0,
    minZ: 242,
    maxZ: 246,
    solid: true,
    rampDirection: 'south_up',
  });
  // salle basse inondée x 96..104 z 234..242, sol y-4
  centerBox(boxes, 'ph_st_low_floor', 100, -4.25, 238, 8, 0.5, 8);
  centerBox(boxes, 'ph_st_low_wall_n', 100, -2, 233.7, 8, 5, 0.6);
  centerBox(boxes, 'ph_st_low_wall_w', 95.7, -2, 238, 0.6, 5, 8);
  centerBox(boxes, 'ph_st_low_wall_e', 104.3, -2, 238, 0.6, 5, 8);
  centerBox(boxes, 'ph_st_low_roof', 100, 0.4, 238, 8, 0.8, 8); // plafond y0..0.8 = sous le sol de la station hmm — chevauchement acceptable
  // comble sous la rampe et autour salle basse
  centerBox(boxes, 'ph_st_low_fill', 93, -2.5, 238, 6, 5, 10);
  // pedestal du scaphandre dans le labo
  centerBox(boxes, 'ph_st_pedestal', 97, 0.4, 245, 1.4, 0.8, 1.4);

  // --- phare englouti : tour x 68..76 z 276..284, du fond y-12 au sommet y8 ---
  // murs extérieurs (4 côtés) avec entrée est sous l'eau y -10..-7 z 279..281
  centerBox(boxes, 'ph_lh_wall_n', 72, -2, 276.4, 8, 20, 0.8);
  centerBox(boxes, 'ph_lh_wall_s', 72, -2, 283.6, 8, 20, 0.8);
  centerBox(boxes, 'ph_lh_wall_w', 68.4, -2, 280, 0.8, 20, 8);
  // mur est en 3 segments autour de l'entrée
  centerBox(boxes, 'ph_lh_wall_e_low', 75.6, -11, 280, 0.8, 2, 8); // y -12..-10
  centerBox(boxes, 'ph_lh_wall_e_high', 75.6, 1.5, 280, 0.8, 13, 8); // y -7..8 hmm — trop large, affine ci-dessous
  // paliers intérieurs avec trous en alternance (nage verticale)
  // palier1 y-6 : couvre nord — trou au sud
  centerBox(boxes, 'ph_lh_floor1', 72, -6.3, 278.5, 7, 0.6, 5); // z 276..281
  // palier2 y-0.5 : couvre sud — trou au nord
    centerBox(boxes, 'ph_lh_floor2', 72, -0.8, 278.5, 7, 0.6, 5); // z 279..284
  // salle supérieure : sol y5.5 plein
    centerBox(boxes, 'ph_lh_topfloor', 72, 5.2, 278.5, 7, 0.6, 5);
  // ouverture salle : trou dans floor2 côté nord z 276..279 comblé partiellement — la montée passe par trou nord du palier2
  // toit du phare
  centerBox(boxes, 'ph_lh_roof', 72, 7.8, 280, 8, 0.6, 8);
  // pedestal du bâton de rayon dans la salle supérieure
  centerBox(boxes, 'ph_lh_pedestal', 72, 5.9, 278, 1.4, 0.8, 1.4);
}

// ============================================================================
// RUINES CÉLESTES — plateau x∈[35,55] z∈[-52,-32] hauteur y12.
// Tunnel secondaire x∈[35,47] z∈[-44,-40], rampe y0 → y12 vers l'ouest en entrant,
// sommet : sol de l'observatoire, piédestal du Double saut.
// ============================================================================

function buildRuinsColliders(boxes: AabbBox[]) {
  // masse du plateau (parois épaisses autour du tunnel) — découpée en blocs
  // bloc nord z∈[-52,-40]
  centerBox(boxes, 'ph_ruins_mass_n', 45, 6, -48, 20, 12, 8);
  // bloc sud z∈[-38,-32]
  centerBox(boxes, 'ph_ruins_mass_s', 45, 6, -35, 20, 12, 6);
  // bloc ouest x∈[35,38] z∈[-40,-34] hmm — couvert par mass_s/n partiellement ; compléments latéraux du tunnel
  // tunnel rampe x∈[35,47] z∈[-44,-40] : haut à l'est (x47, y12), bas à l'ouest (x35, y0)
  rawBox(boxes, {
    id: 'ph_ruins_ramp',
    minX: 35,
    maxX: 47,
    minY: -0.6,
    maxY: 12,
    minZ: -44,
    maxZ: -40,
    solid: true,
    rampDirection: 'east_up',
  });
  // parois du tunnel
  centerBox(boxes, 'ph_ruins_tun_wall_n', 41, 5, -44.35, 12, 13, 0.7);
  centerBox(boxes, 'ph_ruins_tun_wall_s', 41, 5, -39.65, 12, 13, 0.7);
  centerBox(boxes, 'ph_ruins_tun_roof', 41, 15.1, -42, 12, 1.2, 5.4);
  // masse est du tunnel x∈[47,55] z∈[-44,-40] : remplissage bas sous le sol du sommet,
  // pour ne pas boucher la sortie de la rampe vers l'observatoire
  centerBox(boxes, 'ph_ruins_mass_e', 51, 5.6, -42, 8, 11.4, 4);
  // entrée du tunnel : cadre ouvert à x35 z∈[-44,-40] — pas de mur (entrée libre depuis les plaines)
  // bouchons pleins de part et d'autre de l'escalier : impossible de passer à côté (fissure visuelle plus large que le tunnel)
  centerBox(boxes, 'ph_ruins_fill_n', 41, 6, -44.75, 12, 12, 1.5);
  centerBox(boxes, 'ph_ruins_fill_s', 41, 6, -39.25, 12, 12, 1.5);

  // --- sommet : sol de l'observatoire y12 x∈[38,52] z∈[-49,-35] ---
  centerBox(boxes, 'ph_ruins_top_floor_n', 45, 11.7, -46.75, 14, 0.6, 4.5);
  centerBox(boxes, 'ph_ruins_top_floor_s', 45, 11.7, -37.25, 14, 0.6, 4.5);
  centerBox(boxes, 'ph_ruins_top_floor_w', 40.5, 11.7, -42, 5, 0.6, 4.5);
  centerBox(boxes, 'ph_ruins_top_floor_e', 49.75, 11.7, -42, 4.5, 0.6, 4.5);
  // murs en ruine de l'observatoire (anneau brisé, hauteur 3) — segments avec brèches
  centerBox(boxes, 'ph_ruins_wall_n1', 40.5, 13.7, -48.6, 5, 3.4, 0.8);
  centerBox(boxes, 'ph_ruins_wall_n2', 49.5, 13.5, -48.6, 5, 3.0, 0.8);
  centerBox(boxes, 'ph_ruins_wall_s1', 41, 13.6, -35.4, 6, 3.2, 0.8);
  centerBox(boxes, 'ph_ruins_wall_e1', 51.6, 13.7, -46.25, 0.8, 3.4, 4.5);
  centerBox(boxes, 'ph_ruins_wall_e2', 51.6, 13.5, -37.75, 0.8, 3.0, 4.5);
  centerBox(boxes, 'ph_ruins_wall_w1', 38.4, 13.6, -46, 0.8, 3.2, 5);
  // côté ouest z∈[-41,-38] : pas de mur — sortie du tunnel + vue plongeante (brisé)
  // rebord de sécurité partout sauf sortie : le vide est mortellement évitable mais franchissable
  // piédestal central
  centerBox(boxes, 'ph_ruins_pedestal', 48.5, 12.4, -45.5, 1.6, 1.4, 1.6);
}

// ============================================================================
// GROTE VOLCANIQUE — entrée x∈[54,66] z∈[101,105] y3, descente x∈[66,76],
// chambre de lave x∈[76,100] z∈[92,116] y-6, tunnel de sortie z∈[116,158]
// x∈[84,88] remontant y-6 → y6 vers le rebord du pont.
// ============================================================================

function buildVolcanoColliders(boxes: AabbBox[]) {
  // --- tunnel d'entrée x∈[54,66] z∈[101,105], sol y3 plat ---
  centerBox(boxes, 'ph_vc_tun_floor', 60, 2.5, 103, 12, 1, 4);
  centerBox(boxes, 'ph_vc_tun_roof', 60, 6.5, 103, 12, 1, 4);
  centerBox(boxes, 'ph_vc_tun_wall_n', 60, 4.5, 100.65, 12, 4, 0.7);
  centerBox(boxes, 'ph_vc_tun_wall_s', 60, 4.5, 105.35, 12, 4, 0.7);

  // --- descente x∈[66,76] z∈[101,105], rampe y3 → y-6 (haut à l'ouest) ---
  rawBox(boxes, {
    id: 'ph_vc_ramp_down',
    minX: 66,
    maxX: 76,
    minY: -5.4,
    maxY: 3,
    minZ: 101,
    maxZ: 105,
    solid: true,
    rampDirection: 'west_up',
  });
  centerBox(boxes, 'ph_vc_ramp_wall_n', 71, -2, 100.65, 10.7, 10, 0.7);
  centerBox(boxes, 'ph_vc_ramp_wall_s', 71, -2, 105.35, 10.7, 10, 0.7);
  centerBox(boxes, 'ph_vc_ramp_roof_a', 68.3, 6.2, 103, 5.2, 1, 5.4);
  centerBox(boxes, 'ph_vc_ramp_roof_b', 73.7, 1.9, 103, 5.6, 1, 5.4);

  // --- chambre de lave x∈[76,100] z∈[92,116] : sol de lave y-6.5, chemins de basalte y-5.6 ---
  // bassin de lave (sol solide sous la lave)
  centerBox(boxes, 'ph_vc_lava_basin', 88, -7.2, 104, 24, 1, 24);
  // chemins de basalte (passages sûrs au-dessus de la lave) — zigzag ouest→est
  centerBox(boxes, 'ph_vc_path_1', 80, -6.0, 103, 5, 1.2, 3);
  centerBox(boxes, 'ph_vc_path_2', 85, -6.0, 99, 3, 1.2, 7);
  centerBox(boxes, 'ph_vc_path_3', 89.5, -6.0, 97, 6, 1.2, 3);
  centerBox(boxes, 'ph_vc_path_4', 94, -6.0, 101, 3, 1.2, 7);
  centerBox(boxes, 'ph_vc_path_5', 97.5, -6.0, 104, 4, 1.2, 3);
  // rive ouest (entrée) et rive est (sortie)
  centerBox(boxes, 'ph_vc_shore_w', 77, -6.0, 103, 2.5, 1.2, 5);
  centerBox(boxes, 'ph_vc_shore_e', 99, -6.0, 105.5, 2.5, 1.2, 5);
  // murs de la chambre
  centerBox(boxes, 'ph_vc_cave_wn', 88, -3, 91.65, 24, 8, 0.7);
  centerBox(boxes, 'ph_vc_cave_ws_w', 80, -3, 116.35, 8, 8, 0.7);
  centerBox(boxes, 'ph_vc_cave_ws_e', 91, -3, 116.35, 6, 8, 0.7);
  centerBox(boxes, 'ph_vc_cave_ww_n', 75.65, -3, 100.25, 0.7, 8, 0.5);
  centerBox(boxes, 'ph_vc_cave_ww_s', 75.65, -3, 110.75, 0.7, 8, 10.5);
  centerBox(boxes, 'ph_vc_cave_we', 100.35, -3, 98, 0.7, 8, 12);
  // plafond de la chambre
  centerBox(boxes, 'ph_vc_cave_roof', 88, 1.6, 104, 25, 1.2, 25);
  // ouverture du tunnel de sortie dans le mur sud x∈[84,88] (pas de mur à cet endroit — ws décalé)
  centerBox(boxes, 'ph_vc_cave_ws2', 97, -3, 116.35, 6, 8, 0.7);

  // --- tunnel de sortie z∈[116,156] x∈[84,88], rampe montante y-6 → y6 (haut au sud) ---
  rawBox(boxes, {
    id: 'ph_vc_ramp_out',
    minX: 84,
    maxX: 88,
    minY: -6.6,
    maxY: 6,
    minZ: 116,
    maxZ: 142,
    solid: true,
    rampDirection: 'south_up',
  });
  // section plate haute z∈[142,158]
  centerBox(boxes, 'ph_vc_out_flat', 86, 5.5, 150, 4, 1, 16);
  // murs du tunnel de sortie
  centerBox(boxes, 'ph_vc_out_wall_w', 83.65, 0, 137, 0.7, 16, 42);
  centerBox(boxes, 'ph_vc_out_wall_e', 88.35, 0, 137, 0.7, 16, 42);
  centerBox(boxes, 'ph_vc_out_roof', 86, 10.6, 137, 5.4, 1.2, 42);
}

// ============================================================================
// PONT ANTIQUE — rebord x∈[78,94] z∈[158,162] y6, gouffre z∈[162,196],
// pont en pierre x∈[83,89] effondré au milieu z∈[174,184], rive sud z∈[194,210].
// ============================================================================

function buildBridgeColliders(boxes: AabbBox[]) {
  // rebord de sortie (falaise)
  centerBox(boxes, 'ph_br_ledge', 86, 5.5, 160, 16, 1, 5);
  // parois du rebord
  centerBox(boxes, 'ph_br_ledge_wall_w', 77.5, 9, 160, 1, 7, 5);
  centerBox(boxes, 'ph_br_ledge_wall_e', 94.5, 9, 160, 1, 7, 5);

  // gouffre : fond rocheux y-18 (survivable), remontée possible côté nord
  centerBox(boxes, 'ph_br_chasm_floor', 86, -20, 179, 40, 4, 34);
  // parois est/ouest du gouffre
  centerBox(boxes, 'ph_br_chasm_wall_w', 65, -6, 179, 2, 26, 36);
  centerBox(boxes, 'ph_br_chasm_wall_e', 107, -6, 179, 2, 26, 36);
  centerBox(boxes, 'ph_br_chasm_wall_n', 86, -10.3, 162.35, 40, 17.4, 0.7);
  centerBox(boxes, 'ph_br_chasm_wall_s', 86, -6, 195.65, 40, 26, 0.7);
  // rampe de remontée côté nord-ouest x∈[66,78] z∈[164,172] y-18 → y6 (haut à l'est)
  rawBox(boxes, {
    id: 'ph_br_ramp_escape',
    minX: 66,
    maxX: 78,
    minY: -18.6,
    maxY: 6,
    minZ: 164,
    maxZ: 172,
    solid: true,
    rampDirection: 'east_up',
  });

  // pont en pierre x∈[83,89] — section nord z∈[160,174], section sud z∈[184,196]
  centerBox(boxes, 'ph_br_deck_n', 86, 5.6, 167, 6, 0.8, 14);
  centerBox(boxes, 'ph_br_deck_s', 86, 8.0, 188, 6, 0.8, 16);
  // piles du pont descendent dans le gouffre
  centerBox(boxes, 'ph_br_pillar_n', 86, -6, 171, 4, 23, 3);
  centerBox(boxes, 'ph_br_pillar_s', 86, -5, 187, 4, 26, 3);
  // parapets du pont (bas, ne bloquent pas le double saut au-dessus du vide)
  centerBox(boxes, 'ph_br_rail_nw', 83.2, 6.4, 165, 0.4, 0.9, 10);
  centerBox(boxes, 'ph_br_rail_ne', 88.8, 6.4, 165, 0.4, 0.9, 10);
  centerBox(boxes, 'ph_br_rail_sw', 83.2, 8.4, 191, 0.4, 0.9, 10);
  centerBox(boxes, 'ph_br_rail_se', 88.8, 8.4, 191, 0.4, 0.9, 10);

  // rive sud z∈[196,210] x∈[70,102], sol y6 — cul-de-sac en attendant le marais
  centerBox(boxes, 'ph_br_south_floor', 86, 7.3, 203, 32, 1, 14);
  centerBox(boxes, 'ph_br_south_wall_w2', 74.5, 11.2, 210.5, 9, 6.6, 1);
  centerBox(boxes, 'ph_br_south_wall_e2', 97.5, 11.2, 210.5, 11, 6.6, 1);
  centerBox(boxes, 'ph_br_south_wall_w', 69.5, 10, 203, 1, 9, 14);
  centerBox(boxes, 'ph_br_south_wall_e', 102.5, 10, 203, 1, 9, 14);
}

// ============================================================================
// Interactables
// ============================================================================

export function buildPhInteractables(): InteractableItem[] {
  return [
    {
      id: 'ph_note_intro',
      kind: 'note',
      noteId: 'ph_intro_letter',
      position: { x: X + 3.4, y: 12.6, z: -37.6 },
      radius: 2.4,
      label: 'Lire la lettre froissée',
    },
    {
      id: 'ph_cp_plains',
      kind: 'checkpoint',
      checkpointId: 'ph_plains',
      position: { x: X + 0.8, y: 0.4, z: -18 },
      radius: 2.6,
      label: 'Se reposer au brasero',
    },
    {
      id: 'ph_chest_bow',
      kind: 'ph_chest',
      position: { x: X + PH_BOW_CHEST.x, y: PH_BOW_CHEST.y + 0.5, z: PH_BOW_CHEST.z },
      radius: 2.6,
      label: 'Ouvrir le coffre du chasseur',
    },
    {
      id: 'ph_item_pickaxe',
      kind: 'ph_item',
      phItem: 'pickaxe',
      position: { x: X - 136, y: -7.2, z: -3 },
      radius: 2.4,
      label: 'Prendre la Pioche',
    },
    {
      id: 'ph_cp_mine',
      kind: 'checkpoint',
      checkpointId: 'ph_mine',
      position: { x: X - 99, y: -4.6, z: 2 },
      radius: 2.6,
      label: 'Se reposer au brasero',
    },
    {
      id: 'ph_note_mine',
      kind: 'note',
      noteId: 'ph_mine_note',
      position: { x: X - 104, y: -4.4, z: -12.5 },
      radius: 2.2,
      label: 'Lire la note du mineur',
    },
    {
      id: 'ph_item_templekey',
      kind: 'ph_item',
      phItem: 'templeKey',
      position: { x: X + 48, y: -6.2, z: 148 },
      radius: 2.4,
      label: 'Prendre la Clé du temple',
    },
    {
      id: 'ph_cp_tomb',
      kind: 'checkpoint',
      checkpointId: 'ph_tomb',
      position: { x: X + 42, y: -6.6, z: 118 },
      radius: 2.6,
      label: 'Se reposer au brasero',
    },
    {
      id: 'ph_door_temple',
      kind: 'ph_door',
      phDoorId: 'ph_temple_door',
      position: { x: X + 107.5, y: 1.2, z: 11 },
      radius: 2.6,
      label: 'Ouvrir la porte du temple',
    },
    {
      id: 'ph_item_boots',
      kind: 'ph_item',
      phItem: 'obsidianBoots',
      position: { x: X + 126, y: 1.3, z: 11 },
      radius: 2.4,
      label: 'Prendre les Bottes d’obsidienne',
    },
    {
      id: 'ph_cp_forest',
      kind: 'checkpoint',
      checkpointId: 'ph_forest',
      position: { x: X + 100, y: 0.4, z: 11 },
      radius: 2.6,
      label: 'Se reposer au brasero',
    },
    {
      id: 'ph_note_temple',
      kind: 'note',
      noteId: 'ph_temple_note',
      position: { x: X + 124, y: 0.6, z: 18 },
      radius: 2.2,
      label: 'Lire l’inscription du sanctuaire',
    },
    {
      id: 'ph_cp_volcano',
      kind: 'checkpoint',
      checkpointId: 'ph_volcano',
      position: { x: X + 58, y: 3.4, z: 103 },
      radius: 2.6,
      label: 'Se reposer au brasero',
    },
    {
      id: 'ph_note_bridge',
      kind: 'note',
      noteId: 'ph_bridge_note',
      position: { x: X + 84, y: 6.4, z: 161 },
      radius: 2.4,
      label: 'Lire la pierre du pont',
    },
    {
      id: 'ph_item_doublejump',
      kind: 'ph_item',
      phItem: 'doubleJump',
      position: { x: X + 48.5, y: 13.6, z: -45.5 },
      radius: 2.4,
      label: 'Recevoir le Double saut',
    },
    {
      id: 'ph_cp_ruins',
      kind: 'checkpoint',
      checkpointId: 'ph_ruins',
      position: { x: X + 48.5, y: 12.4, z: -38.5 },
      radius: 2.6,
      label: 'Se reposer au brasero',
    },
    {
      id: 'ph_note_ruins',
      kind: 'note',
      noteId: 'ph_ruins_note',
      position: { x: X + 40, y: 12.5, z: -46.5 },
      radius: 2.2,
      label: 'Lire la tablette céleste',
    },
    {
      id: 'ph_item_diving',
      kind: 'ph_item',
      phItem: 'divingSuit',
      position: { x: X + 97, y: 1.0, z: 245 },
      radius: 2.4,
      label: 'Prendre le Scaphandre',
    },
    {
      id: 'ph_item_raystaff',
      kind: 'ph_item',
      phItem: 'rayStaff',
      position: { x: X + 72, y: 6.4, z: 278 },
      radius: 2.4,
      label: 'Prendre le Bâton de rayon',
    },
    {
      id: 'ph_cp_swamp',
      kind: 'checkpoint',
      checkpointId: 'ph_swamp',
      position: { x: X + 86, y: 0.4, z: 228 },
      radius: 2.6,
      label: 'Se reposer au brasero',
    },
    {
      id: 'ph_note_station',
      kind: 'note',
      noteId: 'ph_station_note',
      position: { x: X + 100, y: 0.5, z: 244 },
      radius: 2.2,
      label: 'Lire le journal de la station',
    },
    {
      id: 'ph_cp_ice',
      kind: 'checkpoint',
      checkpointId: 'ph_ice',
      position: { x: X + 6, y: 0.4, z: -80 },
      radius: 2.6,
      label: 'Se reposer au brasero',
    },
    {
      id: 'ph_note_ice',
      kind: 'note',
      noteId: 'ph_ice_note',
      position: { x: X - 8, y: 0.5, z: -90 },
      radius: 2.2,
      label: 'Lire la stèle gelée',
    },
    {
      id: 'ph_end_bed',
      kind: 'note',
      noteId: 'ph_end_sleep',
      position: { x: X - 2.9, y: 12.1, z: -37.7 },
      radius: 2.4,
      label: 'Se coucher',
    },
    {
      id: 'ph_heart_choice',
      kind: 'note',
      noteId: 'ph_heart_choice',
      position: { x: X + 0, y: -10.5, z: -207 },
      radius: 3.0,
      label: 'Interagir',
    },
    {
      id: 'ph_note_tomb',
      kind: 'note',
      noteId: 'ph_tomb_note',
      position: { x: X + 55, y: -6.5, z: 130 },
      radius: 2.2,
      label: 'Lire la stèle du gardien',
    },
  ];
}

// ============================================================================
// Ennemis — Plaines : quelques squelettes errants + corbeaux
// ============================================================================

export function buildPhEnemySpawns(): EnemySpawnSpec[] {
  return [
    { id: 'ph_skel_plains_1', kind: 'skeleton', position: { x: X + 18, y: 0, z: 12 }, patrolRadius: 7, maxHp: 60, damage: 12 },
    { id: 'ph_skel_plains_2', kind: 'skeleton', position: { x: X - 24, y: 0, z: 6 }, patrolRadius: 8, maxHp: 60, damage: 12 },
    { id: 'ph_skel_plains_3', kind: 'skeleton', position: { x: X + 6, y: 0, z: 38 }, patrolRadius: 8, maxHp: 60, damage: 12 },
    { id: 'ph_crow_plains_1', kind: 'crow', position: { x: X - 10, y: 2.5, z: -4 }, patrolRadius: 10, maxHp: 26, damage: 8 },
    { id: 'ph_crow_plains_2', kind: 'crow', position: { x: X + 30, y: 2.5, z: -14 }, patrolRadius: 10, maxHp: 26, damage: 8 },
    // Mine — chauves-souris et squelettes de mineurs
    { id: 'ph_bat_mine_1', kind: 'bat', position: { x: X - 104, y: -3, z: -8 }, patrolRadius: 6, maxHp: 22, damage: 7 },
    { id: 'ph_bat_mine_2', kind: 'bat', position: { x: X - 112, y: -3, z: 0 }, patrolRadius: 6, maxHp: 22, damage: 7 },
    { id: 'ph_bat_mine_3', kind: 'bat', position: { x: X - 105, y: -3.5, z: -24 }, patrolRadius: 5, maxHp: 22, damage: 7 },
    { id: 'ph_skel_mine_1', kind: 'skeleton', position: { x: X - 110, y: -5, z: -6 }, patrolRadius: 6, maxHp: 70, damage: 13 },
    { id: 'ph_skel_mine_2', kind: 'skeleton', position: { x: X - 102, y: -5, z: 2 }, patrolRadius: 5, maxHp: 70, damage: 13 },
    { id: 'ph_skel_mine_3', kind: 'skeleton', position: { x: X - 134, y: -8, z: -1 }, patrolRadius: 5, maxHp: 80, damage: 14 },
    // Montagnes — squelettes de voyageurs + corbeaux des cimes
    { id: 'ph_skel_mt_1', kind: 'skeleton', position: { x: X + 10, y: 0, z: 86 }, patrolRadius: 7, maxHp: 70, damage: 13 },
    { id: 'ph_skel_mt_2', kind: 'skeleton', position: { x: X - 8, y: 3, z: 116 }, patrolRadius: 7, maxHp: 75, damage: 13 },
    { id: 'ph_skel_mt_3', kind: 'skeleton', position: { x: X + 20, y: 6, z: 142 }, patrolRadius: 8, maxHp: 80, damage: 14 },
    { id: 'ph_crow_mt_1', kind: 'crow', position: { x: X + 5, y: 5, z: 95 }, patrolRadius: 10, maxHp: 26, damage: 8 },
    { id: 'ph_crow_mt_2', kind: 'crow', position: { x: X - 12, y: 8, z: 125 }, patrolRadius: 10, maxHp: 26, damage: 8 },
    // Tombeau — gardiens anciens
    { id: 'ph_skel_tomb_1', kind: 'skeleton', position: { x: X + 44, y: -7, z: 120 }, patrolRadius: 5, maxHp: 85, damage: 15 },
    { id: 'ph_skel_tomb_2', kind: 'skeleton', position: { x: X + 52, y: -7, z: 130 }, patrolRadius: 5, maxHp: 85, damage: 15 },
    { id: 'ph_bat_tomb_1', kind: 'bat', position: { x: X + 48, y: -4, z: 126 }, patrolRadius: 6, maxHp: 22, damage: 8 },
    { id: 'ph_bat_tomb_2', kind: 'bat', position: { x: X + 48, y: -4, z: 144 }, patrolRadius: 5, maxHp: 22, damage: 8 },
    // Forêt — corbeaux et revenants des bois
    { id: 'ph_crow_forest_1', kind: 'crow', position: { x: X + 78, y: 3, z: 6 }, patrolRadius: 9, maxHp: 28, damage: 9 },
    { id: 'ph_crow_forest_2', kind: 'crow', position: { x: X + 100, y: 3, z: 28 }, patrolRadius: 9, maxHp: 28, damage: 9 },
    { id: 'ph_crow_forest_3', kind: 'crow', position: { x: X + 130, y: 3, z: -4 }, patrolRadius: 9, maxHp: 28, damage: 9 },
    { id: 'ph_skel_forest_1', kind: 'skeleton', position: { x: X + 86, y: 0, z: 16 }, patrolRadius: 7, maxHp: 75, damage: 13 },
    { id: 'ph_skel_forest_2', kind: 'skeleton', position: { x: X + 112, y: 0, z: -8 }, patrolRadius: 7, maxHp: 75, damage: 13 },
    // Temple — gardiens de pierre éveillés
    { id: 'ph_skel_temple_1', kind: 'skeleton', position: { x: X + 114, y: 0, z: 8 }, patrolRadius: 4, maxHp: 90, damage: 15 },
    { id: 'ph_skel_temple_2', kind: 'skeleton', position: { x: X + 125, y: 0, z: 14 }, patrolRadius: 4, maxHp: 90, damage: 15 },
    // Grotte volcanique — limaces de feu
    { id: 'ph_slug_vc_1', kind: 'fireslug', position: { x: X + 84, y: -5.4, z: 98 }, patrolRadius: 4, maxHp: 45, damage: 12 },
    { id: 'ph_slug_vc_2', kind: 'fireslug', position: { x: X + 93, y: -5.4, z: 103 }, patrolRadius: 4, maxHp: 45, damage: 12 },
    { id: 'ph_slug_vc_3', kind: 'fireslug', position: { x: X + 86, y: 2, z: 130 }, patrolRadius: 4, maxHp: 45, damage: 12 },
    { id: 'ph_bat_vc_1', kind: 'bat', position: { x: X + 88, y: -2, z: 104 }, patrolRadius: 7, maxHp: 22, damage: 8 },
    // Pont antique — corbeaux du gouffre
    { id: 'ph_crow_br_1', kind: 'crow', position: { x: X + 86, y: 8, z: 175 }, patrolRadius: 9, maxHp: 28, damage: 9 },
    { id: 'ph_skel_br_1', kind: 'skeleton', position: { x: X + 86, y: 6, z: 200 }, patrolRadius: 6, maxHp: 85, damage: 14 },
    // Ruines célestes — gardiens de l'épreuve
    { id: 'ph_skel_ruins_1', kind: 'skeleton', position: { x: X + 42, y: 12, z: -44 }, patrolRadius: 4, maxHp: 90, damage: 15 },
    { id: 'ph_skel_ruins_2', kind: 'skeleton', position: { x: X + 48, y: 12, z: -40 }, patrolRadius: 4, maxHp: 90, damage: 15 },
    { id: 'ph_skel_ruins_3', kind: 'skeleton', position: { x: X + 41, y: 12, z: -38 }, patrolRadius: 4, maxHp: 90, damage: 15 },
    { id: 'ph_crow_ruins_1', kind: 'crow', position: { x: X + 45, y: 15, z: -42 }, patrolRadius: 8, maxHp: 28, damage: 9 },
    // Marais
    { id: 'ph_crow_sw_1', kind: 'crow', position: { x: X + 92, y: 3, z: 236 }, patrolRadius: 8, maxHp: 30, damage: 10 },
    { id: 'ph_crow_sw_2', kind: 'crow', position: { x: X + 70, y: 3, z: 262 }, patrolRadius: 9, maxHp: 30, damage: 10 },
    { id: 'ph_skel_sw_1', kind: 'skeleton', position: { x: X + 96, y: 0, z: 250 }, patrolRadius: 5, maxHp: 95, damage: 15 },
    { id: 'ph_skel_sw_2', kind: 'skeleton', position: { x: X + 97, y: 0, z: 255 }, patrolRadius: 4, maxHp: 95, damage: 15 },
    { id: 'ph_skel_sw_3', kind: 'skeleton', position: { x: X + 80, y: 0, z: 232 }, patrolRadius: 6, maxHp: 95, damage: 15 },
    { id: 'ph_skel_lh', kind: 'skeleton', position: { x: X + 72, y: -12, z: 281 }, patrolRadius: 2, maxHp: 100, damage: 16 },
    // Royaume de glace
    { id: 'ph_skel_ic_1', kind: 'skeleton', position: { x: X - 10, y: 0, z: -85 }, patrolRadius: 6, maxHp: 100, damage: 16 },
    { id: 'ph_skel_ic_2', kind: 'skeleton', position: { x: X + 12, y: 0, z: -90 }, patrolRadius: 6, maxHp: 100, damage: 16 },
    { id: 'ph_skel_ic_3', kind: 'skeleton', position: { x: X + 0, y: 2, z: -113 }, patrolRadius: 5, maxHp: 100, damage: 16 },
    { id: 'ph_crow_ic_1', kind: 'crow', position: { x: X + 0, y: 5, z: -80 }, patrolRadius: 10, maxHp: 32, damage: 11 },
    { id: 'ph_crow_ic_2', kind: 'crow', position: { x: X + 0, y: 9, z: -130 }, patrolRadius: 9, maxHp: 32, damage: 11 },
    // Le mage noir — gardien du Cœur
    { id: 'ph_demon_xl', kind: 'demon', name: 'Mage Noir', position: { x: X + 0, y: -12, z: -186 }, patrolRadius: 10, maxHp: 800, damage: 30 },
  ];
}

// ============================================================================
// Volumes dangereux / destructibles / découvertes
// ============================================================================

export function buildPhHazardVolumes(): PhHazardVolume[] {
  return [
    // nappe de lave de la chambre volcanique (y surface -5.9, sous les chemins de basalte)
    {
      id: 'ph_lava_volcano',
      type: 'lava',
      minX: X + 76,
      maxX: X + 100,
      minY: -7.0,
      maxY: -5.9,
      minZ: 92,
      maxZ: 116,
    },
    // petit bassin du marais
    {
      id: 'ph_water_pond1',
      type: 'water',
      minX: X + 62,
      maxX: X + 78,
      minY: -4.8,
      maxY: -0.2,
      minZ: 240,
      maxZ: 256,
    },
    // grand bassin du phare
    {
      id: 'ph_water_pond2',
      type: 'water',
      minX: X + 58,
      maxX: X + 86,
      minY: -11.8,
      maxY: -0.2,
      minZ: 264,
      maxZ: 296,
    },
    // eau intérieure du phare — monte jusqu'à la salle supérieure (poche d'air au sommet)
    {
      id: 'ph_water_lighthouse',
      type: 'water',
      minX: X + 68,
      maxX: X + 76,
      minY: -12,
      maxY: 7.8,
      minZ: 276,
      maxZ: 284,
    },
    // eau de la salle basse de la station
    {
      id: 'ph_water_station',
      type: 'water',
      minX: X + 96,
      maxX: X + 104,
      minY: -4.0,
      maxY: -0.5,
      minZ: 234,
      maxZ: 246,
    },
    // gaz mortel de la descente du sanctuaire — couvre toute la rampe vers le Mage Noir
    {
      id: 'ph_gas_sanctum',
      type: 'gas',
      lethal: true,
      minX: X - 4.8,
      maxX: X + 4.8,
      minY: -11.5,
      maxY: 8.0,
      minZ: -171.5,
      maxZ: -142.5,
    },
    // gaz toxique sud-est
    {
      id: 'ph_gas_se',
      type: 'gas',
      minX: X + 88,
      maxX: X + 100,
      minY: 0,
      maxY: 2.5,
      minZ: 268,
      maxZ: 280,
    },
    // gaz toxique nord-ouest
    {
      id: 'ph_gas_nw',
      type: 'gas',
      minX: X + 56,
      maxX: X + 70,
      minY: 0,
      maxY: 2.5,
      minZ: 224,
      maxZ: 236,
    },
  ];
}

export function buildPhDestructibles(): PhDestructible[] {
  return [
    {
      id: 'ph_destr_rockslide_south',
      kind: 'rockslide',
      center: { x: X + 4, y: 2.5, z: 60 },
      size: { x: 6, y: 5, z: 5 },
      hp: 5,
      tag: 'ph_rockslide_south',
      requiredTool: 'pickaxe',
      label: 'Éboulement du col',
      destroyBanner: 'L’éboulement s’effondre ! Le sentier des Montagnes est ouvert.',
    },
    {
      id: 'ph_destr_iceberg',
      kind: 'iceberg',
      center: { x: X + 0, y: 4, z: -98 },
      size: { x: 12, y: 9, z: 8 },
      hp: 6,
      tag: 'ph_iceberg_block',
      requiredTool: 'raystaff',
      label: 'Iceberg colossal',
      destroyBanner: 'L’iceberg fond en torrents de vapeur ! La route des glaciers est ouverte.',
    },
    ...PH_ICE_SPIKES.map(([sx, sz, sc], i) => ({
      id: `ph_destr_icespike_${i}`,
      kind: 'iceberg' as const,
      center: { x: X + sx, y: (2.5 * sc) / 2, z: sz },
      size: { x: 1.8 * sc, y: 2.5 * sc, z: 1.8 * sc },
      hp: 2,
      tag: `ph_icespike_${i}`,
      requiredTool: 'raystaff' as const,
      label: 'Pic de glace',
      destroyBanner: 'Le pic de glace fond en vapeur !',
    })),
    {
      id: 'ph_destr_window_bedroom',
      kind: 'window',
      center: { x: X + 0, y: 13.15, z: -39.6 },
      size: { x: 2.4, y: 2.9, z: 0.8 },
      hp: 1,
      tag: 'ph_window_bedroom',
      requiredTool: 'impact',
      label: 'Fenêtre de la chambre',
      destroyBanner: 'La fenêtre vole en éclats !',
    },
  ];
}

export function buildPhDiscoverySpots(): PhDiscoverySpot[] {
  return [
    {
      id: 'ph_disc_ice',
      x: X + 0,
      y: 0,
      z: -72,
      radius: 8,
      banner: 'Royaume de glace — le vent cingle. Un iceberg colossal barre la route du nord.',
    },
    {
      id: 'ph_disc_sanctuary',
      x: X + 0,
      y: 6,
      z: -138,
      radius: 7,
      banner: 'Sanctuaire ancien — la descente vers le centre du monde. Le battement est plus fort ici.',
    },
    {
      id: 'ph_disc_swamp',
      x: X + 86,
      y: 1,
      z: 226,
      radius: 8,
      banner: 'Marais — une brume verte rampe sur les eaux croupies. Quelque chose respire sous la surface.',
    },
    {
      id: 'ph_disc_station',
      x: X + 96,
      y: 0,
      z: 258,
      radius: 6,
      banner: 'Station de recherche abandonnée — des hommes ont voulu comprendre ce marais. Ils ne sont jamais repartis.',
    },
    {
      id: 'ph_disc_lighthouse',
      x: X + 84,
      y: 0,
      z: 278,
      radius: 7,
      banner: 'Phare englouti — la tour émerge à peine des eaux noires. Sa lampe brûle encore au sommet.',
    },
    {
      id: 'ph_disc_mine',
      x: X - 48,
      y: 0,
      z: -6,
      radius: 9,
      banner: 'Mine abandonnée — un passage creusé dans la paroi descend vers les anciennes galeries.',
    },
    {
      id: 'ph_disc_pass',
      x: X + 4,
      y: 0,
      z: 52,
      radius: 9,
      banner: 'Le col des Montagnes est bloqué par un éboulement. Une pioche pourrait le dégager.',
    },
    {
      id: 'ph_disc_forest',
      x: X + 48,
      y: 0,
      z: 8,
      radius: 9,
      banner: 'Forêt ancienne — les arbres sont si denses qu’aucun passage ne se dessine pour l’instant.',
    },
    {
      id: 'ph_disc_ice',
      x: X - 20,
      y: 0,
      z: -56,
      radius: 9,
      banner: 'Une arche de glace scelle un passage vers le nord. L’air y est glacial.',
    },
    {
      id: 'ph_disc_mountains',
      x: X + 4,
      y: 0,
      z: 80,
      radius: 10,
      banner: 'Montagnes — le sentier monte vers les cimes. Deux passages se devinent : une bouche noire à l’est, une fissure discrète dans la falaise.',
    },
    {
      id: 'ph_disc_tombpath',
      x: X + 41,
      y: 0,
      z: 90,
      radius: 6,
      banner: 'Une fissure dans la roche — l’air qui s’en échappe sent la poussière et la cire. Chemin secret du tombeau.',
    },
    {
      id: 'ph_disc_forest_in',
      x: X + 68,
      y: 0,
      z: 8,
      radius: 8,
      banner: 'Forêt ancienne — les arbres murmurent. Au loin, des pierres grises affleurent entre les troncs : le temple.',
    },
    {
      id: 'ph_disc_temple',
      x: X + 104,
      y: 0,
      z: 11,
      radius: 8,
      banner: 'Temple de la Forêt — une porte de pierre scellée. Le métal de la serrure a la forme d’une clé ancienne.',
    },
    {
      id: 'ph_disc_volcano',
      x: X + 58,
      y: 3,
      z: 103,
      radius: 7,
      banner: 'Grotte volcanique — une chaleur infernale monte des profondeurs. La lave y coule comme un fleuve.',
    },
    {
      id: 'ph_disc_bridge',
      x: X + 86,
      y: 6,
      z: 163,
      radius: 8,
      banner: 'Pont antique — le tablier est rompu au milieu du gouffre. Aucun mortel ne peut franchir un tel vide... d’un seul bond.',
    },
    {
      id: 'ph_disc_ruins',
      x: X + 38,
      y: 0,
      z: -34,
      radius: 10,
      banner: 'Ruines célestes — un ancien observatoire trône sur le plateau. Une fissure s’ouvre dans la paroi ouest, à hauteur d’homme.',
    },
  ];
}

// ============================================================================
// Zones & surfaces
// ============================================================================

/** Détection de zone en coordonnées MONDE (l'offset est retiré en interne). */
export function detectPhZone(worldPos: Vec3): PhZoneId {
  const x = worldPos.x - X;
  const z = worldPos.z;
  // Tour du prince : emprise x∈[-6,6], z∈[-40,-28]
  if (x >= -6.5 && x <= 6.5 && z >= -40.5 && z <= -27.5 && worldPos.y > 0.5) {
    return 'ph_tower';
  }
  // Mine : canyon + tout l'intérieur souterrain ouest
  if (x < -57.5 && x >= -145 && z >= -32 && z <= 10 && worldPos.y < 2.5) {
    return 'ph_mine';
  }
  // Tombeau : souterrain sous les montagnes (priorité sur la zone montagnes)
  if (z >= 99 && z <= 154 && x >= 34 && x <= 62 && worldPos.y < -1.5) {
    return 'ph_tomb';
  }
  // Montagnes : col + bassin en terrasses
  if (z >= 60 && z <= 160 && x >= -30 && x <= 56 && worldPos.y >= -1.5) {
    return 'ph_mountains';
  }
  // Temple : intérieur du bâtiment (priorité sur la forêt)
  if (x >= 107 && x <= 133 && z >= -1 && z <= 23) {
    return 'ph_temple';
  }
  // Forêt ancienne
  if (x >= 62 && x <= 150 && z >= -30 && z <= 50) {
    return 'ph_forest';
  }
  // Pont antique + gouffre
  if (z >= 156 && z <= 212 && x >= 64 && x <= 108) {
    return 'ph_bridge';
  }
  // Grotte volcanique (souterraine est, et tunnel de sortie)
  if (x >= 42 && x <= 102 && z >= 90 && z <= 158 && worldPos.y < 7.5) {
    return 'ph_volcano';
  }
  // Royaume de glace + sanctuaire : le grand nord
  if (x >= -46 && x <= 46 && z >= -200 && z <= -66) {
    if (worldPos.z < -173) return 'ph_heart';
    return worldPos.z < -140 ? 'ph_sanctum' : 'ph_ice';
  }
  // Marais : au sud du pont antique
  if (x >= 49 && x <= 121 && z >= 204 && z <= 304) {
    return 'ph_swamp';
  }
  // Ruines célestes : plateau + tunnel (priorité sur les plaines)
  if (x >= 34 && x <= 56 && z >= -53 && z <= -31 && worldPos.y > 0.8) {
    return 'ph_ruins';
  }
  if (x >= -64 && x <= 64 && z >= -70 && z <= 66) {
    return 'ph_plains';
  }
  return 'ph_void';
}

export function getPhFootstepSurface(zone: PhZoneId): FootstepSurface {
  if (zone === 'ph_plains') return 'grass';
  if (zone === 'ph_swamp') return 'mud';
  if (zone === 'ph_volcano' || zone === 'ph_heart') return 'obsidian';
  return 'stone';
}
