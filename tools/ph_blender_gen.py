"""
Générateur du monde Prince House dans Blender.
Lit tools/ph_layout_export.json (colliders = source de vérité) et construit :
- structure exacte depuis les colliders (murs, sols, escaliers en marches)
- décor non-structurel (arbres, rochers, meubles, chemins)
Collections par zone. Sauvegarde assets/blender/ph_world.blend et exporte les GLB.

Axes : le jeu est Y-up (three.js), Blender Z-up. Conversion : bx=x, by=-z, bz=y.
Exécuté via MCP execute_blender_code : exec(open(r'<path>').read())
"""
import bpy
import json
import math
import os
import random

random.seed(42)

# --- Chemins : PROJECT_ROOT passé en variable globale avant exec, sinon fallback ---
ROOT = globals().get('PROJECT_ROOT') or os.path.dirname(os.path.dirname(os.path.abspath(__file__))) if '__file__' in globals() else globals().get('PROJECT_ROOT', '')
if not ROOT:
    raise RuntimeError('PROJECT_ROOT manquant')
JSON_PATH = os.path.join(ROOT, 'tools', 'ph_layout_export.json')
BLEND_PATH = os.path.join(ROOT, 'assets', 'blender', 'ph_world.blend')
ENV_DIR = os.path.join(ROOT, 'public', 'assets', 'env')
os.makedirs(os.path.dirname(BLEND_PATH), exist_ok=True)
os.makedirs(ENV_DIR, exist_ok=True)

with open(JSON_PATH, 'r', encoding='utf-8') as f:
    DATA = json.load(f)


def g2b(x, y, z):
    """game coords (y-up) -> blender coords (z-up)"""
    return (x, -z, y)


def g2b_scale(w, h, d):
    """game box dims -> blender dims"""
    return (w, d, h)


SWAMP_EXTRA_MATS = {}

def ensure_swamp_mats():
    if 'swampwater' in MATS:
        return
    MATS['swampwater'] = make_mat('ph_swampwater', (0.14, 0.24, 0.10), rough=0.25, alpha=0.72)
    MATS['swampmud'] = make_mat('ph_swampmud', (0.20, 0.16, 0.10), rough=0.95)
    MATS['deadwood'] = make_mat('ph_deadwood', (0.28, 0.24, 0.20), rough=0.9)
    MATS['metal'] = make_mat('ph_metal', (0.35, 0.38, 0.40), rough=0.45)
    MATS['rustmetal'] = make_mat('ph_rustmetal', (0.30, 0.18, 0.10), rough=0.8)
    MATS['lighthousestone'] = make_mat('ph_lighthousestone', (0.32, 0.32, 0.34), rough=0.85)
    MATS['gasgreen'] = make_mat('ph_gasgreen', (0.25, 0.55, 0.15), rough=0.9, alpha=0.30, emissive=(0.15, 0.4, 0.08), emission_strength=0.6)
    MATS['lampglow'] = make_mat('ph_lampglow', (0.8, 0.9, 0.5), rough=0.3, emissive=(0.7, 0.9, 0.4), emission_strength=2.2)
    MATS['snow'] = make_mat('ph_snow', (0.72, 0.78, 0.85), rough=0.85)
    MATS['heartglow'] = make_mat('ph_heartglow', (0.85, 0.15, 0.2), rough=0.3, emissive=(0.9, 0.1, 0.15), emission_strength=2.5)
    MATS['sanctumgold'] = make_mat('ph_sanctumgold', (0.55, 0.42, 0.15), rough=0.4, emissive=(0.4, 0.3, 0.08), emission_strength=0.5)

# ============================================================================
# Matériaux plats low-poly
# ============================================================================
def make_mat(name, color, rough=0.9, emissive=None, emission_strength=0.0, alpha=1.0):
    m = bpy.data.materials.get(name)
    if not m:
        m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = (*(c ** 2.0 for c in color), 1.0)  # approx sRGB->linéaire
    bsdf.inputs['Roughness'].default_value = rough
    if emissive is not None:
        emis_input = bsdf.inputs.get('Emission Color') or bsdf.inputs.get('Emission')
        if emis_input is not None:
            emis_input.default_value = (*emissive, 1.0)
        strength_input = bsdf.inputs.get('Emission Strength')
        if strength_input is not None:
            strength_input.default_value = emission_strength
    if alpha < 1.0:
        alpha_input = bsdf.inputs.get('Alpha')
        if alpha_input is not None:
            alpha_input.default_value = alpha
        try:
            m.blend_method = 'BLEND'
        except Exception:
            pass
    else:
        try:
            m.blend_method = 'OPAQUE'
        except Exception:
            pass
    return m


MATS = {
    'stone': make_mat('ph_stone', (0.23, 0.21, 0.28)),
    'stone_dark': make_mat('ph_stone_dark', (0.16, 0.15, 0.20)),
    'wood': make_mat('ph_wood', (0.25, 0.15, 0.08)),
    'wood_dark': make_mat('ph_wood_dark', (0.16, 0.09, 0.05)),
    'grass': make_mat('ph_grass', (0.16, 0.26, 0.10)),
    'dirt': make_mat('ph_dirt', (0.30, 0.20, 0.12)),
    'rock': make_mat('ph_rock', (0.24, 0.21, 0.30)),
    'pickaxe_rock': make_mat('ph_pickaxe_rock', (0.54, 0.54, 0.56)),
    'carpet': make_mat('ph_carpet', (0.48, 0.10, 0.16)),
    'leaf': make_mat('ph_leaf', (0.08, 0.16, 0.06)),
    'trunk': make_mat('ph_trunk', (0.14, 0.09, 0.06)),
    'ice': make_mat('ph_ice', (0.55, 0.78, 0.88), rough=0.25, emissive=(0.10, 0.22, 0.33), emission_strength=0.35),
    'sky_glow': make_mat('ph_sky_glow', (0.54, 0.61, 0.78), emissive=(0.54, 0.61, 0.78), emission_strength=1.0),
    'candle': make_mat('ph_candle', (0.90, 0.86, 0.75)),
    'pillow': make_mat('ph_pillow', (0.84, 0.80, 0.70)),
    'column': make_mat('ph_column', (0.62, 0.60, 0.68)),
    'obsidian': make_mat('ph_obsidian', (0.12, 0.08, 0.16), rough=0.3),
    'lava': make_mat('ph_lava', (0.9, 0.25, 0.05), emissive=(1.0, 0.3, 0.05), emission_strength=2.0),
}
ensure_swamp_mats()


# ============================================================================
# Helpers de construction
# ============================================================================
def get_collection(name):
    coll = bpy.data.collections.get(name)
    if coll:
        # vider la collection
        for obj in list(coll.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
    else:
        coll = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(coll)
    return coll


def link_obj(obj, coll):
    # détacher des collections actuelles puis lier à la cible
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    coll.objects.link(obj)


# ----------------------------------------------------------------------------
# Textures procédurales PS1 — même PNG que le prototype (assets/blender/textures)
# ----------------------------------------------------------------------------
TEXTURE_DIR = os.path.join(PROJECT_ROOT, 'assets', 'blender', 'textures')

# matériau -> (fichier texture, échelle UV en mètres par tile)
TEX_MAP = {
    'ph_stone': ('stone.png', 3.1),
    'ph_stone_dark': ('cobble.png', 3.4),
    'ph_lighthousestone': ('stone.png', 3.1),
    'ph_moss_stone': ('stone.png', 3.4),
    'ph_cave_dark': ('mountain.png', 4.2),
    'ph_cave_dark2': ('mountain.png', 4.2),
    'ph_column': ('stone.png', 3.0),
    'ph_wood': ('wood.png', 2.6),
    'ph_wood_dark': ('wood.png', 2.6),
    'ph_deadwood': ('bark.png', 2.4),
    'ph_grass': ('grass.png', 3.8),
    'ph_dirt': ('mud.png', 3.6),
    'ph_swampmud': ('mud.png', 3.6),
    'ph_rock': ('mountain.png', 4.6),
    'ph_carpet': ('carpet.png', 3.5),
    'ph_trunk': ('bark.png', 2.2),
    'ph_obsidian': ('obsidian.png', 3.2),
    'ph_lava': ('lava.png', 3.0),
    'ph_bone': ('bone.png', 2.6),
    'ph_metal': ('iron.png', 2.5),
    'ph_rustmetal': ('iron.png', 2.8),
}


def cuboid_uv(obj, tex_scale):
    """UV projetés par face selon la normale dominante — la texture tile proprement quelle que soit la taille."""
    if obj.type != 'MESH' or not obj.data.uv_layers:
        return
    uv_layer = obj.data.uv_layers.active
    mesh = obj.data
    for poly in mesh.polygons:
        n = poly.normal
        axis = max(0, 1, 2, key=lambda i: abs(n[i]))
        for loop_index in poly.loop_indices:
            vertex_index = mesh.loops[loop_index].vertex_index
            co = mesh.vertices[vertex_index].co
            if axis == 0:
                uv = (co.y / tex_scale, co.z / tex_scale)
            elif axis == 1:
                uv = (co.x / tex_scale, co.z / tex_scale)
            else:
                uv = (co.x / tex_scale, co.y / tex_scale)
            uv_layer.data[loop_index].uv = uv


def apply_textures():
    """Branche les textures PNG sur les matériaux existants (interpolation Closest = look pixel PS1)."""
    count = 0
    for mat_name, (tex_file, _scale) in TEX_MAP.items():
        mat = bpy.data.materials.get(mat_name)
        if not mat or not mat.use_nodes:
            continue
        nodes = mat.node_tree.nodes
        # déjà texturé ?
        if any(n.type == 'TEX_IMAGE' for n in nodes):
            continue
        bsdf = next((n for n in nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not bsdf:
            continue
        path = os.path.join(TEXTURE_DIR, tex_file)
        if not os.path.exists(path):
            continue
        img = bpy.data.images.load(path, check_existing=True)
        img.colorspace_settings.name = 'sRGB'
        tex_node = nodes.new('ShaderNodeTexImage')
        tex_node.image = img
        tex_node.interpolation = 'Closest'
        tex_node.location = (-420, 160)
        mat.node_tree.links.new(tex_node.outputs['Color'], bsdf.inputs['Base Color'])
        count += 1
    print(f'[ph_gen] textures branchées sur {count} matériaux')


def add_box(coll, mat, cx, cy, cz, w, h, d, name=None, rot_z=0.0):
    """Boîte en coords JEU (y-up). rot_z = rotation autour de l'axe vertical jeu (yaw)."""
    bpy.ops.mesh.primitive_cube_add(size=1.0)
    obj = bpy.context.active_object
    obj.scale = (w, d, h)  # cube unité size=1 : scale = dimensions exactes ; blender x=jeu x, y=jeu -z, z=jeu y
    bpy.ops.object.transform_apply(scale=True)
    bx, by, bz = g2b(cx, cy, cz)
    obj.location = (bx, by, bz)
    obj.rotation_euler = (0, 0, -rot_z)  # yaw jeu -> rotation blender z inversée
    if name:
        obj.name = name
    if mat:
        obj.data.materials.append(mat)
    link_obj(obj, coll)
    if mat and mat.name in TEX_MAP:
        cuboid_uv(obj, TEX_MAP[mat.name][1])
    return obj


def add_mesh_obj(coll, mat, verts_game, faces, name=None):
    """Mesh arbitraire depuis des sommets en coords jeu."""
    verts_b = [g2b(*v) for v in verts_game]
    mesh = bpy.data.meshes.new(name or 'ph_mesh')
    mesh.from_pydata(verts_b, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name or 'ph_mesh', mesh)
    coll.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    return obj


def add_cylinder(coll, mat, cx, cy, cz, radius, depth, name=None, vertices=8, scale_x=1.0, scale_z=1.0, rot_x=0.0):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth)
    obj = bpy.context.active_object
    bx, by, bz = g2b(cx, cy, cz)
    obj.location = (bx, by, bz)
    obj.scale = (scale_x, scale_z, 1.0)
    obj.rotation_euler = (rot_x, 0, 0)
    if name:
        obj.name = name
    if mat:
        obj.data.materials.append(mat)
    link_obj(obj, coll)
    return obj


def add_cone(coll, mat, cx, cy, cz, r1, depth, name=None, vertices=7, flip=False):
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=r1, radius2=0.0, depth=depth)
    obj = bpy.context.active_object
    bx, by, bz = g2b(cx, cy, cz)
    obj.location = (bx, by, bz)
    if flip:
        obj.rotation_euler = (math.pi, 0, 0)
    if name:
        obj.name = name
    if mat:
        obj.data.materials.append(mat)
    link_obj(obj, coll)
    return obj


def add_rock(coll, mat, cx, cy, cz, size, sy=None, name=None, seed=0):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=size)
    obj = bpy.context.active_object
    bx, by, bz = g2b(cx, cy, cz)
    obj.location = (bx, by, bz)
    obj.scale = (1.3, 1.1, (sy or size) / size)
    obj.rotation_euler = (seed * 0.7, seed * 1.3, seed * 0.4)
    if name:
        obj.name = name
    if mat:
        obj.data.materials.append(mat)
    link_obj(obj, coll)
    return obj


def add_stairs(coll, mat, min_x, max_x, min_z, max_z, low_y, high_y, name):
    """Marches d'escalier (north_up : haut au nord=minZ, bas au sud=maxZ)."""
    span = max_z - min_z
    rise = high_y - low_y
    steps = max(8, round(rise / 0.34))
    step_d = span / steps
    w = max_x - min_x
    cx = (min_x + max_x) / 2
    for i in range(steps):
        z0 = max_z - (i + 0.5) * step_d
        top_y = low_y + ((i + 1) / steps) * rise
        h = 0.44 + (rise / steps)
        add_box(coll, mat, cx, top_y - 0.5 * (rise / steps) - 0.22, z0, w, h, step_d * 1.02,
                name=f'{name}_step{i}' if i == 0 else None)


def add_ramp_steps(coll, mat, min_x, max_x, min_z, max_z, low_y, high_y, direction, name):
    """Marches pour toutes directions. low_y/high_y = minY/maxY du collider."""
    steps = max(8, round((high_y - low_y) / 0.34))
    rise = high_y - low_y
    if direction in ('north_up', 'south_up'):
        span = max_z - min_z
        step_d = span / steps
        w = max_x - min_x
        cx = (min_x + max_x) / 2
        for i in range(steps):
            z0 = (max_z if direction == 'north_up' else min_z) + (1 if direction == 'south_up' else -1) * (i + 0.5) * step_d
            top_y = low_y + ((i + 1) / steps) * rise
            h = 0.44 + (rise / steps)
            add_box(coll, mat, cx, top_y - 0.5 * (rise / steps) - 0.22, z0, w, h, step_d * 1.02,
                    name=f'{name}_step' if i == 0 else None)
    else:
        span = max_x - min_x
        step_d = span / steps
        d = max_z - min_z
        cz = (min_z + max_z) / 2
        for i in range(steps):
            x0 = (min_x if direction == 'east_up' else max_x) + (1 if direction == 'east_up' else -1) * (i + 0.5) * step_d
            top_y = low_y + ((i + 1) / steps) * rise
            h = 0.44 + (rise / steps)
            add_box(coll, mat, x0, top_y - 0.5 * (rise / steps) - 0.22, cz, step_d * 1.02, h, d,
                    name=f'{name}_step' if i == 0 else None)


# référence mutable à la collection mine (remplie plus bas, utilisée par la passe colliders)
mine_coll_ref = []


# ============================================================================
# Matériau par heuristique d'id de collider
# ============================================================================
def mat_for_collider(cid):
    if cid.startswith('ph_mt') or cid.startswith('ph_vc') or cid.startswith('ph_tb_path'):
        return MATS['dirt'] if 'floor' in cid or 'ramp' in cid else MATS['rock']
    if cid.startswith('ph_ruins'):
        return MATS['column'] if 'wall' in cid or 'pedestal' in cid else MATS['rock']
    if cid.startswith('ph_sw_ground'):
        return MATS['swampmud']
    if cid.startswith('ph_sw_cliff') or cid.startswith('ph_sw_descent_wall'):
        return MATS['rock']
    if cid.startswith('ph_sw_pond'):
        return MATS['swampmud']
    if cid.startswith('ph_st_'):
        return MATS['rustmetal'] if 'wall' in cid or 'part' in cid or 'roof' in cid or 'door' in cid else MATS['metal']
    if cid.startswith('ph_lh'):
        return MATS['lighthousestone']
    if cid.startswith('ph_ic_ground'):
        return MATS['snow']
    if cid.startswith('ph_ic_cliff'):
        return MATS['rock']
    if cid.startswith('ph_ic_terr') or cid.startswith('ph_ic_ramp'):
        return MATS['snow']
    if cid.startswith('ph_ic_iceberg'):
        return MATS['ice']
    if cid.startswith('ph_sa'):
        return MATS['stone_dark'] if 'wall' in cid or 'front' in cid or 'roof' in cid or 'lintel' in cid or 'backfill' in cid else MATS['obsidian']
    if cid.startswith('ph_vc'):
        return MATS['obsidian'] if 'path' in cid or 'shore' in cid or 'basin' in cid else MATS['rock']
    if cid.startswith('ph_br'):
        return MATS['stone_dark'] if 'deck' in cid or 'pillar' in cid or 'rail' in cid else MATS['rock']
    if cid.startswith('ph_forest'):
        return MATS['grass'] if 'floor' in cid else MATS['leaf'] if 'thicket' in cid else MATS['rock']
    if cid.startswith('ph_temple'):
        return MATS['stone_dark'] if ('floor' in cid or 'pedestal' in cid) else MATS['stone']
    if cid.startswith('ph_tomb'):
        return MATS['stone_dark'] if 'floor' in cid or 'ramp' in cid else MATS['stone']
    if cid.startswith('ph_mine'):
        return MATS['dirt'] if ('floor' in cid or 'link' in cid) else MATS['rock']
    if cid.startswith('ph_canyon'):
        return MATS['dirt'] if 'floor' in cid else MATS['rock']
    if 'plains_ground' in cid:
        return MATS['grass']
    if 'ring' in cid or 'hill' in cid or 'pass' in cid or 'arch' in cid or 'plateau' in cid or 'forest_wall' in cid:
        return MATS['rock']
    if 'ramp' in cid or 'floor2' in cid:
        return MATS['stone_dark']
    if 'floor3' in cid:
        return MATS['wood']
    return MATS['stone']


# ============================================================================
# CONSTRUCTION
# ============================================================================
tower_coll = get_collection('PH_Tower')
plains_coll = get_collection('PH_Plains')
decor_coll = get_collection('PH_Decor')
dynamic_coll = get_collection('PH_Dynamic')
mine_coll_ref.append(get_collection('PH_Mine'))
mt_coll_ref = [get_collection('PH_Mountains')]
tomb_coll_ref = [get_collection('PH_Tomb')]
forest_coll_ref = [get_collection('PH_Forest')]
temple_coll_ref = [get_collection('PH_Temple')]
vc_coll_ref = [get_collection('PH_Volcano')]
br_coll_ref = [get_collection('PH_Bridge')]
ruins_coll_ref = [get_collection('PH_Ruins')]
swamp_coll_ref = [get_collection('PH_Swamp')]
ice_coll_ref = [get_collection('PH_Ice')]

T = DATA['tower']
zc = T['cz']
zmin = zc - 6
zmax = zc + 6

# --- Structure depuis les colliders ---
for b in DATA['colliders']:
    cid = b['id']
    cx = (b['minX'] + b['maxX']) / 2
    cy = (b['minY'] + b['maxY']) / 2
    cz = (b['minZ'] + b['maxZ']) / 2
    w = b['maxX'] - b['minX']
    h = b['maxY'] - b['minY']
    d = b['maxZ'] - b['minZ']
    if cid == 'ph_chest_bow_block':
        # collision seulement : le vrai coffre est construit en procédural dans engine.ts
        continue
    if b.get('tag'):
        # destructibles : reconstruits en rochers dans la passe dynamique
        continue
    if b.get('rampDirection'):
        # les rampes deviennent de vraies marches visuelles
        in_mine = cid.startswith('ph_mine')
        in_mt = cid.startswith('ph_mt')
        in_tomb = cid.startswith('ph_tomb')
        in_vc = cid.startswith('ph_vc')
        in_br = cid.startswith('ph_br')
        in_ru = cid.startswith('ph_ruins')
        in_sw = cid.startswith('ph_sw') or cid.startswith('ph_st_') or cid.startswith('ph_lh')
        in_ic = cid.startswith('ph_ic') or cid.startswith('ph_sa')
        rcoll = mine_coll_ref[0] if in_mine else (mt_coll_ref[0] if in_mt else (tomb_coll_ref[0] if in_tomb else (vc_coll_ref[0] if in_vc else (br_coll_ref[0] if in_br else (ruins_coll_ref[0] if in_ru else (swamp_coll_ref[0] if in_sw else (ice_coll_ref[0] if in_ic else tower_coll)))))))
        rmat = MATS['rock'] if (in_mine or in_mt or in_vc or in_br) else MATS['stone_dark']
        add_ramp_steps(rcoll, rmat,
                       b['minX'], b['maxX'], b['minZ'], b['maxZ'],
                       b['minY'], b['maxY'], b['rampDirection'], cid)
        continue
    if cid.startswith('ph_tower'):
        coll = tower_coll
    elif cid.startswith('ph_mine') or cid.startswith('ph_canyon'):
        coll = mine_coll_ref[0] if mine_coll_ref else plains_coll
    elif cid.startswith('ph_mt') or cid.startswith('ph_vc') or cid.startswith('ph_tb_path'):
        coll = mt_coll_ref[0]
    elif cid.startswith('ph_tomb'):
        coll = tomb_coll_ref[0]
    elif cid.startswith('ph_forest'):
        coll = forest_coll_ref[0]
    elif cid.startswith('ph_temple'):
        coll = temple_coll_ref[0]
    elif cid.startswith('ph_vc'):
        coll = vc_coll_ref[0]
    elif cid.startswith('ph_br'):
        coll = br_coll_ref[0]
    elif cid.startswith('ph_ruins'):
        coll = ruins_coll_ref[0]
    elif cid.startswith('ph_sw') or cid.startswith('ph_st_') or cid.startswith('ph_lh'):
        coll = swamp_coll_ref[0]
    elif cid.startswith('ph_ic') or cid.startswith('ph_sa'):
        coll = ice_coll_ref[0]
    else:
        coll = plains_coll
    obj = add_box(coll, mat_for_collider(cid), cx, cy, cz, w, h, d, name=f'col_{cid}')
    obj['collider_id'] = cid

# --- Détails structurels tour : cadre de porte, créneaux ---
add_box(tower_coll, MATS['wood_dark'], -1.25, 1.7, zmax - 0.35, 0.3, 3.4, 0.9)
add_box(tower_coll, MATS['wood_dark'], 1.25, 1.7, zmax - 0.35, 0.3, 3.4, 0.9)
add_box(tower_coll, MATS['wood_dark'], 0, 3.5, zmax - 0.35, 2.8, 0.3, 0.9)
for i in range(5):
    add_box(tower_coll, MATS['stone'], -5.2 + i * 2.6, 16.9, zmin + 0.4, 1.3, 1.1, 0.8)
    add_box(tower_coll, MATS['stone'], -5.2 + i * 2.6, 16.9, zmax - 0.4, 1.3, 1.1, 0.8)
    add_box(tower_coll, MATS['stone'], -5.6, 16.9, zmin + 1.7 + i * 2.2, 0.8, 1.1, 1.1)
    add_box(tower_coll, MATS['stone'], 5.6, 16.9, zmin + 1.7 + i * 2.2, 0.8, 1.1, 1.1)
# sol intérieur RDC fin
add_box(tower_coll, MATS['stone_dark'], 0, 0.03, zc, 10.4, 0.08, 10.4)


# --- Chambre : lit, tapis, table, bougie ---
bfy = T['bedroomFloorY']
add_box(decor_coll, MATS['wood'], -2.9, bfy + 0.28, zmin + 2.3, 2.1, 0.56, 3.4, name='bed_frame')
add_box(decor_coll, MATS['carpet'], -2.9, bfy + 0.62, zmin + 2.6, 2.0, 0.22, 2.5, name='bed_blanket')
add_box(decor_coll, MATS['pillow'], -2.9, bfy + 0.66, zmin + 1.0, 1.5, 0.26, 0.8, name='bed_pillow')
add_box(decor_coll, MATS['wood'], -2.9, bfy + 0.9, zmin + 0.55, 2.1, 1.2, 0.18)
add_cylinder(decor_coll, MATS['carpet'], -0.5, bfy + 0.03, zc, 2.0, 0.05, name='rug', vertices=10)
# table + lettre
add_box(decor_coll, MATS['wood'], 3.4, bfy + 0.45, -37.6, 1.2, 0.08, 0.8, name='note_table')
add_box(decor_coll, MATS['wood_dark'], 3.4, bfy + 0.2, -37.6, 0.9, 0.4, 0.6)
add_box(decor_coll, MATS['pillow'], 3.3, bfy + 0.52, -37.6, 0.34, 0.02, 0.26, name='letter_prop')
# bougie
add_box(decor_coll, MATS['wood_dark'], -4.4, bfy + 0.45, zmin + 1.6, 0.9, 0.9, 0.9)
add_cylinder(decor_coll, MATS['candle'], -4.4, bfy + 1.07, zmin + 1.6, 0.08, 0.34, vertices=6)

# --- Chemins de terre (plats visuels) ---
paths = [
    (0, -13, 2.6, 30, 0), (0, 20, 2.6, 36, 0), (4, 44, 2.4, 20, -0.1),
    (-24, -2, 44, 2.4, 0.08), (26, 2, 46, 2.4, -0.06), (-12, -44, 2.2, 26, 0.5), (28, -24, 2.0, 30, -0.7),
]
for i, (px, pz, pw, pd, rot) in enumerate(paths):
    add_box(decor_coll, MATS['dirt'], px, 0.028, pz, pw, 0.05, pd, name=f'path_{i}' if i == 0 else None, rot_z=rot)

# --- Collines ceinture ---
hill_positions = []
for i in range(12):
    hill_positions.append((-56 + i * 10, -64.5, 5 + (i % 3), 4))
for i in range(10):
    hill_positions.append((-58.5, -60 + i * 12, 4 + (i % 4), 4.5))
    hill_positions.append((58.5, -60 + i * 12, 4 + ((i + 2) % 4), 4.5))
for i in range(11):
    x = -56 + i * 10.5
    if -2 < x < 10:
        continue
    hill_positions.append((x, 59.5, 5 + ((i + 1) % 3), 4))
for i, (hx, hz, hh, hw) in enumerate(hill_positions):
    add_rock(plains_coll, MATS['rock'], hx, hh * 0.32, hz, hw, sy=hh, seed=i)

# --- Arbres ---
def add_tree(coll, tx, tz, ts):
    add_cylinder(coll, MATS['trunk'], tx, 1.1 * ts, tz, 0.28 * ts, 2.2 * ts, vertices=6)
    for tier in range(3):
        add_cone(coll, MATS['leaf'], tx, (2.4 + tier * 1.05) * ts + 0.8 * ts * 0, tz,
                 (1.7 - tier * 0.42) * ts, 1.6 * ts, vertices=7)


tree_spots = [
    (-14, -8, 1.1), (16, -18, 0.9), (-30, 16, 1.2), (24, 18, 1.0), (-8, 30, 0.9),
    (36, -8, 1.1), (-38, -20, 1.0), (12, 52, 0.8), (-20, 44, 1.1), (40, 30, 0.9),
    (-44, 30, 1.0), (8, -40, 1.2), (-34, -38, 0.9), (48, 6, 1.0), (30, 44, 1.1),
    (-48, -34, 0.8), (52, -22, 1.0), (-4, 12, 0.7),
]
for tx, tz, ts in tree_spots:
    add_tree(decor_coll, tx, tz, ts)
# mur d'arbres est
for i in range(9):
    add_tree(decor_coll, 50 + (i % 3) * 3.5, -2 + i * 2.8, 1.5)

# --- Rochers épars ---
for i, (rx, rz, rs) in enumerate([(-18, 24, 1.2), (22, -30, 0.9), (-40, 8, 1.5), (10, 26, 0.7), (34, 34, 1.1), (-26, -30, 1.0)]):
    add_rock(decor_coll, MATS['rock'], rx, rs * 0.4, rz, rs, seed=i + 3)

# --- Menhir ---

# --- Tour jumelle du mage noir : ruine (lore, entrée condamnée) ---
# Jumelle de la tour du Prince, à l'ouest : murs ébréchés, moitié est effondrée,
# baie murée par les gravats. Collider dédié dans phLayout (tag ph_twin_tower_solid).
mat_magerune = make_mat('ph_magerune', (0.30, 0.16, 0.42), emissive=(0.55, 0.20, 1.0), emission_strength=1.4)

TT_X, TT_Z = -20.0, -30.0
TT_HALF = 5.0          # empreinte 10x10 (la tour du Prince fait 12x12)
TT_SEG = 1.66          # 6 segments par face

add_box(plains_coll, MATS['stone_dark'], TT_X, 0.35, TT_Z, 11.6, 0.7, 11.6, name='twin_tower_base')


def twin_wall(cx, cz, along_x, heights):
    """Mur en segments verticaux de hauteurs brisées (silhouette en dents)."""
    for i, h in enumerate(heights):
        if h <= 0:
            continue
        off = -TT_HALF + TT_SEG * (i + 0.5)
        px = cx + (off if along_x else 0.0)
        pz = cz + (0.0 if along_x else off)
        w = TT_SEG * 1.02 if along_x else 0.75
        d = 0.75 if along_x else TT_SEG * 1.02
        add_box(plains_coll, MATS['stone'], px, h / 2, pz, w, h, d)


# mur nord (le plus haut, côté tour du Prince) / sud (façade percée) / ouest / est (effondré)
twin_wall(TT_X, TT_Z - TT_HALF, True, [12.4, 13.6, 11.2, 13.0, 14.2, 12.0])
twin_wall(TT_X, TT_Z + TT_HALF, True, [7.4, 8.2, 0, 0, 7.8, 6.9])
twin_wall(TT_X - TT_HALF, TT_Z, False, [14.4, 13.6, 15.0, 11.2, 12.4, 13.8])
twin_wall(TT_X + TT_HALF, TT_Z, False, [3.4, 2.5, 4.3, 1.7, 2.9, 3.8])

# couronne brisée : moellons arrachés qui pendent au-dessus des brèches
add_box(plains_coll, MATS['stone'], TT_X - 3.4, 15.4, TT_Z - 4.2, 2.2, 2.4, 2.2, rot_z=0.28)
add_box(plains_coll, MATS['stone'], TT_X - 4.6, 12.4, TT_Z + 0.6, 1.8, 2.0, 1.6, rot_z=-0.4)
add_box(plains_coll, MATS['stone'], TT_X + 0.9, 13.2, TT_Z - 4.4, 2.4, 1.6, 1.5, rot_z=0.55)
# fragment de la tour haute, couché en biais sur la face ouest
add_box(plains_coll, MATS['stone'], TT_X - 6.4, 2.2, TT_Z - 1.6, 3.2, 2.4, 3.0, rot_z=0.62)

# baie murée : linteau au-dessus de l'ouverture + gravats dans l'embrasure
add_box(plains_coll, MATS['stone'], TT_X - 0.75, 7.0, TT_Z + TT_HALF, 3.1, 1.1, 0.9)
for i, (gx, gy, gz, gs) in enumerate([
    (-1.6, 0.7, 0.0, 1.1), (-0.2, 1.0, 0.3, 1.3), (1.1, 0.6, -0.2, 1.0), (0.4, 2.0, 0.1, 0.9),
]):
    add_rock(plains_coll, MATS['stone_dark'], TT_X + gx, gy, TT_Z + TT_HALF + gz, gs, seed=90 + i)

# intérieur noir (pas de vue au travers des brèches) + cœur effondré
add_box(plains_coll, MATS['obsidian'], TT_X, 4.0, TT_Z, 7.4, 8.0, 7.4, name='twin_tower_void')
add_box(plains_coll, MATS['obsidian'], TT_X + 3.0, 1.2, TT_Z - 2.0, 3.6, 2.4, 3.2, rot_z=0.5)

# moignon de la tour écroulé contre la face est + blocs épars
add_box(plains_coll, MATS['stone'], TT_X + 5.6, 1.6, TT_Z + 1.4, 2.6, 3.2, 2.6, rot_z=0.35)
add_box(plains_coll, MATS['stone'], TT_X + 4.4, 1.1, TT_Z - 2.8, 2.0, 2.2, 1.8, rot_z=-0.5)
for i, (rx, rz, rs) in enumerate([(5.9, -1.0, 1.2), (3.6, 5.6, 1.0), (-5.4, 5.2, 0.9), (1.8, 6.2, 0.8), (-6.1, -3.4, 1.1)]):
    add_rock(plains_coll, MATS['stone_dark'], TT_X + rx, rs * 0.45, TT_Z + rz, rs, seed=80 + i)

# fentes de runes du mage noir (lueur violette dans les fissures des murs)
for (rx, ry, rz, rw, rh, rd) in [
    (-2.2, 5.2, -TT_HALF - 0.06, 0.18, 1.6, 0.12),
    (0.6, 7.4, -TT_HALF - 0.06, 0.13, 1.1, 0.12),
    (-TT_HALF - 0.06, 6.1, 1.4, 0.12, 1.9, 0.18),
    (TT_HALF + 0.06, 2.2, -1.9, 0.12, 0.9, 0.14),
]:
    add_box(plains_coll, mat_magerune, TT_X + rx, ry, TT_Z + rz, rw, rh, rd)

print('[ph_gen] tour jumelle du mage noir ajoutee')

m = add_box(decor_coll, MATS['stone_dark'], 2.8, 2.1, 2.5, 1.4, 4.2, 0.9, name='menhir', rot_z=0.4)

# --- Landmark mine : deux buttes flanquant le passage + bouche au fond du canyon ---
add_rock(decor_coll, MATS['rock'], -55, 2.4, -12.5, 7, sy=6.0, name='mine_hill_mesh', seed=5)
add_rock(decor_coll, MATS['rock'], -55, 2.2, 4.5, 6.5, sy=5.5, seed=8)
# surplombs rocheux du canyon
add_rock(decor_coll, MATS['rock'], -71, 6.2, -14, 5, sy=3.5, seed=11)
add_rock(decor_coll, MATS['rock'], -77, 6.5, 6, 5.5, sy=3.8, seed=13)
# bouche sombre (disque noir vertical face est, sur la paroi ouest du canyon)
bpy.ops.mesh.primitive_circle_add(vertices=8, radius=2.2, fill_type='NGON')
mouth = bpy.context.active_object
bx, by, bz = g2b(-80.9, 1.1, -4)
mouth.location = (bx, by, bz)
mouth.rotation_euler = (0, math.pi / 2, math.pi / 2)
dark = make_mat('ph_cave_dark', (0.02, 0.02, 0.03))
mouth.data.materials.append(dark)
link_obj(mouth, decor_coll)
mouth.name = 'mine_mouth'

# ==========================================================================
# MINE — décor : supports bois, rails, caisses, lanternes, ossements, pioche
# ==========================================================================
mine_coll = mine_coll_ref[0]


def add_timber_support(coll, cx, cy, cz, width=3.6, height=3.0):
    add_box(coll, MATS['wood_dark'], cx - width / 2, cy + height / 2, cz, 0.28, height, 0.28)
    add_box(coll, MATS['wood_dark'], cx + width / 2, cy + height / 2, cz, 0.28, height, 0.28)
    add_box(coll, MATS['wood_dark'], cx, cy + height - 0.14, cz, width + 0.3, 0.28, 0.3)


# supports le long du tunnel d'entrée (la rampe descend)
for sx in [-86, -89.5, -93]:
    floor_y = -0.5 - (sx + 84) * (5.0 / 12)
    add_timber_support(mine_coll, sx, floor_y, -4, width=3.4, height=2.8)
# supports dans la galerie
for gx, gz in [(-100, -8), (-106, -2), (-112, -10), (-108, 3), (-99, -3)]:
    add_timber_support(mine_coll, gx, -5, gz, width=3.6, height=3.4)

# rails de minecart + wagonnet renversé
rail_z = -5
add_box(mine_coll, MATS['obsidian'], -107, -4.93, rail_z - 0.5, 18, 0.07, 0.12)
add_box(mine_coll, MATS['obsidian'], -107, -4.93, rail_z + 0.5, 18, 0.07, 0.12)
for i in range(9):
    add_box(mine_coll, MATS['wood_dark'], -115 + 1 + i * 2, -4.95, rail_z, 0.3, 0.06, 1.5)
add_box(mine_coll, MATS['obsidian'], -113, -4.4, -8.5, 1.6, 1.0, 1.1, name='minecart', rot_z=0.5)

# caisses et tonneaux
for cx, cy, cz, s2 in [(-97.5, -5, 4.5, 0.8), (-98.6, -5, 3.6, 0.6), (-117, -5, 4.6, 0.9)]:
    add_box(mine_coll, MATS['wood'], cx, cy + s2 / 2, cz, s2, s2, s2, rot_z=cx % 0.6)
for cx, cz in [(-116.5, 3.2), (-101, 5)]:
    add_cylinder(mine_coll, MATS['wood_dark'], cx, -4.55, cz, 0.42, 0.9, vertices=8)

# éboulis au fond de la salle du puits
for i, (ex, ez, es) in enumerate([(-105, -28.5, 1.6), (-103, -27.5, 1.1), (-107, -27.8, 1.3), (-105.5, -26.8, 0.9)]):
    add_rock(mine_coll, MATS['rock'], ex, -5 + es * 0.4, ez, es, seed=i + 20)

# ossements blanchis
bone_mat = make_mat('ph_bone', (0.55, 0.52, 0.45))
for i, (bx2, bz2) in enumerate([(-104, -24), (-106.5, -22), (-103, -26.5)]):
    add_box(mine_coll, bone_mat, bx2, -4.9, bz2, 0.5, 0.08, 0.1, rot_z=i * 0.8)
    add_cylinder(mine_coll, bone_mat, bx2 + 0.3, -4.9, bz2 + 0.2, 0.09, 0.12, vertices=5)

# lanternes émissives
lantern_mat = make_mat('ph_lantern', (0.9, 0.6, 0.2), emissive=(1.0, 0.6, 0.15), emission_strength=1.6)
for lx, ly, lz in [(-89.5, -1.2, -4), (-106, -2.2, -2), (-134, -4.2, -3)]:
    add_box(mine_coll, lantern_mat, lx, ly, lz, 0.22, 0.3, 0.22)

# piédestal + pioche (nommée item_ph_item_pickaxe pour le pickup en jeu)
add_cylinder(mine_coll, MATS['stone_dark'], -136, -7.6, -3, 0.7, 0.8, name='pickaxe_pedestal', vertices=7)
handle = add_box(mine_coll, MATS['wood'], -136, -6.7, -3, 0.09, 1.1, 0.09, name='item_ph_item_pickaxe')
handle.rotation_euler = (0.5, 0, 0)
head = add_box(mine_coll, MATS['obsidian'], -135.9, -6.3, -3, 0.65, 0.12, 0.12)
head.parent = handle
head.matrix_parent_inverse = handle.matrix_world.inverted()

# note du mineur (parchemin posé)
add_box(mine_coll, MATS['wood_dark'], -104, -4.95, -12.5, 0.5, 0.1, 0.4)
add_box(mine_coll, MATS['pillow'], -104, -4.88, -12.5, 0.34, 0.02, 0.26, name='mine_note_prop')

# --- Arche de glace ---
add_box(decor_coll, MATS['ice'], -23.5, 3.2, -60, 2.4, 6.4, 2.4)
add_box(decor_coll, MATS['ice'], -16.5, 3.2, -60, 2.4, 6.4, 2.4)
add_box(decor_coll, MATS['ice'], -20, 6.9, -60, 9.4, 1.8, 2.6)
for i in range(4):
    add_cone(decor_coll, MATS['ice'], -22.6 + i * 1.7, 5.4, -60, 0.3, 1.4 + (i % 2) * 0.7, vertices=5, flip=True)

# --- Plateau ruines + colonnes ---
# La masse principale vient des colliders structuraux. Ne pas ajouter de cylindre
# booléen décoratif ici : il chevauchait ces blocs et créait des fragments noirs.
# Portail ouest volontaire : montants + linteau bas, posés contre la façade sans gêner la rampe.
add_box(decor_coll, MATS['stone_dark'], 34.65, 3.0, -44.65, 1.2, 6.0, 1.5, name='ruins_gate_pillar_n')
add_box(decor_coll, MATS['stone_dark'], 34.65, 3.0, -39.35, 1.2, 6.0, 1.5, name='ruins_gate_pillar_s')
add_box(decor_coll, MATS['stone_dark'], 34.65, 6.35, -42, 1.2, 1.3, 6.8, name='ruins_gate_lintel')
# Extensions hautes des parois du tunnel : bouche les vides noirs entre murs et toit.
add_box(decor_coll, MATS['rock'], 41, 13.2, -44.35, 12, 3.6, 0.7, name='ruins_tunnel_upper_n')
add_box(decor_coll, MATS['rock'], 41, 13.2, -39.65, 12, 3.6, 0.7, name='ruins_tunnel_upper_s')
for ci, (cx, cz, ch) in enumerate([(40, -47, 2.8), (41, -37, 2.2), (50.6, -47, 3.2), (50.6, -37, 2.4), (39.4, -42, 1.2)]):
    add_cylinder(decor_coll, MATS['column'], cx, 12 + ch / 2, cz, 0.6, ch, name=f'ruins_column_{ci}', vertices=6)

# ==========================================================================
# MONTAGNES — décor : rochers, arbres morts, bouche volcanique, fissure
# ==========================================================================
mt_coll = mt_coll_ref[0]

# chaos rocheux sur les terrasses et crêtes (brise les silhouettes des falaises)
mt_rocks = [
    (-20, 0, 82, 2.2), (30, 0, 90, 1.6), (-14, 3, 112, 2.6), (25, 3, 120, 1.8),
    (5, 3, 124, 1.3), (-18, 6, 140, 2.4), (18, 6, 148, 2.0), (32, 6, 138, 1.5),
    (-25, 0, 95, 1.9), (38, 0, 80, 2.1),
]
for i, (rx, ry, rz, rs) in enumerate(mt_rocks):
    add_rock(mt_coll, MATS['rock'], rx, ry + rs * 0.35, rz, rs, seed=i + 30)

# arbres morts des montagnes (troncs nus branchus)
def add_dead_tree(coll, tx, ty, tz, ts):
    trunk = add_cylinder(coll, MATS['trunk'], tx, ty + 1.4 * ts, tz, 0.18 * ts, 2.8 * ts, vertices=5)
    # branches : petits cylindres inclinés
    for k, ang in enumerate([0.5, 2.2, 3.8]):
        br = add_cylinder(coll, MATS['trunk'], tx + 0.4 * ts * (1 if k % 2 == 0 else -1), ty + 2.2 * ts + k * 0.2, tz, 0.07 * ts, 1.3 * ts, vertices=4)
        br.rotation_euler = (0.7, ang, 0.5)

for tx, ty, tz, ts in [(-8, 0, 85, 1.0), (22, 0, 94, 0.8), (-5, 3, 118, 1.1), (30, 3, 122, 0.9), (0, 6, 146, 1.0), (-22, 6, 150, 0.8)]:
    add_dead_tree(mt_coll, tx, ty, tz, ts)

# bouche sombre de la grotte volcanique (face est, vers x+)
bpy.ops.mesh.primitive_circle_add(vertices=8, radius=1.9, fill_type='NGON')
vmouth = bpy.context.active_object
bx, by, bz = g2b(42.2, 4.6, 103)
vmouth.location = (bx, by, bz)
vmouth.rotation_euler = (0, math.pi / 2, math.pi / 2)
vmouth.data.materials.append(make_mat('ph_cave_dark2', (0.03, 0.01, 0.01)))
link_obj(vmouth, mt_coll)
vmouth.name = 'volcano_mouth'
# rougeoiement subtil au fond du couloir (braises)
ember_mat = make_mat('ph_ember', (0.5, 0.1, 0.02), emissive=(1.0, 0.2, 0.02), emission_strength=1.8)
for ex, ez in [(53.5, 102), (53, 104)]:
    add_rock(mt_coll, ember_mat, ex, 3.3, ez, 0.4, seed=int(ex))

# entrée de la fissure du tombeau : rocher partiellement masquant + linteau de pierres
add_rock(mt_coll, MATS['rock'], 40.8, 0.9, 88.2, 1.2, seed=41)
add_rock(mt_coll, MATS['rock'], 40.6, 0.5, 91.8, 0.9, seed=42)

# ==========================================================================
# TOMBEAU — décor : piliers, sarcophage, clé dorée, cierges
# ==========================================================================
tomb_coll = tomb_coll_ref[0]

# piliers de la salle (le long des murs est/ouest)
for pz in [118, 124, 130]:
    for px in [38.5, 57.5]:
        add_cylinder(tomb_coll, MATS['column'], px, -4, pz, 0.55, 6.0, vertices=7)
        add_box(tomb_coll, MATS['column'], px, -1.3, pz, 1.4, 0.4, 1.4)
        add_box(tomb_coll, MATS['column'], px, -6.8, pz, 1.4, 0.4, 1.4)

# sarcophage au centre de la salle finale
add_box(tomb_coll, MATS['stone_dark'], 48, -6.6, 148, 2.2, 0.8, 3.6, name='sarcophagus')
add_box(tomb_coll, MATS['stone'], 48, -6.05, 148, 1.9, 0.35, 3.2)
# statue couchée stylisée sur le couvercle
add_box(tomb_coll, MATS['column'], 48, -5.75, 148.4, 0.7, 0.3, 2.0)

# clé du temple dorée (nommée item_ph_item_templekey) — posée sur le sarcophage
gold_mat = make_mat('ph_gold', (0.75, 0.55, 0.15), rough=0.35, emissive=(0.5, 0.35, 0.08), emission_strength=0.5)
key_ring = add_cylinder(tomb_coll, gold_mat, 48, -5.5, 147.2, 0.16, 0.06, name='item_ph_item_templekey', vertices=8)
key_ring.rotation_euler = (math.pi / 2, 0, 0)
stem = add_box(tomb_coll, gold_mat, 48, -5.5, 147.55, 0.06, 0.06, 0.5)
stem.parent = key_ring
stem.matrix_parent_inverse = key_ring.matrix_world.inverted()
tooth = add_box(tomb_coll, gold_mat, 48.08, -5.5, 147.75, 0.12, 0.06, 0.08)
tooth.parent = key_ring
tooth.matrix_parent_inverse = key_ring.matrix_world.inverted()

# cierges alignés dans la salle des piliers (émissifs)
for cx2, cz2 in [(38.8, 116), (57.2, 116), (38.8, 132), (57.2, 132), (42, 146), (54, 146)]:
    add_cylinder(tomb_coll, MATS['candle'], cx2, -6.75, cz2, 0.07, 0.5, vertices=5)
    add_box(tomb_coll, lantern_mat, cx2, -6.42, cz2, 0.1, 0.12, 0.1)

# stèle du gardien (note) — pierre levée contre le mur est
add_box(tomb_coll, MATS['stone_dark'], 55.6, -6.0, 130, 0.5, 1.6, 1.0, name='tomb_stele')

# ==========================================================================
# FORÊT — décor : arbres denses, champignons, racines, chemin
# ==========================================================================
forest_coll = forest_coll_ref[0]
temple_coll = temple_coll_ref[0]

# forêt dense : arbres plus grands et serrés que les plaines, évitant le chemin central z 6..16
random.seed(77)
tree_count = 0
for i in range(90):
    fx = 66 + random.random() * 80
    fz = -26 + random.random() * 72
    # garde le chemin dégagé vers le temple (couloir z 6..16 à x<108) et l'intérieur du temple
    if 6 < fz < 16 and fx < 108:
        continue
    if 106 < fx < 134 and -2 < fz < 24:
        continue
    # bosquets déjà solides
    if (74 < fx < 90 and -24 < fz < -12) or (82 < fx < 102 and 24 < fz < 36) or (112 < fx < 128 and -24 < fz < -8) or (130 < fx < 142 and 26 < fz < 38):
        continue
    add_tree(forest_coll, fx, fz, 1.3 + random.random() * 0.9)
    tree_count += 1

# arbres géants marquant les bosquets
for fx, fz in [(82, -18), (92, 30), (120, -16), (136, 32)]:
    add_tree(forest_coll, fx, fz, 2.6)

# champignons luminescents le long du chemin
shroom_mat = make_mat('ph_shroom', (0.4, 0.55, 0.7), emissive=(0.25, 0.45, 0.6), emission_strength=0.9)
for fx, fz in [(70, 5), (78, 15.5), (88, 6.5), (96, 15), (103, 7)]:
    add_cone(forest_coll, shroom_mat, fx, 0.35, fz, 0.3, 0.5, vertices=6)
    add_cylinder(forest_coll, MATS['pillow'], fx, 0.12, fz, 0.09, 0.3, vertices=5)

# chemin de terre vers le temple
add_box(forest_coll, MATS['dirt'], 85, 0.03, 11, 44, 0.05, 3.2, rot_z=0.02)

# pierres moussues
moss_mat = make_mat('ph_moss_stone', (0.22, 0.3, 0.2))
for fx, fz, fs in [(75, 20, 1.1), (95, -5, 1.4), (115, 25, 1.0), (130, 8, 0.9)]:
    add_rock(forest_coll, moss_mat, fx, fs * 0.35, fz, fs, seed=int(fx))

# ==========================================================================
# TEMPLE — décor : porte sculptée, colonnes, bannières, bottes obsidienne
# ==========================================================================
# porte de pierre sculptée (nommée door_ph_temple_door — cachée à l'ouverture)
door = add_box(temple_coll, MATS['stone_dark'], 108.35, 1.6, 11, 0.5, 3.2, 3.8, name='door_ph_temple_door')
# cercle de serrure doré sur la porte
lock = add_cylinder(temple_coll, gold_mat, 108.1, 1.6, 11, 0.35, 0.12, vertices=8)
lock.rotation_euler = (0, math.pi / 2, 0)
lock.parent = door
lock.matrix_parent_inverse = door.matrix_world.inverted()

# colonnes extérieures flanquant l'entrée
for cz in [7.5, 14.5]:
    add_cylinder(temple_coll, MATS['column'], 106.8, 2.2, cz, 0.5, 4.4, vertices=7)
    add_box(temple_coll, MATS['column'], 106.8, 4.6, cz, 1.2, 0.4, 1.2)
# fronton au-dessus de l'entrée
add_box(temple_coll, MATS['stone'], 107.5, 5.2, 11, 2.2, 0.8, 8)

# piliers intérieurs du hall
for pz2 in [5, 17]:
    add_cylinder(temple_coll, MATS['column'], 114, 3, pz2, 0.5, 6, vertices=7)
    add_cylinder(temple_coll, MATS['column'], 118, 3, pz2, 0.5, 6, vertices=7)

# runes luminescentes vertes sur les murs du sanctuaire
rune_mat = make_mat('ph_rune', (0.2, 0.7, 0.4), emissive=(0.15, 0.8, 0.4), emission_strength=1.4)
for rz in [5, 11, 17]:
    add_box(temple_coll, rune_mat, 131.2, 2.6, rz, 0.1, 1.2, 0.5)

# bottes d'obsidienne (nommées item_ph_item_boots) sur le piédestal
boot_mat = make_mat('ph_boots', (0.1, 0.08, 0.14), rough=0.25, emissive=(0.2, 0.05, 0.3), emission_strength=0.4)
b1 = add_box(temple_coll, boot_mat, 125.8, 1.05, 11, 0.26, 0.5, 0.3, name='item_ph_item_boots')
b2 = add_box(temple_coll, boot_mat, 126.2, 1.05, 11, 0.26, 0.5, 0.3)
b2.parent = b1
b2.matrix_parent_inverse = b1.matrix_world.inverted()
# lueur violette sous les bottes
add_box(temple_coll, rune_mat, 126, 0.82, 11, 1.0, 0.05, 1.0)

# inscription du sanctuaire (note) — tablette contre le mur sud
add_box(temple_coll, MATS['stone_dark'], 124, 0.45, 19.5, 0.9, 0.9, 0.25, name='temple_tablet')

# lierre sur les murs extérieurs
ivy_mat = make_mat('ph_ivy', (0.1, 0.22, 0.08))
for iy, iz in [(2.5, 4), (3.5, 8), (2.0, 16), (3.0, 19)]:
    add_box(temple_coll, ivy_mat, 107.9, iy, iz, 0.15, 1.6, 1.2)

# ==========================================================================
# VOLCAN + PONT — décor : lave (depuis les volumes), stalactites, brises
# ==========================================================================
vc_coll = vc_coll_ref[0]
br_coll = br_coll_ref[0]

# nappes de lave émissives construites depuis les volumes de danger (sync exacte)
for hv in DATA['hazardVolumes']:
    if hv['type'] != 'lava':
        continue
    cx = (hv['minX'] + hv['maxX']) / 2
    cz = (hv['minZ'] + hv['maxZ']) / 2
    w = hv['maxX'] - hv['minX']
    d = hv['maxZ'] - hv['minZ']
    lava_obj = add_box(vc_coll, MATS['lava'], cx, hv['maxY'] - 0.05, cz, w, 0.1, d, name=f"lava_{hv['id']}")
    lava_obj['hazard'] = hv['type']

# stalactites de la chambre de lave
for i, (sx2, sz2) in enumerate([(80, 96), (86, 108), (92, 95), (96, 110), (83, 112), (90, 102)]):
    add_cone(vc_coll, MATS['obsidian'], sx2, 0.6, sz2, 0.5, 2.2 + (i % 3) * 0.6, vertices=6, flip=True)

# cristaux de feu le long des chemins de basalte
fcryst_mat = make_mat('ph_firecryst', (0.8, 0.3, 0.05), emissive=(1.0, 0.35, 0.05), emission_strength=1.5)
for fx2, fz2 in [(82, 101), (88, 96), (95, 99), (98, 106)]:
    add_cone(vc_coll, fcryst_mat, fx2, -5.0, fz2, 0.22, 0.8, vertices=5)

# arches de pierre du pont (côtés des sections de tablier)
for z0 in [163, 168, 187, 192]:
    add_cylinder(br_coll, MATS['stone_dark'], 83.4, 2.0, z0, 0.5, 8.0, vertices=6)
    add_cylinder(br_coll, MATS['stone_dark'], 88.6, 2.0, z0, 0.5, 8.0, vertices=6)

# pierre du pont (note) au début du rebord
add_box(br_coll, MATS['stone_dark'], 84, 6.7, 160.6, 0.7, 1.4, 0.5, name='bridge_stone', rot_z=0.3)

# gravats au bord de la rupture nord et sud (vestiges de l'effondrement)
for i, (gx, gz) in enumerate([(84.5, 173.5), (87.5, 173.8), (86, 184.5), (84.8, 184.2)]):
    add_rock(br_coll, MATS['stone_dark'], gx, 6.1, gz, 0.5 + (i % 2) * 0.3, seed=i + 50)
# rochers du fond du gouffre
for i in range(8):
    add_rock(br_coll, MATS['rock'], 72 + i * 4.5, -17.6, 168 + (i * 37 % 20), 1.4 + (i % 3) * 0.5, seed=i + 60)

# bannières déchirées aux entrées du pont
banner_mat = make_mat('ph_banner', (0.35, 0.08, 0.12))
for bx3, bz3 in [(83.2, 161), (88.8, 161)]:
    add_box(br_coll, banner_mat, bx3, 7.8, bz3, 0.7, 2.2, 0.08)
    add_cylinder(br_coll, MATS['wood_dark'], bx3, 8.2, bz3, 0.06, 3.4, vertices=5)

# ==========================================================================
# RUINES CÉLESTES — décor : arche du tunnel, dôme brisé, orbe du double saut
# ==========================================================================
ruins_coll = ruins_coll_ref[0]

# entrée du tunnel : cadre de pierre + gravats partiels (passage secondaire discret)
add_box(ruins_coll, MATS['column'], 35.2, 1.8, -44.2, 0.6, 3.6, 0.6)
add_box(ruins_coll, MATS['column'], 35.2, 1.8, -39.8, 0.6, 3.6, 0.6)
add_rock(ruins_coll, MATS['rock'], 35.8, 0.4, -43.5, 0.8, seed=71)
add_rock(ruins_coll, MATS['rock'], 35.6, 0.3, -40.4, 0.6, seed=72)

# grille brisée de la grande entrée sud (flavor — accès principal effondré)
for i in range(5):
    add_rock(ruins_coll, MATS['rock'], 44 + i * 1.2, 0.6 + (i % 2) * 0.5, -32.3, 0.9 + (i % 2) * 0.4, seed=i + 75)

# dôme brisé au sommet : arcs de pierre partiels
dome_mat = MATS['column']
for i, ang in enumerate([0, 1.25, 2.5, 3.9, 5.1]):
    cx3 = 45 + math.cos(ang) * 5.5
    cz3 = -42 + math.sin(ang) * 5.5
    add_cylinder(ruins_coll, dome_mat, cx3, 14.8, cz3, 0.45, 3.6 - (i % 2), vertices=6)
# fragments d'arche au sommet
add_box(ruins_coll, dome_mat, 45, 17.2, -47.2, 6.5, 0.7, 0.9, rot_z=0.15)
add_box(ruins_coll, dome_mat, 49.8, 16.8, -42, 0.9, 0.7, 5.5, rot_z=0.1)

# constellation dorée au sol (motif d'étoiles autour du piédestal)
for i in range(8):
    ang = i * math.pi / 4
    add_box(ruins_coll, gold_mat, 45 + math.cos(ang) * 3.2, 12.03, -42 + math.sin(ang) * 3.2, 0.3, 0.04, 0.3, rot_z=ang)

# orbe du double saut (nommé item_ph_item_doublejump) — sphère céleste flottante
sky_mat = make_mat('ph_skyorbe', (0.4, 0.6, 1.0), rough=0.2, emissive=(0.3, 0.5, 1.0), emission_strength=1.5)
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.42)
orbe = bpy.context.active_object
bx, by, bz = g2b(45, 13.55, -42)
orbe.location = (bx, by, bz)
orbe.name = 'item_ph_item_doublejump'
orbe.data.materials.append(sky_mat)
link_obj(orbe, ruins_coll)
# halo étoile sous l'orbe
add_box(ruins_coll, sky_mat, 45, 13.15, -42, 0.9, 0.05, 0.9)

# tablette céleste (note) contre le mur nord
add_box(ruins_coll, MATS['stone_dark'], 40, 12.7, -47.9, 1.0, 1.3, 0.3, name='ruins_tablet')

# ==========================================================================
# MARAIS — eau, arbres morts, gaz, station, phare
# ==========================================================================
swamp_coll = swamp_coll_ref[0]
ensure_swamp_mats()

# surfaces d'eau des bassins (visuel uniquement)
add_box(swamp_coll, MATS['swampwater'], 70, -0.35, 248, 15.6, 0.18, 15.6, name='swamp_water1')
add_box(swamp_coll, MATS['swampwater'], 72, -0.35, 280, 27.6, 0.18, 31.6, name='swamp_water2')
add_box(swamp_coll, MATS['swampwater'], 100, -0.55, 238, 7.6, 0.18, 7.6, name='swamp_water_station')
# eau interieure du phare englouti — remplit la tour jusqu'au plafond (y7.8)
add_box(swamp_coll, MATS['swampwater'], 72, -2.1, 280, 6.9, 19.8, 6.9, name='lh_water_interior')

# nappes de gaz toxique (visuel translucide bas)
add_box(swamp_coll, MATS['gasgreen'], 94, 0.9, 274, 12, 1.8, 12, name='swamp_gas1')
add_box(swamp_coll, MATS['gasgreen'], 63, 0.9, 230, 14, 1.8, 12, name='swamp_gas2')

# arbres morts du marais
def dead_tree(coll, x, z, seed, scale=1.0):
    h = (3.5 + (seed % 3)) * scale
    add_cylinder(coll, MATS['deadwood'], x, h / 2, z, 0.28 * scale, h, vertices=5)
    # 2-3 branches tordues
    for i in range(2 + seed % 2):
        ang = seed * 1.3 + i * 2.1
        bx = x + math.cos(ang) * 0.9 * scale
        bz = z + math.sin(ang) * 0.9 * scale
        add_box(coll, MATS['deadwood'], bx, h * 0.72, bz, 1.6 * scale, 0.16, 0.22, rot_z=ang)

for i, (tx, tz) in enumerate([(64, 230), (88, 232), (60, 262), (108, 244), (93, 284), (66, 270), (112, 290), (80, 236), (104, 270), (58, 244)]):
    dead_tree(swamp_coll, tx, tz, i + 3, 0.9 + (i % 3) * 0.25)

# roseaux au bord des bassins
for i in range(14):
    ang = i * 0.45
    rx = 70 + math.cos(ang) * (9.5 + (i % 3))
    rz = 248 + math.sin(ang) * (9.5 + (i % 3))
    if 62 <= rx <= 78 and 240 <= rz <= 256:
        continue
    add_cylinder(swamp_coll, MATS['deadwood'], rx, 0.7, rz, 0.05, 1.4, vertices=4)
for i in range(16):
    ang = i * 0.39 + 0.4
    rx = 72 + math.cos(ang) * (16 + (i % 3))
    rz = 280 + math.sin(ang) * (18 + (i % 3))
    if 58 <= rx <= 86 and 264 <= rz <= 296:
        continue
    add_cylinder(swamp_coll, MATS['deadwood'], rx, 0.7, rz, 0.05, 1.4, vertices=4)

# station : cadre de porte métal, caisses, lampes
add_box(swamp_coll, MATS['metal'], 95.0, 1.6, 259.9, 0.3, 3.2, 0.5)
add_box(swamp_coll, MATS['metal'], 98.0, 1.6, 259.9, 0.3, 3.2, 0.5)
for i in range(4):
    add_box(swamp_coll, MATS['rustmetal'], 91.5 + i * 1.1, 0.55, 256.5, 0.9, 1.1, 0.9, rot_z=i * 0.3)
add_box(swamp_coll, MATS['metal'], 100.5, 0.5, 243.5, 2.2, 1.0, 1.2, name='station_table')
# scaphandre : silhouette casque + plastron (nommé item_ph_item_diving)
diving_mat = make_mat('ph_divingmat', (0.55, 0.45, 0.2), rough=0.4, emissive=(0.3, 0.25, 0.08), emission_strength=0.5)
add_cylinder(swamp_coll, diving_mat, 97, 1.35, 245, 0.32, 0.9, vertices=6, name='item_ph_item_diving')
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.30)
helm = bpy.context.active_object
bx, by, bz = g2b(97, 1.95, 245)
helm.location = (bx, by, bz)
helm.name = 'item_ph_item_diving_helm'
helm.data.materials.append(diving_mat)
link_obj(helm, swamp_coll)

# phare : bandes rouges/blanches, lampe au sommet, cage
lamp_mat = MATS['lampglow']
band_mat = make_mat('ph_lighthouseband', (0.5, 0.12, 0.10), rough=0.8)
for i, yy in enumerate([-9, -4, 1.5]):
    add_box(swamp_coll, band_mat, 72, yy, 276.0, 8.3, 1.0, 0.3)
    add_box(swamp_coll, band_mat, 72, yy, 284.0, 8.3, 1.0, 0.3)
    add_box(swamp_coll, band_mat, 68.0, yy, 280, 0.3, 1.0, 8.3)
    add_box(swamp_coll, band_mat, 76.0, yy, 280, 0.3, 1.0, 8.3)
# salle des lampes : cage vitrée + lumière
add_box(swamp_coll, lamp_mat, 72, 6.9, 280, 3.2, 2.2, 3.2, name='lighthouse_lamp')
# bâton de rayon (nommé item_ph_item_raystaff) — bâton vertical gemme
ray_mat = make_mat('ph_raymat', (0.6, 0.85, 0.9), rough=0.2, emissive=(0.4, 0.8, 0.9), emission_strength=1.8)
add_cylinder(swamp_coll, MATS['metal'], 72, 6.6, 278, 0.06, 1.1, vertices=5, name='item_ph_item_raystaff_shaft')
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.22)
gem = bpy.context.active_object
bx, by, bz = g2b(72, 7.3, 278)
gem.location = (bx, by, bz)
gem.name = 'item_ph_item_raystaff'
gem.data.materials.append(ray_mat)
link_obj(gem, swamp_coll)

# tablette/journal de la station (décor)
add_box(swamp_coll, MATS['rustmetal'], 100.3, 1.1, 243.5, 0.7, 0.1, 0.5, rot_z=0.4, name='station_journal')

# ==========================================================================
# GLACE + SANCTUAIRE + CŒUR
# ==========================================================================
ice_coll = ice_coll_ref[0]

# stalactites/pics de glace dans le royaume
for i, (ix, iz, sc) in enumerate([(-15, -80, 1.2), (18, -86, 0.9), (-25, -95, 1.5), (28, -100, 1.1), (-8, -108, 0.8), (14, -120, 1.0), (-18, -125, 1.3), (8, -88, 0.7), (-30, -115, 1.0), (24, -132, 1.1)]):
    h = 2.5 * sc
    bpy.ops.mesh.primitive_cone_add(vertices=5, radius1=0.8 * sc, radius2=0.05, depth=h)
    spike = bpy.context.active_object
    bx, by, bz = g2b(ix, h / 2, iz)
    spike.location = (bx, by, bz)
    spike.data.materials.append(MATS['ice'])
    spike.name = f'destr_ph_destr_icespike_{i}'
    link_obj(spike, ice_coll)

# arbres gelés (troncs sombres givrés)
for i, (tx, tz) in enumerate([(-20, -76), (22, -95), (-12, -118), (16, -108)]):
    add_cylinder(ice_coll, MATS['deadwood'], tx, 1.8, tz, 0.22, 3.6, vertices=5)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1.2)
    frost = bpy.context.active_object
    bx, by, bz = g2b(tx, 3.9, tz)
    frost.location = (bx, by, bz)
    frost.scale = (1.0, 0.7, 1.0)
    frost.data.materials.append(MATS['snow'])
    link_obj(frost, ice_coll)

# façade du sanctuaire : colonnes dorées + symbole du cœur
for sx in [-4.8, 4.8]:
    add_cylinder(ice_coll, MATS['sanctumgold'], sx, 8.5, -140.5, 0.55, 7.0, vertices=6)
add_box(ice_coll, MATS['heartglow'], 0, 13.2, -140.2, 1.6, 1.4, 0.5, name='sanctum_heart_sigil')

# veines de lumière rouge le long du couloir du sanctuaire
for i in range(6):
    zz = -146 - i * 5
    add_box(ice_coll, MATS['heartglow'], -5.0, 3.0 - i * 2.8, zz, 0.15, 2.2, 0.15)
    add_box(ice_coll, MATS['heartglow'], 5.0, 3.0 - i * 2.8, zz, 0.15, 2.2, 0.15)

# nappe de gaz mortel verte épousant la descente du sanctuaire — six tranches
# horizontales qui suivent la rampe y6 → y-12. Nom contient "fog" : pas de collider auto.
for i in range(6):
    zz = -144.5 - i * 5.0
    floor_y = 6.0 + 0.6 * (zz + 142.0)
    add_box(ice_coll, MATS['gasgreen'], 0, floor_y + 0.9, zz, 9.4, 1.8, 5.4, name=f'ph_sa_deathfog_{i}')

# LE CŒUR DU MONDE — sphère pulsante rouge au-dessus de l'autel
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1.5)
heart = bpy.context.active_object
bx, by, bz = g2b(0, -7.8, -208)
heart.location = (bx, by, bz)
heart.name = 'world_heart'
heart.scale = (1.0, 1.25, 0.9)
heart.data.materials.append(MATS['heartglow'])
link_obj(heart, ice_coll)
# veines de lumière du cœur vers les murs
for i in range(5):
    ang = -0.5 + i * 0.5
    vx = math.sin(ang) * 9
    add_box(ice_coll, MATS['heartglow'], vx, -9.5, -208 + math.cos(ang) * 3 - 1, 0.3, 0.3, 4.5, rot_z=ang)

# PORTE DE BROUILLARD a l'entree de l'arene du boss (z-173.7) — traversable, declenche le combat
fog_mat = make_mat('ph_foggate', (0.75, 0.78, 0.85), emissive=(0.55, 0.6, 0.7), emission_strength=0.8, alpha=0.38)
add_box(ice_coll, fog_mat, 0, -8, -173.7, 6.0, 8.0, 0.15, name='ph_boss_foggate')
# cristaux de la salle du cœur
for i, (cx2, cz2) in enumerate([(-8, -180), (8, -181), (-9, -190), (9, -189), (-5, -176), (5, -176)]):
    h2 = 1.5 + (i % 3)
    bpy.ops.mesh.primitive_cone_add(vertices=5, radius1=0.5, radius2=0.08, depth=h2)
    crys = bpy.context.active_object
    bx, by, bz = g2b(cx2, -12 + h2 / 2, cz2)
    crys.location = (bx, by, bz)
    crys.data.materials.append(MATS['heartglow'] if i % 2 == 0 else MATS['ice'])
    link_obj(crys, ice_coll)

# --- Destructibles : rochers empilés, nommés destr_<id> ---
for d in DATA['destructibles']:
    c = d['center']
    parent = bpy.data.objects.new(f"destr_{d['id']}", None)
    dynamic_coll.objects.link(parent)
    pbx, pby, pbz = g2b(c['x'], 0, c['z'])
    parent.location = (pbx, pby, pbz)
    if d.get('kind') == 'window':
        # vitre : plaque translucide bleutée + croisillon sombre
        sx, sy, sz = d['size']['x'], d['size']['y'], d['size']['z']
        pane = add_box(dynamic_coll, MATS['ice'], c['x'], c['y'], c['z'], sx * 0.85, sy, sz * 0.85)
        pane.parent = parent
        pane.matrix_parent_inverse = parent.matrix_world.inverted()
        # croisillon : barre horizontale + verticale dans le plan de la vitre
        bar1 = add_box(dynamic_coll, MATS['wood'], c['x'], c['y'], c['z'], sx + 0.05, 0.09, sz + 0.05)
        bar1.parent = parent
        bar1.matrix_parent_inverse = parent.matrix_world.inverted()
        bar2 = add_box(dynamic_coll, MATS['wood'], c['x'], c['y'], c['z'], min(0.09, sx), sy + 0.05, min(0.09, sz))
        bar2.parent = parent
        bar2.matrix_parent_inverse = parent.matrix_world.inverted()
        continue
    count = 7
    dmat = MATS['ice'] if d.get('kind') == 'iceberg' else (MATS['pickaxe_rock'] if d.get('requiredTool') == 'pickaxe' else MATS['rock'])
    scale = max(0.6, d['size']['x'] / 6.0)
    base_y = c['y'] - d['size']['y'] / 2.0
    for i in range(count):
        a = (i / count) * math.pi * 2
        obj = add_rock(dynamic_coll, dmat,
                       math.cos(a) * 1.6 * scale + c['x'], base_y + (0.8 + (i % 3) * 1.1) * scale, math.sin(a) * 1.2 * scale + c['z'],
                       (1.1 + (i % 3) * 0.5) * scale, seed=i)
        obj.parent = parent
        obj.matrix_parent_inverse = parent.matrix_world.inverted()

# --- Braseros checkpoints (tous) ---
for cp_id, cp in DATA['checkpoints'].items():
    if cp_id == 'ph_bedroom': continue  # pas de brasero en plein milieu de la chambre — spawn invisible
    base_coll = mine_coll_ref[0] if cp_id == 'ph_mine' else decor_coll
    add_cylinder(base_coll, MATS['stone_dark'], cp['x'], cp['y'] + 0.45, cp['z'], 0.5, 1.0, name='brazier_base' if cp_id == 'ph_plains' else None, vertices=7)
    add_cylinder(base_coll, MATS['obsidian'], cp['x'], cp['y'] + 1.05, cp['z'], 0.65, 0.3, vertices=7)

# ==========================================================================
# PASSE BEAUTE — enrichissement visuel par zone (deterministe, sans colliders)
# ==========================================================================
import math as _m
def _h(i, seed):
    x = _m.sin(i * 127.1 + seed * 311.7) * 43758.5453
    return x - _m.floor(x)

mat_flower_red = make_mat('ph_flower_red', (0.75, 0.12, 0.15), emissive=(0.4, 0.05, 0.05), emission_strength=0.25)
mat_flower_gold = make_mat('ph_flower_gold', (0.85, 0.65, 0.10), emissive=(0.45, 0.3, 0.02), emission_strength=0.25)
mat_flower_blue = make_mat('ph_flower_blue', (0.25, 0.35, 0.85), emissive=(0.1, 0.15, 0.45), emission_strength=0.3)
mat_tuft = make_mat('ph_tuft', (0.10, 0.20, 0.06))
mat_snow = make_mat('ph_snow', (0.88, 0.90, 0.95), rough=0.6)
mat_ore_amber = make_mat('ph_ore_amber', (0.85, 0.5, 0.1), emissive=(0.9, 0.45, 0.05), emission_strength=1.2)
mat_ore_blue = make_mat('ph_ore_blue', (0.2, 0.5, 0.9), emissive=(0.1, 0.4, 0.9), emission_strength=1.2)
mat_shroom = make_mat('ph_shroom', (0.2, 0.8, 0.5), emissive=(0.1, 0.7, 0.4), emission_strength=1.4)
mat_shroom_purp = make_mat('ph_shroom_purp', (0.6, 0.25, 0.8), emissive=(0.5, 0.15, 0.7), emission_strength=1.3)
mat_firefly = make_mat('ph_firefly', (0.9, 0.85, 0.3), emissive=(0.9, 0.85, 0.25), emission_strength=2.5)
mat_moss = make_mat('ph_moss', (0.12, 0.28, 0.08))
mat_vine = make_mat('ph_vine', (0.10, 0.24, 0.07))
mat_ember = make_mat('ph_ember_crystal', (0.9, 0.3, 0.05), emissive=(1.0, 0.25, 0.03), emission_strength=1.8)
mat_gold = make_mat('ph_gold_deco', (0.75, 0.55, 0.15), emissive=(0.35, 0.25, 0.05), emission_strength=0.4)
mat_banner = make_mat('ph_banner_red', (0.5, 0.08, 0.1))
mat_iceshard = make_mat('ph_iceshard', (0.6, 0.85, 0.95), rough=0.2, emissive=(0.15, 0.35, 0.5), emission_strength=0.5)
mat_pine = make_mat('ph_pine', (0.05, 0.14, 0.08))
mat_lily = make_mat('ph_lily', (0.15, 0.35, 0.12))

def add_flower(coll, x, y, z, mat):
    add_cylinder(coll, mat_tuft, x, y + 0.15, z, 0.02, 0.3, vertices=4)
    add_box(coll, mat, x, y + 0.33, z, 0.12, 0.08, 0.12)

# --- PLAINES : touffes d herbe + fleurs (evite centre tour et chemins) ---
n_t = 0
for i in range(260):
    x = -58 + _h(i, 1) * 116
    z = -64 + _h(i, 2) * 126
    if abs(x) < 9 and -44 < z < -24: continue
    if abs(x) < 2.5 or abs(z + 4) < 2.5: continue
    add_cone(decor_coll, mat_tuft, x, 0.12, z, 0.14 + _h(i, 3) * 0.1, 0.3 + _h(i, 4) * 0.25, vertices=4)
    n_t += 1
    if n_t > 90: break
n_f = 0
for i in range(300):
    x = -55 + _h(i, 5) * 110
    z = -60 + _h(i, 6) * 120
    if abs(x) < 9 and -44 < z < -24: continue
    if abs(x) < 2.5 or abs(z + 4) < 2.5: continue
    m = [mat_flower_red, mat_flower_gold, mat_flower_blue][int(_h(i, 7) * 3)]
    add_flower(decor_coll, x, 0, z, m)
    n_f += 1
    if n_f > 45: break

# --- MONTAGNES : pins sombres + neige en altitude ---
mt_coll = mt_coll_ref[0]

def mountain_ground_y(z):
    # terrasses réelles du layout : y0 puis rampes vers y3/y6
    if z < 98:
        return 0.0
    if z < 108:
        return (z - 98) / 10.0 * 3.0
    if z < 126:
        return 3.0
    if z < 134:
        return 3.0 + (z - 126) / 8.0 * 3.0
    return 6.0

for i in range(16):
    x = -20 + _h(i, 13) * 58
    z = 80 + _h(i, 14) * 72
    ybase = mountain_ground_y(z)
    hh = 1.6 + _h(i, 15) * 1.4
    add_cylinder(mt_coll, MATS['trunk'], x, ybase + 0.45, z, 0.12, 0.9, vertices=5)
    add_cone(mt_coll, mat_pine, x, ybase + 0.9 + hh * 0.5, z, 0.8 + _h(i, 16) * 0.4, hh, vertices=6)
    add_cone(mt_coll, mat_snow, x, ybase + 0.9 + hh * 0.92, z, 0.25, hh * 0.3, vertices=6)
for i in range(14):
    x = -18 + _h(i, 17) * 54
    z = 100 + _h(i, 18) * 50
    ybase = mountain_ground_y(z)
    add_box(mt_coll, mat_snow, x, ybase + 0.05, z, 1.2 + _h(i, 19) * 1.6, 0.1, 1.0 + _h(i, 20) * 1.4)

# --- FORET : champignons + lucioles + souches ---
fo_coll = forest_coll_ref[0]
for i in range(30):
    x = 64 + _h(i, 21) * 82
    z = -26 + _h(i, 22) * 72
    m = mat_shroom if i % 2 else mat_shroom_purp
    add_cylinder(fo_coll, MATS['candle'], x, 0.1, z, 0.05, 0.2, vertices=4)
    add_cone(fo_coll, m, x, 0.28, z, 0.16, 0.18, vertices=5)
for i in range(24):
    x = 64 + _h(i, 23) * 82
    z = -26 + _h(i, 24) * 72
    add_box(fo_coll, mat_firefly, x, 1.2 + _h(i, 25) * 2.2, z, 0.06, 0.06, 0.06)
for i in range(7):
    x = 66 + _h(i, 26) * 78
    z = -22 + _h(i, 27) * 66
    add_cylinder(fo_coll, MATS['trunk'], x, 0.25, z, 0.35 + _h(i, 28) * 0.2, 0.5, vertices=7)

# --- TOMBEAU : bougies + or ---
tb_coll = tomb_coll_ref[0]
for i in range(12):
    x = 27 + _h(i, 29) * 12
    z = 92 + _h(i, 30) * 26
    add_cylinder(tb_coll, MATS['candle'], x, -14.5, z, 0.05, 0.25 + _h(i, 31) * 0.15, vertices=5)
    add_box(tb_coll, mat_firefly, x, -14.28, z, 0.05, 0.08, 0.05)
for i in range(5):
    add_box(tb_coll, mat_gold, 30 + i * 1.5, -14.6, 96, 0.8, 0.06, 0.15)

# --- VOLCAN : cristaux de braise + pointes d obsidienne ---
vc_coll = vc_coll_ref[0]
for i in range(15):
    x = 12 + _h(i, 32) * 22
    z = 108 + _h(i, 33) * 40
    y = -24 + _h(i, 34) * 16
    add_cone(vc_coll, mat_ember, x, y, z, 0.15 + _h(i, 35) * 0.15, 0.6 + _h(i, 36) * 0.5, vertices=5)
for i in range(10):
    x = 12 + _h(i, 37) * 22
    z = 108 + _h(i, 38) * 40
    y = -26 + _h(i, 39) * 14
    add_cone(vc_coll, MATS['obsidian'], x, y, z, 0.3, 1.2 + _h(i, 40) * 1.2, vertices=5)

# --- PONT : mousse + bannieres ---
br_coll = br_coll_ref[0]
for i in range(12):
    x = -1.5 + _h(i, 41) * 5
    z = 157 + _h(i, 42) * 42
    add_box(br_coll, mat_moss, x, 6.75, z, 0.5 + _h(i, 43) * 0.7, 0.06, 0.4 + _h(i, 44) * 0.6)
for zz in [158, 168, 186, 196]:
    add_box(br_coll, mat_banner, 3.4, 5.2, zz, 0.06, 1.6, 0.9)

# --- RUINES : lierre + fragments ---
ru_coll = ruins_coll_ref[0]
for i in range(15):
    x = 45 + _h(i, 46) * 14 - 7
    z = -42 + _h(i, 47) * 14 - 7
    add_box(ru_coll, mat_vine, x, 13.5 + _h(i, 48) * 2.5, z, 0.15, 1.8 + _h(i, 49) * 1.5, 0.15)
for i in range(8):
    x = 40 + _h(i, 50) * 12
    z = -47 + _h(i, 51) * 12
    add_box(ru_coll, MATS['column'], x, 12.35, z, 0.5 + _h(i, 52) * 0.4, 0.4, 0.4 + _h(i, 53) * 0.3, rot_z=_h(i, 54) * 0.6)

# --- MARAIS : champignons lumineux + nenuphars ---
sw_coll = swamp_coll_ref[0]
for i in range(24):
    x = -36 + _h(i, 55) * 92
    z = 204 + _h(i, 56) * 92
    m = mat_shroom if i % 2 else mat_shroom_purp
    add_cylinder(sw_coll, MATS['deadwood'], x, -7.6, z, 0.06, 0.35, vertices=4)
    add_cone(sw_coll, m, x, -7.35, z, 0.2, 0.22, vertices=5)
for i in range(18):
    x = -34 + _h(i, 57) * 90
    z = 206 + _h(i, 58) * 90
    add_cylinder(sw_coll, mat_lily, x, -7.94, z, 0.3 + _h(i, 59) * 0.25, 0.04, vertices=7)

# --- GLACE : eclats + congeres ---
ic_coll = ice_coll_ref[0]
for i in range(20):
    x = -30 + _h(i, 60) * 70
    z = -176 + _h(i, 61) * 100
    add_cone(ic_coll, mat_iceshard, x, 0.4, z, 0.2 + _h(i, 62) * 0.2, 1.0 + _h(i, 63) * 1.4, vertices=5)
for i in range(10):
    x = -26 + _h(i, 64) * 64
    z = -170 + _h(i, 65) * 96
    add_box(ic_coll, mat_snow, x, 0.12, z, 1.6 + _h(i, 66) * 2.2, 0.24, 1.4 + _h(i, 67) * 2.0)

# --- SANCTUAIRE : bougies dorees + bannieres ---
for i in range(8):
    x = 2 + _h(i, 68) * 16
    z = -168 + _h(i, 69) * 14
    add_cylinder(ic_coll, mat_gold, x, -11.5, z, 0.07, 0.4, vertices=5)
    add_box(ic_coll, mat_firefly, x, -11.2, z, 0.05, 0.09, 0.05)
for zz in [-160, -166]:
    add_box(ic_coll, mat_banner, 1.2, -9.5, zz, 0.06, 2.0, 1.1)
    add_box(ic_coll, mat_banner, 18.8, -9.5, zz, 0.06, 2.0, 1.1)

print('[ph_gen] passe beaute ajoutee')

# ============================================================================
# Sauvegarde + export GLB par collection
# ============================================================================
apply_textures()
bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
print(f'[ph_gen] blend sauvegardé: {BLEND_PATH}')


def export_collection_glb(coll_name, glb_name):
    # sélectionne uniquement les objets de la collection
    bpy.ops.object.select_all(action='DESELECT')
    coll = bpy.data.collections.get(coll_name)
    if not coll:
        return
    objs = [o for o in coll.all_objects]
    for o in objs:
        o.select_set(True)
    if not objs:
        return
    out = os.path.join(ENV_DIR, glb_name)
    bpy.ops.export_scene.gltf(
        filepath=out,
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_animations=False,
    )
    print(f'[ph_gen] exporté: {out} ({len(objs)} objets)')


export_collection_glb('PH_Tower', 'ph_tower.glb')
export_collection_glb('PH_Plains', 'ph_plains.glb')
export_collection_glb('PH_Decor', 'ph_decor.glb')
export_collection_glb('PH_Dynamic', 'ph_dynamic.glb')
export_collection_glb('PH_Mine', 'ph_mine.glb')
export_collection_glb('PH_Mountains', 'ph_mountains.glb')
export_collection_glb('PH_Tomb', 'ph_tomb.glb')
export_collection_glb('PH_Forest', 'ph_forest.glb')
export_collection_glb('PH_Temple', 'ph_temple.glb')
export_collection_glb('PH_Volcano', 'ph_volcano.glb')
export_collection_glb('PH_Bridge', 'ph_bridge.glb')
export_collection_glb('PH_Ruins', 'ph_ruins.glb')
export_collection_glb('PH_Swamp', 'ph_swamp.glb')
export_collection_glb('PH_Ice', 'ph_ice.glb')
print('[ph_gen] terminé')
