"""Rend Excalibur devant son image de référence (vérification du mesh, headless)."""
import os
import runpy

import bpy
import math
from mathutils import Vector  # noqa: F401

ROOT = r"C:\Users\Utilisateur\Desktop\trigortech\princehouse"

# 1. (re)construit toutes les armes + le plan de référence
runpy.run_path(os.path.join(ROOT, "tools", "build_ph_weapons.py"), run_name="__main__")

ARMS = ["sword", "mace", "staff", "shield", "pickaxe", "raystaff", "bow", "boomerang", "arrow"]
for name in ARMS:
    obj = bpy.data.objects.get(name)
    if obj:
        # hide_render sur le parent ne masque pas ses enfants : on descend l'arbre
        for child in [obj, *obj.children_recursive]:
            child.hide_viewport = True
            child.hide_render = True

exc = bpy.data.objects["excalibur"]
exc.location = (0.0, 0.0, 0.0)
exc.rotation_euler = (0, 0, 0)

ref = bpy.data.objects.get("phw_reference_plane")
if ref is not None:
    # comparaison côte à côte : mesh à gauche, référence à droite
    ref.location = (0.95, 0.0, 0.40)
    ref.scale = (0.94, 1.0, 0.94)
    ref.hide_render = False

exc.location = (-0.55, 0.0, 0.02)

scene = bpy.context.scene
cam = bpy.data.objects["Camera"]
cam.location = (0.2, -5.2, 0.40)
target = Vector((0.2, 0.0, 0.40))
cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
cam.data.lens = 60
scene.camera = cam

# lumière d'appoint pour lire l'or et l'acier
key = bpy.data.objects.get("Light")
if key:
    key.data.type = "SUN"
    key.data.energy = 4.0
    key.rotation_euler = (math.radians(55), 0, math.radians(35))

scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in {
    item.identifier for item in scene.render.bl_rna.properties["engine"].enum_items
} else "BLENDER_EEVEE"
scene.render.resolution_x = 700
scene.render.resolution_y = 1000
scene.render.resolution_percentage = 100
scene.render.film_transparent = False

out = os.path.join(ROOT, "tools", "weapon_previews", "excalibur_build.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
scene.render.filepath = out
scene.render.image_settings.file_format = "PNG"
bpy.ops.render.render(write_still=True)
print("EXC_RENDER", out, os.path.getsize(out) if os.path.exists(out) else "MISSING")