"""Vue de modélisation : Excalibur devant son image de référence (plan de fond)."""
import bpy
import math
from mathutils import Euler

ARMS = ["sword", "mace", "staff", "shield", "pickaxe", "raystaff", "bow", "boomerang", "arrow"]
EXC = "excalibur"

exc = bpy.data.objects.get(EXC)
if exc is None:
    raise RuntimeError("excalibur absent — lance d'abord build_ph_weapons.py")

# Excalibur au centre, les autres masquées
exc.location = (0.0, 0.0, 0.0)
for name in ARMS:
    obj = bpy.data.objects.get(name)
    if obj:
        obj.hide_viewport = True

ref = bpy.data.objects.get("phw_reference_plane")
if ref is not None:
    ref.hide_viewport = False
    ref.location = (0.0, 0.62, 0.42)

for win in bpy.context.window_manager.windows:
    for area in win.screen.areas:
        if area.type != "VIEW_3D":
            continue
        space = area.spaces.active
        space.shading.type = "MATERIAL"
        space.shading.use_scene_lights = True
        space.shading.use_scene_world = True
        space.lens = 60
        r3d = space.region_3d
        r3d.view_perspective = "PERSP"
        r3d.view_location = (0.0, 0.0, 0.35)
        r3d.view_distance = 2.0
        r3d.view_rotation = Euler((math.radians(90), 0.0, 0.0), "XYZ").to_quaternion()

for obj in bpy.data.objects:
    obj.select_set(False)

bpy.ops.wm.save_mainfile()
print("FOCUS_REFERENCE_OK")