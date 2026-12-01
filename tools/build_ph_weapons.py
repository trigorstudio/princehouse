"""Armes et bouclier Prince House — meshes low-poly facettés, origine au grip, axe +Z."""
import math
import os

import bpy
import bmesh
from mathutils import Matrix, Vector

PROJECT = r"C:\Users\Utilisateur\Desktop\trigortech\princehouse"
GLB_PATH = os.path.join(PROJECT, "public", "assets", "weapons", "weapons.glb")
BLEND_PATH = os.path.join(PROJECT, "assets", "blender", "ph_weapons.blend")

ROOTS = ("sword", "mace", "staff", "shield", "pickaxe", "raystaff", "bow", "boomerang", "arrow", "excalibur")
REFERENCE_IMAGE = os.path.join(PROJECT, "assets", "reference", "excalibur_ref.png")


def reset_collection():
    # wipe everything except the studio camera/lights, then purge orphan meshes
    for obj in list(bpy.data.objects):
        if obj.name in ("Camera", "Light", "phw_fill"):
            continue
        bpy.data.objects.remove(obj, do_unlink=True)
    for me in list(bpy.data.meshes):
        if me.users == 0:
            bpy.data.meshes.remove(me)
    for mat in list(bpy.data.materials):
        if mat.users == 0:
            bpy.data.materials.remove(mat)
    col = bpy.data.collections.new("PH_Weapons")
    bpy.context.scene.collection.children.link(col)
    return col


def make_mat(name, rgb, metal=0.0, rough=0.45, emit=None, emit_strength=0.0):
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    rgba = (rgb[0], rgb[1], rgb[2], 1.0)
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["Roughness"].default_value = rough
    for key in ("Emission", "Emission Color"):
        if key in bsdf.inputs and emit is not None:
            bsdf.inputs[key].default_value = (emit[0], emit[1], emit[2], 1.0)
            break
    if "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = emit_strength if emit else 0.0
    mat.diffuse_color = rgba
    return mat


def finish_mesh(bm, name, mat, col):
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for poly in me.polygons:
        poly.use_smooth = False
    me.materials.append(mat)
    obj = bpy.data.objects.new(name, me)
    col.objects.link(obj)
    return obj


def add_box(bm, center, size, rot=(0.0, 0.0, 0.0)):
    geom = bmesh.ops.create_cube(bm, size=1.0)
    mat = Matrix.LocRotScale(Vector(center), __import__("mathutils").Euler(rot), Vector(size))
    bmesh.ops.transform(bm, verts=geom["verts"], matrix=mat)


def box(name, center, size, mat, col, rot=(0.0, 0.0, 0.0)):
    bm = bmesh.new()
    add_box(bm, center, size, rot)
    return finish_mesh(bm, name, mat, col)


def cylinder_along_z(name, z0, z1, r0, r1, mat, col, sides=6):
    bm = bmesh.new()
    rings = []
    for z, r in ((z0, r0), (z1, r1)):
        ring = []
        for i in range(sides):
            a = (i / sides) * math.tau
            ring.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)))
        rings.append(ring)
    for i in range(sides):
        j = (i + 1) % sides
        bm.faces.new((rings[0][i], rings[0][j], rings[1][j], rings[1][i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[1])
    return finish_mesh(bm, name, mat, col)


def loft(name, points, radii, mat, col, sides=6, scale_y=1.0):
    """Tube along points. radii is a radius or a list. scale_y flattens the profile."""
    bm = bmesh.new()
    pts = [Vector(p) for p in points]
    n = len(pts)
    rings = []
    for i, p in enumerate(pts):
        if i < n - 1:
            tangent = (pts[i + 1] - p)
        else:
            tangent = (p - pts[i - 1])
        if tangent.length < 1e-6:
            tangent = Vector((0, 0, 1))
        tangent.normalize()
        up = Vector((0, 1, 0))
        if abs(tangent.dot(up)) > 0.85:
            up = Vector((1, 0, 0))
        side = tangent.cross(up).normalized()
        up2 = side.cross(tangent).normalized()
        r = radii[i] if isinstance(radii, (list, tuple)) else radii
        ring = []
        for s in range(sides):
            a = (s / sides) * math.tau
            offset = side * (math.cos(a) * r) + up2 * (math.sin(a) * r * scale_y)
            ring.append(bm.verts.new(p + offset))
        rings.append(ring)
    sides_n = sides
    for a, b in zip(rings, rings[1:]):
        for i in range(sides_n):
            j = (i + 1) % sides_n
            bm.faces.new((a[i], a[j], b[j], b[i]))
    if len(rings[0]) >= 3:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    return finish_mesh(bm, name, mat, col)


def diamond_blade(name, z0, length, base_w, base_t, mat, col, segments=8):
    bm = bmesh.new()
    rings = []
    for i in range(segments + 1):
        t = i / segments
        z = z0 + length * t
        # lame large sur presque toute la longueur, pointe courte et large
        w = base_w * (1.0 - 0.20 * (t ** 2.2))
        th = base_t * (1.0 - 0.55 * t)
        # slight belly near the base
        if t < 0.18:
            w *= 1.0 + (0.18 - t) * 1.4
            th *= 1.15
        rings.append([
            bm.verts.new((0.0, th, z)),
            bm.verts.new((w, 0.0, z)),
            bm.verts.new((0.0, -th, z)),
            bm.verts.new((-w, 0.0, z)),
        ])
    tip = bm.verts.new((0.0, 0.0, z0 + length + base_w * 1.15))
    for a, b in zip(rings, rings[1:]):
        for i in range(4):
            j = (i + 1) % 4
            bm.faces.new((a[i], a[j], b[j], b[i]))
    last = rings[-1]
    for i in range(4):
        j = (i + 1) % 4
        bm.faces.new((last[i], last[j], tip))
    bm.faces.new(list(reversed(rings[0])))
    return finish_mesh(bm, name, mat, col)


def octa(name, radius, mat, col, location, scale=(1, 1, 1)):
    bm = bmesh.new()
    r = radius
    top = bm.verts.new((0, 0, r))
    bot = bm.verts.new((0, 0, -r))
    eq = [
        bm.verts.new((r, 0, 0)),
        bm.verts.new((0, r, 0)),
        bm.verts.new((-r, 0, 0)),
        bm.verts.new((0, -r, 0)),
    ]
    for i in range(4):
        j = (i + 1) % 4
        bm.faces.new((top, eq[i], eq[j]))
        bm.faces.new((bot, eq[j], eq[i]))
    obj = finish_mesh(bm, name, mat, col)
    obj.location = Vector(location)
    obj.scale = Vector(scale)
    return obj


def parent_all(name, parts, col):
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_type = "PLAIN_AXES"
    empty.empty_display_size = 0.08
    col.objects.link(empty)
    bpy.context.view_layer.update()
    for part in parts:
        world = part.matrix_world.copy()
        part.parent = empty
        part.matrix_world = world
    bpy.context.view_layer.update()
    return empty


def tapered_blade(name, z0, length, base_w, base_t, mat, col, segments=10, taper=0.98, taper_pow=1.35):
    """Lame effilée : large à la base, pointe nette. taper/taper_pow règlent l'effilement."""
    bm = bmesh.new()
    rings = []
    for i in range(segments + 1):
        t = i / segments
        z = z0 + length * t
        w = base_w * max(0.02, 1.0 - (t ** taper_pow) * taper)
        th = base_t * max(0.02, 1.0 - (t ** 1.1) * 0.85)
        rings.append([
            bm.verts.new((0.0, th, z)),
            bm.verts.new((w, 0.0, z)),
            bm.verts.new((0.0, -th, z)),
            bm.verts.new((-w, 0.0, z)),
        ])
    tip = bm.verts.new((0.0, 0.0, z0 + length + base_w * 1.7))
    for a, b in zip(rings, rings[1:]):
        for i in range(4):
            j = (i + 1) % 4
            bm.faces.new((a[i], a[j], b[j], b[i]))
    last = rings[-1]
    for i in range(4):
        j = (i + 1) % 4
        bm.faces.new((last[i], last[j], tip))
    bm.faces.new(list(reversed(rings[0])))
    return finish_mesh(bm, name, mat, col)


def build_excalibur(col, blade_mat, gold, ruby, sapphire, steel_dark):
    e = []
    # ---------- lame : large, bords presque parallèles, pointe courte ----------
    e.append(tapered_blade("phw_exc_blade", 0.07, 0.78, 0.072, 0.020, blade_mat, col, 10, taper=0.62, taper_pow=2.6))
    # ricasso doré à la base de la lame
    e.append(box("phw_exc_ricasso", (0.0, 0.0, 0.052), (0.098, 0.030, 0.060), gold, col))
    e.append(box("phw_exc_collar", (0.0, 0.0, 0.100), (0.082, 0.024, 0.026), steel_dark, col))

    # ---------- garde ailée ----------
    e.append(octa("phw_exc_guard_core", 0.058, gold, col, (0.0, 0.0, 0.008), (1.6, 0.44, 0.78)))
    for sign, tag in ((-1, "L"), (1, "R")):
        pts = [
            (sign * 0.016, 0.0, 0.004),
            (sign * 0.075, 0.0, 0.004),
            (sign * 0.135, 0.0, 0.010),
            (sign * 0.185, 0.0, 0.026),
            (sign * 0.222, 0.0, 0.050),
            (sign * 0.245, 0.0, 0.074),
        ]
        radii = [0.034, 0.031, 0.027, 0.020, 0.012, 0.005]
        e.append(loft(f"phw_exc_wing_{tag}", pts, radii, gold, col, sides=4, scale_y=0.32))
        # fleur de lys gravée sur l'aile (petit losange en relief)
        e.append(octa(f"phw_exc_fleur_{tag}", 0.024, gold, col, (sign * 0.125, -0.013, 0.010), (1.0, 0.30, 1.4)))
        # pointe d'aile relevée
        e.append(loft(
            f"phw_exc_wingtip_{tag}",
            [(sign * 0.234, 0.0, 0.064), (sign * 0.258, 0.0, 0.100)],
            [0.011, 0.002],
            gold,
            col,
            sides=4,
        ))

    # ---------- couronne à 5 pointes, basse, avancée devant la lame ----------
    e.append(box("phw_exc_crown_band", (0.0, -0.030, 0.076), (0.140, 0.026, 0.018), gold, col))
    for i, x in enumerate((-0.056, -0.028, 0.0, 0.028, 0.056)):
        h = 0.026 if i in (0, 4) else 0.034 if i in (1, 3) else 0.042
        e.append(loft(
            f"phw_exc_crown_{i}",
            [(x, -0.030, 0.085), (x, -0.030, 0.085 + h)],
            [0.011, 0.0015],
            gold,
            col,
            sides=4,
        ))
    # perles de la couronne
    for i, x in enumerate((-0.056, -0.028, 0.028, 0.056)):
        e.append(octa(f"phw_exc_pearl_{i}", 0.008, gold, col, (x, -0.030, 0.089)))

    # ---------- poignée courte et trapue ----------
    grip_pts = [(0.0, 0.0, -0.002), (0.0, 0.0, -0.045), (0.0, 0.0, -0.095), (0.0, 0.0, -0.140), (0.0, 0.0, -0.175)]
    e.append(loft("phw_exc_grip", grip_pts, [0.034, 0.037, 0.035, 0.037, 0.030], gold, col, sides=6))
    # gemme rouge enchâssée
    e.append(octa("phw_exc_gem", 0.028, ruby, col, (0.0, -0.030, -0.095), (1.0, 0.55, 1.3)))
    # anneau de la poignée
    e.append(cylinder_along_z("phw_exc_grip_ring", -0.184, -0.170, 0.036, 0.036, gold, col, 6))

    # ---------- pommeau saphir ----------
    e.append(octa("phw_exc_pommel_gem", 0.050, sapphire, col, (0.0, 0.0, -0.228), (1.0, 0.95, 1.1)))
    e.append(octa("phw_exc_pommel_cap", 0.033, gold, col, (0.0, 0.0, -0.190), (1.0, 0.6, 0.5)))

    return parent_all("excalibur", e, col)


def add_reference_plane(col, image_path, width=1.6, center_z=0.42, y=0.62):
    """Plan portant l'image de référence, derrière l'épée, pour modeler par-dessus."""
    if os.path.exists(image_path) is False:
        print("REFERENCE MISSING", image_path)
        return None
    img = bpy.data.images.load(image_path, check_existing=True)
    mat = bpy.data.materials.get("phw_reference")
    if mat is None:
        mat = bpy.data.materials.new("phw_reference")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.interpolation = "Linear"
    em.inputs["Strength"].default_value = 1.0
    nt.links.new(tex.outputs["Color"], em.inputs["Color"])
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])

    bm = bmesh.new()
    h = width / 2
    verts = [
        bm.verts.new((-h, 0.0, -h)),
        bm.verts.new((h, 0.0, -h)),
        bm.verts.new((h, 0.0, h)),
        bm.verts.new((-h, 0.0, h)),
    ]
    bm.faces.new(verts)
    # UVs indispensables : sans couche UV la texture s'effondre sur un seul pixel
    uv_layer = bm.loops.layers.uv.new("UVMap")
    quad_uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
    for face in bm.faces:
        for i, loop in enumerate(face.loops):
            loop[uv_layer].uv = quad_uvs[i]
    bm.normal_update()
    obj = finish_mesh(bm, "phw_reference_plane", mat, col)
    obj.location = (0.0, y, center_z)
    obj.visible_shadow = False
    return obj


def build():
    col = reset_collection()
    steel = make_mat("phw_steel", (0.70, 0.74, 0.80), metal=0.35, rough=0.38)
    steel_dark = make_mat("phw_steel_dark", (0.40, 0.44, 0.50), metal=0.4, rough=0.4)
    brass = make_mat("phw_brass", (0.86, 0.62, 0.22), metal=0.5, rough=0.32)
    gold = make_mat("phw_gold", (0.95, 0.74, 0.28), metal=0.5, rough=0.28)
    leather = make_mat("phw_leather", (0.28, 0.14, 0.07), metal=0.0, rough=0.88)
    leather_dark = make_mat("phw_leather_dark", (0.16, 0.08, 0.04), metal=0.0, rough=0.92)
    wood = make_mat("phw_wood", (0.45, 0.28, 0.14), metal=0.0, rough=0.82)
    wood_dark = make_mat("phw_wood_dark", (0.28, 0.16, 0.08), metal=0.0, rough=0.86)
    shield_wood = make_mat("phw_shield_wood", (0.62, 0.42, 0.24), metal=0.02, rough=0.78)
    shield_wood_dark = make_mat("phw_shield_plank", (0.42, 0.26, 0.14), metal=0.02, rough=0.84)
    iron = make_mat("phw_iron", (0.62, 0.66, 0.70), metal=0.5, rough=0.32)
    red = make_mat("phw_red", (0.62, 0.08, 0.07), metal=0.05, rough=0.55)
    ruby = make_mat("phw_ruby", (0.75, 0.05, 0.04), metal=0.1, rough=0.18, emit=(0.8, 0.05, 0.02), emit_strength=0.9)
    fire = make_mat("phw_fire", (1.0, 0.32, 0.05), metal=0.05, rough=0.15, emit=(1.0, 0.28, 0.02), emit_strength=1.9)
    crystal = make_mat("phw_crystal", (0.35, 0.85, 1.0), metal=0.15, rough=0.08, emit=(0.15, 0.65, 1.0), emit_strength=2.2)
    obsidian = make_mat("phw_obsidian", (0.08, 0.09, 0.11), metal=0.7, rough=0.28)
    blade_blue = make_mat("phw_blade_blue", (0.56, 0.67, 0.85), metal=0.45, rough=0.3)
    sapphire = make_mat("phw_sapphire", (0.10, 0.16, 0.72), metal=0.3, rough=0.12, emit=(0.04, 0.09, 0.5), emit_strength=0.8)
    string_mat = make_mat("phw_string", (0.86, 0.82, 0.7), metal=0.0, rough=0.6)
    horn = make_mat("phw_horn", (0.72, 0.62, 0.38), metal=0.15, rough=0.45)
    boom = make_mat("phw_boom", (0.72, 0.48, 0.22), metal=0.05, rough=0.62)
    fletch = make_mat("phw_fletch", (0.78, 0.16, 0.1), metal=0.0, rough=0.7)

    parts = {}

    # ---------- SWORD ----------
    sword = []
    sword.append(diamond_blade("phw_sword_blade", 0.02, 0.70, 0.036, 0.011, steel, col, 8))
    # ricasso block
    sword.append(box("phw_sword_ricasso", (0, 0, 0.028), (0.055, 0.022, 0.045), steel_dark, col))
    # guard block + swept quillons with a curl
    sword.append(box("phw_sword_guard", (0, 0, 0.0), (0.07, 0.028, 0.032), brass, col))
    for sign, tag in ((-1, "L"), (1, "R")):
        pts = [
            (0.0, 0.0, 0.006),
            (sign * 0.04, 0.01, 0.016),
            (sign * 0.09, 0.02, 0.006),
            (sign * 0.125, 0.016, -0.018),
            (sign * 0.145, 0.006, -0.048),
            (sign * 0.138, -0.006, -0.068),
            (sign * 0.122, -0.01, -0.058),
        ]
        radii = [0.013, 0.012, 0.011, 0.010, 0.009, 0.007, 0.005]
        sword.append(loft(f"phw_sword_quillon_{tag}", pts, radii, brass, col, sides=5))
    sword.append(cylinder_along_z("phw_sword_grip", -0.155, -0.018, 0.020, 0.022, leather, col, 8))
    for i, z in enumerate((-0.04, -0.07, -0.10, -0.13)):
        sword.append(cylinder_along_z(f"phw_sword_wrap_{i}", z - 0.006, z + 0.006, 0.024, 0.024, leather_dark, col, 8))
    sword.append(cylinder_along_z("phw_sword_pommel_ring", -0.175, -0.158, 0.026, 0.026, brass, col, 8))
    sword.append(octa("phw_sword_pommel", 0.038, brass, col, (0, 0, -0.21), (1.15, 0.75, 0.85)))
    sword.append(octa("phw_sword_ruby", 0.012, ruby, col, (0, -0.028, -0.205), (1, 0.6, 1)))
    parts["sword"] = parent_all("sword", sword, col)

    # ---------- MACE ----------
    mace = []
    mace.append(cylinder_along_z("phw_mace_shaft", -0.22, 0.36, 0.030, 0.024, wood, col, 6))
    mace.append(cylinder_along_z("phw_mace_grip", -0.16, -0.02, 0.034, 0.034, leather_dark, col, 6))
    mace.append(octa("phw_mace_pommel", 0.042, brass, col, (0, 0, -0.25), (1, 1, 0.8)))
    mace.append(cylinder_along_z("phw_mace_collar", 0.33, 0.40, 0.042, 0.048, brass, col, 6))
    mace.append(cylinder_along_z("phw_mace_core", 0.40, 0.56, 0.055, 0.055, iron, col, 8))
    for i in range(6):
        ang = i * math.tau / 6
        # flange: long radial slab
        cx = math.cos(ang) * 0.105
        cy = math.sin(ang) * 0.105
        mace.append(box(
            f"phw_mace_flange_{i}",
            (cx, cy, 0.48),
            (0.16, 0.022, 0.13),
            steel_dark,
            col,
            rot=(0, 0, ang),
        ))
        # outer lip
        mace.append(box(
            f"phw_mace_lip_{i}",
            (math.cos(ang) * 0.175, math.sin(ang) * 0.175, 0.48),
            (0.028, 0.04, 0.15),
            iron,
            col,
            rot=(0, 0, ang),
        ))
    mace.append(cylinder_along_z("phw_mace_cap", 0.55, 0.59, 0.04, 0.02, brass, col, 6))
    spike = loft(
        "phw_mace_spike",
        [(0, 0, 0.58), (0, 0, 0.70)],
        [0.028, 0.004],
        steel,
        col,
        sides=4,
    )
    mace.append(spike)
    parts["mace"] = parent_all("mace", mace, col)

    # ---------- STAFF ----------
    staff = []
    # gnarled shaft: loft with wobble
    shaft_pts = []
    shaft_r = []
    for i in range(9):
        t = i / 8
        z = -0.28 + t * 0.86
        wob = 0.012 * math.sin(t * math.tau * 1.5)
        shaft_pts.append((wob, wob * 0.6, z))
        shaft_r.append(0.026 + 0.006 * math.sin(t * math.pi))
    staff.append(loft("phw_staff_shaft", shaft_pts, shaft_r, wood_dark, col, sides=6))
    for z in (-0.16, 0.05, 0.32):
        staff.append(cylinder_along_z(f"phw_staff_ring_{z}", z, z + 0.028, 0.038, 0.038, gold, col, 6))
    # claws, opened wider so the gem reads from FPS distance
    for i in range(4):
        ang = i * math.tau / 4 + 0.4
        c, s = math.cos(ang), math.sin(ang)
        pts = [
            (c * 0.035, s * 0.035, 0.52),
            (c * 0.095, s * 0.095, 0.60),
            (c * 0.075, s * 0.075, 0.69),
            (c * 0.045, s * 0.045, 0.75),
        ]
        staff.append(loft(f"phw_staff_claw_{i}", pts, [0.012, 0.010, 0.008, 0.006], gold, col, sides=4))
    orb = octa("staff_orb", 0.095, fire, col, (0, 0, 0.755), (1, 1, 1.25))
    staff.append(orb)
    # crescent behind the orb
    crescent = loft(
        "phw_staff_crescent",
        [
            (-0.09, 0.01, 0.62),
            (-0.07, 0.02, 0.74),
            (0.0, 0.025, 0.80),
            (0.07, 0.02, 0.74),
            (0.09, 0.01, 0.62),
        ],
        0.008,
        gold,
        col,
        sides=4,
    )
    staff.append(crescent)
    parts["staff"] = parent_all("staff", staff, col)

    # ---------- SHIELD (face toward -Y, the camera side) ----------
    shield = []
    outline = [
        (0.00, 0.30),
        (0.11, 0.292),
        (0.20, 0.255),
        (0.245, 0.17),
        (0.235, 0.05),
        (0.19, -0.07),
        (0.125, -0.17),
        (0.055, -0.25),
        (0.00, -0.31),
    ]
    full = outline + [(-x, z) for x, z in reversed(outline[:-1])]
    bm = bmesh.new()
    front = []
    back = []
    for x, z in full:
        bulge = 0.018 * (1.0 - min(1.0, (abs(x) / 0.25) ** 2))
        front.append(bm.verts.new((x, -0.012 - bulge, z)))
        back.append(bm.verts.new((x * 0.96, 0.028, z * 0.97)))
    n = len(full)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((front[i], front[j], back[j], back[i]))
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    shield.append(finish_mesh(bm, "phw_shield_body", shield_wood, col))
    # darker center plank
    shield.append(box("phw_shield_plank", (0, -0.02, 0.0), (0.07, 0.02, 0.50), shield_wood_dark, col))
    # iron rim as a pipe along the outline, sitting on the edge
    rim_pts = []
    for x, z in full:
        rim_pts.append((x * 1.04, -0.01, z * 1.03 if z > -0.2 else z * 1.01))
    rim_pts.append(rim_pts[0])
    shield.append(loft("phw_shield_rim", rim_pts, 0.012, iron, col, sides=4))
    # boss
    shield.append(octa("phw_shield_boss", 0.07, iron, col, (0, -0.05, 0.03), (1.2, 0.5, 1.2)))
    # red field
    shield.append(box("phw_shield_field", (0, -0.03, 0.04), (0.16, 0.012, 0.20), red, col))
    # chevron in the shield plane (no tilt, or it reads as a face)
    shield.append(box("phw_shield_chev_l", (-0.032, -0.042, -0.02), (0.09, 0.012, 0.022), gold, col, rot=(0, 0, 0.6)))
    shield.append(box("phw_shield_chev_r", (0.032, -0.042, -0.02), (0.09, 0.012, 0.022), gold, col, rot=(0, 0, -0.6)))
    # crown, clearly above the boss
    shield.append(box("phw_shield_crown_band", (0, -0.046, 0.12), (0.12, 0.014, 0.02), gold, col))
    for i, x in enumerate((-0.04, 0.0, 0.04)):
        h = 0.055 if i == 1 else 0.038
        shield.append(loft(
            f"phw_shield_crown_{i}",
            [(x, -0.05, 0.13), (x, -0.05, 0.13 + h)],
            [0.014, 0.003],
            gold,
            col,
            sides=4,
        ))
    # rivets
    for x, z in ((-0.18, 0.20), (0.18, 0.20), (-0.16, -0.08), (0.16, -0.08), (0.0, -0.22)):
        shield.append(cylinder_along_z(f"phw_rivet_{x}_{z}", -0.01, 0.01, 0.012, 0.012, brass, col, 5))
        shield[-1].location = (x, -0.03, z)
        shield[-1].rotation_euler = (math.pi / 2, 0, 0)

    # ---------- ARRIÈRE (côté bras, +Y) : poignée, attaches, renforts ----------
    # coussinet de bras en cuir
    shield.append(box("phw_shield_arm_pad", (0.0, 0.042, 0.0), (0.20, 0.03, 0.26), leather_dark, col))
    # deux attaches qui relient la poignée à la planche
    for i, z in enumerate((-0.115, 0.115)):
        shield.append(box(f"phw_shield_strap_{i}", (0.0, 0.062, z), (0.13, 0.035, 0.045), leather, col))
    # poignée horizontale (axe X) + viroles
    shield.append(loft(
        "phw_shield_grip",
        [(-0.082, 0.088, 0.0), (0.082, 0.088, 0.0)],
        0.016,
        wood_dark,
        col,
        sides=6,
    ))
    for i, x in enumerate((-0.076, 0.076)):
        shield.append(loft(
            f"phw_shield_grip_ferrule_{i}",
            [(x - 0.008, 0.088, 0.0), (x + 0.008, 0.088, 0.0)],
            0.021,
            brass,
            col,
            sides=6,
        ))
    # renfort central en fer (mitton) et barre de maintien
    shield.append(octa("phw_shield_mitton", 0.055, iron, col, (0.0, 0.07, 0.0), (1.3, 0.5, 1.0)))
    shield.append(box("phw_shield_back_bar", (0.0, 0.055, 0.0), (0.035, 0.02, 0.40), iron, col))
    # clous du dos
    for x, z in ((-0.155, 0.17), (0.155, 0.17), (-0.14, -0.16), (0.14, -0.16)):
        shield.append(cylinder_along_z(f"phw_shield_back_nail_{x}_{z}", -0.012, 0.012, 0.010, 0.010, brass, col, 5))
        shield[-1].location = (x, 0.035, z)
        shield[-1].rotation_euler = (math.pi / 2, 0, 0)
    parts["shield"] = parent_all("shield", shield, col)

    # ---------- PICKAXE (beak toward +Y = forward in game) ----------
    pick = []
    pick.append(cylinder_along_z("phw_pick_shaft", -0.24, 0.36, 0.032, 0.024, wood, col, 6))
    pick.append(cylinder_along_z("phw_pick_grip", -0.14, 0.0, 0.036, 0.036, leather_dark, col, 6))
    pick.append(cylinder_along_z("phw_pick_pommel", -0.27, -0.23, 0.04, 0.036, wood_dark, col, 6))
    pick.append(cylinder_along_z("phw_pick_collar", 0.32, 0.39, 0.042, 0.046, iron, col, 6))
    # beak: curves forward (+Y) and down
    beak = [
        (0.0, 0.03, 0.40),
        (0.0, 0.10, 0.44),
        (0.0, 0.18, 0.42),
        (0.0, 0.24, 0.36),
        (0.0, 0.27, 0.30),
    ]
    pick.append(loft("phw_pick_beak", beak, [0.032, 0.028, 0.022, 0.014, 0.006], steel, col, sides=4, scale_y=0.65))
    # poll (flat hammer) toward -Y
    pick.append(box("phw_pick_poll_arm", (0, -0.08, 0.40), (0.045, 0.12, 0.04), iron, col))
    pick.append(box("phw_pick_poll", (0, -0.15, 0.385), (0.07, 0.03, 0.09), steel_dark, col))
    parts["pickaxe"] = parent_all("pickaxe", pick, col)

    # ---------- RAY STAFF ----------
    ray = []
    ray.append(cylinder_along_z("phw_ray_shaft", -0.28, 0.48, 0.030, 0.024, obsidian, col, 8))
    for i, z in enumerate((-0.18, 0.02, 0.28)):
        ray.append(cylinder_along_z(f"phw_ray_ring_{i}", z, z + 0.03, 0.04, 0.04, brass, col, 8))
    # focusing cage
    for i in range(4):
        ang = i * math.tau / 4
        c, s = math.cos(ang), math.sin(ang)
        pts = [
            (c * 0.03, s * 0.03, 0.46),
            (c * 0.07, s * 0.07, 0.54),
            (c * 0.05, s * 0.05, 0.66),
        ]
        ray.append(loft(f"phw_ray_fin_{i}", pts, [0.008, 0.012, 0.005], brass, col, sides=3))
    ray.append(octa("ray_orb", 0.05, crystal, col, (0, 0, 0.60), (0.85, 0.85, 1.7)))
    # tilted orbit ring via a lofted circle
    ring_pts = []
    for i in range(9):
        a = (i / 8) * math.tau
        ring_pts.append((math.cos(a) * 0.09, math.sin(a) * 0.045, 0.60 + math.sin(a) * 0.03))
    ray.append(loft("phw_ray_orbit", ring_pts, 0.006, gold, col, sides=4))
    parts["raystaff"] = parent_all("raystaff", ray, col)

    # ---------- BOW (vertical, belly +X, string -X) ----------
    bow = []
    limb = [
        (-0.02, 0.0, 0.40),
        (0.05, 0.0, 0.32),
        (0.13, 0.0, 0.16),
        (0.17, 0.0, 0.0),
        (0.13, 0.0, -0.16),
        (0.05, 0.0, -0.32),
        (-0.02, 0.0, -0.40),
    ]
    radii = [0.010, 0.014, 0.018, 0.022, 0.018, 0.014, 0.010]
    bow.append(loft("phw_bow_limb", limb, radii, wood, col, sides=4, scale_y=0.55))
    bow.append(cylinder_along_z("phw_bow_grip", -0.07, 0.07, 0.026, 0.026, leather_dark, col, 6))
    bow[-1].location = (0.17, 0, 0)
    bow[-1].rotation_euler = (0, math.pi / 2, 0)  # wrong axis, fix below after parent? set via matrix
    # grip was built along Z at origin then moved — rotation to lay it along the limb is unnecessary
    # if I rebuild the grip as a short box. Replace approach: leave cylinder, it sticks out. Rebuild.
    # I'll add a wrapped grip as a box instead and hide the bad cylinder by not using it.
    # (cylinder already appended — remove and replace)
    bad = bow.pop()
    bpy.data.objects.remove(bad, do_unlink=True)
    bow.append(box("phw_bow_grip", (0.17, 0, 0), (0.04, 0.03, 0.15), leather_dark, col))
    bow.append(loft(
        "phw_bow_string",
        [(-0.02, 0, 0.39), (-0.055, 0, 0.0), (-0.02, 0, -0.39)],
        0.004,
        string_mat,
        col,
        sides=3,
    ))
    bow.append(octa("phw_bow_nock_t", 0.014, horn, col, (-0.02, 0, 0.41), (1, 0.6, 1)))
    bow.append(octa("phw_bow_nock_b", 0.014, horn, col, (-0.02, 0, -0.41), (1, 0.6, 1)))
    parts["bow"] = parent_all("bow", bow, col)

    # ---------- BOOMERANG (in XZ, exports to Three XY) ----------
    boom_parts = []
    for sign, tag in ((-1, "L"), (1, "R")):
        pts = [
            (0.0, 0.0, -0.02),
            (sign * 0.05, 0.0, 0.02),
            (sign * 0.11, 0.0, 0.07),
            (sign * 0.16, 0.0, 0.13),
            (sign * 0.19, 0.0, 0.18),
        ]
        boom_parts.append(loft(
            f"phw_boom_arm_{tag}",
            pts,
            [0.022, 0.020, 0.016, 0.011, 0.005],
            boom,
            col,
            sides=4,
            scale_y=0.45,
        ))
        boom_parts.append(octa(f"phw_boom_tip_{tag}", 0.012, brass, col, (sign * 0.195, 0, 0.185), (1, 0.5, 1)))
    boom_parts.append(cylinder_along_z("phw_boom_grip", -0.012, 0.012, 0.028, 0.028, leather_dark, col, 6))
    boom_parts[-1].rotation_euler = (math.pi / 2, 0, 0)
    # red stripe
    boom_parts.append(box("phw_boom_stripe", (0.12, 0, 0.09), (0.04, 0.012, 0.018), red, col, rot=(0, 0.5, 0.6)))
    parts["boomerang"] = parent_all("boomerang", boom_parts, col)

    # ---------- ARROW along -Y so glTF Y-up puts the tip on Three.js +Z (lookAt) ----------
    arrow = []
    arrow.append(loft(
        "phw_arrow_shaft",
        [(0, 0.42, 0), (0, -0.36, 0)],
        0.012,
        wood,
        col,
        sides=5,
    ))
    arrow.append(loft("phw_arrow_tip", [(0, -0.34, 0), (0, -0.50, 0)], [0.028, 0.002], steel, col, sides=4))
    for i, ang in enumerate((0.0, math.pi / 2)):
        arrow.append(box(
            f"phw_arrow_fletch_{i}",
            (0, 0.32, 0),
            (0.006, 0.14, 0.07),
            fletch,
            col,
            rot=(ang, 0, 0),
        ))
    parts["arrow"] = parent_all("arrow", arrow, col)

    # ---------- EXCALIBUR (épée secrète de la forêt) ----------
    parts["excalibur"] = build_excalibur(col, blade_blue, gold, ruby, sapphire, steel_dark)

    # Plan de référence pour modéliser par-dessus (jamais exporté)
    add_reference_plane(col, REFERENCE_IMAGE)

    # Bake scale only (orb octahedra). Keep location so the gem spins on its own center.
    bpy.context.view_layer.update()
    for root in parts.values():
        kids = root.children_recursive if hasattr(root, "children_recursive") else root.children
        for child in kids:
            if child.type != "MESH":
                continue
            if child.scale.x == 1 and child.scale.y == 1 and child.scale.z == 1:
                continue
            child.data.transform(Matrix.Diagonal((*child.scale, 1.0)))
            child.scale = (1.0, 1.0, 1.0)
    bpy.context.view_layer.update()
    return parts


def export_glb(parts):
    os.makedirs(os.path.dirname(GLB_PATH), exist_ok=True)
    # selection
    for obj in bpy.data.objects:
        obj.select_set(False)
    roots = [parts[k] for k in ROOTS if k in parts]
    for root in roots:
        root.location = (0, 0, 0)
        root.rotation_euler = (0, 0, 0)
        root.select_set(True)
        for child in root.children:
            child.select_set(True)
            for g in child.children:
                g.select_set(True)
    bpy.context.view_layer.objects.active = roots[0]
    bpy.ops.export_scene.gltf(
        filepath=GLB_PATH,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
    )
    print("EXPORTED", GLB_PATH, os.path.getsize(GLB_PATH))


def present(parts):
    # lineup for the open viewport
    order = ["sword", "mace", "staff", "shield", "pickaxe", "raystaff", "bow", "boomerang", "arrow", "excalibur"]
    for i, name in enumerate(order):
        root = parts[name]
        root.location = ((i - 4.5) * 1.15, 0.0, 0.0)
        root.rotation_euler = (0, 0, 0)
    # le plan de référence se place derrière Excalibur
    ref_plane = bpy.data.objects.get("phw_reference_plane")
    if ref_plane is not None:
        ref_plane.location = (parts["excalibur"].location.x, 0.62, 0.42)
    # turn pickaxe and bow so the interesting side faces the default camera (-Y)
    parts["pickaxe"].rotation_euler = (0, 0, math.pi)
    parts["bow"].rotation_euler = (0, 0, math.pi)
    for obj in bpy.data.objects:
        obj.select_set(False)

    world = bpy.context.scene.world
    if world is None:
        world = bpy.data.worlds.new("World")
        bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.045, 0.05, 0.06, 1.0)
        bg.inputs[1].default_value = 1.0

    light = bpy.data.objects.get("Light")
    if light:
        light.location = (2.5, -4.0, 6.0)
        light.data.energy = 250
        light.data.color = (1.0, 0.95, 0.88)

    # fill light
    fill = bpy.data.objects.get("phw_fill")
    if fill is None:
        data = bpy.data.lights.new("phw_fill", "POINT")
        fill = bpy.data.objects.new("phw_fill", data)
        bpy.context.scene.collection.objects.link(fill)
    fill.location = (-2.0, -3.0, 2.5)
    fill.data.energy = 80
    fill.data.color = (0.7, 0.8, 1.0)

    for window in bpy.context.window_manager.windows:
        for area in window.screen.areas:
            if area.type != "VIEW_3D":
                continue
            space = area.spaces.active
            space.shading.type = "SOLID"
            space.shading.color_type = "MATERIAL"
            space.shading.light = "STUDIO"
            space.overlay.show_wireframes = False
            space.overlay.show_extras = True
            region = next(r for r in area.regions if r.type == "WINDOW")
            with bpy.context.temp_override(window=window, area=area, region=region):
                bpy.ops.view3d.view_all(center=True)
    os.makedirs(os.path.dirname(BLEND_PATH), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
    print("SAVED", BLEND_PATH)


if __name__ == "__main__":
    parts = build()
    export_glb(parts)
    present(parts)
    print("DONE", ", ".join(parts.keys()))
