import bpy
import math
import os
import random
import struct
import zlib
from mathutils import Vector

PROJECT_ROOT = globals().get('PROJECT_ROOT', os.getcwd())
BLENDER_DIR = os.path.join(PROJECT_ROOT, 'assets', 'blender')
TEXTURE_DIR = os.path.join(BLENDER_DIR, 'textures')
GLB_DIR = os.path.join(PROJECT_ROOT, 'public', 'assets', 'env')
os.makedirs(TEXTURE_DIR, exist_ok=True)
os.makedirs(GLB_DIR, exist_ok=True)
random.seed(90210)


def png_chunk(tag, data):
    return struct.pack('!I', len(data)) + tag + data + struct.pack('!I', zlib.crc32(tag + data) & 0xffffffff)


def write_png(path, width, height, pixel_fn):
    raw = bytearray()
    for y in range(height):
        raw.append(0)
        for x in range(width):
            raw.extend(bytes(pixel_fn(x, y)))
    data = struct.pack('!IIBBBBB', width, height, 8, 6, 0, 0, 0)
    payload = b'\x89PNG\r\n\x1a\n' + png_chunk(b'IHDR', data) + png_chunk(b'IDAT', zlib.compress(bytes(raw), 9)) + png_chunk(b'IEND', b'')
    with open(path, 'wb') as f:
        f.write(payload)


def hval(x, y, seed):
    n = (int(x) * 374761393 + int(y) * 668265263 + seed * 1442695041) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffff) / 65535.0


def clamp(v):
    return max(0, min(255, int(v)))


def rgba(r, g, b, a=255):
    return (clamp(r), clamp(g), clamp(b), clamp(a))


def make_stone(x, y):
    row = y // 8
    brick_w = 16
    bx = (x + (row % 2) * 8) // brick_w
    lx = (x + (row % 2) * 8) % brick_w
    ly = y % 8
    mortar = lx in (0, 15) or ly in (0, 7)
    n = hval(bx, row, 11)
    v = 57 + n * 34
    if mortar:
        v = 27 + hval(x, y, 12) * 12
    elif ly == 1:
        v += 18
    elif ly == 6:
        v -= 13
    grime = hval(x, y, 13)
    if grime > 0.91 and not mortar:
        return rgba(v * 0.70, v * 0.86, v * 0.72)
    return rgba(v * 0.90, v * 0.94, v * 1.12)


def make_cobble(x, y):
    cx, cy = x // 8, y // 8
    lx, ly = x % 8, y % 8
    edge = lx in (0, 7) or ly in (0, 7)
    jitter = hval(cx, cy, 21)
    v = 48 + jitter * 42
    if edge:
        v = 25 + hval(x, y, 22) * 11
    elif ly == 1 + int(jitter * 2):
        v += 18
    if hval(x, y, 23) > 0.94:
        v -= 15
    return rgba(v * 0.88, v * 0.88, v * 1.03)


def make_wood(x, y):
    row = y // 8
    ly = y % 8
    base = 72 + hval(row, 0, 31) * 25
    grain = math.sin((x + hval(row, 0, 32) * 20) * 0.7) * 9
    if ly in (0, 7):
        base = 31
    elif hval(x // 4, row, 33) > 0.84:
        base -= 18
    else:
        base += grain
    return rgba(base, base * 0.60, base * 0.34)


def make_carpet(x, y):
    border = x < 4 or x >= 60 or y < 3 or y >= 61
    diamond = (abs(x - 32) + abs(y - 32)) in (10, 11, 21, 22)
    n = hval(x, y, 41)
    if border or diamond:
        return rgba(151 + n * 35, 101 + n * 20, 35)
    return rgba(77 + n * 28, 15 + n * 8, 20 + n * 10)


def make_mountain(x, y):
    n = hval(x // 2, y // 2, 51)
    vein = math.sin(x * 0.36 + y * 0.19 + hval(x // 8, y // 8, 52) * 4) > 0.945
    if vein:
        return rgba(74 + n * 14, 52 + n * 10, 108 + n * 18)
    return rgba(48 + n * 28, 40 + n * 22, 68 + n * 32)


def make_mud(x, y):
    n = hval(x // 2, y // 2, 61)
    wet = math.sin(x * 0.5 + y * 0.16) > 0.75
    if wet:
        return rgba(31 + n * 18, 43 + n * 18, 27)
    return rgba(43 + n * 27, 36 + n * 20, 22 + n * 13)


def make_lava(x, y):
    n = hval(x // 2, y // 2, 71)
    flow = math.sin(x * 0.31 + y * 0.47 + n * 4.0)
    if flow > 0.68:
        return rgba(255, 187 + n * 55, 42)
    if flow > 0.25:
        return rgba(223, 75 + n * 50, 14)
    return rgba(91 + n * 70, 15 + n * 20, 5)


def make_obsidian(x, y):
    n = hval(x // 2, y // 2, 81)
    crack = math.sin(x * 0.52 - y * 0.24 + n * 2) > 0.93
    if crack:
        return rgba(122, 35 + n * 30, 18)
    return rgba(13 + n * 22, 11 + n * 16, 22 + n * 28)


def make_roof(x, y):
    row = y // 7
    lx = (x + (row % 2) * 4) % 8
    ly = y % 7
    n = hval(x // 8, row, 91)
    if lx in (0, 7) or ly == 0:
        return rgba(28, 14, 22)
    return rgba(70 + n * 28, 20 + n * 11, 32 + n * 15)


def make_glass(x, y):
    lead = x % 10 in (0, 9) or y % 10 in (0, 9)
    if lead:
        return rgba(15, 15, 24)
    cell = hval(x // 10, y // 10, 101)
    palette = [(42, 91, 178), (101, 48, 150), (184, 129, 42), (36, 119, 98), (150, 38, 59)]
    c = palette[int(cell * len(palette)) % len(palette)]
    sparkle = hval(x, y, 102) * 32
    return rgba(c[0] + sparkle, c[1] + sparkle, c[2] + sparkle)


def make_iron(x, y):
    n = hval(x // 2, y // 2, 111)
    stripe = 10 if (x + y) % 13 < 2 else 0
    v = 42 + n * 38 + stripe
    return rgba(v * 0.82, v * 0.88, v * 1.05)


def make_bark(x, y):
    n = hval(x // 2, y // 3, 121)
    groove = 18 if x % 7 < 2 else 0
    return rgba(48 + n * 28 - groove, 35 + n * 18 - groove * 0.6, 25 + n * 12)


def make_bone(x, y):
    n = hval(x, y, 131)
    v = 151 + n * 62
    return rgba(v, v * 0.93, v * 0.76)


def make_grass(x, y):
    n = hval(x // 2, y // 2, 141)
    blade = (x * 3 + y * 5 + int(n * 20)) % 17 < 2
    if blade:
        return rgba(54 + n * 28, 104 + n * 48, 35 + n * 18)
    return rgba(34 + n * 25, 70 + n * 36, 27 + n * 15)


def make_water(x, y):
    n = hval(x // 2, y // 2, 151)
    wave = math.sin(x * 0.34 + y * 0.19 + n * 2.5) > 0.72
    foam = (x + y * 2) % 37 < 2 and hval(x, y, 152) > 0.48
    if foam:
        return rgba(70 + n * 32, 118 + n * 38, 145 + n * 38)
    if wave:
        return rgba(13 + n * 18, 48 + n * 30, 86 + n * 36)
    return rgba(5 + n * 12, 22 + n * 22, 50 + n * 28)


def write_textures():
    specs = {
        'stone.png': make_stone,
        'cobble.png': make_cobble,
        'wood.png': make_wood,
        'carpet.png': make_carpet,
        'mountain.png': make_mountain,
        'mud.png': make_mud,
        'lava.png': make_lava,
        'obsidian.png': make_obsidian,
        'roof.png': make_roof,
        'glass.png': make_glass,
        'iron.png': make_iron,
        'bark.png': make_bark,
        'bone.png': make_bone,
        'grass.png': make_grass,
        'water.png': make_water,
    }
    for name, fn in specs.items():
        write_png(os.path.join(TEXTURE_DIR, name), 64, 64, fn)


def reset_scene():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for coll in list(bpy.data.collections):
        bpy.data.collections.remove(coll)
    for datablocks in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.curves, bpy.data.cameras, bpy.data.lights):
        for datablock in list(datablocks):
            if datablock.users == 0:
                try:
                    datablocks.remove(datablock)
                except Exception:
                    pass
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = 960
    scene.render.resolution_y = 540
    scene.world.color = (0.012, 0.008, 0.025)


def load_image(name):
    path = os.path.join(TEXTURE_DIR, name)
    img = bpy.data.images.load(path, check_existing=True)
    img.colorspace_settings.name = 'sRGB'
    return img


def material(name, tex=None, color=(0.8, 0.8, 0.8, 1), roughness=0.86, metallic=0.0, emission=None, emission_strength=0.0, double_sided=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.diffuse_color = color
    mat.use_backface_culling = not double_sided
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Base Color'].default_value = color
    if emission is not None:
        bsdf.inputs['Emission'].default_value = emission
        bsdf.inputs['Emission Strength'].default_value = emission_strength
    if tex:
        tex_node = nodes.new('ShaderNodeTexImage')
        tex_node.image = load_image(tex)
        tex_node.interpolation = 'Closest'
        tex_node.location = (-420, 160)
        links.new(tex_node.outputs['Color'], bsdf.inputs['Base Color'])
    return mat


def make_materials():
    return {
        'stone': material('MDK_Stone', 'stone.png', roughness=0.9),
        'cobble': material('MDK_Cobble', 'cobble.png', roughness=0.92),
        'wood': material('MDK_Wood', 'wood.png', roughness=0.84),
        'carpet': material('MDK_Carpet', 'carpet.png', roughness=0.94),
        'mountain': material('MDK_Mountain', 'mountain.png', roughness=0.94),
        'mud': material('MDK_Mud', 'mud.png', roughness=0.96),
        'lava': material('MDK_LavaGlow', 'lava.png', roughness=0.55, emission=(1.0, 0.12, 0.01, 1), emission_strength=1.8),
        'obsidian': material('MDK_Obsidian', 'obsidian.png', roughness=0.66, metallic=0.18),
        'obsidian_ds': material('MDK_ObsidianDouble', 'obsidian.png', roughness=0.75, metallic=0.12, double_sided=True),
        'roof': material('MDK_Roof', 'roof.png', roughness=0.88),
        'glass': material('MDK_StainedGlass', 'glass.png', roughness=0.3, emission=(0.12, 0.2, 0.9, 1), emission_strength=0.8),
        'iron': material('MDK_Iron', 'iron.png', roughness=0.52, metallic=0.72),
        'bark': material('MDK_Bark', 'bark.png', roughness=0.94),
        'bone': material('MDK_Bone', 'bone.png', roughness=0.78),
        'grass': material('MDK_Grass', 'grass.png', roughness=0.97),
        'water': material('MDK_Water', 'water.png', roughness=0.84, metallic=0.0, emission=(0.005, 0.018, 0.055, 1), emission_strength=0.16),
        'gold': material('MDK_Gold', color=(0.78, 0.48, 0.09, 1), roughness=0.34, metallic=0.82),
        'crimson': material('MDK_Crimson', color=(0.38, 0.025, 0.045, 1), roughness=0.9),
        'crystal': material('MDK_CrystalViolet', color=(0.42, 0.16, 0.78, 1), roughness=0.28, emission=(0.34, 0.05, 0.9, 1), emission_strength=1.35),
        'ember': material('MDK_Ember', color=(1.0, 0.18, 0.02, 1), roughness=0.4, emission=(1.0, 0.06, 0.0, 1), emission_strength=2.2),
        'bluefire': material('MDK_BlueFire', color=(0.08, 0.45, 1.0, 1), roughness=0.35, emission=(0.02, 0.2, 1.0, 1), emission_strength=2.1),
        'moss': material('MDK_Moss', color=(0.12, 0.26, 0.08, 1), roughness=0.96),
        'reed': material('MDK_Reed', color=(0.22, 0.34, 0.12, 1), roughness=0.94),
        'dark': material('MDK_Dark', color=(0.025, 0.02, 0.04, 1), roughness=0.9),
    }


def gp(x, y, z):
    return (x, -z, y)


def move_to_collection(obj, coll):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    coll.objects.link(obj)


def flat(obj):
    if obj.type == 'MESH':
        for p in obj.data.polygons:
            p.use_smooth = False


def scale_uvs(obj, sx, sy=None):
    if sy is None:
        sy = sx
    if obj.type == 'MESH' and obj.data.uv_layers:
        for uv in obj.data.uv_layers.active.data:
            uv.uv.x *= sx
            uv.uv.y *= sy


def finish(obj, coll, mat=None, uv_repeat=1):
    move_to_collection(obj, coll)
    flat(obj)
    if mat:
        obj.data.materials.append(mat)
    if uv_repeat != 1:
        scale_uvs(obj, uv_repeat, uv_repeat)
    return obj


def cuboid_uv(obj, tex_scale):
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


def texture_scale_for(mat):
    scales = {
        'MDK_Stone': 3.1,
        'MDK_Cobble': 3.4,
        'MDK_Wood': 2.6,
        'MDK_Carpet': 3.5,
        'MDK_Mountain': 4.6,
        'MDK_Mud': 3.6,
        'MDK_Obsidian': 3.2,
        'MDK_ObsidianDouble': 3.2,
        'MDK_Roof': 2.4,
        'MDK_Iron': 2.5,
        'MDK_Bark': 2.2,
        'MDK_Grass': 3.8,
        'MDK_Water': 7.0,
    }
    return scales.get(mat.name if mat else '', 3.0)


def box(coll, name, w, h, d, x, y, z, mat, rot_y=0.0, uv_repeat=None, collider_id=None):
    bpy.ops.mesh.primitive_cube_add(size=1)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = (w, d, h)
    obj.location = gp(x, y, z)
    obj.rotation_euler[2] = math.radians(rot_y)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.select_set(False)
    finish(obj, coll, mat, 1)
    cuboid_uv(obj, texture_scale_for(mat))
    if collider_id:
        obj.name = collider_id
        obj['collider_id'] = collider_id
    return obj


def cbox(coll, cid, xmin, xmax, ymin, ymax, zmin, zmax, mat, uv_repeat=None):
    return box(
        coll,
        cid,
        xmax - xmin,
        ymax - ymin,
        zmax - zmin,
        (xmin + xmax) * 0.5,
        (ymin + ymax) * 0.5,
        (zmin + zmax) * 0.5,
        mat,
        uv_repeat=uv_repeat,
        collider_id=cid,
    )


def cyl(coll, name, radius, height, x, y, z, mat, vertices=6, uv_repeat=1, end_fill='NGON'):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=height, end_fill_type=end_fill)
    obj = bpy.context.object
    obj.name = name
    obj.location = gp(x, y, z)
    finish(obj, coll, mat, uv_repeat)
    return obj


def cone(coll, name, r1, r2, height, x, y, z, mat, vertices=5, uv_repeat=1):
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=r1, radius2=r2, depth=height)
    obj = bpy.context.object
    obj.name = name
    obj.location = gp(x, y, z)
    finish(obj, coll, mat, uv_repeat)
    return obj


def cyl_between(coll, name, p1, p2, radius, mat, vertices=5):
    a = Vector(gp(*p1))
    b = Vector(gp(*p2))
    delta = b - a
    length = max(0.001, delta.length)
    mid = (a + b) * 0.5
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=length)
    obj = bpy.context.object
    obj.name = name
    obj.location = mid
    obj.rotation_mode = 'QUATERNION'
    obj.rotation_quaternion = delta.to_track_quat('Z', 'Y')
    finish(obj, coll, mat, 1)
    return obj


def cone_between(coll, name, p1, p2, r1, r2, mat, vertices=5):
    a = Vector(gp(*p1))
    b = Vector(gp(*p2))
    delta = b - a
    length = max(0.001, delta.length)
    mid = (a + b) * 0.5
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=r1, radius2=r2, depth=length)
    obj = bpy.context.object
    obj.name = name
    obj.location = mid
    obj.rotation_mode = 'QUATERNION'
    obj.rotation_quaternion = delta.to_track_quat('Z', 'Y')
    finish(obj, coll, mat, 1)
    return obj


def ico(coll, name, x, y, z, sx, sy, sz, mat, rot=0.0):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1)
    obj = bpy.context.object
    obj.name = name
    obj.scale = (sx, sz, sy)
    obj.location = gp(x, y, z)
    obj.rotation_euler[1] = rot
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.select_set(False)
    finish(obj, coll, mat, 1)
    return obj


def mesh_game(coll, name, verts, faces, mat):
    mesh = bpy.data.meshes.new(name + '_mesh')
    mesh.from_pydata([gp(*v) for v in verts], [], faces)
    mesh.update()
    uv_layer = mesh.uv_layers.new(name='UVMap')
    for poly in mesh.polygons:
        for loop_index in poly.loop_indices:
            vertex_index = mesh.loops[loop_index].vertex_index
            gx, gy, gz = verts[vertex_index]
            uv_layer.data[loop_index].uv = (gx / 4.0, gz / 4.0)
    obj = bpy.data.objects.new(name, mesh)
    coll.objects.link(obj)
    flat(obj)
    if mat:
        mesh.materials.append(mat)
    return obj


def octa(coll, name, x, y, z, sx, sy, sz, mat):
    verts = [
        (x, y + sy, z), (x, y - sy, z),
        (x + sx, y, z), (x - sx, y, z),
        (x, y, z + sz), (x, y, z - sz),
    ]
    faces = [(0, 2, 4), (0, 4, 3), (0, 3, 5), (0, 5, 2), (1, 4, 2), (1, 3, 4), (1, 5, 3), (1, 2, 5)]
    return mesh_game(coll, name, verts, faces, mat)


def roof_prism_x(coll, name, xmin, xmax, zmin, zmax, ybase, ypeak, mat):
    zmid = (zmin + zmax) * 0.5
    verts = [
        (xmin, ybase, zmin), (xmax, ybase, zmin), (xmax, ybase, zmax), (xmin, ybase, zmax),
        (xmin, ypeak, zmid), (xmax, ypeak, zmid),
    ]
    faces = [(0, 1, 5, 4), (3, 4, 5, 2), (0, 4, 3), (1, 2, 5), (0, 3, 2, 1)]
    return mesh_game(coll, name, verts, faces, mat)


def battlement(coll, prefix, xmin, xmax, zmin, zmax, y, mat, step=2.0, sx=0.9, sy=0.72, sz=0.65):
    if abs(xmax - xmin) >= abs(zmax - zmin):
        z = (zmin + zmax) * 0.5
        x = xmin + step * 0.5
        i = 0
        while x < xmax:
            box(coll, f'{prefix}_{i}', sx, sy, sz, x, y, z, mat)
            x += step
            i += 1
    else:
        x = (xmin + xmax) * 0.5
        z = zmin + step * 0.5
        i = 0
        while z < zmax:
            box(coll, f'{prefix}_{i}', sz, sy, sx, x, y, z, mat)
            z += step
            i += 1


def add_crystal(coll, name, x, y, z, s, mat):
    o = octa(coll, name, x, y + s * 0.9, z, s * 0.42, s * 0.95, s * 0.42, mat)
    o.rotation_euler[2] = (x * 0.37 + z * 0.11) % 0.5
    return o


def add_dead_tree(coll, name, x, z, height, mats, lean=0.0):
    bark = mats['bark']
    base_y = -0.15
    p0 = (x, base_y, z)
    p1 = (x + lean * 0.5, base_y + height * 0.45, z + lean * 0.2)
    p2 = (x + lean, base_y + height, z - lean * 0.25)
    cyl_between(coll, name + '_trunk0', p0, p1, 0.34, bark, 5)
    cyl_between(coll, name + '_trunk1', p1, p2, 0.23, bark, 5)
    branches = [
        (p1, (x + 1.8, base_y + height * 0.72, z + 0.4), 0.11),
        (p1, (x - 1.5, base_y + height * 0.66, z - 0.7), 0.10),
        (p2, (x + lean + 1.1, base_y + height * 1.05, z - 0.8), 0.075),
    ]
    for i, (a, b, r) in enumerate(branches):
        cyl_between(coll, f'{name}_branch{i}', a, b, r, bark, 4)
    for i in range(3):
        angle = i * math.tau / 3 + x * 0.1
        cyl_between(coll, f'{name}_root{i}', (x, base_y + 0.15, z), (x + math.cos(angle) * 1.0, base_y, z + math.sin(angle) * 1.0), 0.11, bark, 4)


def ramp_z(coll, cid, xmin, xmax, zmin, zmax, ymin, ymax, mat, direction='south_up', thickness=1.4):
    low = min(ymin, ymax)
    bottom = low - thickness
    zmin_y = ymin if direction == 'south_up' else ymax
    zmax_y = ymax if direction == 'south_up' else ymin
    verts = [
        (xmin, bottom, zmin), (xmax, bottom, zmin), (xmax, bottom, zmax), (xmin, bottom, zmax),
        (xmin, zmin_y, zmin), (xmax, zmin_y, zmin), (xmax, zmax_y, zmax), (xmin, zmax_y, zmax),
    ]
    faces = [
        (4, 5, 6, 7), (4, 7, 6, 5),
        (0, 1, 5, 4), (0, 4, 5, 1),
        (1, 2, 6, 5), (1, 5, 6, 2),
        (2, 3, 7, 6), (2, 6, 7, 3),
        (3, 0, 4, 7), (3, 7, 4, 0),
        (0, 3, 2, 1), (0, 1, 2, 3),
    ]
    obj = mesh_game(coll, cid, verts, faces, mat)
    obj['collider_id'] = cid
    return obj


def add_forest_tree(coll, name, x, z, ground_y, height, mats, lean=0.0):
    bark = mats['bark']
    leaf_a = mats['moss']
    leaf_b = mats['reed']
    p0 = (x, ground_y - 0.1, z)
    p1 = (x + lean * 0.35, ground_y + height * 0.42, z + lean * 0.12)
    p2 = (x + lean, ground_y + height * 0.78, z - lean * 0.18)
    cyl_between(coll, name + '_trunk0', p0, p1, 0.32, bark, 5)
    cyl_between(coll, name + '_trunk1', p1, p2, 0.22, bark, 5)
    crown_x = x + lean
    crown_z = z - lean * 0.18
    crown_y = ground_y + height * 0.86
    ico(coll, name + '_crown', crown_x, crown_y, crown_z, height * 0.43, height * 0.42, height * 0.43, leaf_a, x * 0.13)
    ico(coll, name + '_crown_side', crown_x - height * 0.23, crown_y - height * 0.10, crown_z + height * 0.14, height * 0.32, height * 0.30, height * 0.32, leaf_b, z * 0.17)
    ico(coll, name + '_crown_top', crown_x + height * 0.10, crown_y + height * 0.22, crown_z - height * 0.10, height * 0.29, height * 0.30, height * 0.29, leaf_a, x * 0.31)
    for i in range(3):
        angle = i * math.tau / 3 + z * 0.1
        cyl_between(coll, f'{name}_root{i}', (x, ground_y + 0.12, z), (x + math.cos(angle) * 0.9, ground_y, z + math.sin(angle) * 0.9), 0.1, bark, 4)


def add_rune_ring(coll, cx, y, cz, radius, count, mat, prefix):
    for i in range(count):
        a = i * math.tau / count
        x = cx + math.cos(a) * radius
        z = cz + math.sin(a) * radius
        box(coll, f'{prefix}_{i}', 0.65, 0.22, 0.38, x, y, z, mat, rot_y=-math.degrees(a))


def build_bridge(coll, m):
    cbox(coll, 'grand_bridge_deck', -4, 4, -2, 0, -24, 24, m['cobble'])
    cbox(coll, 'bridge_rail_west_north', -4.4, -3.7, 0, 1.0, -24, -19.5, m['stone'])
    cbox(coll, 'bridge_rail_west_south', -4.4, -3.7, 0, 1.0, -14.5, 24, m['stone'])
    cbox(coll, 'bridge_rail_east_north', 3.7, 4.4, 0, 1.0, -24, -23.0, m['stone'])
    cbox(coll, 'bridge_rail_east_south', 3.7, 4.4, 0, 1.0, -18.4, 24, m['stone'])
    for x, z1, z2, tag in [(-4.05, -24, -19.5, 'wn'), (-4.05, -14.5, 24, 'ws'), (4.05, -24, -23, 'en'), (4.05, -18.4, 24, 'es')]:
        box(coll, 'rail_cap_' + tag, 0.92, 0.18, abs(z2 - z1) + 0.2, x, 1.08, (z1 + z2) * 0.5, m['stone'])
        battlement(coll, 'rail_teeth_' + tag, x - 0.1, x + 0.1, z1 + 0.3, z2 - 0.3, 1.55, m['stone'], 2.2, 0.72, 0.55, 0.62)
    for z in [-20, -10, 0, 10, 20]:
        box(coll, f'pier_w_{z}', 2.2, 28, 2.4, -3.2, -16, z, m['stone'], uv_repeat=4)
        box(coll, f'pier_e_{z}', 2.2, 28, 2.4, 3.2, -16, z, m['stone'], uv_repeat=4)
        box(coll, f'pier_cross_{z}', 7.2, 1.2, 1.2, 0, -4.0, z, m['stone'])
    box(coll, 'bridge_underbeam_w', 0.75, 0.85, 48, -2.55, -2.35, 0, m['stone'])
    box(coll, 'bridge_underbeam_e', 0.75, 0.85, 48, 2.55, -2.35, 0, m['stone'])
    for z in [-15, -5, 5, 15]:
        for side in [-1, 1]:
            pts = []
            for i in range(7):
                a = math.pi * (0.12 + 0.76 * i / 6)
                px = side * (0.4 + math.cos(a) * 2.75)
                py = -9.2 + math.sin(a) * 6.5
                pts.append((px, py, z))
            for i in range(len(pts) - 1):
                cyl_between(coll, f'arch_{z}_{side}_{i}', pts[i], pts[i + 1], 0.32, m['stone'], 5)
    for x in [-3.55, 3.55]:
        for z in range(-20, 24, 4):
            box(coll, f'edge_coin_{x}_{z}', 0.22, 0.08, 1.6, x, 0.045, z, m['iron'], uv_repeat=1)

    platforms = [
        ('side_jump_platform', 5.4, 11.2, -2, 0.15, -24.0, -18.5),
        ('side_path_step_1', 10.6, 19.8, -2, 0.5, -25.0, -19.0),
        ('side_path_step_2', 15.2, 19.8, -2, 0.9, -31.5, -23.5),
        ('side_lever_platform', 15.0, 20.0, -2, 1.3, -36.8, -31.5),
        ('west_jump_platform', -11.5, -5.0, -2, 0.0, -20.5, -14.0),
        ('west_path_1', -34.2, -10.5, -2, 0.15, -28.0, -19.5),
        ('west_path_2', -34.2, -29.2, -2, 0.25, -62.0, -27.5),
        ('west_path_3', -34.2, -27.5, -2, 0.35, -92.5, -61.5),
        ('west_back_path', -28.0, 4.0, -2, 0.45, -93.0, -86.0),
    ]
    for cid, xmin, xmax, ymin, ymax, zmin, zmax in platforms:
        cbox(coll, cid, xmin, xmax, ymin, ymax, zmin, zmax, m['stone'])
        cx, cz = (xmin + xmax) * 0.5, (zmin + zmax) * 0.5
        box(coll, cid + '_cobblecap', xmax - xmin - 0.35, 0.09, zmax - zmin - 0.35, cx, ymax + 0.035, cz, m['cobble'], uv_repeat=3)
        for j in range(3):
            rx = xmin + (j + 0.5) * (xmax - xmin) / 3 + (hval(j, zmin, 140) - 0.5)
            rz = zmin + hval(j, zmax, 141) * (zmax - zmin)
            ico(coll, cid + '_underrock' + str(j), rx, ymin - 2.3 - j, rz, 2.7, 3.8, 2.4, m['mountain'], j)
    for x, z, sx, sz in [(-31.5, -56, 9, 34), (-14, -90, 18, 7), (0, -59, 24, 24), (13, -28, 8, 11)]:
        for i in range(6):
            ico(coll, f'foundation_{x}_{z}_{i}', x + (hval(i, x, 150) - 0.5) * sx, -12 - i * 1.8, z + (hval(i, z, 151) - 0.5) * sz, sx * 0.32, 6 + i, sz * 0.35, m['mountain'], i * 0.3)
    for i, (x, z) in enumerate([(-5.0, -16.0), (-15, -23), (-31.8, -37), (-31.8, -58), (-30, -79), (-14, -91), (5, -18), (15, -23), (18, -31), (18, -35)]):
        add_crystal(coll, 'path_crystal' + str(i), x, 0.2, z, 0.45 + (i % 3) * 0.12, m['bluefire'] if i in (8, 9) else m['crystal'])
    add_rune_ring(coll, -1.8, 0.57, -89.5, 3.1, 12, m['stone'], 'mace_ring')
    for i in range(6):
        a = math.tau * i / 6
        x = -1.8 + math.cos(a) * 4.1
        z = -89.5 + math.sin(a) * 3.4
        cone(coll, f'mace_monolith_{i}', 0.42, 0.28, 2.7 + (i % 2) * 0.7, x, 1.75, z, m['stone'], 5)
        add_crystal(coll, f'mace_shard_{i}', x, 3.1 + (i % 2) * 0.5, z, 0.34, m['bluefire'])
    for x, z in [(-8, -17), (-22, -25), (-31.5, -48), (-29, -76), (-8, -90), (8, -21), (17, -28)]:
        add_dead_tree(coll, f'path_tree_{x}_{z}', x, z, 3.3 + hval(x, z, 160) * 1.6, m, lean=(hval(z, x, 161) - 0.5) * 1.8)


def wall_with_cap(coll, cid, xmin, xmax, ymin, ymax, zmin, zmax, m):
    cbox(coll, cid, xmin, xmax, ymin, ymax, zmin, zmax, m['stone'])
    box(coll, cid + '_cap', xmax - xmin + 0.25, 0.26, zmax - zmin + 0.25, (xmin + xmax) / 2, ymax + 0.12, (zmin + zmax) / 2, m['stone'])


def build_castle(coll, m):
    wall_with_cap(coll, 'castle_gate_wall_west', -15, -3.8, 0, 8, -33, -31.5, m)
    wall_with_cap(coll, 'castle_gate_wall_east', 3.8, 15, 0, 8, -33, -31.5, m)
    cbox(coll, 'castle_gate_lintel', -4, 4, 4.5, 8.5, -33, -31.5, m['stone'])
    for x in [-12.5, 12.5]:
        box(coll, f'gate_tower_{x}', 4.5, 15, 4.5, x, 7.5, -32.5, m['stone'], uv_repeat=5)
        for dx in [-1.9, 1.9]:
            for dz in [-1.9, 1.9]:
                box(coll, f'tower_butt_{x}_{dx}_{dz}', 0.65, 13, 0.65, x + dx, 6.5, -32.5 + dz, m['stone'])
        box(coll, f'tower_band_low_{x}', 5.05, 0.42, 5.05, x, 4.6, -32.5, m['iron'])
        box(coll, f'tower_band_high_{x}', 5.15, 0.42, 5.15, x, 12.0, -32.5, m['iron'])
        battlement(coll, f'tower_crenel_{x}', x - 2.4, x + 2.4, -34.9, -34.2, 15.45, m['stone'], 1.4)
        battlement(coll, f'tower_crenel_back_{x}', x - 2.4, x + 2.4, -30.8, -30.1, 15.45, m['stone'], 1.4)
        cone(coll, f'tower_spire_{x}', 3.45, 0.12, 5.2, x, 17.7, -32.5, m['roof'], 4, 2)
        cyl(coll, f'tower_finial_{x}', 0.12, 1.25, x, 20.6, -32.5, m['gold'], 5)
        octa(coll, f'tower_gem_{x}', x, 21.35, -32.5, 0.32, 0.42, 0.32, m['crystal'])
    for x in [-4.15, 4.15]:
        box(coll, f'gate_arch_column_{x}', 0.72, 5.2, 0.75, x, 2.6, -31.15, m['stone'])
    for i in range(9):
        a = math.pi * i / 8
        x = math.cos(a) * 3.65
        y = 4.2 + math.sin(a) * 2.3
        box(coll, f'gate_arch_stone_{i}', 0.72, 0.72, 0.8, x, y, -31.12, m['stone'])
    for x in [-10.8, -7.2, 7.2, 10.8]:
        box(coll, f'gate_window_{x}', 0.78, 1.45, 0.11, x, 5.2, -31.32, m['glass'], uv_repeat=1)
        box(coll, f'gate_window_bar_{x}', 0.12, 1.55, 0.15, x, 5.2, -31.25, m['iron'])
    box(coll, 'gate_crest_shield', 1.0, 1.25, 0.18, 0, 7.05, -31.2, m['gold'])
    box(coll, 'gate_crest_cross_v', 0.24, 1.0, 0.22, 0, 7.05, -31.08, m['crimson'])
    box(coll, 'gate_crest_cross_h', 0.72, 0.22, 0.22, 0, 7.08, -31.06, m['crimson'])
    for x in [-2.8, 2.8]:
        box(coll, f'gate_banner_{x}', 1.0, 2.8, 0.09, x, 5.5, -31.05, m['crimson'])
        box(coll, f'gate_banner_trim_{x}', 1.08, 0.18, 0.11, x, 4.15, -31.02, m['gold'])

    cbox(coll, 'courtyard_floor', -14, 14, -2, 0, -60, -32, m['cobble'])
    box(coll, 'royal_carpet', 3.4, 0.055, 24, 0, 0.045, -46, m['carpet'], uv_repeat=5)
    for x in range(-12, 13, 4):
        box(coll, f'court_tile_x{x}', 0.055, 0.025, 27.2, x, 0.025, -46, m['iron'], uv_repeat=1)
    for z in range(-58, -33, 4):
        box(coll, f'court_tile_z{z}', 27.2, 0.025, 0.055, 0, 0.026, z, m['iron'], uv_repeat=1)
    for px, pz in [(-11, -35), (11, -35), (-11, -57), (11, -57)]:
        cbox(coll, f'courtyard_pillar_{px}_{pz}', px - 0.9, px + 0.9, 0, 7.5, pz - 0.9, pz + 0.9, m['stone'])
        box(coll, f'pillar_base_{px}_{pz}', 1.55, 0.45, 1.55, px, 0.22, pz, m['stone'])
        box(coll, f'pillar_cap_{px}_{pz}', 1.65, 0.45, 1.65, px, 7.25, pz, m['stone'])
        cone(coll, f'pillar_spike_{px}_{pz}', 0.45, 0.05, 1.2, px, 8.0, pz, m['iron'], 4)
    wall_with_cap(coll, 'courtyard_wall_west_north', -15, -13.5, 0, 7, -60, -48.5, m)
    wall_with_cap(coll, 'courtyard_wall_west_south', -15, -13.5, 0, 7, -43.5, -32, m)
    wall_with_cap(coll, 'courtyard_wall_east_north', 13.5, 15, 0, 7, -60, -48.5, m)
    wall_with_cap(coll, 'courtyard_wall_east_south', 13.5, 15, 0, 7, -43.5, -32, m)
    wall_with_cap(coll, 'courtyard_wall_north_west', -15, -3.2, 0, 9, -61, -59.5, m)
    wall_with_cap(coll, 'courtyard_wall_north_east', 3.2, 15, 0, 9, -61, -59.5, m)
    for side in [-1, 1]:
        x = side * 14.2
        for z in [-52.5, -39.5]:
            box(coll, f'door_frame_v_{side}_{z}', 0.5, 5.0, 0.65, x, 2.5, z, m['stone'])
        box(coll, f'door_frame_top_{side}', 0.55, 0.7, 5.4, x, 5.2, -46, m['stone'])
    for x in [-11, -6, 6, 11]:
        box(coll, f'north_window_{x}', 0.72, 1.25, 0.11, x, 5.7, -59.38, m['glass'], uv_repeat=1)
    for x in [-10.5, 10.5]:
        box(coll, f'court_banner_{x}', 1.05, 2.4, 0.08, x, 4.2, -59.35, m['crimson'])
        box(coll, f'court_banner_gold_{x}', 1.1, 0.18, 0.1, x, 3.05, -59.31, m['gold'])

    cbox(coll, 'bedroom_floor', -28, -13.5, -2, 0, -54, -38, m['wood'])
    cbox(coll, 'bedroom_wall_west', -29, -27.8, 0, 6, -55, -37, m['stone'])
    cbox(coll, 'bedroom_wall_north', -28, -13.5, 0, 6, -55, -53.8, m['stone'])
    cbox(coll, 'bedroom_wall_south', -28, -13.5, 0, 6, -38.2, -37, m['stone'])
    box(coll, 'bedroom_ceiling', 15.2, 0.6, 17.2, -20.9, 6.3, -46, m['stone'])
    roof_prism_x(coll, 'bedroom_roof', -29.2, -13.1, -55.5, -36.6, 6.65, 9.2, m['roof'])
    for x in [-27.5, -23.5, -19.5, -15.5]:
        box(coll, f'bed_beam_{x}', 0.35, 0.45, 16.2, x, 5.82, -46, m['wood'])
    box(coll, 'bed_frame', 2.5, 0.65, 3.9, -26.0, 0.34, -51.0, m['wood'])
    box(coll, 'bed_mattress', 2.25, 0.32, 3.45, -26.0, 0.82, -51.0, m['bone'])
    box(coll, 'bed_blanket', 2.3, 0.18, 2.55, -26.0, 1.02, -50.55, m['crimson'])
    box(coll, 'bed_pillow', 1.55, 0.24, 0.72, -26.0, 1.08, -52.25, m['bone'])
    for dx in [-1.15, 1.15]:
        for dz in [-1.75, 1.75]:
            cyl(coll, f'bed_post_{dx}_{dz}', 0.11, 1.65, -26 + dx, 0.82, -51 + dz, m['wood'], 5)
    box(coll, 'bed_window', 1.25, 1.7, 0.11, -28.92, 3.6, -46, m['glass'], uv_repeat=1)
    box(coll, 'bed_window_frame', 0.14, 1.9, 1.55, -28.86, 3.6, -46, m['iron'])

    cbox(coll, 'library_floor', 13.5, 28, -2, 0, -54, -38, m['wood'])
    cbox(coll, 'library_wall_east', 27.8, 29, 0, 6, -55, -37, m['stone'])
    cbox(coll, 'library_wall_north', 13.5, 28, 0, 6, -55, -53.8, m['stone'])
    cbox(coll, 'library_wall_south', 13.5, 28, 0, 6, -38.2, -37, m['stone'])
    box(coll, 'library_ceiling', 15.2, 0.6, 17.2, 20.9, 6.3, -46, m['stone'])
    roof_prism_x(coll, 'library_roof', 13.1, 29.2, -55.5, -36.6, 6.65, 9.2, m['roof'])
    for x in [15.5, 19.5, 23.5, 27.0]:
        box(coll, f'lib_beam_{x}', 0.35, 0.45, 16.2, x, 5.82, -46, m['wood'])
    for z in [-53.15, -38.85]:
        box(coll, f'side_shelf_back_{z}', 6.2, 3.7, 0.45, 20.5, 1.9, z, m['wood'])
        for sy in [0.75, 1.75, 2.75]:
            box(coll, f'side_shelf_plank_{z}_{sy}', 6.3, 0.12, 0.55, 20.5, sy, z + (0.1 if z < -46 else -0.1), m['wood'])
            for i in range(12):
                bx = 17.8 + i * 0.46 + hval(i, z, 170) * 0.08
                bh = 0.52 + hval(i, sy, 171) * 0.35
                mat = [m['crimson'], m['glass'], m['gold'], m['moss']][i % 4]
                box(coll, f'side_book_{z}_{sy}_{i}', 0.27, bh, 0.28, bx, sy + 0.1 + bh * 0.5, z + (0.32 if z < -46 else -0.32), mat, uv_repeat=1)
    box(coll, 'library_ladder_side', 0.18, 4.0, 0.18, 23.7, 2.0, -52.55, m['wood'])
    box(coll, 'library_ladder_side2', 0.18, 4.0, 0.18, 24.6, 2.0, -52.55, m['wood'])
    for i in range(6):
        box(coll, f'library_ladder_rung{i}', 0.9, 0.11, 0.14, 24.15, 0.55 + i * 0.62, -52.48, m['wood'])

    for i in range(12):
        t = (i + 1) / 12
        step_h = t * 4.5
        z = -59.5 - (i + 0.5) * (9.5 / 12)
        box(coll, f'castle_step_{i}', 6.4, step_h, 9.5 / 12 + 0.05, 0, step_h / 2, z, m['stone'], uv_repeat=2)
        box(coll, f'castle_step_edge_{i}', 6.55, 0.12, 0.12, 0, step_h + 0.025, z + 0.35, m['iron'])
    cbox(coll, 'stairs_wall_west', -4.2, -3.2, 0, 9, -69, -59, m['stone'])
    cbox(coll, 'stairs_wall_east', 3.2, 4.2, 0, 9, -69, -59, m['stone'])
    cbox(coll, 'upper_room_floor', -7.5, 7.5, 2.5, 4.5, -83, -69, m['stone'])
    cbox(coll, 'upper_wall_west', -8.5, -7.3, 4.5, 10, -84, -68.5, m['stone'])
    cbox(coll, 'upper_wall_east', 7.3, 8.5, 4.5, 10, -84, -68.5, m['stone'])
    cbox(coll, 'upper_wall_north', -8.5, 8.5, 4.5, 10, -84, -82.8, m['stone'])
    cbox(coll, 'upper_wall_south_w', -8.5, -3.2, 4.5, 10, -69.5, -68.5, m['stone'])
    cbox(coll, 'upper_wall_south_e', 3.2, 8.5, 4.5, 10, -69.5, -68.5, m['stone'])
    box(coll, 'upper_ceiling', 15.4, 0.6, 14.5, 0, 10.25, -76, m['stone'])
    roof_prism_x(coll, 'upper_roof', -8.8, 8.8, -84.8, -68.0, 10.55, 13.6, m['roof'])
    box(coll, 'upper_carpet', 4.0, 0.055, 10, 0, 4.56, -74.5, m['carpet'], uv_repeat=3)
    for x in [-6.7, 6.7]:
        for z in [-81.5, -70.5]:
            cyl(coll, f'upper_column_{x}_{z}', 0.45, 5.4, x, 7.2, z, m['stone'], 6, 2)
            box(coll, f'upper_column_cap{x}_{z}', 1.05, 0.28, 1.05, x, 9.9, z, m['stone'])
    for x in [-3, 0, 3]:
        box(coll, f'vault_beam{x}', 0.35, 0.5, 14.0, x, 9.85, -76, m['wood'])
    box(coll, 'upper_window_frame', 3.7, 4.2, 0.18, 0, 7.35, -82.66, m['iron'])
    for ix in [-1, 0, 1]:
        for iy in range(3):
            mat = [m['glass'], m['crystal'], m['gold']][(ix + iy + 3) % 3]
            box(coll, f'upper_glass_{ix}_{iy}', 0.92, 1.05, 0.09, ix * 1.02, 6.25 + iy * 1.1, -82.54, mat, uv_repeat=1)
    for x in [-6.8, 6.8]:
        box(coll, f'rear_buttress{x}', 1.2, 8.0, 2.0, x, 5.0, -85.0, m['stone'])
        cone(coll, f'rear_spire{x}', 1.3, 0.1, 3.2, x, 10.6, -85.0, m['roof'], 4)


def build_wilds(coll, m):
    cbox(coll, 'mountains_floor', -16, 16, -2, 0, 24, 50, m['mountain'])
    box(coll, 'mountain_path', 8.6, 0.08, 25.0, 0, 0.04, 37, m['cobble'], uv_repeat=5)
    for side in [-1, 1]:
        for i, z in enumerate([25, 29, 34, 39, 44, 49]):
            x = side * (8.3 + (i % 2) * 2.2)
            h = 8 + hval(side, z, 180) * 7
            cone(coll, f'canyon_peak_{side}_{z}', 4.8 + hval(z, side, 181) * 2.0, 0.4, h, x, h * 0.42, z, m['mountain'], 5, 3)
            ico(coll, f'canyon_rock_{side}_{z}', side * (5.8 + hval(i, z, 182)), 1.2, z + 1.5, 2.5, 2.0, 2.8, m['mountain'], i)
        for z in [28, 33, 41, 47]:
            add_crystal(coll, f'mount_crystal_{side}_{z}', side * 4.75, 0.15, z, 0.58 + hval(side, z, 183) * 0.45, m['crystal'])
    for x, z in [(-5.0, 28), (5.0, 32), (-4.8, 43), (3.8, 45)]:
        add_crystal(coll, f'hero_crystal{x}_{z}', x, 0.1, z, 0.85, m['crystal'])
    for i in range(16):
        x = -4 + hval(i, 0, 184) * 8
        z = 25 + hval(i, 1, 185) * 23
        if abs(x) > 1.0 or z < 34:
            ico(coll, f'mountain_pebble{i}', x, 0.14, z, 0.22 + hval(i, 2, 186) * 0.3, 0.16, 0.2, m['mountain'], i)

    cbox(coll, 'swamp_floor', -18, 18, -2, -0.25, 50, 76, m['mud'])
    for cid, xmin, xmax, zmin, zmax in [
        ('swamp_path_1', -3.5, 3.5, 49.5, 57), ('swamp_path_2', -6, 1.5, 56, 64),
        ('swamp_path_3', -2, 5, 63, 71), ('swamp_path_4', -3.5, 3.5, 70, 76.5),
    ]:
        cbox(coll, cid, xmin, xmax, -1, 0, zmin, zmax, m['mud'])
        cx, cz = (xmin + xmax) / 2, (zmin + zmax) / 2
        box(coll, cid + '_crust', xmax - xmin - 0.3, 0.07, zmax - zmin - 0.3, cx, 0.04, cz, m['mud'], uv_repeat=3)
        for j in range(5):
            x = xmin + hval(j, zmin, 190) * (xmax - xmin)
            z = zmin + hval(j, zmax, 191) * (zmax - zmin)
            ico(coll, cid + f'_lump{j}', x, 0.08, z, 0.28, 0.12, 0.22, m['mountain'], j)
    for x, z in [(-8, 55), (7.5, 58), (-9, 68), (8, 70), (-12, 61), (11, 66)]:
        add_dead_tree(coll, f'swamp_tree{x}_{z}', x, z, 4.3 + hval(x, z, 192) * 1.7, m, lean=(hval(z, x, 193) - 0.5) * 2.0)
    for i in range(42):
        side = -1 if i % 2 else 1
        x = side * (4.2 + hval(i, 0, 194) * 10.5)
        z = 51 + hval(i, 1, 195) * 24
        h = 0.8 + hval(i, 2, 196) * 1.1
        cyl_between(coll, f'reed{i}', (x, -0.2, z), (x + (hval(i, 3, 197) - 0.5) * 0.35, -0.2 + h, z + (hval(i, 4, 198) - 0.5) * 0.35), 0.025, m['reed'], 4)
    for i in range(14):
        x = -13 + hval(i, 5, 199) * 26
        z = 52 + hval(i, 6, 200) * 22
        cyl(coll, f'lily{i}', 0.28 + hval(i, 7, 201) * 0.2, 0.035, x, -0.17, z, m['moss'], 7)
    for i, (x, z) in enumerate([(-5, 58), (6, 62), (-7, 72), (4, 73)]):
        cyl(coll, f'mushstem{i}', 0.09, 0.35, x, 0.05, z, m['bone'], 5)
        cone(coll, f'mushcap{i}', 0.35, 0.06, 0.28, x, 0.35, z, m['bluefire'], 6)

    cave_floors = [
        ('cave_floor_north', -7, 7, -2, 0, 76, 84.1), ('cave_floor_south', -7, 7, -2, 0, 89.9, 93.5),
        ('cave_floor_west', -7, -2.9, -2, 0, 84.1, 89.9), ('cave_floor_east', 2.9, 7, -2, 0, 84.1, 89.9),
    ]
    for cid, xmin, xmax, ymin, ymax, zmin, zmax in cave_floors:
        cbox(coll, cid, xmin, xmax, ymin, ymax, zmin, zmax, m['mountain'])
    wall_specs = [
        ('cave_wall_west', -8.5, -6.8, -2, 6, 76, 94), ('cave_wall_east', 6.8, 8.5, -2, 6, 76, 94),
        ('cave_wall_south', -8.5, 8.5, -2, 6, 93.2, 95), ('cave_front_left', -16, -4.2, -2, 10, 75.5, 77),
        ('cave_front_right', 4.2, 16, -2, 10, 75.5, 77),
    ]
    for cid, xmin, xmax, ymin, ymax, zmin, zmax in wall_specs:
        cbox(coll, cid, xmin, xmax, ymin, ymax, zmin, zmax, m['mountain'])
    for i in range(11):
        a = math.pi * i / 10
        x = math.cos(a) * 4.1
        y = 2.0 + math.sin(a) * 4.7
        ico(coll, f'cave_archstone{i}', x, y, 76.0, 0.75, 0.75, 0.65, m['mountain'], i)
    box(coll, 'cave_ceiling', 15.5, 1.1, 18, 0, 6.2, 85, m['mountain'], uv_repeat=4)
    for i in range(12):
        x = -5.5 + hval(i, 8, 202) * 11
        z = 78 + hval(i, 9, 203) * 14
        if abs(x) > 3.3 or z < 83 or z > 91:
            cone(coll, f'stalactite{i}', 0.32 + hval(i, 0, 204) * 0.28, 0.03, 1.4 + hval(i, 1, 205) * 1.8, x, 5.25, z, m['mountain'], 5)
    for i in range(9):
        x = -5.7 + hval(i, 2, 206) * 11.4
        z = 78 + hval(i, 3, 207) * 14
        if abs(x) > 3.4 or z < 83 or z > 91:
            cone(coll, f'stalagmite{i}', 0.42, 0.04, 1.0 + hval(i, 4, 208), x, 0.45, z, m['mountain'], 5)
    add_rune_ring(coll, 0, 0.13, 87, 3.25, 14, m['ember'], 'pit_warning')
    cyl(coll, 'pit_shaft_inner', 4.15, 215, 0, -107.5, 87, m['obsidian_ds'], 8, 5, 'NOTHING')
    for j, y in enumerate(range(-12, -205, -16)):
        bpy.ops.mesh.primitive_torus_add(major_segments=8, minor_segments=4, major_radius=3.85, minor_radius=0.15)
        ring = bpy.context.object
        ring.name = f'pit_magmaring{j}'
        ring.location = gp(0, y, 87)
        finish(ring, coll, m['ember'], 1)


def build_hell(coll, m):
    # Grandes dalles : salle limaces -> tunnel -> arene -> salle relique
    cbox(coll, 'hell_floor_slugs', -22, 22, -222, -220, 66, 88, m['obsidian'])
    cbox(coll, 'hell_floor_tunnel', -3.4, 3.4, -222, -220, 88, 96, m['obsidian'])
    cbox(coll, 'hell_floor_arena', -22, 22, -222, -220, 96, 126, m['obsidian'])
    cbox(coll, 'hell_floor_relic', -9, 9, -222, -220, 126, 134, m['obsidian'])
    # Anneau d'atterrissage conserve
    add_rune_ring(coll, 0, -219.88, 87, 3.25, 14, m['ember'], 'pit_landing_ring')
    # Murs du tunnel (couloir 6m de large, z88-96)
    cbox(coll, 'hell_tunnel_w', -26, -3, -222, -195, 88, 96, m['obsidian'])
    cbox(coll, 'hell_tunnel_e', 3, 26, -222, -195, 88, 96, m['obsidian'])
    # Porte brouillard au bout du tunnel : visuel traversable, aucun collider
    fogmat = bpy.data.materials.new('MDK_FogGate')
    fogmat.use_nodes = True
    nt = fogmat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = (0.75, 0.78, 0.85, 1)
    em = bsdf.inputs.get('Emission') or bsdf.inputs.get('Emission Color')
    if em is not None:
        em.default_value = (0.55, 0.6, 0.7, 1)
    bsdf.inputs['Emission Strength'].default_value = 0.8
    bsdf.inputs['Alpha'].default_value = 0.38
    if hasattr(fogmat, 'surface_render_method'):
        fogmat.surface_render_method = 'DITHERED'
    elif hasattr(fogmat, 'blend_method'):
        fogmat.blend_method = 'BLEND'
    box(coll, 'hell_fog_gate', 6.0, 9.0, 0.12, 0, -215.0, 96, fogmat)
    # Linteau de la fog gate
    cbox(coll, 'hell_fog_lintel', -3, 3, -204, -195, 95.5, 96.5, m['obsidian'])
    # Flaques de lave — salle des limaces + arene (miroir de HELL_LAVA_POOLS dans physics.ts)
    lava_pools = [(-12, 74, 5, 4), (8, 76, 4, 5), (-2, 70, 4, 3), (14, 82, 4, 4), (-14, 84, 5, 4),
                  (-17, 103, 5, 4), (16, 108, 6, 5), (-16, 119, 6, 4), (17, 122, 4, 4), (-18, 98, 3, 3)]
    for i, (lx, lz, lw, ld) in enumerate(lava_pools):
        box(coll, f'hell_lavapool{i}', lw, 0.07, ld, lx, -219.9, lz, m['lava'], uv_repeat=2)
    # Quelques stalagmites dans la salle limaces
    for i, (sx, sz) in enumerate([(-12, 72), (10, 70), (-8, 82), (14, 84), (-16, 78)]):
        cone(coll, f'hell_slugspire{i}', 0.9, 0.15, 3.2 + i * 0.4, sx, -218.3, sz, m['obsidian'], 5)
    # Sceau du demon au fond de l'arene (z124) puis salle relique
    for cid, xmin, xmax in [('hell_div_b_w', -26, -3), ('hell_div_b_e', 3, 26)]:
        cbox(coll, cid, xmin, xmax, -222, -195, 123.5, 124.5, m['obsidian'])
    cbox(coll, 'hell_div_b_lintel', -3, 3, -204, -195, 123.5, 124.5, m['obsidian'])
    box(coll, 'hell_demon_gate', 6.4, 18.5, 0.18, 0, -213, 124, m['ember'], uv_repeat=2, collider_id='hell_demon_gate')
    # Autel de la relique recule en z130
    cbox(coll, 'hell_shrine', -3.8, 3.8, -221.6, -219.6, 126.6, 133.4, m['obsidian'])
    wall_data = [
        ('hell_wall_west', -26, -23.5, -222, -195, 64, 136), ('hell_wall_east', 23.5, 26, -222, -195, 64, 136),
        ('hell_wall_north', -26, 26, -222, -195, 63, 65.5), ('hell_wall_south', -26, 26, -222, -195, 134, 136.5),
    ]
    for cid, xmin, xmax, ymin, ymax, zmin, zmax in wall_data:
        cbox(coll, cid, xmin, xmax, ymin, ymax, zmin, zmax, m['obsidian'])
    for side in [-1, 1]:
        for i, z in enumerate(range(67, 112, 5)):
            h = 13 + hval(side, z, 210) * 11
            cone(coll, f'hell_basalt_{side}_{z}', 2.5 + hval(z, side, 211), 0.55, h, side * 25.2, -220 + h * 0.48, z, m['obsidian'], 6, 3)
            if i % 2 == 0:
                box(coll, f'hell_lavafall_{side}_{z}', 0.13, h * 0.65, 0.55, side * 23.45, -219 + h * 0.42, z, m['lava'], uv_repeat=2)
    for z in [66, 111]:
        for i, x in enumerate(range(-20, 21, 5)):
            h = 11 + hval(x, z, 212) * 10
            cone(coll, f'hell_endspire_{x}_{z}', 2.3, 0.4, h, x, -220 + h * 0.48, z, m['obsidian'], 5, 3)
    for x in [-4.5, 4.5]:
        cyl_between(coll, f'portal_pillar{x}', (x, -219.6, 129.3), (x * 0.75, -213.8, 129.9), 0.48, m['obsidian'], 6)
    for i in range(7):
        a = math.pi * i / 6
        x = math.cos(a) * 3.4
        y = -214.0 + math.sin(a) * 2.6
        box(coll, f'portal_arch{i}', 0.72, 0.72, 0.72, x, y, 129.8, m['obsidian'])
    for i in range(14):
        x = -20 + hval(i, 1, 213) * 40
        z = 68 + hval(i, 2, 214) * 41
        y = -207 + hval(i, 3, 215) * 8
        ico(coll, f'hell_floatrock{i}', x, y, z, 0.8 + hval(i, 4, 216), 0.55 + hval(i, 5, 217), 0.8, m['obsidian'], i)
    for i in range(10):
        x = -18 + hval(i, 6, 218) * 36
        z = 68 + hval(i, 7, 219) * 40
        cone_between(coll, f'hell_spike{i}', (x, -220.4, z), (x + (hval(i, 8, 220) - 0.5), -216.5 - hval(i, 9, 221) * 3, z + (hval(i, 0, 222) - 0.5)), 0.42, 0.03, m['bone'], 5)


def build_expansion(coll, m):
    # Forest terraces: broad earth shelves rising southward, with two physical ramp corridors.
    cbox(coll, 'forest_entry_floor', -34, -18, -8, 0, 52, 72, m['grass'])
    ramp_z(coll, 'forest_ramp_entry_lower', -32, -22, 72, 82, 0, 1.2, m['grass'], 'south_up', 7.5)
    cbox(coll, 'forest_lower_floor', -46, -20, -8, 1.2, 82, 94, m['grass'])
    ramp_z(coll, 'forest_ramp_lower_mid', -42, -32, 94, 104, 1.2, 2.4, m['grass'], 'south_up', 7.5)
    cbox(coll, 'forest_mid_floor', -48, -24, -8, 2.4, 104, 122, m['grass'])
    cbox(coll, 'forest_high_step_1', -50, -48, -8, 2.8, 106, 116, m['grass'])
    cbox(coll, 'forest_high_step_2', -52, -50, -8, 3.2, 106, 116, m['grass'])
    cbox(coll, 'forest_high_floor', -70, -52, -8, 3.6, 104, 138, m['grass'])

    # Earthy cliff boundaries make the large forest navigable but enclosed.
    cbox(coll, 'forest_boundary_west', -73, -70, -1, 8, 50, 139, m['mountain'])
    cbox(coll, 'forest_boundary_east', -18, -15, -1, 7, 76, 139, m['mountain'])
    cbox(coll, 'forest_boundary_north', -70, -18, -1, 4.5, 48, 52, m['mountain'])
    cbox(coll, 'forest_boundary_south', -73, -15, -1, 8, 138, 141, m['mountain'])

    # Raised earth ridges form loose maze lanes without invisible walls.
    for cid, x, y, z, w, h, d in [
        ('forest_ridge_lower_1', -35, 2.0, 86, 11, 1.6, 1.1),
        ('forest_ridge_lower_2', -28, 1.95, 90, 1.1, 1.5, 7.0),
        ('forest_ridge_lower_3', -41, 1.95, 91.5, 7.0, 1.5, 1.1),
        ('forest_ridge_mid_1', -36, 3.2, 108, 14, 1.6, 1.1),
        ('forest_ridge_mid_2', -39, 3.15, 113, 1.1, 1.5, 7.0),
        ('forest_ridge_mid_3', -29, 3.15, 115.5, 9.0, 1.5, 1.1),
        ('forest_ridge_high_1', -61, 4.4, 110, 1.1, 1.6, 8.0),
        ('forest_ridge_high_2', -64, 4.35, 116, 8.0, 1.5, 1.1),
    ]:
        box(coll, cid, w, h, d, x, y, z, m['mud'], collider_id=cid)
        box(coll, cid + '_grasscap', w + 0.12, 0.12, d + 0.12, x, y + h * 0.5 + 0.04, z, m['grass'])

    # Dense but deterministic tree placement. Trunk colliders mirror these formulas in worldLayout.ts.
    tree_specs = [
        (-32.5, -20.0, 55.0, 69.0, 0.0, 4, 3, 4.2),
        (-43.5, -22.0, 84.0, 92.0, 1.2, 6, 4, 5.0),
        (-46.0, -26.0, 106.0, 120.0, 2.4, 6, 4, 5.6),
        (-68.0, -54.0, 106.0, 134.0, 3.6, 5, 5, 6.0),
    ]
    tree_i = 0
    for xmin, xmax, zmin, zmax, gy, nx, nz, base_h in tree_specs:
        for ix in range(nx):
            for iz in range(nz):
                x = xmin + (ix + 0.5) * (xmax - xmin) / nx + math.sin((ix + 1) * 12.3 + (iz + 1) * 4.7) * 0.65
                z = zmin + (iz + 0.5) * (zmax - zmin) / nz + math.cos((ix + 1) * 5.1 + (iz + 1) * 9.2) * 0.65
                h = base_h + hval(ix, iz, 230) * 1.5
                add_forest_tree(coll, f'forest_tree_{tree_i}', x, z, gy, h, m, lean=(hval(iz, ix, 231) - 0.5) * 1.2)
                tree_i += 1

    # Non-blocking shrubs fill the visual canopy gaps while trunks remain the physical obstacles.
    for i in range(56):
        floor = tree_specs[i % len(tree_specs)]
        x = floor[0] + hval(i, 6, 240) * (floor[1] - floor[0])
        z = floor[2] + hval(i, 7, 241) * (floor[3] - floor[2])
        gy = floor[4]
        s = 0.55 + hval(i, 8, 242) * 0.7
        ico(coll, f'forest_shrub{i}', x, gy + s * 0.34, z, s, s * 0.48, s, m['moss'], i * 0.23)

    # Forest floor details: fallen logs, glowing mushrooms, stones, small hollows.
    for i, (x, z, gy) in enumerate([(-25, 63, 0), (-38, 87, 1.2), (-31, 111, 2.4), (-60, 113, 3.6)]):
        cyl_between(coll, f'forest_fallen_log{i}', (x - 1.4, gy + 0.25, z - 0.5), (x + 1.5, gy + 0.35, z + 0.7), 0.28, m['bark'], 6)
    for i in range(18):
        floor = tree_specs[i % len(tree_specs)]
        x = floor[0] + hval(i, 0, 232) * (floor[1] - floor[0])
        z = floor[2] + hval(i, 1, 233) * (floor[3] - floor[2])
        gy = floor[4]
        cyl(coll, f'forest_mushstem{i}', 0.07, 0.28, x, gy + 0.12, z, m['bone'], 5)
        cone(coll, f'forest_mushcap{i}', 0.26, 0.04, 0.22, x, gy + 0.36, z, m['bluefire'], 6)
    for i in range(22):
        floor = tree_specs[i % len(tree_specs)]
        x = floor[0] + hval(i, 2, 234) * (floor[1] - floor[0])
        z = floor[2] + hval(i, 3, 235) * (floor[3] - floor[2])
        gy = floor[4]
        ico(coll, f'forest_rock{i}', x, gy + 0.12, z, 0.35 + hval(i, 4, 236) * 0.45, 0.22, 0.32, m['mountain'], i * 0.4)

    # Coastal cliff route east of the swamp. The outer east edge is intentionally open:
    # players can slip off the precipice into the ocean void.
    cbox(coll, 'coast_entry_floor', 16, 30, -1.2, 0, 52, 72, m['grass'])
    cbox(coll, 'coast_cliff_main', 30, 52, -1.2, 0, 50, 88, m['grass'])
    cbox(coll, 'coast_cliff_point', 34, 56, -1.2, 0, 88, 104, m['grass'])
    cbox(coll, 'coast_wall_north', 16, 58, -1, 5.2, 48, 50, m['mountain'])
    cbox(coll, 'coast_wall_south', 34, 58, -1, 5.2, 104, 107, m['mountain'])

    # Vertical rock faces under the precipice are visual only, so they never act as invisible safety rails.
    box(coll, 'coast_cliff_face_main', 1.6, 13.0, 38.5, 52.7, -6.4, 69, m['mountain'], uv_repeat=4)
    box(coll, 'coast_cliff_face_point', 1.6, 13.0, 17.0, 56.7, -6.4, 96, m['mountain'], uv_repeat=4)
    for i, z in enumerate(range(54, 103, 7)):
        edge_x = 52.2 if z < 88 else 56.2
        ico(coll, f'coast_edge_rock{i}', edge_x - 0.6, -0.1, z, 0.8, 0.55, 0.7, m['mountain'], i * 0.3)

    # Ocean geant dans TOUTES les directions (+-1600m), non-solide : la chute tue par les abysses.
    # 4 panneaux laissant un trou rectangulaire exactement autour du puits de la grotte
    # (x+-6, z80-94) : jamais d'eau visible au fond du trou.
    # Ouest
    box(coll, 'ocean_water_visual_w', 1594, 0.12, 3200, -803, -8.0, 0, m['water'], uv_repeat=48)
    # Est
    box(coll, 'ocean_water_visual_e', 1594, 0.12, 3200, 803, -8.0, 0, m['water'], uv_repeat=48)
    # Bande nord (entre x-6 et x6, z < 80)
    box(coll, 'ocean_water_visual_n', 12, 0.12, 1680, 0, -8.0, -760, m['water'], uv_repeat=48)
    # Bande sud (entre x-6 et x6, z > 94)
    box(coll, 'ocean_water_visual_s', 12, 0.12, 1506, 0, -8.0, 847, m['water'], uv_repeat=48)
    for i, z in enumerate(range(44, 112, 6)):
        box(coll, f'ocean_foam{i}', 4.0 + (i % 3), 0.05, 0.18, 60 + (i % 2) * 2.0, -7.88, z, m['bone'], rot_y=(i % 5) * 4)

    # Distant lighthouse on a rock island: unreachable landmark visible from the precipice.
    for i in range(7):
        a = i * math.tau / 7
        ico(coll, f'lighthouse_island_rock{i}', 82 + math.cos(a) * 2.8, -6.6 + (i % 2) * 0.5, 78 + math.sin(a) * 2.6, 2.2, 2.8, 2.0, m['mountain'], a)
    cyl(coll, 'lighthouse_tower_base', 1.65, 2.0, 82, -4.6, 78, m['stone'], 8, 2)
    cyl(coll, 'lighthouse_tower_white_low', 1.25, 4.2, 82, -1.5, 78, m['bone'], 8, 2)
    cyl(coll, 'lighthouse_tower_red_mid', 1.28, 1.25, 82, 0.2, 78, m['crimson'], 8, 1)
    cyl(coll, 'lighthouse_tower_white_high', 1.08, 4.0, 82, 2.8, 78, m['bone'], 8, 2)
    cyl(coll, 'lighthouse_tower_red_high', 1.1, 1.1, 82, 4.6, 78, m['crimson'], 8, 1)
    cyl(coll, 'lighthouse_lamp_room', 1.25, 1.65, 82, 6.0, 78, m['glass'], 8, 1)
    cone(coll, 'lighthouse_roof', 1.55, 0.1, 1.7, 82, 7.7, 78, m['roof'], 8)
    octa(coll, 'lighthouse_beacon_core', 82, 6.05, 78, 0.65, 0.65, 0.65, m['bluefire'])
    box(coll, 'lighthouse_beam_west', 19.0, 0.34, 0.72, 72.5, 6.05, 78, m['bluefire'])
    box(coll, 'lighthouse_beam_east', 12.0, 0.24, 0.55, 88.5, 6.05, 78, m['bluefire'])

    # Sparse coastal vegetation and warning stones.
    for i, (x, z) in enumerate([(23, 59), (35, 55), (44, 82), (47, 96)]):
        add_dead_tree(coll, f'coast_tree{i}', x, z, 3.0 + i * 0.35, m, lean=-0.45 + i * 0.25)
    add_rune_ring(coll, 47, 0.12, 92, 2.4, 9, m['bone'], 'coast_warning')


def join_static(coll):
    groups = {}
    for obj in list(coll.objects):
        if obj.type != 'MESH' or obj.get('collider_id') or not obj.data.materials:
            continue
        key = obj.data.materials[0].name
        groups.setdefault(key, []).append(obj)
    for key, objs in groups.items():
        if not objs:
            continue
        bpy.ops.object.select_all(action='DESELECT')
        for obj in objs:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1:
            bpy.ops.object.join()
        active = bpy.context.object
        active.name = coll.name + '_' + key.replace('MDK_', '')
        active['merged_static_detail'] = True


def export_collection(coll, filename):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in coll.objects:
        obj.select_set(True)
    if coll.objects:
        bpy.context.view_layer.objects.active = coll.objects[0]
    path = os.path.join(GLB_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_extras=True,
        export_animations=False,
    )
    return path


def add_preview_rig():
    bpy.ops.object.light_add(type='SUN', location=(20, 20, 35))
    sun = bpy.context.object
    sun.name = 'Preview_Sun'
    sun.data.energy = 2.2
    sun.rotation_euler = (math.radians(35), math.radians(-25), math.radians(20))

    def add_cam(name, pos, target):
        bpy.ops.object.camera_add(location=gp(*pos))
        cam = bpy.context.object
        cam.name = name
        cam.rotation_euler = (Vector(gp(*target)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        return cam

    main_cam = add_cam('Preview_Camera', (42, 32, 58), (0, 0, 8))
    add_cam('Preview_Gate', (0, 2.4, 13), (0, 6.5, -32))
    add_cam('Preview_Courtyard', (0, 2.0, -34), (0, 4.0, -55))
    add_cam('Preview_Wilds', (0, 4.5, 25), (0, 1.0, 62))
    add_cam('Preview_Hell', (0, -211, 73), (0, -218, 96))
    bpy.context.scene.camera = main_cam


def main():
    write_textures()
    reset_scene()
    mats = make_materials()
    scene = bpy.context.scene
    builders = [
        ('ENV_Bridge', build_bridge, 'env_bridge.glb'),
        ('ENV_Castle', build_castle, 'env_castle.glb'),
        ('ENV_Wilds', build_wilds, 'env_wilds.glb'),
        ('ENV_Hell', build_hell, 'env_hell.glb'),
        ('ENV_Expansion', build_expansion, 'env_expansion.glb'),
    ]
    collections = []
    for coll_name, builder, filename in builders:
        coll = bpy.data.collections.new(coll_name)
        scene.collection.children.link(coll)
        builder(coll, mats)
        collections.append((coll, filename))
    add_preview_rig()
    for img in bpy.data.images:
        if img.filepath:
            try:
                img.pack()
            except Exception:
                pass
    # Sécurité : normales tournées vers l'extérieur sur tout le décor (certains blocs sortaient inversés)
    for ob in bpy.context.scene.objects:
        if ob.type == 'MESH':
            bpy.context.view_layer.objects.active = ob
            bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.mesh.normals_make_consistent(inside=False)
            bpy.ops.object.mode_set(mode='OBJECT')
    editable_path = os.path.join(BLENDER_DIR, 'proto_world.blend')
    bpy.ops.wm.save_as_mainfile(filepath=editable_path)
    exported = []
    for coll, filename in collections:
        join_static(coll)
        exported.append(export_collection(coll, filename))
    print('BLENDER_ASSETS_DONE')
    print('blend=' + editable_path)
    for path in exported:
        print('glb=' + path)
    for coll_name, _, _ in builders:
        coll = bpy.data.collections.get(coll_name)
        if coll:
            mesh_count = sum(1 for o in coll.objects if o.type == 'MESH')
            tri_count = sum(len(o.data.polygons) for o in coll.objects if o.type == 'MESH')
            print(f'{coll_name}: meshes={mesh_count} faces={tri_count}')


main()
