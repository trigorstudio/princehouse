import bpy, math
from mathutils import Euler
for window in bpy.context.window_manager.windows:
    for area in window.screen.areas:
        if area.type != "VIEW_3D":
            continue
        space = area.spaces.active
        space.shading.type = "SOLID"
        space.shading.color_type = "MATERIAL"
        space.shading.light = "MATCAP" if False else "STUDIO"
        space.shading.studio_light = "basic.sl"
        space.shading.show_shadows = False
        space.shading.show_cavity = True
        space.overlay.show_wireframes = False
        space.overlay.show_floor = False
        space.overlay.show_axis_x = False
        space.overlay.show_axis_y = False
        space.overlay.show_cursor = False
        space.overlay.show_relationship_lines = False
        r3d = space.region_3d
        r3d.view_perspective = "PERSP"
        r3d.view_location = (0.0, 0.0, 0.22)
        r3d.view_distance = 5.0
        r3d.view_rotation = Euler((math.radians(84), 0.0, 0.0), "XYZ").to_quaternion()
for o in bpy.data.objects:
    o.select_set(False)
bpy.ops.wm.save_mainfile()
print("FRAMED")
