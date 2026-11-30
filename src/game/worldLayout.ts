import type { AabbBox, EnemyKind, InteractableItem, Vec3 } from './types';

export interface EnemySpawnSpec {
  id: string;
  kind: EnemyKind;
  position: Vec3;
  patrolRadius: number;
  maxHp: number;
  damage: number;
  name?: string;
  /** Elite visual variant (e.g. the black axe executioner). */
  variant?: 'black_axe';
  /** Per-enemy walk speed override (default 3.6 for duelists, 3.1 for bosses). */
  moveSpeed?: number;
}

export interface BookSlotSpec {
  id: string;
  color: 'red' | 'blue' | 'green' | 'yellow' | 'purple';
  hex: number;
  label: string;
  position: Vec3;
}

export const BOOK_SLOTS: BookSlotSpec[] = [
  { id: 'book_red', color: 'red', hex: 0xa62626, label: 'Livre Rouge', position: { x: 26.2, y: 1.55, z: -48.0 } },
  { id: 'book_blue', color: 'blue', hex: 0x2a4e9c, label: 'Livre Bleu', position: { x: 26.2, y: 1.55, z: -47.0 } },
  { id: 'book_green', color: 'green', hex: 0x2f8f46, label: 'Livre Vert', position: { x: 26.2, y: 1.55, z: -46.0 } },
  { id: 'book_yellow', color: 'yellow', hex: 0xc99c28, label: 'Livre Jaune', position: { x: 26.2, y: 1.55, z: -45.0 } },
  { id: 'book_purple', color: 'purple', hex: 0x6d368c, label: 'Livre Violet', position: { x: 26.2, y: 1.55, z: -44.0 } },
];

export const HELL_ISLANDS: Array<{ id: string; x: number; z: number; rx: number; rz: number; y: number }> = [
  { id: 'hell_landing', x: 0, z: 87, rx: 3.4, rz: 3.4, y: -220 },
  { id: 'hell_island_1', x: -5.5, z: 81, rx: 2.3, rz: 2.3, y: -220 },
  { id: 'hell_island_2', x: 5.5, z: 80, rx: 2.3, rz: 2.3, y: -220 },
  { id: 'hell_island_3', x: 0, z: 73.5, rx: 2.6, rz: 2.6, y: -220 },
  { id: 'hell_island_4', x: -6.5, z: 94, rx: 2.5, rz: 2.5, y: -220 },
  { id: 'hell_island_5', x: 6.0, z: 95, rx: 2.5, rz: 2.5, y: -220 },
  { id: 'hell_shrine', x: 0, z: 130, rx: 3.8, rz: 3.4, y: -219.6 },
];

/**
 * Complete static + tagged dynamic AABB world geometry for collision and rendering sync.
 * Coordinate convention: -Z is North (toward Castle), +Z is South (toward Mountains/Swamp/Cave).
 */
export function buildWorldColliders(): AabbBox[] {
  const boxes: AabbBox[] = [];
  const centerBox = (id: string, x: number, y: number, z: number, w: number, h: number, d: number) => {
    boxes.push({
      id,
      minX: x - w / 2,
      maxX: x + w / 2,
      minY: y - h / 2,
      maxY: y + h / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      solid: true,
    });
  };

  // 1. GRAND BRIDGE (z: -24 to +24, x: -4 to +4, top at y = 0)
  boxes.push({
    id: 'grand_bridge_deck',
    minX: -4,
    maxX: 4,
    minY: -2,
    maxY: 0,
    minZ: -24,
    maxZ: 24,
    solid: true,
  });

  // Bridge Parapets (West has opening at z: -19.5 to -14.5 for West detour; East has gap at z: -23.0 to -18.4 for lever)
  boxes.push({
    id: 'bridge_rail_west_north',
    minX: -4.4,
    maxX: -3.7,
    minY: 0,
    maxY: 1.0,
    minZ: -24,
    maxZ: -19.5,
    solid: true,
  });
  boxes.push({
    id: 'bridge_rail_west_south',
    minX: -4.4,
    maxX: -3.7,
    minY: 0,
    maxY: 1.0,
    minZ: -14.5,
    maxZ: 24,
    solid: true,
  });
  boxes.push({
    id: 'bridge_rail_east_north',
    minX: 3.7,
    maxX: 4.4,
    minY: 0,
    maxY: 1.0,
    minZ: -24,
    maxZ: -23.0,
    solid: true,
  });
  boxes.push({
    id: 'bridge_rail_east_south',
    minX: 3.7,
    maxX: 4.4,
    minY: 0,
    maxY: 1.0,
    minZ: -18.4,
    maxZ: 24,
    solid: true,
  });

  // Bridge cap stones and individual crenellation bricks matching the Blender meshes.
  // These sit above the low parapet and stop jump/lunge clipping through visually solid masonry.
  const bridgeRailSegments = [
    { tag: 'wn', x: -4.05, z1: -24, z2: -19.5 },
    { tag: 'ws', x: -4.05, z1: -14.5, z2: 24 },
    { tag: 'en', x: 4.05, z1: -24, z2: -23 },
    { tag: 'es', x: 4.05, z1: -18.4, z2: 24 },
  ];
  for (const seg of bridgeRailSegments) {
    centerBox(
      `bridge_rail_cap_${seg.tag}`,
      seg.x,
      1.08,
      (seg.z1 + seg.z2) * 0.5,
      0.92,
      0.18,
      Math.abs(seg.z2 - seg.z1) + 0.2,
    );
    let toothIndex = 0;
    for (let z = seg.z1 + 1.4; z < seg.z2 - 0.3; z += 2.2) {
      centerBox(`bridge_merlon_${seg.tag}_${toothIndex}`, seg.x, 1.55, z, 0.62, 0.55, 0.72);
      toothIndex++;
    }
  }

  // 2. DRAWBRIDGE CHASM (z: -32 to -24)
  // Raised drawbridge acts as solid wall blocking entrance at z = -24.8..-24.0
  boxes.push({
    id: 'drawbridge_barrier_raised',
    minX: -4,
    maxX: 4,
    minY: 0,
    maxY: 6.5,
    minZ: -24.8,
    maxZ: -24.0,
    solid: true,
    tag: 'drawbridge_raised',
  });
  // Lowered drawbridge acts as walkable floor from z = -32 to -24
  boxes.push({
    id: 'drawbridge_deck_lowered',
    minX: -3.8,
    maxX: 3.8,
    minY: -1.5,
    maxY: 0,
    minZ: -32,
    maxZ: -24,
    solid: true,
    tag: 'drawbridge_lowered',
  });

  // 3. SIDE PLATFORM & CLIFF PATH TO LEVER (East of bridge, curving cleanly outside East castle tower)
  boxes.push({
    id: 'side_jump_platform',
    minX: 5.4,
    maxX: 11.2,
    minY: -2,
    maxY: 0.15,
    minZ: -24.0,
    maxZ: -18.5,
    solid: true,
  });
  boxes.push({
    id: 'side_path_step_1',
    minX: 10.6,
    maxX: 19.8,
    minY: -2,
    maxY: 0.5,
    minZ: -25.0,
    maxZ: -19.0,
    solid: true,
  });
  boxes.push({
    id: 'side_path_step_2',
    minX: 15.2,
    maxX: 19.8,
    minY: -2,
    maxY: 0.9,
    minZ: -31.5,
    maxZ: -23.5,
    solid: true,
  });
  boxes.push({
    id: 'side_lever_platform',
    minX: 15.0,
    maxX: 20.0,
    minY: -2,
    maxY: 1.3,
    minZ: -36.8,
    maxZ: -31.5,
    solid: true,
  });

  // 3B. WEST CASTLE DETOUR PATH -> BEHIND CASTLE TO MACE SHRINE
  boxes.push({
    id: 'west_jump_platform',
    minX: -11.5,
    maxX: -5.0,
    minY: -2,
    maxY: 0.0,
    minZ: -20.5,
    maxZ: -14.0,
    solid: true,
  });
  boxes.push({
    id: 'west_path_1',
    minX: -34.2,
    maxX: -10.5,
    minY: -2,
    maxY: 0.15,
    minZ: -28.0,
    maxZ: -19.5,
    solid: true,
  });
  boxes.push({
    id: 'west_path_2',
    minX: -34.2,
    maxX: -29.2,
    minY: -2,
    maxY: 0.25,
    minZ: -62.0,
    maxZ: -27.5,
    solid: true,
  });
  boxes.push({
    id: 'west_path_3',
    minX: -34.2,
    maxX: -27.5,
    minY: -2,
    maxY: 0.35,
    minZ: -92.5,
    maxZ: -61.5,
    solid: true,
  });
  boxes.push({
    id: 'west_back_path',
    minX: -28.0,
    maxX: 4.0,
    minY: -2,
    maxY: 0.45,
    minZ: -93.0,
    maxZ: -86.0,
    solid: true,
  });
  boxes.push({
    id: 'mace_shrine_pedestal',
    minX: -2.8,
    maxX: -0.8,
    minY: 0.45,
    maxY: 1.55,
    minZ: -90.5,
    maxZ: -88.5,
    solid: true,
  });
  // Mace shrine monolith ring and path-side hard props visible in the Blender environment.
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * 2 * i / 6;
    centerBox(
      `mace_monolith_${i}`,
      -1.8 + Math.cos(a) * 4.1,
      1.75,
      -89.5 + Math.sin(a) * 3.4,
      0.72,
      3.1,
      0.72,
    );
  }
  for (const [i, x, z] of [
    [0, -8, -17], [1, -22, -25], [2, -31.5, -48], [3, -29, -76], [4, -8, -90], [5, 8, -21], [6, 17, -28],
  ] as const) {
    centerBox(`path_tree_trunk_${i}`, x, 1.45, z, 0.58, 2.9, 0.58);
  }
  for (const [i, x, z, s] of [
    [0, -5.0, -16.0, 0.45], [1, -15, -23, 0.57], [2, -31.8, -37, 0.69], [3, -31.8, -58, 0.45],
    [4, -30, -79, 0.57], [5, -14, -91, 0.69], [6, 5, -18, 0.45], [7, 15, -23, 0.57],
    [8, 17, -28, 0.69], [9, 18, -35, 0.45],
  ] as const) {
    centerBox(`path_crystal_${i}`, x, 0.55, z, s * 0.8, 1.1, s * 0.8);
  }

  // 4. CASTLE COURTYARD (x: -14 to +14, z: -60 to -32, y: 0)
  boxes.push({
    id: 'courtyard_floor',
    minX: -14,
    maxX: 14,
    minY: -2,
    maxY: 0,
    minZ: -60,
    maxZ: -32,
    solid: true,
  });
  boxes.push({
    id: 'bridge_brazier_col',
    minX: -3.05,
    maxX: -1.95,
    minY: 0,
    maxY: 1.3,
    minZ: -0.55,
    maxZ: 0.55,
    solid: true,
  });
  boxes.push({
    id: 'courtyard_brazier_col',
    minX: -6.05,
    maxX: -4.95,
    minY: 0,
    maxY: 1.3,
    minZ: -40.55,
    maxZ: -39.45,
    solid: true,
  });
  for (const [px, pz] of [[-11, -35], [11, -35], [-11, -57], [11, -57]]) {
    boxes.push({
      id: `courtyard_pillar_${px}_${pz}`,
      minX: px - 0.9,
      maxX: px + 0.9,
      minY: 0,
      maxY: 7.5,
      minZ: pz - 0.9,
      maxZ: pz + 0.9,
      solid: true,
    });
  }

  // Courtyard South Gatehouse Walls (leaving x: -3.8 to 3.8 open for drawbridge)
  boxes.push({
    id: 'castle_gate_wall_west',
    minX: -15,
    maxX: -3.8,
    minY: 0,
    maxY: 8,
    minZ: -33,
    maxZ: -31.5,
    solid: true,
  });
  boxes.push({
    id: 'castle_gate_wall_east',
    minX: 3.8,
    maxX: 15,
    minY: 0,
    maxY: 8,
    minZ: -33,
    maxZ: -31.5,
    solid: true,
  });
  // Gate lintel overhead (so player walks underneath at y=0..4.5)
  boxes.push({
    id: 'castle_gate_lintel',
    minX: -4,
    maxX: 4,
    minY: 4.5,
    maxY: 8.5,
    minZ: -33,
    maxZ: -31.5,
    solid: true,
  });
  // Gate towers and protruding arch columns are deeper than the thin gate wall in Blender.
  centerBox('castle_gate_tower_west', -12.5, 7.5, -32.5, 4.5, 15, 4.5);
  centerBox('castle_gate_tower_east', 12.5, 7.5, -32.5, 4.5, 15, 4.5);
  centerBox('gate_arch_column_west', -4.15, 2.6, -31.15, 0.72, 5.2, 0.75);
  centerBox('gate_arch_column_east', 4.15, 2.6, -31.15, 0.72, 5.2, 0.75);

  // Courtyard West Wall (doorway at z: -48.5 to -43.5 leading to Bedroom)
  boxes.push({
    id: 'courtyard_wall_west_north',
    minX: -15,
    maxX: -13.5,
    minY: 0,
    maxY: 7,
    minZ: -60,
    maxZ: -48.5,
    solid: true,
  });
  boxes.push({
    id: 'courtyard_wall_west_south',
    minX: -15,
    maxX: -13.5,
    minY: 0,
    maxY: 7,
    minZ: -43.5,
    maxZ: -32,
    solid: true,
  });

  // Courtyard East Wall (doorway at z: -48.5 to -43.5 leading to Library)
  boxes.push({
    id: 'courtyard_wall_east_north',
    minX: 13.5,
    maxX: 15,
    minY: 0,
    maxY: 7,
    minZ: -60,
    maxZ: -48.5,
    solid: true,
  });
  boxes.push({
    id: 'courtyard_wall_east_south',
    minX: 13.5,
    maxX: 15,
    minY: 0,
    maxY: 7,
    minZ: -43.5,
    maxZ: -32,
    solid: true,
  });

  // Courtyard North Wall (staircase opening at x: -3.2 to +3.2)
  boxes.push({
    id: 'courtyard_wall_north_west',
    minX: -15,
    maxX: -3.2,
    minY: 0,
    maxY: 9,
    minZ: -61,
    maxZ: -59.5,
    solid: true,
  });
  boxes.push({
    id: 'courtyard_wall_north_east',
    minX: 3.2,
    maxX: 15,
    minY: 0,
    maxY: 9,
    minZ: -61,
    maxZ: -59.5,
    solid: true,
  });

  // Magical/Iron Boss Gate across stairs until Mini-Boss is defeated
  boxes.push({
    id: 'courtyard_boss_stair_seal',
    minX: -3.2,
    maxX: 3.2,
    minY: 0,
    maxY: 4.5,
    minZ: -60.2,
    maxZ: -59.2,
    solid: true,
    tag: 'boss_gate',
  });

  // 5. BEDROOM WING (West, x: -28 to -13.5, z: -54 to -38)
  boxes.push({
    id: 'bedroom_floor',
    minX: -28,
    maxX: -13.5,
    minY: -2,
    maxY: 0,
    minZ: -54,
    maxZ: -38,
    solid: true,
  });
  boxes.push({ id: 'bedroom_wall_west', minX: -29, maxX: -27.8, minY: 0, maxY: 6, minZ: -55, maxZ: -37, solid: true });
  boxes.push({ id: 'bedroom_wall_north', minX: -28, maxX: -13.5, minY: 0, maxY: 6, minZ: -55, maxZ: -53.8, solid: true });
  boxes.push({ id: 'bedroom_wall_south', minX: -28, maxX: -13.5, minY: 0, maxY: 6, minZ: -38.2, maxZ: -37, solid: true });
  // Table in bedroom
  boxes.push({ id: 'bedroom_table', minX: -23.2, maxX: -20.8, minY: 0, maxY: 1.05, minZ: -47.2, maxZ: -44.8, solid: true });
  // Large bed frame/mattress from the Blender bedroom set
  centerBox('bedroom_bed_frame', -26.0, 0.58, -51.0, 2.5, 1.16, 3.9);

  // 6. LIBRARY WING (East, x: +13.5 to +28, z: -54 to -38)
  boxes.push({
    id: 'library_floor',
    minX: 13.5,
    maxX: 28,
    minY: -2,
    maxY: 0,
    minZ: -54,
    maxZ: -38,
    solid: true,
  });
  boxes.push({ id: 'library_wall_east', minX: 27.8, maxX: 29, minY: 0, maxY: 6, minZ: -55, maxZ: -37, solid: true });
  boxes.push({ id: 'library_wall_north', minX: 13.5, maxX: 28, minY: 0, maxY: 6, minZ: -55, maxZ: -53.8, solid: true });
  boxes.push({ id: 'library_wall_south', minX: 13.5, maxX: 28, minY: 0, maxY: 6, minZ: -38.2, maxZ: -37, solid: true });
  // Back bookshelf collider
  boxes.push({ id: 'library_back_shelf', minX: 26.5, maxX: 27.8, minY: 0, maxY: 4.2, minZ: -50, maxZ: -42, solid: true });
  // Blender side shelves and ladder
  centerBox('library_side_shelf_north', 20.5, 1.9, -53.15, 6.2, 3.8, 0.55);
  centerBox('library_side_shelf_south', 20.5, 1.9, -38.85, 6.2, 3.8, 0.55);
  centerBox('library_ladder', 24.15, 2.0, -52.55, 1.0, 4.0, 0.24);

  // 7. CASTLE STAIRS & UPPER ROOM (x: -3.2 to +3.2 stairs rising z: -59 to -69 from y: 0 to y: 4.5)
  boxes.push({
    id: 'castle_stairs_ramp',
    minX: -3.2,
    maxX: 3.2,
    minY: 0,
    maxY: 4.5,
    minZ: -69,
    maxZ: -59,
    solid: true,
    rampDirection: 'north_up',
  });
  // Stair side walls
  boxes.push({ id: 'stairs_wall_west', minX: -4.2, maxX: -3.2, minY: 0, maxY: 9, minZ: -69, maxZ: -59, solid: true });
  boxes.push({ id: 'stairs_wall_east', minX: 3.2, maxX: 4.2, minY: 0, maxY: 9, minZ: -69, maxZ: -59, solid: true });

  // Upper Room (x: -7.5 to +7.5, z: -83 to -69, floor at y = 4.5)
  boxes.push({
    id: 'upper_room_floor',
    minX: -7.5,
    maxX: 7.5,
    minY: 2.5,
    maxY: 4.5,
    minZ: -83,
    maxZ: -69,
    solid: true,
  });
  boxes.push({ id: 'upper_wall_west', minX: -8.5, maxX: -7.3, minY: 4.5, maxY: 10, minZ: -84, maxZ: -68.5, solid: true });
  boxes.push({ id: 'upper_wall_east', minX: 7.3, maxX: 8.5, minY: 4.5, maxY: 10, minZ: -84, maxZ: -68.5, solid: true });
  boxes.push({ id: 'upper_wall_north', minX: -8.5, maxX: 8.5, minY: 4.5, maxY: 10, minZ: -84, maxZ: -82.8, solid: true });
  boxes.push({ id: 'upper_wall_south_w', minX: -8.5, maxX: -3.2, minY: 4.5, maxY: 10, minZ: -69.5, maxZ: -68.5, solid: true });
  boxes.push({ id: 'upper_wall_south_e', minX: 3.2, maxX: 8.5, minY: 4.5, maxY: 10, minZ: -69.5, maxZ: -68.5, solid: true });
  // Chest dais/chest collider
  boxes.push({ id: 'upper_chest_box', minX: -1.0, maxX: 1.0, minY: 4.5, maxY: 5.5, minZ: -78.2, maxZ: -76.6, solid: true });
  for (const [cx, cz] of [[-6.7, -81.5], [-6.7, -70.5], [6.7, -81.5], [6.7, -70.5]]) {
    centerBox(`upper_column_${cx}_${cz}`, cx, 7.2, cz, 0.95, 5.4, 0.95);
  }

  // 8. STRANGE MOUNTAINS (South side of bridge, z: +24 to +50)
  boxes.push({
    id: 'mountains_floor',
    minX: -16,
    maxX: 16,
    minY: -2,
    maxY: 0,
    minZ: 24,
    maxZ: 50,
    solid: true,
  });
  // Canyon rock walls funneling toward the boulders at z = +38
  boxes.push({ id: 'mountain_cliff_west', minX: -18, maxX: -5.2, minY: 0, maxY: 12, minZ: 24, maxZ: 50, solid: true });
  boxes.push({ id: 'mountain_cliff_east', minX: 5.2, maxX: 18, minY: 0, maxY: 12, minZ: 24, maxZ: 50, solid: true });

  // DESTRUCTIBLE BOULDERS blocking mountain pass (x: -5.2 to +5.2, z: +37 to +40)
  boxes.push({
    id: 'mountain_blocking_boulders',
    minX: -5.4,
    maxX: 5.4,
    minY: 0,
    maxY: 5.0,
    minZ: 36.8,
    maxZ: 40.2,
    solid: true,
    tag: 'boulders',
  });
  // Large crystals embedded in the mountain path.
  for (const [i, x, z] of [
    [0, -5.0, 28], [1, 5.0, 32], [2, -4.8, 43], [3, 3.8, 45],
    [4, -4.75, 28], [5, 4.75, 28], [6, -4.75, 41], [7, 4.75, 41],
  ] as const) {
    centerBox(`mountain_crystal_${i}`, x, 0.55, z, 0.58, 1.1, 0.58);
  }

  // 9. SWAMP (z: +50 to +76)
  boxes.push({
    id: 'swamp_floor',
    minX: -18,
    maxX: 18,
    minY: -2,
    maxY: -0.25,
    minZ: 50,
    maxZ: 76,
    solid: true,
  });
  // Dry mud stepping paths through the swamp (y = 0)
  boxes.push({ id: 'swamp_path_1', minX: -3.5, maxX: 3.5, minY: -1, maxY: 0, minZ: 49.5, maxZ: 57, solid: true });
  boxes.push({ id: 'swamp_path_2', minX: -6, maxX: 1.5, minY: -1, maxY: 0, minZ: 56, maxZ: 64, solid: true });
  boxes.push({ id: 'swamp_path_3', minX: -2, maxX: 5, minY: -1, maxY: 0, minZ: 63, maxZ: 71, solid: true });
  boxes.push({ id: 'swamp_path_4', minX: -3.5, maxX: 3.5, minY: -1, maxY: 0, minZ: 70, maxZ: 76.5, solid: true });
  // Swamp sides are open into the forest/coast expansion; outer visible cliffs live there instead.
  for (const [i, x, z] of [
    [0, -8, 55], [1, 7.5, 58], [2, -9, 68], [3, 8, 70], [4, -12, 61], [5, 11, 66],
  ] as const) {
    centerBox(`swamp_tree_trunk_${i}`, x, 1.7, z, 0.62, 3.4, 0.62);
  }

  // 9C. GREAT FOREST EXPANSION (west/right when travelling south through the swamp)
  boxes.push({ id: 'forest_entry_floor', minX: -34, maxX: -18, minY: -8, maxY: 0, minZ: 52, maxZ: 72, solid: true });
  boxes.push({ id: 'forest_ramp_entry_lower', minX: -32, maxX: -22, minY: 0, maxY: 1.2, minZ: 72, maxZ: 82, solid: true, rampDirection: 'south_up' });
  boxes.push({ id: 'forest_lower_floor', minX: -46, maxX: -20, minY: -8, maxY: 1.2, minZ: 82, maxZ: 94, solid: true });
  boxes.push({ id: 'forest_ramp_lower_mid', minX: -42, maxX: -32, minY: 1.2, maxY: 2.4, minZ: 94, maxZ: 104, solid: true, rampDirection: 'south_up' });
  boxes.push({ id: 'forest_mid_floor', minX: -48, maxX: -24, minY: -8, maxY: 2.4, minZ: 104, maxZ: 122, solid: true });
  boxes.push({ id: 'forest_high_step_1', minX: -50, maxX: -48, minY: -8, maxY: 2.8, minZ: 106, maxZ: 116, solid: true });
  boxes.push({ id: 'forest_high_step_2', minX: -52, maxX: -50, minY: -8, maxY: 3.2, minZ: 106, maxZ: 116, solid: true });
  boxes.push({ id: 'forest_high_floor', minX: -70, maxX: -52, minY: -8, maxY: 3.6, minZ: 104, maxZ: 138, solid: true });
  boxes.push({ id: 'forest_boundary_west', minX: -73, maxX: -70, minY: -1, maxY: 8, minZ: 50, maxZ: 139, solid: true });
  boxes.push({ id: 'forest_boundary_east', minX: -18, maxX: -15, minY: -1, maxY: 7, minZ: 76, maxZ: 139, solid: true });
  boxes.push({ id: 'forest_boundary_north', minX: -70, maxX: -18, minY: -1, maxY: 4.5, minZ: 48, maxZ: 52, solid: true });
  boxes.push({ id: 'forest_boundary_south', minX: -73, maxX: -15, minY: -1, maxY: 8, minZ: 138, maxZ: 141, solid: true });
  for (const [id, x, y, z, w, h, d] of [
    ['forest_ridge_lower_1', -35, 2.0, 86, 11, 1.6, 1.1],
    ['forest_ridge_lower_2', -28, 1.95, 90, 1.1, 1.5, 7.0],
    ['forest_ridge_lower_3', -41, 1.95, 91.5, 7.0, 1.5, 1.1],
    ['forest_ridge_mid_1', -36, 3.2, 108, 14, 1.6, 1.1],
    ['forest_ridge_mid_2', -39, 3.15, 113, 1.1, 1.5, 7.0],
    ['forest_ridge_mid_3', -29, 3.15, 115.5, 9.0, 1.5, 1.1],
    ['forest_ridge_high_1', -61, 4.4, 110, 1.1, 1.6, 8.0],
    ['forest_ridge_high_2', -64, 4.35, 116, 8.0, 1.5, 1.1],
  ] as const) {
    centerBox(id, x, y, z, w, h, d);
  }

  // Tree trunk colliders mirror the deterministic Blender forest layout.
  const forestTreeSpecs = [
    [-32.5, -20.0, 55.0, 69.0, 0.0, 4, 3],
    [-43.5, -22.0, 84.0, 92.0, 1.2, 6, 4],
    [-46.0, -26.0, 106.0, 120.0, 2.4, 6, 4],
    [-68.0, -54.0, 106.0, 134.0, 3.6, 5, 5],
  ] as const;
  let forestTreeIndex = 0;
  for (const [xmin, xmax, zmin, zmax, groundY, nx, nz] of forestTreeSpecs) {
    for (let ix = 0; ix < nx; ix++) {
      for (let iz = 0; iz < nz; iz++) {
        const x = xmin + (ix + 0.5) * (xmax - xmin) / nx + Math.sin((ix + 1) * 12.3 + (iz + 1) * 4.7) * 0.65;
        const z = zmin + (iz + 0.5) * (zmax - zmin) / nz + Math.cos((ix + 1) * 5.1 + (iz + 1) * 9.2) * 0.65;
        centerBox(`forest_tree_trunk_${forestTreeIndex}`, x, groundY + 2.4, z, 0.56, 4.8, 0.56);
        forestTreeIndex++;
      }
    }
  }

  // 9D. COASTAL PRECIPICE EXPANSION (east/left when travelling south through the swamp)
  boxes.push({ id: 'coast_entry_floor', minX: 16, maxX: 30, minY: -1.2, maxY: 0, minZ: 52, maxZ: 72, solid: true });
  boxes.push({ id: 'coast_cliff_main', minX: 30, maxX: 52, minY: -1.2, maxY: 0, minZ: 50, maxZ: 88, solid: true });
  boxes.push({ id: 'coast_cliff_point', minX: 34, maxX: 56, minY: -1.2, maxY: 0, minZ: 88, maxZ: 104, solid: true });
  boxes.push({ id: 'coast_wall_north', minX: 16, maxX: 58, minY: -1, maxY: 5.2, minZ: 48, maxZ: 50, solid: true });
  boxes.push({ id: 'coast_wall_south', minX: 34, maxX: 58, minY: -1, maxY: 5.2, minZ: 104, maxZ: 107, solid: true });
  for (const [i, x, z] of [[0, 23, 59], [1, 35, 55], [2, 44, 82], [3, 47, 96]] as const) {
    centerBox(`coast_tree_trunk_${i}`, x, 1.35, z, 0.55, 2.7, 0.55);
  }
  for (let i = 0; i < 7; i++) {
    const z = 54 + i * 7;
    const edgeX = z < 88 ? 52.2 : 56.2;
    centerBox(`coast_edge_rock_${i}`, edgeX - 0.6, -0.1, z, 1.1, 0.9, 1.0);
  }

  // 10. CAVE WITH TRAP HOLE (z: +76 to +93, pit centered at (0, 87) radius ~3.1)
  // Built from 4 floor segments framing the central pit hole so the player physically falls through (0, 87)!
  boxes.push({ id: 'cave_floor_north', minX: -7, maxX: 7, minY: -2, maxY: 0, minZ: 76, maxZ: 84.1, solid: true });
  boxes.push({ id: 'cave_floor_south', minX: -7, maxX: 7, minY: -2, maxY: 0, minZ: 89.9, maxZ: 93.5, solid: true });
  boxes.push({ id: 'cave_floor_west', minX: -7, maxX: -2.9, minY: -2, maxY: 0, minZ: 84.1, maxZ: 89.9, solid: true });
  boxes.push({ id: 'cave_floor_east', minX: 2.9, maxX: 7, minY: -2, maxY: 0, minZ: 84.1, maxZ: 89.9, solid: true });

  // Parois du puits de chute (tube visuel 'pit_shaft_inner' dans Blender) : de y=0 jusqu'à y=-215.
  // Faces internes alignées exactement sur les bords du trou (±2.9 / 84.1 / 89.9) pour que le joueur
  // ne puisse jamais traverser le tube en dérivant pendant la chute. La contrainte z sud (89.9)
  // garantit aussi qu'on ne peut pas atterrir sur le linteau de la cloison A de l'enfer (z>=89.7).
  boxes.push({ id: 'pit_shaft_wall_west', minX: -4.1, maxX: -2.9, minY: -215, maxY: 0, minZ: 82.9, maxZ: 91.1, solid: true });
  boxes.push({ id: 'pit_shaft_wall_east', minX: 2.9, maxX: 4.1, minY: -215, maxY: 0, minZ: 82.9, maxZ: 91.1, solid: true });
  boxes.push({ id: 'pit_shaft_wall_north', minX: -4.1, maxX: 4.1, minY: -215, maxY: 0, minZ: 82.9, maxZ: 84.1, solid: true });
  boxes.push({ id: 'pit_shaft_wall_south', minX: -4.1, maxX: 4.1, minY: -215, maxY: 0, minZ: 89.9, maxZ: 91.1, solid: true });

  // Cave walls & ceiling
  boxes.push({ id: 'cave_wall_west', minX: -8.5, maxX: -6.8, minY: -2, maxY: 6, minZ: 76, maxZ: 94, solid: true });
  boxes.push({ id: 'cave_wall_east', minX: 6.8, maxX: 8.5, minY: -2, maxY: 6, minZ: 76, maxZ: 94, solid: true });
  boxes.push({ id: 'cave_wall_south', minX: -8.5, maxX: 8.5, minY: -2, maxY: 6, minZ: 93.2, maxZ: 95, solid: true });
  boxes.push({ id: 'cave_front_left', minX: -16, maxX: -4.2, minY: -2, maxY: 10, minZ: 75.5, maxZ: 77, solid: true });
  boxes.push({ id: 'cave_front_right', minX: 4.2, maxX: 16, minY: -2, maxY: 10, minZ: 75.5, maxZ: 77, solid: true });

  // 11. ENFER — synchronisé avec les visuels Blender (build_hell) :
  // salle des limaces z66-88, tunnel z88-96 (porte de brume z96), arène du démon z96-126,
  // sceau du démon z124, salle de la relique z126-134.
  // Sol d'obsidienne plein partout (y top -220) — les flaques de lave sont des hazards localisés
  // gérés par HELL_LAVA_POOLS, pas une mer de lave.
  boxes.push({
    id: 'hell_floor',
    minX: -23.5,
    maxX: 23.5,
    minY: -222,
    maxY: -220,
    minZ: 65,
    maxZ: 135,
    solid: true,
  });
  // Îlots/reliefs legacy — coplanaires au sol (-220) sauf le sanctuaire de la relique surélevé
  for (const isl of HELL_ISLANDS) {
    boxes.push({
      id: isl.id,
      minX: isl.x - isl.rx,
      maxX: isl.x + isl.rx,
      minY: -222,
      maxY: isl.y,
      minZ: isl.z - isl.rz,
      maxZ: isl.z + isl.rz,
      solid: true,
    });
  }
  // Falaises limites de l'enfer (z 64-136 comme les visuels)
  boxes.push({ id: 'hell_wall_west', minX: -26, maxX: -23.5, minY: -222, maxY: -195, minZ: 64, maxZ: 136, solid: true });
  boxes.push({ id: 'hell_wall_east', minX: 23.5, maxX: 26, minY: -222, maxY: -195, minZ: 64, maxZ: 136, solid: true });
  boxes.push({ id: 'hell_wall_north', minX: -26, maxX: 26, minY: -222, maxY: -195, minZ: 63, maxZ: 65.5, solid: true });
  boxes.push({ id: 'hell_wall_south', minX: -26, maxX: 26, minY: -222, maxY: -195, minZ: 134, maxZ: 136.5, solid: true });
  // Murs du tunnel (z 88-96) : la salle des limaces se rétrécit en couloir de 6m vers la porte de brume
  boxes.push({ id: 'hell_div_a_west', minX: -24, maxX: -3, minY: -222, maxY: -195, minZ: 88, maxZ: 96, solid: true });
  boxes.push({ id: 'hell_div_a_east', minX: 3, maxX: 24, minY: -222, maxY: -195, minZ: 88, maxZ: 96, solid: true });
  // Cloison du sceau du démon (z 123.5-124.5) : arène | salle de la relique — passage scellé par le démon
  boxes.push({ id: 'hell_div_b_west', minX: -24, maxX: -3, minY: -222, maxY: -195, minZ: 123.5, maxZ: 124.5, solid: true });
  boxes.push({ id: 'hell_div_b_east', minX: 3, maxX: 24, minY: -222, maxY: -195, minZ: 123.5, maxZ: 124.5, solid: true });
  boxes.push({ id: 'hell_div_b_lintel', minX: -3, maxX: 3, minY: -204, maxY: -195, minZ: 123.5, maxZ: 124.5, solid: true });
  centerBox('hell_portal_pillar_west', -4.1, -216.7, 129.5, 0.9, 6.2, 0.9);
  centerBox('hell_portal_pillar_east', 4.1, -216.7, 129.5, 0.9, 6.2, 0.9);
  boxes.push({
    id: 'hell_demon_gate',
    minX: -3,
    maxX: 3,
    minY: -222,
    maxY: -204,
    minZ: 123.5,
    maxZ: 124.5,
    solid: true,
    tag: 'demon_gate',
  });

  // Props proceduraux (worldBuilder) : braseros, autels, coffres, table, buches du feu de camp
  centerBox('brazier_bridge_col', -2.5, 0.8, 0, 1.0, 1.6, 1.0);
  centerBox('brazier_courtyard_col', -5.5, 0.8, -40, 1.0, 1.6, 1.0);
  centerBox('mace_pedestal_col', -1.8, 0.9, -89.5, 1.3, 1.4, 1.3);
  centerBox('upper_chest_prop_col', 0, 5.0, -77.4, 1.7, 1.3, 1.3);
  centerBox('forest_chest_prop_col', -61, 4.1, 134.5, 1.7, 1.3, 1.3);
  centerBox('table_note_col', -22, 0.5, -46, 1.5, 1.0, 1.1);
  centerBox('campfire_logs_col', 47, 0.25, 92, 1.4, 0.5, 1.4);
  centerBox('campfire_brazier_col', 44, 0.8, 92, 1.0, 1.6, 1.0);

  // --- Colliders des decors proto : cristaux, monolithes, pics, rochers, cailloux ---
  // Positions repliquees de build_blender_assets.py (hval = meme hash deterministe).
  const hv = (x: number, y: number, seed: number): number => {
    let n = (Math.trunc(x) * 374761393 + Math.trunc(y) * 668265263 + seed * 1442695041) >>> 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) & 0xffff) / 65535;
  };
  // Cristaux du sentier (mace path)
  const pathCrystals: Array<[number, number]> = [[-5, -16], [-15, -23], [-31.8, -37], [-31.8, -58], [-30, -79], [-14, -91], [5, -18], [15, -23], [18, -31], [18, -35]];
  pathCrystals.forEach(([x, z], i) => {
    centerBox(`path_crystal${i}_col`, x, 0.8, z, 0.8, 1.6, 0.8);
  });
  // Monolithes du cercle de la massue
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI * 2 * i) / 6;
    centerBox(`mace_monolith_${i}_col`, -1.8 + Math.cos(a) * 4.1, 1.75, -89.5 + Math.sin(a) * 3.4, 0.85, 3.4, 0.85);
  }
  // Montagnes : pics du canyon, gros rochers, cristaux roses
  for (const side of [-1, 1]) {
    [25, 29, 34, 39, 44, 49].forEach((z, i) => {
      const x = side * (8.3 + (i % 2) * 2.2);
      const h = 8 + hv(side, z, 180) * 7;
      const r = (4.8 + hv(z, side, 181) * 2.0) * 0.7;
      centerBox(`canyon_peak_${side}_${z}_col`, x, h * 0.42, z, r * 2, h, r * 2);
      const rx = side * (5.8 + hv(i, z, 182));
      centerBox(`canyon_rock_${side}_${z}_col`, rx, 1.2, z + 1.5, 4.0, 3.2, 4.4);
    });
    for (const z of [28, 33, 41, 47]) {
      centerBox(`mount_crystal_${side}_${z}_col`, side * 4.75, 0.9, z, 1.0, 1.9, 1.0);
    }
  }
  for (const [x, z] of [[-5, 28], [5, 32], [-4.8, 43], [3.8, 45]]) {
    centerBox(`hero_crystal_${x}_${z}_col`, x, 0.95, z, 1.2, 2.1, 1.2);
  }
  // Cailloux du sentier des montagnes
  for (let i = 0; i < 16; i++) {
    const x = -4 + hv(i, 0, 184) * 8;
    const z = 25 + hv(i, 1, 185) * 23;
    if (Math.abs(x) > 1.0 || z < 34) {
      const s = 0.22 + hv(i, 2, 186) * 0.3;
      centerBox(`mountain_pebble${i}_col`, x, 0.14, z, s * 2, 0.4, s * 2);
    }
  }
  // Enfer : piliers de basalte lateraux + stalagmites de la salle des limaces + pics d'os
  for (const side of [-1, 1]) {
    for (let z = 67; z < 112; z += 5) {
      const h = 13 + hv(side, z, 210) * 11;
      centerBox(`hell_basalt_${side}_${z}_col`, side * 25.2, -220 + h * 0.48, z, 5.4, h, 5.4);
    }
  }
  for (const z of [66, 111]) {
    for (let x = -20; x <= 20; x += 5) {
      const h = 11 + hv(x, z, 212) * 10;
      centerBox(`hell_endspire_${x}_${z}_col`, x, -220 + h * 0.48, z, 4.2, h, 4.2);
    }
  }
  [[-12, 72], [10, 70], [-8, 82], [14, 84], [-16, 78]].forEach(([sx, sz], i) => {
    centerBox(`hell_slugspire${i}_col`, sx, -218.3, sz, 1.8, 4.0 + i * 0.4, 1.8);
  });
  for (let i = 0; i < 10; i++) {
    const x = -18 + hv(i, 6, 218) * 36;
    const z = 68 + hv(i, 7, 219) * 40;
    centerBox(`hell_spike${i}_col`, x, -218, z, 0.8, 5, 0.8);
  }
  // Arbres de la foret expansion (85) — memes grilles + jitter que le script Blender
  const treeSpecs = [
    [-32.5, -20.0, 55.0, 69.0, 0.0, 4, 3, 4.2],
    [-43.5, -22.0, 84.0, 92.0, 1.2, 6, 4, 5.0],
    [-46.0, -26.0, 106.0, 120.0, 2.4, 6, 4, 5.6],
    [-68.0, -54.0, 106.0, 134.0, 3.6, 5, 5, 6.0],
  ];
  let treeI = 0;
  for (const [xmin, xmax, zmin, zmax, gy, nx, nz, baseH] of treeSpecs) {
    for (let ix = 0; ix < nx; ix++) {
      for (let iz = 0; iz < nz; iz++) {
        const x = xmin + ((ix + 0.5) * (xmax - xmin)) / nx + Math.sin((ix + 1) * 12.3 + (iz + 1) * 4.7) * 0.65;
        const z = zmin + ((iz + 0.5) * (zmax - zmin)) / nz + Math.cos((ix + 1) * 5.1 + (iz + 1) * 9.2) * 0.65;
        const h = baseH + hv(ix, iz, 230) * 1.5;
        centerBox(`forest_tree_${treeI}_col`, x, gy + h / 2, z, 0.65, h, 0.65);
        treeI++;
      }
    }
  }
  // Rochers de la foret (22)
  for (let i = 0; i < 22; i++) {
    const floor = treeSpecs[i % treeSpecs.length];
    const x = floor[0] + hv(i, 2, 234) * (floor[1] - floor[0]);
    const z = floor[2] + hv(i, 3, 235) * (floor[3] - floor[2]);
    const gy = floor[4];
    const s = 0.35 + hv(i, 4, 236) * 0.45;
    centerBox(`forest_rock${i}_col`, x, gy + 0.35, z, s * 2, 0.9, s * 2);
  }

  // Rochers du bord de falaise de la cote
  for (let z = 54; z < 103; z += 7) {
    const edgeX = z < 88 ? 52.2 : 56.2;
    centerBox(`coast_edge_rock${z}_col`, edgeX - 0.6, 0.1, z, 1.5, 1.2, 1.4);
  }

  return boxes;
}

export function buildInteractables(): InteractableItem[] {
  const items: InteractableItem[] = [
    {
      id: 'cp_bridge',
      kind: 'checkpoint',
      checkpointId: 'bridge',
      position: { x: -2.5, y: 1.0, z: 0 },
      radius: 2.8,
      label: '[E] Brasero du Pont — Se reposer & Sauvegarder',
    },
    {
      id: 'cp_courtyard',
      kind: 'checkpoint',
      checkpointId: 'courtyard',
      position: { x: -5.5, y: 1.0, z: -40 },
      radius: 2.8,
      label: '[E] Brasero du Château — Se reposer & Sauvegarder',
    },
    {
      id: 'cp_campfire',
      kind: 'checkpoint',
      checkpointId: 'campfire',
      position: { x: 44, y: 1.0, z: 92 },
      radius: 1.6,
      label: '[E] Brasero du Camp — Se reposer & Sauvegarder',
    },
    {
      id: 'drawbridge_lever',
      kind: 'lever',
      position: { x: 17.5, y: 2.2, z: -34.8 },
      radius: 3.2,
      label: '[E] Tirer le levier du pont-levis',
    },
    {
      id: 'bedroom_note',
      kind: 'note',
      noteId: 'castle_hint',
      position: { x: -22.0, y: 1.2, z: -46.0 },
      radius: 2.6,
      label: '[E] Lire la feuille sur la table',
    },
    {
      id: 'upper_chest',
      kind: 'chest',
      position: { x: 0, y: 5.1, z: -77.4 },
      radius: 2.8,
      label: '[E] Ouvrir le coffre',
    },
    {
      id: 'hell_portal',
      kind: 'portal',
      position: { x: 0, y: -218.5, z: 130 },
      radius: 2.8,
      label: "[E] Toucher la Relique de l’Éveil & Remonter",
    },
    {
      id: 'mace_shrine_pickup',
      kind: 'mace_pickup',
      position: { x: -1.8, y: 1.4, z: -89.5 },
      radius: 3.0,
      label: '[E] Prendre la Massue Lourde',
    },
    {
      id: 'forest_boomerang_chest',
      kind: 'boomerang_chest',
      position: { x: -61, y: 4.3, z: 134.5 },
      radius: 3.0,
      label: '[E] Ouvrir le coffre de la forêt',
    },
  ];

  for (const book of BOOK_SLOTS) {
    items.push({
      id: book.id,
      kind: 'book',
      bookColor: book.color,
      position: { ...book.position },
      radius: 2.4,
      label: `[E] Retirer le ${book.label}`,
    });
  }

  return items;
}

export function buildEnemySpawns(): EnemySpawnSpec[] {
  return [
    // Elite gatekeeper standing in front of the mountain boulders
    {
      id: 'skel_black_axe_mountain',
      kind: 'skeleton',
      name: 'Squelette Noir',
      variant: 'black_axe',
      position: { x: 0, y: 0, z: 33 },
      patrolRadius: 4.0,
      maxHp: 300,
      damage: 44,
      moveSpeed: 5.1,
    },
    // Bridge skeletons
    {
      id: 'skel_bridge_1',
      kind: 'skeleton',
      position: { x: -1.4, y: 0, z: -10 },
      patrolRadius: 3.5,
      maxHp: 55,
      damage: 14,
    },
    {
      id: 'skel_bridge_2',
      kind: 'skeleton',
      position: { x: 1.5, y: 0, z: -18 },
      patrolRadius: 3.5,
      maxHp: 55,
      damage: 14,
    },
    {
      id: 'skel_bridge_south',
      kind: 'skeleton',
      position: { x: 0.5, y: 0, z: 15 },
      patrolRadius: 3.2,
      maxHp: 60,
      damage: 15,
    },
    // Side path crows
    {
      id: 'crow_1',
      kind: 'crow',
      position: { x: 12.8, y: 2.0, z: -22.5 },
      patrolRadius: 3.0,
      maxHp: 35,
      damage: 11,
    },
    {
      id: 'crow_2',
      kind: 'crow',
      position: { x: 17.4, y: 2.3, z: -27.5 },
      patrolRadius: 3.2,
      maxHp: 35,
      damage: 11,
    },
    {
      id: 'crow_3',
      kind: 'crow',
      position: { x: 17.4, y: 2.6, z: -33.2 },
      patrolRadius: 2.8,
      maxHp: 40,
      damage: 12,
    },
    // West castle detour guards
    {
      id: 'skel_west_1',
      kind: 'skeleton',
      position: { x: -24.0, y: 0.15, z: -24.0 },
      patrolRadius: 3.5,
      maxHp: 60,
      damage: 15,
    },
    {
      id: 'bat_west_1',
      kind: 'bat',
      position: { x: -31.5, y: 2.2, z: -52.0 },
      patrolRadius: 3.6,
      maxHp: 35,
      damage: 11,
    },
    // Courtyard Mini-Boss
    {
      id: 'miniboss_sentinel',
      kind: 'miniboss',
      name: "Gardien d'Obsidienne",
      position: { x: 0, y: 0, z: -47 },
      patrolRadius: 6.0,
      maxHp: 220,
      damage: 24,
    },
    // Hell treasure gatekeeper
    {
      id: 'demon_gatekeeper',
      kind: 'demon',
      name: 'Démon des Profondeurs',
      position: { x: 0, y: -220, z: 110 },
      patrolRadius: 7,
      maxHp: 460,
      damage: 30,
    },
    // Swamp guardian
    {
      id: 'skel_swamp_1',
      kind: 'skeleton',
      position: { x: -2.0, y: 0, z: 60 },
      patrolRadius: 3.5,
      maxHp: 65,
      damage: 16,
    },
    {
      id: 'crow_swamp_1',
      kind: 'crow',
      position: { x: 2.5, y: 1.8, z: 68 },
      patrolRadius: 3.8,
      maxHp: 40,
      damage: 13,
    },
    // Great Forest and coast expansion encounters
    {
      id: 'skel_forest_entry',
      kind: 'skeleton',
      position: { x: -25.5, y: 0, z: 62 },
      patrolRadius: 3.2,
      maxHp: 65,
      damage: 16,
    },
    {
      id: 'crow_forest_lower',
      kind: 'crow',
      position: { x: -35.0, y: 3.0, z: 88.5 },
      patrolRadius: 4.0,
      maxHp: 42,
      damage: 13,
    },
    {
      id: 'skel_forest_mid',
      kind: 'skeleton',
      position: { x: -34.0, y: 2.4, z: 111.5 },
      patrolRadius: 3.4,
      maxHp: 75,
      damage: 17,
    },
    {
      id: 'skel_forest_high',
      kind: 'skeleton',
      position: { x: -60.0, y: 3.6, z: 113.0 },
      patrolRadius: 3.5,
      maxHp: 85,
      damage: 18,
    },
    {
      id: 'crow_coast_1',
      kind: 'crow',
      position: { x: 43.0, y: 1.8, z: 84.0 },
      patrolRadius: 4.0,
      maxHp: 42,
      damage: 13,
    },
    // Hell Fire Slugs (4 leaping magma slugs across the islands)
    {
      id: 'slug_hell_1',
      kind: 'fireslug',
      position: { x: -5.5, y: -220, z: 81 },
      patrolRadius: 4.5,
      maxHp: 75,
      damage: 20,
    },
    {
      id: 'slug_hell_2',
      kind: 'fireslug',
      position: { x: 5.5, y: -220, z: 80 },
      patrolRadius: 4.5,
      maxHp: 75,
      damage: 20,
    },
    {
      id: 'slug_hell_3',
      kind: 'fireslug',
      position: { x: 0, y: -220, z: 73.5 },
      patrolRadius: 5.0,
      maxHp: 85,
      damage: 22,
    },
    {
      id: 'slug_hell_4',
      kind: 'fireslug',
      position: { x: -5.5, y: -220, z: 83 },
      patrolRadius: 5.0,
      maxHp: 85,
      damage: 22,
    },
  ];
}
