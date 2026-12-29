# Headwaters Blender texture generation.
# Ground diffuse/normal, HUD wood plank diffuse, and the equirect
# environment are all generated in Blender (procedural shaders baked
# with Cycles, environment rendered from a Blender scene).
# Run: blender -b --python gen_textures.py -- <tex_dir> <models_dir>
import bpy, math, os, sys, random

TEX = sys.argv[sys.argv.index("--") + 1]
MODELS = sys.argv[sys.argv.index("--") + 2]
os.makedirs(TEX, exist_ok=True)

def reset():
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete()

def bake_plane(material, size, filepath, bake_type='EMIT'):
    reset()
    bpy.ops.mesh.primitive_plane_add(size=2, location=(0, 0, 0))
    plane = bpy.context.active_object
    plane.data.materials.append(material)
    img = bpy.data.images.new("BakeTarget", size, size, alpha=False)
    node = material.node_tree.nodes.new('ShaderNodeTexImage')
    node.image = img
    material.node_tree.nodes.active = node
    node.select = True
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 4
    scene.cycles.device = 'CPU'
    bpy.ops.object.bake(type=bake_type, use_clear=True)
    img.filepath_raw = filepath
    img.file_format = 'JPEG'
    img.save()
    bpy.data.images.remove(img)
    material.node_tree.nodes.remove(node)
    print("BAKED", filepath)

def node(mat, type, x, y):
    n = mat.node_tree.nodes.new(type)
    n.location = (x, y)
    return n

def link(mat, a, ao, b, bi):
    mat.node_tree.links.new(a.outputs[ao], b.inputs[bi])

# ------------------------------------------------------------ ground
def ground_material(height_only=False):
    m = bpy.data.materials.new("GroundBake" + ("H" if height_only else ""))
    m.use_nodes = True
    nt = m.node_tree
    out = nt.nodes["Material Output"]
    emit = node(m, 'ShaderNodeEmission', 600, 0)
    link(m, emit, 'Emission', out, 'Surface')
    coord = node(m, 'ShaderNodeTexCoord', -900, 0)
    # tileable-ish noise via 4D w offset is not seamless; use mirrored
    # mapping scale and rely on repeat wrap with soft contrast detail.
    noise1 = node(m, 'ShaderNodeTexNoise', -650, 200)
    noise1.inputs['Scale'].default_value = 6.0
    noise1.inputs['Detail'].default_value = 6.0
    noise1.inputs['Roughness'].default_value = 0.75
    link(m, coord, 'UV', noise1, 'Vector')
    noise2 = node(m, 'ShaderNodeTexNoise', -650, -150)
    noise2.inputs['Scale'].default_value = 26.0
    noise2.inputs['Detail'].default_value = 5.0
    link(m, coord, 'UV', noise2, 'Vector')
    vor = node(m, 'ShaderNodeTexVoronoi', -650, -420)
    vor.inputs['Scale'].default_value = 34.0
    link(m, coord, 'UV', vor, 'Vector')
    if height_only:
        mix = node(m, 'ShaderNodeMixRGB', 100, 0)
        mix.blend_type = 'MULTIPLY'; mix.inputs[0].default_value = 0.55
        link(m, noise1, 'Fac', mix, 1)
        link(m, noise2, 'Fac', mix, 2)
        link(m, mix, 'Color', emit, 'Color')
        return m
    ramp = node(m, 'ShaderNodeValToRGB', -350, 200)
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (0.15, 0.23, 0.09, 1)
    ramp.color_ramp.elements[1].position = 0.75
    ramp.color_ramp.elements[1].color = (0.33, 0.43, 0.19, 1)
    link(m, noise1, 'Fac', ramp, 'Fac')
    # soil patches
    ramp2 = node(m, 'ShaderNodeValToRGB', -350, -150)
    ramp2.color_ramp.elements[0].position = 0.42
    ramp2.color_ramp.elements[0].color = (0, 0, 0, 1)
    ramp2.color_ramp.elements[1].position = 0.62
    ramp2.color_ramp.elements[1].color = (1, 1, 1, 1)
    link(m, noise2, 'Fac', ramp2, 'Fac')
    mix = node(m, 'ShaderNodeMixRGB', 0, 80)
    mix.inputs[2].default_value = (0.27, 0.19, 0.11, 1)
    link(m, ramp2, 'Color', mix, 0)
    link(m, ramp, 'Color', mix, 1)
    # speckle detail multiply
    mix2 = node(m, 'ShaderNodeMixRGB', 300, 0)
    mix2.blend_type = 'MULTIPLY'; mix2.inputs[0].default_value = 0.35
    link(m, mix, 'Color', mix2, 1)
    link(m, vor, 'Distance', mix2, 2)
    link(m, mix2, 'Color', emit, 'Color')
    return m

def normal_from_height(height_path, normal_path, strength=2.2):
    img = bpy.data.images.load(height_path)
    w, h = img.size
    px = list(img.pixels)  # RGBA float, bottom-up
    def lum(x, y):
        x %= w; y %= h
        i = (y*w + x)*4
        return (px[i] + px[i+1] + px[i+2]) / 3
    out = bpy.data.images.new("NormalBake", w, h, alpha=False)
    opx = [0.0] * (w*h*4)
    for y in range(h):
        for x in range(w):
            dx = (lum(x+1, y) - lum(x-1, y)) * strength
            dy = (lum(x, y+1) - lum(x, y-1)) * strength
            inv = 1.0 / math.sqrt(dx*dx + dy*dy + 1.0)
            i = (y*w + x)*4
            opx[i] = (-dx*inv)*0.5 + 0.5
            opx[i+1] = (-dy*inv)*0.5 + 0.5
            opx[i+2] = inv*0.5 + 0.5
            opx[i+3] = 1.0
    out.pixels = opx
    out.filepath_raw = normal_path
    out.file_format = 'JPEG'
    out.save()
    print("NORMAL", normal_path)

# ------------------------------------------------------------ HUD wood
def wood_material():
    m = bpy.data.materials.new("WoodBake")
    m.use_nodes = True
    nt = m.node_tree
    out = nt.nodes["Material Output"]
    emit = node(m, 'ShaderNodeEmission', 700, 0)
    link(m, emit, 'Emission', out, 'Surface')
    coord = node(m, 'ShaderNodeTexCoord', -1000, 0)
    mapping = node(m, 'ShaderNodeMapping', -820, 0)
    mapping.inputs['Scale'].default_value = (1.0, 3.0, 1.0)
    link(m, coord, 'UV', mapping, 'Vector')
    # grain: stretched noise
    grain = node(m, 'ShaderNodeTexNoise', -600, 220)
    grain.inputs['Scale'].default_value = 5.0
    grain.inputs['Detail'].default_value = 7.0
    grain.inputs['Roughness'].default_value = 0.8
    gmap = node(m, 'ShaderNodeMapping', -820, 220)
    gmap.inputs['Scale'].default_value = (2.0, 26.0, 1.0)
    link(m, coord, 'UV', gmap, 'Vector')
    link(m, gmap, 'Vector', grain, 'Vector')
    ramp = node(m, 'ShaderNodeValToRGB', -320, 220)
    ramp.color_ramp.elements[0].position = 0.3
    ramp.color_ramp.elements[0].color = (0.13, 0.075, 0.04, 1)
    ramp.color_ramp.elements[1].position = 0.72
    ramp.color_ramp.elements[1].color = (0.30, 0.18, 0.09, 1)
    link(m, grain, 'Fac', ramp, 'Fac')
    # plank seams: brick texture rows
    brick = node(m, 'ShaderNodeTexBrick', -600, -180)
    brick.inputs['Scale'].default_value = 1.0
    brick.inputs['Mortar Size'].default_value = 0.012
    brick.inputs['Brick Width'].default_value = 1.0
    brick.inputs['Row Height'].default_value = 0.125
    brick.offset = 0.0
    link(m, coord, 'UV', brick, 'Vector')
    mix = node(m, 'ShaderNodeMixRGB', 100, 60)
    mix.blend_type = 'MULTIPLY'; mix.inputs[0].default_value = 0.85
    link(m, ramp, 'Color', mix, 1)
    # mortar darkening: invert brick fac
    inv = node(m, 'ShaderNodeInvert', -150, -180)
    link(m, brick, 'Fac', inv, 'Color')
    ramp3 = node(m, 'ShaderNodeValToRGB', 0, -180)
    ramp3.color_ramp.elements[0].position = 0.0
    ramp3.color_ramp.elements[0].color = (0.12, 0.09, 0.06, 1)
    ramp3.color_ramp.elements[1].position = 0.25
    ramp3.color_ramp.elements[1].color = (1, 1, 1, 1)
    link(m, inv, 'Color', ramp3, 'Fac')
    link(m, ramp3, 'Color', mix, 2)
    link(m, mix, 'Color', emit, 'Color')
    return m

# ------------------------------------------------------------ environment
def render_env(filepath):
    reset()
    # ring of generated pines and ridges around the camera
    rng = random.Random(42)
    for i in range(26):
        a = i / 26 * math.tau + rng.uniform(-0.08, 0.08)
        rad = rng.uniform(26, 40)
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS, "pine.glb"))
        s = rng.uniform(3.2, 5.2)
        for o in bpy.data.objects:
            if o not in before and o.parent is None:
                o.location = (math.cos(a)*rad, math.sin(a)*rad, -1.5)
                o.scale = (s, s, s)
                o.rotation_euler.z = rng.uniform(0, math.tau)
    for i in range(9):
        a = i / 9 * math.tau + 0.4
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS, "ridge.glb"))
        for o in bpy.data.objects:
            if o not in before and o.parent is None:
                o.location = (math.cos(a)*95, math.sin(a)*95, -4)
                o.scale = (55, 55, rng.uniform(22, 34))
    bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, -1.6))
    ground = bpy.context.active_object
    gm = bpy.data.materials.new("EnvGround"); gm.use_nodes = True
    gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.30, 0.42, 0.20, 1)
    ground.data.materials.append(gm)
    # golden hour world: gradient + sun glow
    world = bpy.data.worlds["World"]; world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld'); out.location = (600, 0)
    bg = nt.nodes.new('ShaderNodeBackground'); bg.location = (380, 0)
    bg.inputs['Strength'].default_value = 0.9
    ramp = nt.nodes.new('ShaderNodeValToRGB'); ramp.location = (80, 120)
    ramp.color_ramp.elements[0].position = 0.42
    ramp.color_ramp.elements[0].color = (0.98, 0.72, 0.45, 1)
    ramp.color_ramp.elements[1].position = 0.72
    ramp.color_ramp.elements[1].color = (0.35, 0.52, 0.72, 1)
    sep = nt.nodes.new('ShaderNodeSeparateXYZ'); sep.location = (-140, 120)
    coord = nt.nodes.new('ShaderNodeTexCoord'); coord.location = (-340, 120)
    nt.links.new(coord.outputs['Normal'], sep.inputs['Vector'])
    mr = nt.nodes.new('ShaderNodeMapRange'); mr.location = (-40, 120)
    mr.inputs['From Min'].default_value = -1.0
    mr.inputs['From Max'].default_value = 1.0
    nt.links.new(sep.outputs['Z'], mr.inputs['Value'])
    nt.links.new(mr.outputs['Result'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bg.inputs['Color'])
    nt.links.new(bg.outputs['Background'], out.inputs['Surface'])
    bpy.ops.object.light_add(type='SUN', location=(-30, -42, 26))
    sun = bpy.context.active_object
    sun.data.energy = 3.2
    sun.data.color = (1.0, 0.80, 0.58)
    sun.rotation_euler = (math.radians(58), math.radians(14), math.radians(-36))
    bpy.ops.object.camera_add(location=(0, 0, 2.2), rotation=(math.pi/2, 0, 0))
    cam = bpy.context.active_object
    cam.data.type = 'PANO'
    cam.data.panorama_type = 'EQUIRECTANGULAR'
    bpy.context.scene.camera = cam
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.cycles.device = 'CPU'
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 512
    scene.render.filepath = filepath
    scene.view_settings.view_transform = 'Standard'
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.image_settings.quality = 88
    bpy.ops.render.render(write_still=True)
    print("ENV DONE", filepath)

bake_plane(ground_material(False), 512, os.path.join(TEX, "blender_ground_diff.jpg"))
bake_plane(ground_material(True), 512, os.path.join(TEX, "_ground_height.jpg"))
normal_from_height(os.path.join(TEX, "_ground_height.jpg"),
                   os.path.join(TEX, "blender_ground_nor.jpg"))
os.remove(os.path.join(TEX, "_ground_height.jpg"))
bake_plane(wood_material(), 512, os.path.join(TEX, "blender_wood.jpg"))
render_env(os.path.join(TEX, "blender_env.jpg"))
print("TEXTURES DONE")
