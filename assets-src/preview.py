# Preview lineup render of the generated Headwaters assets (Cycles CPU).
import bpy, math, os, sys
from mathutils import Vector

MODELS = sys.argv[sys.argv.index("--") + 1]
OUT = sys.argv[sys.argv.index("--") + 2]

bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete()

# ground
bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, -0.01))
ground = bpy.context.active_object
gm = bpy.data.materials.new("Ground"); gm.use_nodes = True
gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.32, 0.45, 0.20, 1)
ground.data.materials.append(gm)

def place(name, x, y, scale=1.0, rotz=0.0):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS, name + ".glb"))
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        if o.parent is None:
            o.location = (o.location.x*scale + x, o.location.y*scale + y, o.location.z*scale)
            o.scale = (o.scale.x*scale, o.scale.y*scale, o.scale.z*scale)
            o.rotation_euler.z += rotz
    return new

place("pine", -6.5, 1.5, 1.6)
place("pine", -4.2, 2.2, 1.15, 1.2)
place("bush", -2.2, 0.6, 1.3)
place("rock", -0.4, 0.8, 1.8, 0.6)
place("log", 1.8, 0.9, 1.0, 0.4)
place("stump", 3.6, 0.7, 1.4)
place("sign-carrots", 5.2, 0.9, 1.2)
place("sign-pumpkins", 7.0, 0.9, 1.2)
place("grass", -3.4, -1.2, 2.2)
place("grass", -2.4, -1.5, 1.8, 2.0)
place("flower", -1.2, -1.3, 2.0)
place("reed", 0.2, -1.4, 1.3)
place("soil", 2.6, -1.6, 1.6)
place("ridge", 6.2, -2.2, 2.6)

# sun + sky
bpy.ops.object.light_add(type='SUN', location=(-8, -6, 12))
sun = bpy.context.active_object
sun.data.energy = 4.5
sun.data.color = (1.0, 0.82, 0.62)
sun.rotation_euler = (math.radians(52), math.radians(18), math.radians(-38))
world = bpy.data.worlds["World"]; world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs[0].default_value = (0.55, 0.68, 0.80, 1)
bg.inputs[1].default_value = 0.55

bpy.ops.object.camera_add(location=(0.4, -16.5, 7.5))
cam = bpy.context.active_object
direction = Vector((0.4, 0.2, 0.9)) - cam.location
cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
bpy.context.scene.camera = cam

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 48
scene.cycles.device = 'CPU'
scene.render.resolution_x = 1280
scene.render.resolution_y = 720
scene.render.filepath = OUT
scene.view_settings.view_transform = 'Standard'
bpy.ops.render.render(write_still=True)
print("PREVIEW DONE", OUT)
