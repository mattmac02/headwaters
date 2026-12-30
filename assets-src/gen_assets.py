# Headwaters Blender asset generator.
# Every visible 3D asset in the game is generated here, headless in
# Blender 4.2.9, stylized-clean PBR matching the R3 burrow batch,
# exported as GLB with vertex-colour variation and flat materials.
# Run: blender -b --python gen_assets.py -- <output_models_dir>
import bpy, bmesh, math, random, os, sys
from mathutils import Vector

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "."
os.makedirs(OUT, exist_ok=True)
rng = random.Random(20261229)

MATS = {}
def mat(name, rgb, rough=0.95, metal=0.0, double=False):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (rgb[0], rgb[1], rgb[2], 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if double:
        m.use_backface_culling = False
    MATS[name] = m
    return m

BARK   = mat("Bark",       (0.30, 0.19, 0.10), 0.96)
PINE   = mat("PineGreen",  (0.10, 0.26, 0.10), 0.96)
ROCK   = mat("RockGrey",   (0.42, 0.42, 0.39), 0.94)
MOSS   = mat("Moss",       (0.24, 0.42, 0.15), 0.97)
LEAF   = mat("LeafGreen",  (0.20, 0.42, 0.14), 0.96)
BERRY  = mat("BerryRed",   (0.62, 0.12, 0.10), 0.55)
SHROOM = mat("ShroomRed",  (0.66, 0.20, 0.12), 0.7)
CREAM  = mat("Cream",      (0.92, 0.86, 0.70), 0.85)
GRASSM = mat("GrassBlade", (0.34, 0.55, 0.22), 0.97, double=True)
RIDGE  = mat("RidgeHaze",  (0.30, 0.40, 0.32), 1.0)
APRON  = mat("ApronMeadow",(0.42, 0.50, 0.30), 1.0)
SOIL   = mat("SoilBrown",  (0.36, 0.24, 0.13), 0.97)
WOOD   = mat("SignWood",   (0.42, 0.27, 0.14), 0.92)
CATTAIL= mat("Cattail",    (0.36, 0.20, 0.09), 0.9)
PETAL  = mat("Petal",      (1.0, 1.0, 1.0), 0.8, double=True)
PLASTER= mat("Plaster",    (0.88, 0.79, 0.62), 0.94)
TIMBER = mat("TimberDark", (0.34, 0.21, 0.11), 0.92)
ROOFM  = mat("RoofShingle",(0.36, 0.17, 0.09), 0.95)
STONE  = mat("StoneBase",  (0.45, 0.43, 0.40), 0.96)
MILLWOOD=mat("MillWood",   (0.52, 0.36, 0.20), 0.9)
SACKM  = mat("SackCloth",  (0.76, 0.66, 0.48), 0.98)
IRON   = mat("IronBand",   (0.16, 0.15, 0.15), 0.6, metal=0.6)
TEALM  = mat("GaugeTeal",  (0.10, 0.48, 0.44), 0.7)
AMBERM = mat("GaugeAmber", (0.85, 0.55, 0.16), 0.7)
SNOWM  = mat("Snow",       (0.82, 0.87, 0.95), 0.85)
LEAFPILE=mat("LeafPile",   (0.58, 0.30, 0.10), 0.97)
PEAM   = mat("PeaGreen",   (0.32, 0.58, 0.24), 0.9)
TOMM   = mat("TomatoRed",  (0.78, 0.16, 0.10), 0.45)
CABM   = mat("Cabbage",    (0.55, 0.72, 0.42), 0.9)
def glow_mat():
    if "WindowGlow" in MATS: return MATS["WindowGlow"]
    m = mat("WindowGlow", (1.0, 0.72, 0.34), 0.4)
    bsdf = m.node_tree.nodes["Principled BSDF"]
    for key in ("Emission Color", "Emission"):
        if key in bsdf.inputs:
            bsdf.inputs[key].default_value = (1.0, 0.62, 0.26, 1.0); break
    if "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = 1.6
    return m
GLOW = glow_mat()

def reset():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete()
    for block in (bpy.data.meshes, bpy.data.curves):
        for item in list(block):
            if item.users == 0: block.remove(item)

def finish(obj, material, smooth=False, vcolor=None):
    """Assign material, shading, optional per-vertex colour fn(x,y,z)->(r,g,b)."""
    if material: obj.data.materials.append(material)
    for p in obj.data.polygons: p.use_smooth = smooth
    if vcolor:
        layer = obj.data.color_attributes.new(name="Col", type='FLOAT_COLOR', domain='POINT')
        for i, v in enumerate(obj.data.vertices):
            c = vcolor(v.co.x, v.co.y, v.co.z)
            layer.data[i].color = (c[0], c[1], c[2], 1.0)
    return obj

def jitter(obj, amt, seed=0, axes=(1,1,1)):
    r = random.Random(seed)
    # hash by rounded position so shared verts move together
    cache = {}
    for v in obj.data.vertices:
        key = (round(v.co.x,3), round(v.co.y,3), round(v.co.z,3))
        if key not in cache:
            cache[key] = (r.uniform(-amt,amt)*axes[0], r.uniform(-amt,amt)*axes[1], r.uniform(-amt,amt)*axes[2])
        d = cache[key]
        v.co.x += d[0]; v.co.y += d[1]; v.co.z += d[2]
    return obj

def apply_transform(obj):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.select_set(False)
    return obj

def cylinder(name, r1, r2, depth, loc, verts=9, rot=(0,0,0)):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object; o.name = name
    return apply_transform(o)

def ico(name, radius, loc, scale=(1,1,1), subdiv=1):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdiv, radius=radius, location=loc)
    o = bpy.context.active_object; o.name = name; o.scale = scale
    return apply_transform(o)

def box(name, size, loc, rot=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(location=loc, rotation=rot)
    o = bpy.context.active_object; o.name = name
    o.dimensions = size
    return apply_transform(o)

def lathe(name, profile, segments, jitter_amt=0.0, seed=0, y_base=0.0):
    """profile: list of (radius, y) bottom to top. Axis is +Y in game space;
    build around Z then rotate so height is +Z in Blender (exporter maps to +Y)."""
    verts, faces = [], []
    r = random.Random(seed)
    ring_jitter = [r.uniform(-jitter_amt, jitter_amt) for _ in range(segments)]
    for pi, (rad, y) in enumerate(profile):
        for si in range(segments):
            a = si / segments * math.tau
            rr = rad * (1.0 + ring_jitter[si] * (0.4 + 0.6 * pi / max(1, len(profile)-1)))
            verts.append((math.cos(a)*rr, math.sin(a)*rr, y + y_base))
    for pi in range(len(profile)-1):
        for si in range(segments):
            a = pi*segments + si; b = pi*segments + (si+1) % segments
            c = a + segments; d = b + segments
            faces.append((a, b, d, c))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces); me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    return o

def custom_mesh(name, verts, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces); me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    return o

def join_by_material(objects):
    """Join objects sharing a material into one mesh per material (draw budget)."""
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
    return tris

def shade_variation(base, dark, light, y0, y1, seed=0):
    def fn(x, y, z):
        t = max(0.0, min(1.0, (z - y0) / max(0.001, y1 - y0)))
        n = 0.9 + 0.2 * ((math.sin(x*12.9+seed) * math.cos(y*9.7) + 1) / 2)
        return tuple((dark[i] + (light[i]-dark[i])*t) * n / max(base[i], 0.001) for i in range(3))
    return fn

# ---------------------------------------------------------------- pine
def build_pine():
    reset(); objs = []
    trunk = cylinder("Trunk", 0.16, 0.09, 1.25, (0, 0, 0.58), verts=7)
    jitter(trunk, 0.015, 11)
    objs.append(finish(trunk, BARK, vcolor=lambda x,y,z: (0.85,0.8,0.75) if z < 0.2 else (1,1,1)))
    # root flare
    flare = cylinder("Roots", 0.30, 0.15, 0.22, (0, 0, 0.08), verts=7)
    objs.append(finish(flare, BARK, vcolor=lambda x,y,z: (0.8,0.75,0.7)))
    tiers = [(1.02, 0.62, 1.05), (0.84, 1.08, 0.95), (0.62, 1.52, 0.85), (0.40, 1.94, 0.78)]
    for ti, (rad, ybase, hgt) in enumerate(tiers):
        profile = [(rad*0.96, 0.0), (rad, hgt*0.16), (rad*0.78, hgt*0.45),
                   (rad*0.48, hgt*0.74), (0.03, hgt)]
        tier = lathe(f"Tier{ti}", profile, 11, jitter_amt=0.13, seed=40+ti, y_base=ybase)
        vc = shade_variation((0.10,0.26,0.10), (0.05,0.15,0.06), (0.20,0.42,0.16), ybase, ybase+hgt, ti*3)
        objs.append(finish(tier, PINE, vcolor=vc))
    export("pine", objs)

# ---------------------------------------------------------------- rock
def build_rock():
    reset(); objs = []
    rock = ico("Rock", 1.0, (0, 0, 0.05), scale=(0.40, 0.62, 0.38), subdiv=2)
    jitter(rock, 0.07, 21)
    for v in rock.data.vertices:
        if v.co.z < -0.22: v.co.z = -0.22 - (v.co.z + 0.22) * 0.3
    vc = shade_variation((0.42,0.42,0.39), (0.30,0.30,0.28), (0.58,0.57,0.52), -0.2, 0.45, 5)
    objs.append(finish(rock, ROCK, vcolor=vc))
    moss = ico("MossCap", 1.0, (0.06, -0.10, 0.33), scale=(0.25, 0.38, 0.10), subdiv=2)
    jitter(moss, 0.04, 22)
    objs.append(finish(moss, ROCK, smooth=True,
        vcolor=lambda x,y,z: (0.55+0.2*math.sin(x*20), 1.15, 0.42)))
    export("rock", objs)

# ---------------------------------------------------------------- bush
def build_bush():
    reset(); objs = []
    blobs = [(0,0,0.52,0.62),(0.42,0.18,0.40,0.46),(-0.42,0.14,0.42,0.48),
             (0.16,-0.42,0.38,0.44),(-0.18,-0.38,0.36,0.42),(0.02,0.44,0.40,0.44)]
    for i, (x, y, z, r) in enumerate(blobs):
        b = ico(f"Blob{i}", r, (x, y, z), scale=(1, 1, 0.82), subdiv=1)
        jitter(b, 0.05, 30+i)
        vc = shade_variation((0.20,0.42,0.14), (0.10,0.26,0.08), (0.34,0.58,0.20), 0.0, 1.0, i*7)
        objs.append(finish(b, LEAF, vcolor=vc))
    r = random.Random(99)
    for i in range(12):
        a = r.uniform(0, math.tau); rad = r.uniform(0.35, 0.62)
        berry = ico(f"Berry{i}", 0.045, (math.cos(a)*rad, math.sin(a)*rad, r.uniform(0.45, 0.85)), subdiv=0)
        objs.append(finish(berry, LEAF, smooth=True, vcolor=lambda x,y,z: (3.2, 0.35, 0.35)))
    export("bush", objs)

# ---------------------------------------------------------------- log
def build_log():
    reset(); objs = []
    # axis along Y (game Z after export), length 2.6, radius ~0.32
    log = cylinder("Log", 0.34, 0.29, 2.6, (0, 0, 0.32), verts=10, rot=(math.pi/2, 0, 0))
    jitter(log, 0.02, 51, axes=(1, 0.2, 1))
    def log_vc(x, y, z):
        if abs(y) > 1.24:  # cut ends: pale rings
            ring = 0.85 + 0.3 * abs(math.sin(math.hypot(x, z-0.32) * 22))
            return (2.1*ring, 1.75*ring, 1.25*ring)
        n = 0.82 + 0.3 * abs(math.sin(math.atan2(z-0.32, x) * 5 + y*0.7))
        return (n, n*0.95, n*0.9)
    objs.append(finish(log, BARK, vcolor=log_vc))
    moss = ico("LogMoss", 1.0, (0.05, -0.3, 0.58), scale=(0.24, 0.95, 0.12), subdiv=1)
    jitter(moss, 0.03, 52)
    objs.append(finish(moss, MOSS, smooth=True))
    stub = cylinder("Stub", 0.07, 0.045, 0.5, (0.28, 0.75, 0.52), verts=6, rot=(0, -0.9, 0))
    objs.append(finish(stub, BARK))
    r = random.Random(7)
    for i in range(3):
        sx, sy = r.uniform(-0.16, 0.16), r.uniform(-1.0, 0.9)
        stem = cylinder(f"ShroomStem{i}", 0.035, 0.028, 0.14, (sx, sy, 0.66), verts=6)
        objs.append(finish(stem, SHROOM, vcolor=lambda x,y,z: (1.45, 1.35, 1.15)))
        cap = cylinder(f"ShroomCap{i}", 0.11, 0.015, 0.09, (sx, sy, 0.76), verts=8)
        objs.append(finish(cap, SHROOM, smooth=True, vcolor=lambda x,y,z: (1,1,1)))
    export("log", objs)

# ---------------------------------------------------------------- grass
def blade_verts_faces(origin, angle, height, lean, width, segs=3):
    verts, faces = [], []
    dx, dy = math.cos(angle), math.sin(angle)
    px, py = -dy, dx
    for s in range(segs+1):
        t = s / segs
        w = width * (1 - t*0.85)
        cx = origin[0] + dx * lean * t*t
        cy = origin[1] + dy * lean * t*t
        cz = height * t
        verts.append((cx - px*w, cy - py*w, cz))
        verts.append((cx + px*w, cy + py*w, cz))
    for s in range(segs):
        a = s*2
        faces.append((a, a+1, a+3, a+2))
    return verts, faces

def build_grass():
    # R5.1 meadow tuft: fewer, much wider tapered blades (2 segments,
    # 60 tris a tuft) so thousands of instances stay cheap while the
    # coverage reads lush. Bright root-to-tip gradient: roots match
    # the ground meadow colour so gaps never read as dark sticks.
    reset()
    verts, faces, colors = [], [], []
    r = random.Random(1234)
    for i in range(15):
        a = r.uniform(0, math.tau); rad = r.uniform(0, 0.30)
        ox, oy = math.cos(a)*rad, math.sin(a)*rad
        h = r.uniform(0.42, 0.78)
        bv, bf = blade_verts_faces((ox, oy), r.uniform(0, math.tau), h,
                                   r.uniform(0.10, 0.34),
                                   r.uniform(0.052, 0.078), segs=2)
        base = len(verts)
        verts.extend(bv)
        faces.extend(tuple(base+j for j in f) for f in bf)
        dry = r.random() > 0.88
        hue = r.uniform(-0.05, 0.09)
        for sgi in range(3):
            t = sgi/2
            if dry:
                c = (1.05+0.45*t, 0.95+0.38*t, 0.5+0.18*t)
            else:
                c = (0.78+0.5*t+hue, 1.02+0.52*t, 0.6+0.3*t)
            colors.extend([c, c])
    o = custom_mesh("GrassTuft", verts, faces)
    finish(o, GRASSM)
    layer = o.data.color_attributes.new(name="Col", type='FLOAT_COLOR', domain='POINT')
    for i, c in enumerate(colors):
        layer.data[i].color = (c[0], c[1], c[2], 1.0)
    export("grass", [o])

# ---------------------------------------------------------------- ridge + apron
def build_ridge():
    reset()
    profile = [(1.0, 0.0), (0.86, 0.14), (0.68, 0.34), (0.48, 0.56),
               (0.30, 0.76), (0.14, 0.92), (0.01, 1.0)]
    ridge = lathe("Ridge", profile, 18, jitter_amt=0.16, seed=77)
    vc = shade_variation((0.30,0.40,0.32), (0.20,0.30,0.22), (0.48,0.56,0.50), 0.0, 1.0, 3)
    finish(ridge, RIDGE, vcolor=vc)
    export("ridge", [ridge])

def build_apron():
    reset()
    verts, faces = [(0, 0, 0.02)], []
    rings = [(0.35, 0.0), (0.7, -0.01), (1.0, 0.05)]
    seg = 40
    for rad, z in rings:
        for si in range(seg):
            a = si/seg*math.tau
            verts.append((math.cos(a)*rad, math.sin(a)*rad, z))
    for si in range(seg):
        faces.append((0, 1+si, 1+(si+1) % seg))
    for ri in range(len(rings)-1):
        a0 = 1 + ri*seg; b0 = a0 + seg
        for si in range(seg):
            faces.append((a0+si, b0+si, b0+(si+1) % seg, a0+(si+1) % seg))
    o = custom_mesh("Apron", verts, faces)
    def vc(x, y, z):
        d = math.hypot(x, y)
        return (0.85+0.3*d, 0.95+0.15*d, 0.8+0.35*d)
    finish(o, APRON, vcolor=vc)
    export("apron", [o])

# ---------------------------------------------------------------- soil patch
def build_soil():
    reset()
    nx, ny = 30, 22
    verts, faces, colors = [], [], []
    index = {}
    for j in range(ny+1):
        for i in range(nx+1):
            x = i/nx*2-1; y = j/ny*2-1
            if x*x + y*y > 1.0: continue
            furrow = math.sin(y * math.pi * 6)  # furrow rows
            edge = 1 - (x*x + y*y)
            z = 0.018 * furrow * min(1, edge*3) + 0.008 * math.sin(x*21+y*13)
            index[(i, j)] = len(verts)
            verts.append((x, y, z))
            n = 0.82 + 0.18*furrow + 0.1*math.sin(x*37+y*29)
            colors.append((n, n*0.96, n*0.92))
    for j in range(ny):
        for i in range(nx):
            quad = [index.get((i,j)), index.get((i+1,j)), index.get((i+1,j+1)), index.get((i,j+1))]
            if None not in quad: faces.append(tuple(quad))
    o = custom_mesh("SoilPatch", verts, faces)
    finish(o, SOIL, smooth=True)
    layer = o.data.color_attributes.new(name="Col", type='FLOAT_COLOR', domain='POINT')
    for i, c in enumerate(colors):
        layer.data[i].color = (c[0], c[1], c[2], 1.0)
    export("soil", [o])

# ---------------------------------------------------------------- signposts
def build_sign(crop, dot_rgb):
    reset(); objs = []
    post = cylinder("Post", 0.075, 0.06, 1.15, (-0.55, 0, 0.57), verts=7)
    objs.append(finish(post, WOOD, vcolor=lambda x,y,z: (0.85,0.82,0.8)))
    board = box("Board", (1.5, 0.07, 0.56), (0, 0, 1.12))
    objs.append(finish(board, WOOD, vcolor=lambda x,y,z: (1.05,1.0,0.95)))
    for dz in (-0.25, 0.25):
        trim = box("Trim", (1.54, 0.09, 0.06), (0, 0, 1.12+dz))
        objs.append(finish(trim, WOOD, vcolor=lambda x,y,z: (0.62,0.58,0.55)))
    dot = cylinder("Dot", 0.16, 0.16, 0.04, (-0.52, -0.055, 1.12), verts=14, rot=(math.pi/2, 0, 0))
    dc = tuple(dot_rgb[i] / (0.92, 0.86, 0.70)[i] for i in range(3))
    objs.append(finish(dot, CREAM, smooth=True, vcolor=lambda x,y,z: dc))
    # 3D text letters, generated in Blender, converted to mesh
    bpy.ops.object.text_add(location=(-0.26, -0.045, 0.98), rotation=(math.pi/2, 0, 0))
    txt = bpy.context.active_object
    txt.data.body = crop
    txt.data.size = 0.30
    txt.data.extrude = 0.012
    txt.data.resolution_u = 2
    bpy.context.view_layer.update()
    w = txt.dimensions.x
    if w > 0.95:
        s = 0.95 / w
        txt.scale = (s, s, s)
        bpy.context.view_layer.update()
    bpy.ops.object.convert(target='MESH')
    txt = bpy.context.active_object
    txt.name = "SignText"
    apply_transform(txt)
    objs.append(finish(txt, CREAM, vcolor=lambda x,y,z: (1.05,1.03,1.0)))
    export("sign-" + crop.lower(), objs)

# ---------------------------------------------------------------- reeds
def build_reed():
    reset(); objs = []
    verts, faces, colors = [], [], []
    r = random.Random(555)
    heads = []
    for i in range(8):
        a = r.uniform(0, math.tau); rad = r.uniform(0, 0.22)
        ox, oy = math.cos(a)*rad, math.sin(a)*rad
        h = r.uniform(0.9, 1.35)
        bv, bf = blade_verts_faces((ox, oy), r.uniform(0, math.tau), h,
                                   r.uniform(0.05, 0.2), 0.042)
        base = len(verts); verts.extend(bv)
        faces.extend(tuple(base+j for j in f) for f in bf)
        for s in range(4):
            t = s/3
            c = (0.72+0.42*t, 1.0+0.5*t, 0.58+0.2*t)
            colors.extend([c, c])
        if i % 3 == 0: heads.append((ox, oy, h))
    o = custom_mesh("ReedBlades", verts, faces)
    finish(o, GRASSM)
    layer = o.data.color_attributes.new(name="Col", type='FLOAT_COLOR', domain='POINT')
    for i, c in enumerate(colors):
        layer.data[i].color = (c[0], c[1], c[2], 1.0)
    objs.append(o)
    for i, (x, y, h) in enumerate(heads):
        head = cylinder(f"Cattail{i}", 0.045, 0.038, 0.34, (x, y, h-0.12), verts=7)
        objs.append(finish(head, GRASSM, smooth=True, vcolor=lambda x,y,z: (2.3, 1.05, 0.45)))
    export("reed", objs)

# ---------------------------------------------------------------- flower tuft
def build_flower():
    reset(); objs = []
    verts, faces, colors = [], [], []
    r = random.Random(888)
    for i in range(7):
        a = r.uniform(0, math.tau); rad = r.uniform(0, 0.16)
        bv, bf = blade_verts_faces((math.cos(a)*rad, math.sin(a)*rad),
                                   r.uniform(0, math.tau), r.uniform(0.3, 0.45),
                                   r.uniform(0.08, 0.2), 0.055)
        base = len(verts); verts.extend(bv)
        faces.extend(tuple(base+j for j in f) for f in bf)
        for s in range(4):
            t = s/3; c = (0.3+0.2*t, 0.55+0.3*t, 0.22+0.12*t)
            colors.extend([c, c])
    leaves = custom_mesh("FlowerLeaves", verts, faces)
    finish(leaves, PETAL)
    layer = leaves.data.color_attributes.new(name="Col", type='FLOAT_COLOR', domain='POINT')
    for i, c in enumerate(colors):
        layer.data[i].color = (c[0], c[1], c[2], 1.0)
    objs.append(leaves)
    # flower heads: 6-petal discs with vertex-colour petals
    pv, pf, pc = [], [], []
    petal_colors = [(0.88,0.45,0.55),(0.95,0.72,0.30),(0.95,0.92,0.88),(0.72,0.50,0.85)]
    for i in range(5):
        a = r.uniform(0, math.tau); rad = r.uniform(0.05, 0.24)
        cx, cy, cz = math.cos(a)*rad, math.sin(a)*rad, r.uniform(0.34, 0.5)
        col = petal_colors[i % len(petal_colors)]
        center = len(pv); pv.append((cx, cy, cz+0.02)); pc.append((0.95, 0.68, 0.22))
        ring = []
        for k in range(6):
            pa = k/6*math.tau
            ring.append(len(pv))
            pv.append((cx+math.cos(pa)*0.062, cy+math.sin(pa)*0.062, cz))
            pc.append(col)
        for k in range(6):
            pf.append((center, ring[k], ring[(k+1) % 6]))
    heads = custom_mesh("FlowerHeads", pv, pf)
    finish(heads, PETAL)
    layer = heads.data.color_attributes.new(name="Col", type='FLOAT_COLOR', domain='POINT')
    for i, c in enumerate(pc):
        layer.data[i].color = (c[0], c[1], c[2], 1.0)
    objs.append(heads)
    export("flower", objs)

# ---------------------------------------------------------------- stump
def build_stump():
    reset(); objs = []
    stump = cylinder("Stump", 0.40, 0.33, 0.48, (0, 0, 0.24), verts=9)
    jitter(stump, 0.025, 61)
    def vc(x, y, z):
        if z > 0.42:
            ring = 0.85 + 0.3*abs(math.sin(math.hypot(x, y)*20))
            return (2.6*ring, 1.9*ring, 1.1*ring)
        return (1.55, 0.85, 0.5)
    objs.append(finish(stump, MOSS, vcolor=vc))
    moss = ico("StumpMoss", 1.0, (0.18, 0.1, 0.47), scale=(0.2, 0.16, 0.06), subdiv=1)
    objs.append(finish(moss, MOSS, smooth=True, vcolor=lambda x,y,z: (0.9,1.1,0.85)))
    export("stump", objs)

# ---------------------------------------------------------------- R4 mill
def torus(name, major, minor, loc, rot=(0,0,0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor,
        major_segments=20, minor_segments=6, location=loc, rotation=rot)
    o = bpy.context.active_object; o.name = name
    return apply_transform(o)

def build_mill():
    reset(); objs = []
    # stone base and plaster walls, footprint 4.6 x 3.8, wall top z=3.1
    base = box("StoneBase", (4.9, 4.1, 0.9), (0, 0, 0.45)); jitter(base, 0.03, 71)
    objs.append(finish(base, STONE, vcolor=shade_variation((0.45,0.43,0.40),(0.32,0.31,0.29),(0.58,0.56,0.52),0,0.9,7)))
    walls = box("Walls", (4.6, 3.8, 2.3), (0, 0, 2.0))
    objs.append(finish(walls, PLASTER, vcolor=shade_variation((0.88,0.79,0.62),(0.72,0.62,0.46),(0.96,0.88,0.72),0.9,3.1,3)))
    # timber frame: corner posts, sill and top beams, diagonal braces
    for sx in (-1, 1):
        for sy in (-1, 1):
            p = box("Post", (0.24, 0.24, 2.35), (sx*2.22, sy*1.82, 2.0))
            objs.append(finish(p, TIMBER))
    for sy in (-1, 1):
        for z in (0.98, 3.08):
            b = box("Beam", (4.75, 0.22, 0.24), (0, sy*1.86, z))
            objs.append(finish(b, TIMBER))
        for sx in (-1.45, 0.0, 1.45):
            p = box("Stud", (0.18, 0.14, 2.1), (sx, sy*1.92, 2.02))
            objs.append(finish(p, TIMBER))
    for sx in (-1, 1):
        for z in (0.98, 3.08):
            b = box("BeamSide", (0.22, 3.95, 0.24), (sx*2.32, 0, z))
            objs.append(finish(b, TIMBER))
    # gable ends (triangular prisms) under a steep roof, ridge along X
    for sx in (-1, 1):
        verts = [(0,-1.9,3.1),(0,1.9,3.1),(0,0,4.75)]
        g = custom_mesh("Gable", verts, [(0,1,2)])
        g.location.x = sx*2.28
        apply_transform(g)
        objs.append(finish(g, PLASTER))
    # roof slabs with overhang, slight sag jitter on edges via vertex colour bands
    roof_len, roof_w = 5.5, 2.58
    ang = math.atan2(4.75-3.05, 2.15)
    for sy in (-1, 1):
        r = box("Roof", (roof_len, roof_w, 0.22),
                (0, sy*1.13, 3.98), rot=(-sy*ang, 0, 0))
        def roof_vc(x, y, z, sy=sy):
            band = 0.82 + 0.28*abs(math.sin((y*sy)*4.2))
            n = 0.9 + 0.18*abs(math.sin(x*3.1+sy))
            return (band*n, band*n*0.96, band*n*0.92)
        objs.append(finish(r, ROOFM, vcolor=roof_vc))
    ridge = cylinder("RidgeBeam", 0.13, 0.13, 5.6, (0, 0, 4.82), verts=7, rot=(0, math.pi/2, 0))
    objs.append(finish(ridge, TIMBER))
    # chimney with cap
    ch = box("Chimney", (0.62, 0.62, 1.7), (1.55, 0.55, 4.75)); jitter(ch, 0.02, 72)
    objs.append(finish(ch, STONE))
    cap = box("ChimneyCap", (0.85, 0.85, 0.16), (1.55, 0.55, 5.62))
    objs.append(finish(cap, STONE))
    # door on the -Y face (game +Z front after export), arched top via cylinder cap
    door = box("Door", (0.95, 0.1, 1.75), (-1.15, -1.93, 1.72))
    objs.append(finish(door, TIMBER, vcolor=lambda x,y,z: (0.75,0.72,0.7)))
    lintel = box("DoorLintel", (1.25, 0.14, 0.22), (-1.15, -1.95, 2.68))
    objs.append(finish(lintel, TIMBER))
    knob = ico("Knob", 0.06, (-0.82, -2.02, 1.72), subdiv=1)
    objs.append(finish(knob, IRON, smooth=True))
    step = box("Step", (1.3, 0.55, 0.22), (-1.15, -2.25, 0.55))
    objs.append(finish(step, STONE))
    # glowing windows with cross frames, front and gable
    def window(cx, cy, cz, rotz=0.0):
        fr = box("WinFrame", (0.78, 0.1, 0.92), (cx, cy, cz), rot=(0,0,rotz))
        objs.append(finish(fr, TIMBER))
        gl = box("WinGlow", (0.62, 0.06, 0.76),
                 (cx - math.sin(rotz)*0.04, cy - math.cos(rotz)*0.04 if rotz==0 else cy, cz), rot=(0,0,rotz))
        objs.append(finish(gl, GLOW))
        for dz in (0,):
            bar = box("WinBar", (0.66, 0.05, 0.07), (cx, cy-0.07, cz+dz), rot=(0,0,rotz))
            objs.append(finish(bar, TIMBER))
        bar = box("WinBarV", (0.07, 0.05, 0.8), (cx, cy-0.07, cz), rot=(0,0,rotz))
        objs.append(finish(bar, TIMBER))
    window(0.85, -1.93, 2.15)
    window(-2.32, 0.0, 2.2, rotz=math.pi/2)
    # loft hatch on the wheel gable (+X)
    hatch = box("Hatch", (0.1, 0.9, 1.0), (2.33, 0, 3.55))
    objs.append(finish(hatch, MILLWOOD))
    beam = box("HoistBeam", (1.15, 0.16, 0.18), (2.85, 0, 4.25))
    objs.append(finish(beam, TIMBER))
    export("mill", objs)

def build_wheel():
    reset(); objs = []
    # axis along Blender X (game X), radius 1.9, width 0.72, pivot at hub
    for sx in (-0.36, 0.36):
        rim = torus("Rim", 1.78, 0.11, (sx, 0, 0), rot=(0, math.pi/2, 0))
        objs.append(finish(rim, MILLWOOD, vcolor=lambda x,y,z: (0.9,0.88,0.85)))
        rim2 = torus("RimInner", 1.18, 0.07, (sx, 0, 0), rot=(0, math.pi/2, 0))
        objs.append(finish(rim2, MILLWOOD))
    hub = cylinder("Hub", 0.30, 0.30, 1.5, (0,0,0), verts=10, rot=(0, math.pi/2, 0))
    objs.append(finish(hub, TIMBER))
    for sx in (-0.72, 0.72):
        ring = torus("HubRing", 0.31, 0.045, (sx,0,0), rot=(0, math.pi/2, 0))
        objs.append(finish(ring, IRON))
    NP = 12
    for k in range(NP):
        a = k/NP*math.tau
        cy, cz = math.cos(a), math.sin(a)
        # paddle board spanning the width, tangent at rim
        p = box("Paddle", (0.8, 0.58, 0.08), (0, cy*1.58, cz*1.58), rot=(a, 0, 0))
        objs.append(finish(p, MILLWOOD,
            vcolor=lambda x,y,z,k=k: (0.82+0.2*(k%3)/2, 0.8, 0.76)))
        # spokes on both faces
        for sx in (-0.36, 0.36):
            sp = cylinder("Spoke", 0.055, 0.045, 1.72, (sx, cy*0.86, cz*0.86),
                          verts=6, rot=(a+math.pi/2, 0, 0))
            objs.append(finish(sp, TIMBER))
    export("wheel", objs)

def build_flume():
    reset(); objs = []
    # open wooden race, length 5.2 along Blender Y, slight built-in fall
    for sx in (-0.42, 0.42):
        side = box("FlumeSide", (0.1, 5.2, 0.5), (sx, 0, 0.32), rot=(0.045,0,0))
        objs.append(finish(side, MILLWOOD))
    bed = box("FlumeBed", (0.94, 5.2, 0.1), (0, 0, 0.1), rot=(0.045,0,0))
    objs.append(finish(bed, MILLWOOD, vcolor=lambda x,y,z: (0.72,0.78,0.74)))
    for fy in (-2.2, -0.7, 0.8, 2.2):
        for sx in (-0.42, 0.42):
            leg = box("FlumeLeg", (0.13, 0.13, 1.5), (sx, fy, -0.55))
            objs.append(finish(leg, TIMBER))
        cross = box("FlumeCross", (1.0, 0.12, 0.12), (0, fy, 0.02))
        objs.append(finish(cross, TIMBER))
    export("flume", objs)

def build_sack():
    reset(); objs = []
    profile = [(0.02,0.0),(0.34,0.02),(0.44,0.28),(0.42,0.55),(0.30,0.78),(0.16,0.9),(0.20,1.0),(0.05,1.08)]
    s = lathe("Sack", profile, 11, jitter_amt=0.05, seed=81)
    objs.append(finish(s, SACKM, smooth=True,
        vcolor=shade_variation((0.76,0.66,0.48),(0.55,0.46,0.32),(0.9,0.8,0.6),0,1.05,4)))
    tie = torus("SackTie", 0.17, 0.035, (0,0,0.9))
    objs.append(finish(tie, TIMBER))
    export("sack", objs)

def build_barrel():
    reset(); objs = []
    profile = [(0.30,0.0),(0.38,0.12),(0.44,0.45),(0.38,0.78),(0.30,0.9),(0.02,0.92)]
    b = lathe("Barrel", profile, 12, jitter_amt=0.015, seed=82)
    def stave_vc(x, y, z):
        stave = 0.82 + 0.3*abs(math.sin(math.atan2(y,x)*6))
        return (stave, stave*0.96, stave*0.9)
    objs.append(finish(b, MILLWOOD, smooth=True, vcolor=stave_vc))
    for z in (0.16, 0.45, 0.74):
        hoop = torus("Hoop", 0.405 if z==0.45 else 0.375, 0.03, (0,0,z))
        objs.append(finish(hoop, IRON))
    export("barrel", objs)

def build_gauge():
    reset(); objs = []
    # reservoir staff gauge: post, notched board, painted target band
    post = box("GaugePost", (0.22, 0.22, 2.6), (0, 0.14, 1.3))
    objs.append(finish(post, TIMBER))
    board = box("GaugeBoard", (0.62, 0.09, 2.3), (0, 0, 1.45))
    objs.append(finish(board, MILLWOOD, vcolor=lambda x,y,z: (1.12,1.05,0.95)))
    # teal target band between z 1.05 and 1.75, amber above it
    band = box("GaugeBand", (0.5, 0.04, 0.7), (0, -0.06, 1.4))
    objs.append(finish(band, TEALM))
    warn = box("GaugeWarn", (0.5, 0.04, 0.55), (0, -0.06, 2.02))
    objs.append(finish(warn, AMBERM))
    for i in range(9):
        z = 0.45 + i*0.24
        tick = box("GaugeTick", (0.34 if i%2==0 else 0.22, 0.04, 0.045), (-0.08, -0.07, z))
        objs.append(finish(tick, CREAM))
    cap = box("GaugeCap", (0.8, 0.3, 0.12), (0, 0.02, 2.68), rot=(0.18,0,0))
    objs.append(finish(cap, ROOFM))
    foot = ico("GaugeFoot", 0.5, (0, 0.1, 0.08), scale=(1,0.8,0.35), subdiv=1)
    jitter(foot, 0.04, 83)
    objs.append(finish(foot, STONE))
    export("gauge", objs)

def build_float():
    reset(); objs = []
    buoy = ico("Float", 0.30, (0,0,0), scale=(1,1,0.72), subdiv=2)
    objs.append(finish(buoy, AMBERM, smooth=True))
    stripe = torus("FloatStripe", 0.29, 0.05, (0,0,0.02))
    objs.append(finish(stripe, CREAM))
    export("gauge-float", objs)

# ---------------------------------------------------------------- R5 crops
def build_pea():
    reset(); objs = []
    # crossed-stick trellis with vine blobs and hanging pods
    for sx in (-0.34, 0.34):
        for lean in (-0.32, 0.32):
            st = cylinder("Stick", 0.035, 0.025, 1.7, (sx, 0, 0.8), verts=6, rot=(lean, 0, sx*0.5))
            objs.append(finish(st, BARK))
    bar = cylinder("TrellisBar", 0.03, 0.03, 1.0, (0, 0, 1.42), verts=6, rot=(0, math.pi/2, 0))
    objs.append(finish(bar, BARK))
    r = random.Random(91)
    for i in range(7):
        b = ico(f"Vine{i}", r.uniform(0.24,0.36),
                (r.uniform(-0.4,0.4), r.uniform(-0.16,0.16), r.uniform(0.45,1.35)),
                scale=(1,0.75,0.9), subdiv=1)
        jitter(b, 0.04, 90+i)
        objs.append(finish(b, LEAF, vcolor=shade_variation((0.20,0.42,0.14),(0.12,0.3,0.09),(0.4,0.62,0.24),0.2,1.5,i)))
    for i in range(9):
        pod = ico(f"Pod{i}", 0.16, (r.uniform(-0.45,0.45), r.uniform(-0.24,0.05), r.uniform(0.5,1.3)),
                  scale=(0.32,0.32,1.0), subdiv=1)
        objs.append(finish(pod, PEAM, smooth=True))
    for i in range(4):
        fl = ico(f"PeaFlower{i}", 0.07, (r.uniform(-0.4,0.4), -0.2, r.uniform(0.8,1.4)), subdiv=1)
        objs.append(finish(fl, PETAL, smooth=True, vcolor=lambda x,y,z: (0.95,0.9,0.95)))
    export("pea", objs)

def build_tomato():
    reset(); objs = []
    stake = cylinder("Stake", 0.04, 0.03, 1.8, (0.1, 0.1, 0.85), verts=6, rot=(0.06,0.05,0))
    objs.append(finish(stake, BARK))
    r = random.Random(93)
    for i in range(6):
        b = ico(f"TomBush{i}", r.uniform(0.3,0.44),
                (r.uniform(-0.3,0.3), r.uniform(-0.28,0.28), r.uniform(0.4,1.25)),
                scale=(1,1,0.9), subdiv=1)
        jitter(b, 0.05, 95+i)
        objs.append(finish(b, LEAF, vcolor=shade_variation((0.20,0.42,0.14),(0.1,0.26,0.08),(0.36,0.58,0.2),0.1,1.5,i*2)))
    for i in range(10):
        a = r.uniform(0, math.tau); rad = r.uniform(0.3,0.5)
        t = ico(f"Tomato{i}", r.uniform(0.1,0.14),
                (math.cos(a)*rad, math.sin(a)*rad, r.uniform(0.35,1.25)), subdiv=2)
        objs.append(finish(t, TOMM, smooth=True,
            vcolor=lambda x,y,z: (1.0,0.92,0.9)))
    export("tomato", objs)

def build_cabbage():
    reset(); objs = []
    r = random.Random(97)
    for i in range(7):
        a = i/7*math.tau
        leaf = ico(f"CabLeaf{i}", 0.34, (math.cos(a)*0.3, math.sin(a)*0.3, 0.16),
                   scale=(1,1,0.42), subdiv=1)
        jitter(leaf, 0.03, 100+i)
        objs.append(finish(leaf, CABM, smooth=True,
            vcolor=shade_variation((0.55,0.72,0.42),(0.3,0.48,0.26),(0.72,0.85,0.55),0,0.35,i)))
    core = ico("CabCore", 0.34, (0,0,0.3), scale=(1,1,0.82), subdiv=2)
    objs.append(finish(core, CABM, smooth=True,
        vcolor=shade_variation((0.55,0.72,0.42),(0.34,0.52,0.28),(0.68,0.82,0.5),0.05,0.6,2)))
    export("cabbage", objs)

def build_snowdrift():
    reset(); objs = []
    for i,(x,y,s) in enumerate([(0,0,1.0),(0.8,0.25,0.62),(-0.75,0.3,0.55),(0.25,-0.55,0.5)]):
        d = ico(f"Drift{i}", 0.9*s, (x,y,0.08*s), scale=(1.3,1,0.26), subdiv=2)
        jitter(d, 0.03, 110+i, axes=(1,1,0.4))
        objs.append(finish(d, SNOWM, smooth=True,
            vcolor=shade_variation((0.92,0.95,0.99),(0.72,0.8,0.92),(1.0,1.0,1.02),0,0.45,i)))
    export("snowdrift", objs)

def build_leafpile():
    reset(); objs = []
    r = random.Random(113)
    for i,(x,y,s) in enumerate([(0,0,1.0),(0.7,0.2,0.6),(-0.65,0.25,0.55)]):
        d = ico(f"LeafPile{i}", 0.85*s, (x,y,0.06*s), scale=(1.35,1,0.22), subdiv=2)
        jitter(d, 0.07, 115+i, axes=(1,1,0.5))
        def pile_vc(x,y,z,i=i):
            n = 0.75 + 0.5*abs(math.sin(x*9+i*3)*math.cos(y*11))
            return (n, n*(0.62+0.2*abs(math.sin(x*5))), n*0.34)
        objs.append(finish(d, LEAFPILE, smooth=True, vcolor=pile_vc))
    export("leafpile", objs)

if "meadow" in sys.argv:
    build_grass(); build_reed(); build_flower()
    print("MEADOW DONE")
elif "grass" in sys.argv:
    build_grass()
    print("GRASS DONE")
elif "r45" in sys.argv:
    build_mill(); build_wheel(); build_flume(); build_sack(); build_barrel()
    build_gauge(); build_float()
    build_pea(); build_tomato(); build_cabbage()
    build_snowdrift(); build_leafpile()
    build_sign("Peas", (0.35, 0.62, 0.28))
    build_sign("Tomatoes", (0.80, 0.20, 0.12))
    build_sign("Cabbage", (0.55, 0.72, 0.42))
    print("R45 ASSETS DONE")
else:
    build_pine(); build_rock(); build_bush(); build_log(); build_grass()
    build_ridge(); build_apron(); build_soil()
    build_sign("Carrots", (0.85, 0.38, 0.10))
    build_sign("Pumpkins", (0.80, 0.42, 0.10))
    build_sign("Wheat", (0.85, 0.68, 0.30))
    build_reed(); build_flower(); build_stump()
    print("ALL ASSETS DONE")
