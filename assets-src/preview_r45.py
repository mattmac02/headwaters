# Preview lineup for R4 mill + R5 season assets (Cycles CPU).
import bpy, math, os, sys
from mathutils import Vector
MODELS = sys.argv[sys.argv.index("--") + 1]
OUT = sys.argv[sys.argv.index("--") + 2]
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete()
bpy.ops.mesh.primitive_plane_add(size=70, location=(0, 0, -0.01))
ground = bpy.context.active_object
gm = bpy.data.materials.new("Ground"); gm.use_nodes = True
gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.32, 0.45, 0.20, 1)
ground.data.materials.append(gm)
def place(name, x, y, scale=1.0, rotz=0.0, z=0.0):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS, name + ".glb"))
    for o in [o for o in bpy.data.objects if o not in before]:
        if o.parent is None:
            o.location = (o.location.x*scale + x, o.location.y*scale + y, o.location.z*scale + z)
            o.scale = (o.scale.x*scale, o.scale.y*scale, o.scale.z*scale)
            o.rotation_euler.z += rotz
place("mill", -4.6, 2.4, 1.0, 0.5)
place("wheel", 0.6, 1.6, 1.0, 0.5, z=1.95)
place("flume", 3.6, 2.6, 0.9, 0.9, z=0.9)
place("gauge", 6.4, 1.8, 1.0, 0.4)
place("gauge-float", 6.4, 0.6, 1.0, 0, z=0.25)
place("sack", -7.6, 0.2, 1.1); place("sack", -6.7, -0.3, 0.95, 0.8)
place("barrel", -5.7, 0.1, 1.1); place("barrel", -4.9, -0.5, 1.0, 0.5)
place("pea", -2.6, -0.6, 1.15); place("tomato", -0.9, -0.7, 1.15)
place("cabbage", 0.8, -0.8, 1.5)
place("sign-peas", 2.6, -0.7, 1.1); place("sign-tomatoes", 4.5, -0.7, 1.1)
place("sign-cabbage", 6.5, -0.8, 1.1)
place("snowdrift", -3.4, -3.0, 1.3); place("leafpile", 0.4, -3.1, 1.4)
bpy.ops.object.light_add(type='SUN', location=(-8, -6, 12))
sun = bpy.context.active_object
sun.data.energy = 4.5; sun.data.color = (1.0, 0.82, 0.62)
sun.rotation_euler = (math.radians(52), math.radians(18), math.radians(-38))
world = bpy.data.worlds["World"]; world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs[0].default_value = (0.55, 0.68, 0.80, 1); bg.inputs[1].default_value = 0.55
bpy.ops.object.camera_add(location=(0.2, -25.0, 11.5))
cam = bpy.context.active_object
direction = Vector((0.2, 0.4, 0.9)) - cam.location
cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
bpy.context.scene.camera = cam
scene = bpy.context.scene
scene.render.engine = 'CYCLES'; scene.cycles.samples = 48; scene.cycles.device = 'CPU'
scene.render.resolution_x = 1400; scene.render.resolution_y = 800
scene.render.filepath = OUT
scene.view_settings.view_transform = 'Standard'
bpy.ops.render.render(write_still=True)
print("PREVIEW DONE", OUT)
