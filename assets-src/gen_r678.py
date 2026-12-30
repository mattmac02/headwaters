# Headwaters R6-R8 Blender assets: sluice gate, sandbag wall, wooden
# aqueduct, forecast signpost, rainbow. Same stylized-clean PBR language
# as gen_assets.py. Run:
#   blender -b --python gen_r678.py -- <output_models_dir>
#   blender -b --python gen_r678.py -- preview <models_dir> <png>
import bpy, math, os, random, sys
from mathutils import Vector

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["."]
PREVIEW = ARGS and ARGS[0] == "preview"
OUT = ARGS[1] if PREVIEW else ARGS[0]
os.makedirs(OUT, exist_ok=True)

MATS = {}
def mat(name, rgb, rough=0.92, metal=0.0, alpha=1.0, emission=0.0):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (rgb[0], rgb[1], rgb[2], alpha)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        m.surface_render_method = 'BLENDED' if hasattr(m, 'surface_render_method') else m.surface_render_method
    if emission:
        for key in ("Emission Color", "Emission"):
            if key in bsdf.inputs:
                bsdf.inputs[key].default_value = (rgb[0], rgb[1], rgb[2], 1.0); break
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emission
    MATS[name] = m
    return m

WOOD   = mat("SignWood",   (0.42, 0.27, 0.14))
TIMBER = mat("TimberDark", (0.32, 0.20, 0.11))
MILLW  = mat("MillWood",   (0.52, 0.36, 0.20))
SACK   = mat("SackCloth",  (0.42, 0.33, 0.20), 0.98)
IRON   = mat("IronBand",   (0.18, 0.17, 0.16), 0.55, metal=0.65)
BRASS  = mat("BrassPin",   (0.72, 0.53, 0.24), 0.45, metal=0.7)
TEAL   = mat("GaugeTeal",  (0.10, 0.48, 0.44), 0.65)
CREAM  = mat("Cream",      (0.92, 0.86, 0.70), 0.85)
GATEW  = mat("GateWood",   (0.46, 0.30, 0.16), 0.9)
AQUAW  = mat("AqueductWater", (0.08, 0.55, 0.52), 0.25, emission=0.35)

def reset():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete()
    for block in (bpy.data.meshes, bpy.data.curves):
        for item in list(block):
            if item.users == 0: block.remove(item)

def finish(obj, material, smooth=False, vcolor=None):
    if material: obj.data.materials.append(material)
    for p in obj.data.polygons: p.use_smooth = smooth
    if vcolor:
        layer = obj.data.color_attributes.new(name="Col", type='FLOAT_COLOR', domain='POINT')
        for i, v in enumerate(obj.data.vertices):
            c = vcolor(v.co.x, v.co.y, v.co.z)
            layer.data[i].color = (c[0], c[1], c[2], 1.0)
    return obj

def jitter(obj, amt, seed=0):
    r = random.Random(seed); cache = {}
    for v in obj.data.vertices:
        key = (round(v.co.x,3), round(v.co.y,3), round(v.co.z,3))
        if key not in cache:
            cache[key] = tuple(r.uniform(-amt, amt) for _ in range(3))
        d = cache[key]
        v.co.x += d[0]; v.co.y += d[1]; v.co.z += d[2]
    return obj

def apply_transform(obj):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.select_set(False)
    return obj

def box(name, size, loc, rot=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(location=loc, rotation=rot)
    o = bpy.context.active_object; o.name = name
    o.dimensions = size
    return apply_transform(o)

def cylinder(name, r1, r2, depth, loc, verts=9, rot=(0,0,0)):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object; o.name = name
    return apply_transform(o)

def ico(name, radius, loc, scale=(1,1,1), subdiv=1):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdiv, radius=radius, location=loc)
    o = bpy.context.active_object; o.name = name; o.scale = scale
    return apply_transform(o)

def join_by_material(objects):
    groups = {}
    for o in objects:
        key = o.data.materials[0].name if o.data.materials else "none"
        groups.setdefault(key, []).append(o)
    result = []
    for key, objs in groups.items():
        if len(objs) == 1:
            result.append(objs[0]); continue
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs: o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.join()
        result.append(bpy.context.active_object)
    return result

def export(name, objects):
    objects = join_by_material(objects)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects: o.select_set(True)
    path = os.path.join(OUT, name + ".glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB',
        use_selection=True, export_apply=True, export_yup=True)
    tris = sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in objects)
    print(f"ASSET {name}: {len(objects)} meshes, {tris} tris, {os.path.getsize(path)} bytes")

def wood_vc(seed=0):
    def fn(x, y, z):
        n = 0.86 + 0.22 * abs(math.sin(x*3.1 + z*7.0 + seed))
        return (n, n*0.96, n*0.9)
    return fn

# ---------------------------------------------------------------- sluice
def build_sluice():
    reset(); objs = []
    for sx in (-1.5, 1.5):
        post = box("Post", (0.3, 0.46, 2.3), (sx, 0, 1.15))
        objs.append(finish(post, TIMBER, vcolor=wood_vc(sx)))
        cap = box("PostCap", (0.42, 0.56, 0.14), (sx, 0, 2.36))
        objs.append(finish(cap, WOOD))
        foot = box("Foot", (0.55, 0.9, 0.22), (sx, 0, 0.11))
        objs.append(finish(foot, TIMBER))
        brace = box("Brace", (0.14, 0.14, 1.5), (sx, -0.55, 0.75), rot=(0.72, 0, 0))
        objs.append(finish(brace, TIMBER))
    beam = box("Beam", (3.5, 0.34, 0.3), (0, 0, 2.18))
    objs.append(finish(beam, WOOD, vcolor=wood_vc(3)))
    # gate panel: unique material so it stays its own mesh and can rise
    panel = box("GatePanel", (2.72, 0.16, 1.42), (0, 0, 0.78))
    def panel_vc(x, y, z):
        slat = 0.82 + 0.3 * abs(math.sin(z * 8.8))
        grain = 0.9 + 0.18 * abs(math.sin(x * 9.0 + z * 2.0))
        n = slat * grain
        return (n, n*0.95, n*0.88)
    objs.append(finish(panel, GATEW, vcolor=panel_vc))
    for sx in (-1.05, 1.05):
        strap = box("Strap", (0.16, 0.2, 1.3), (sx, 0, 0.78))
        objs.append(finish(strap, IRON))
    # lifting screw and hand wheel on top
    screw = cylinder("Screw", 0.055, 0.055, 0.85, (0, 0, 2.55), verts=8)
    objs.append(finish(screw, IRON))
    for k in range(8):
        a = k / 8 * math.tau
        seg = box("WheelSeg", (0.34, 0.07, 0.07),
                  (math.cos(a)*0.42, 0, 2.95 + math.sin(a)*0.42), rot=(0, -a, 0))
        objs.append(finish(seg, WOOD))
    for k in range(4):
        a = k / 4 * math.tau + 0.4
        spoke = box("Spoke", (0.8, 0.055, 0.055), (0, 0, 2.95), rot=(0, -a, 0))
        objs.append(finish(spoke, TIMBER))
    hub = cylinder("Hub", 0.11, 0.11, 0.16, (0, 0, 2.95), verts=8, rot=(math.pi/2, 0, 0))
    objs.append(finish(hub, BRASS))
    export("sluice", objs)

# ---------------------------------------------------------------- sandbag wall
def build_sandwall():
    reset(); objs = []
    r = random.Random(4242)
    rows = [(0.24, 7, 0.0), (0.60, 6, 0.26), (0.93, 5, 0.0)]
    for ri, (z, count, off) in enumerate(rows):
        for k in range(count):
            x = -1.65 + (k + 0.5) * (3.3 / count) + off * 0.4
            arc = 0.34 * math.sin((x / 1.8) * math.pi * 0.5)
            bag = ico("Bag", 1.0, (x, arc, z), scale=(0.34, 0.27, 0.20), subdiv=2)
            jitter(bag, 0.02, 100 + ri*20 + k)
            tone = 0.88 + r.random() * 0.24
            objs.append(finish(bag, SACK, smooth=True,
                vcolor=lambda x,y,z,t=tone: (t, t*0.97, t*0.9)))
    export("sandwall", objs)

# ---------------------------------------------------------------- aqueduct
def build_aqueduct():
    reset(); objs = []
    # trough runs along X, 7 long, bed at z 1.5
    bed = box("TroughBed", (7.0, 0.78, 0.14), (0, 0, 1.5))
    objs.append(finish(bed, MILLW, vcolor=wood_vc(7)))
    for sy in (-0.38, 0.38):
        rail = box("TroughRail", (7.0, 0.12, 0.46), (0, sy, 1.72))
        objs.append(finish(rail, WOOD, vcolor=wood_vc(sy*10)))
    for k in range(7):
        x = -3.0 + k * 1.0
        strap = box("TroughStrap", (0.1, 0.92, 0.5), (x, 0, 1.68))
        objs.append(finish(strap, IRON))
    for x in (-3.1, -1.05, 1.05, 3.1):
        for sy in (-0.34, 0.34):
            post = box("Post", (0.2, 0.2, 1.55), (x, sy, 0.78))
            objs.append(finish(post, TIMBER, vcolor=wood_vc(x)))
        cross = box("Crossbar", (0.14, 1.0, 0.14), (x, 0, 1.38))
        objs.append(finish(cross, TIMBER))
        for sgn in (-1, 1):
            brace = box("Brace", (0.11, 0.11, 1.35), (x, sgn*0.18, 0.72),
                        rot=(sgn*0.5, 0, 0))
            objs.append(finish(brace, TIMBER))
    # water strip and travelling beads: unique materials, animated in game
    strip = box("WaterStrip", (6.86, 0.56, 0.08), (0, 0, 1.78))
    objs.append(finish(strip, AQUAW))
    for k in range(6):
        bead_mat = mat("AquaBead%d" % k, (0.08, 0.55, 0.52), 0.2, emission=0.5)
        bead = ico("WaterBead%d" % k, 1.0, (-2.9 + k*1.16, 0, 1.85),
                   scale=(0.3, 0.2, 0.07), subdiv=1)
        objs.append(finish(bead, bead_mat, smooth=True))
    export("aqueduct", objs)

# ---------------------------------------------------------------- forecast sign
def build_forecast_sign():
    reset(); objs = []
    post = cylinder("Post", 0.11, 0.085, 2.7, (0, 0, 1.35), verts=8)
    objs.append(finish(post, TIMBER, vcolor=wood_vc(5)))
    base = ico("BaseStone", 1.0, (0, 0, 0.1), scale=(0.42, 0.42, 0.2), subdiv=1)
    jitter(base, 0.03, 9)
    objs.append(finish(base, mat("StoneBase", (0.45, 0.43, 0.40), 0.96)))
    boards = [(0.55, 2.32, -0.1), (-0.5, 1.86, 0.12), (0.45, 1.42, -0.08)]
    for i, (x, z, tilt) in enumerate(boards):
        board = box("Board", (1.7, 0.09, 0.34), (x, 0, z), rot=(0, tilt, 0))
        objs.append(finish(board, WOOD, vcolor=wood_vc(i*3)))
        tip = cylinder("BoardTip", 0.001, 0.17, 0.34,
                       (x + (0.98 if x > 0 else -0.98), 0, z), verts=4,
                       rot=(0, 0, math.pi/2 if x > 0 else -math.pi/2))
        objs.append(finish(tip, WOOD))
    # sun disc, cloud and rain drops carved on the boards
    sun = cylinder("SunDisc", 0.15, 0.15, 0.06, (0.95, -0.08, 2.32), verts=12,
                   rot=(math.pi/2, 0, 0))
    objs.append(finish(sun, mat("GaugeAmber", (0.85, 0.55, 0.16), 0.6, emission=0.4)))
    for i, (x, z, s) in enumerate([(-0.85, 1.9, 0.2), (-0.62, 1.97, 0.26), (-0.4, 1.9, 0.19)]):
        puff = ico("CloudPuff", 1.0, (x, -0.09, z), scale=(s, 0.07, s*0.72), subdiv=1)
        objs.append(finish(puff, CREAM, smooth=True))
    for i in range(3):
        drop = cylinder("RainDrop", 0.001, 0.045, 0.17, (0.55 + i*0.24, -0.09, 1.42),
                        verts=7, rot=(math.pi, 0, 0))
        objs.append(finish(drop, TEAL, smooth=True))
    finial = ico("Finial", 0.13, (0, 0, 2.82), scale=(1, 1, 1.25), subdiv=1)
    objs.append(finish(finial, BRASS, smooth=True))
    export("forecast-sign", objs)

# ---------------------------------------------------------------- rainbow
def build_rainbow():
    reset(); objs = []
    colors = [(0.85,0.30,0.22),(0.9,0.55,0.2),(0.92,0.8,0.3),
              (0.4,0.72,0.35),(0.25,0.55,0.75),(0.45,0.38,0.72)]
    segs = 36
    for bi, rgb in enumerate(colors):
        r_in = 26.5 + bi * 0.85
        r_out = r_in + 0.8
        verts, faces = [], []
        for si in range(segs + 1):
            a = math.pi * si / segs
            ca, sa = math.cos(a), math.sin(a)
            verts.append((ca*r_in, -0.15, sa*r_in))
            verts.append((ca*r_out, -0.15, sa*r_out))
            verts.append((ca*r_in, 0.15, sa*r_in))
            verts.append((ca*r_out, 0.15, sa*r_out))
        for si in range(segs):
            b = si*4; n = b + 4
            faces.append((b, n, n+1, b+1))       # front
            faces.append((b+2, b+3, n+3, n+2))   # back
            faces.append((b+1, n+1, n+3, b+3))   # outer rim
            faces.append((b, b+2, n+2, n))       # inner rim
        me = bpy.data.meshes.new("RainbowBand")
        me.from_pydata(verts, [], faces); me.update()
        o = bpy.data.objects.new("RainbowBand%d" % bi, me)
        bpy.context.collection.objects.link(o)
        objs.append(finish(o, mat("Rainbow%d" % bi, rgb, 1.0, alpha=0.42, emission=0.55)))
    export("rainbow", objs)

# ---------------------------------------------------------------- preview
def preview(models_dir, png_path):
    reset()
    spots = [("sluice", (-6.4, 0.6, 0), 0.45), ("sandwall", (-2.6, 1.4, 0), -0.25),
             ("aqueduct", (2.6, -0.8, 0), -0.3), ("forecast-sign", (7.2, 1.2, 0), 0.35)]
    for name, loc, yaw in spots:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(models_dir, name + ".glb"))
        for o in bpy.data.objects:
            if o not in before and o.parent is None:
                o.location = loc
                o.rotation_euler = (0, 0, yaw)
    bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, -0.02))
    ground = bpy.context.active_object
    finish(ground, mat("PreviewMeadow", (0.35, 0.5, 0.25), 1.0))
    cam_data = bpy.data.cameras.new("Cam")
    cam = bpy.data.objects.new("Cam", cam_data)
    bpy.context.collection.objects.link(cam)
    cam.location = (0.3, -19.5, 8.5)
    direction = Vector((0.3, 0.4, 1.0)) - cam.location
    cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = cam
    sun_data = bpy.data.lights.new("Sun", 'SUN')
    sun_data.energy = 4.5
    sun_data.color = (1.0, 0.82, 0.6)
    sun = bpy.data.objects.new("Sun", sun_data)
    bpy.context.collection.objects.link(sun)
    sun.rotation_euler = (math.radians(52), 0, math.radians(-38))
    world = bpy.data.worlds.new("World")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.62, 0.74, 0.85, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.7
    bpy.context.scene.world = world
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 6
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 700
    scene.render.filepath = png_path
    bpy.ops.render.render(write_still=True)
    print("PREVIEW", png_path)

if PREVIEW:
    preview(OUT, ARGS[2])
else:
    build_sluice(); build_sandwall(); build_aqueduct()
    build_forecast_sign(); build_rainbow()
