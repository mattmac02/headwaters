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
GRASSM = mat("GrassBlade", (0.20, 0.38, 0.13), 0.97, double=True)
RIDGE  = mat("RidgeHaze",  (0.30, 0.40, 0.32), 1.0)
APRON  = mat("ApronMeadow",(0.42, 0.50, 0.30), 1.0)
SOIL   = mat("SoilBrown",  (0.36, 0.24, 0.13), 0.97)
WOOD   = mat("SignWood",   (0.42, 0.27, 0.14), 0.92)
CATTAIL= mat("Cattail",    (0.36, 0.20, 0.09), 0.9)
PETAL  = mat("Petal",      (1.0, 1.0, 1.0), 0.8, double=True)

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
    reset()
    verts, faces, colors = [], [], []
    r = random.Random(1234)
    for i in range(11):
        a = r.uniform(0, math.tau); rad = r.uniform(0, 0.20)
        ox, oy = math.cos(a)*rad, math.sin(a)*rad
        h = r.uniform(0.42, 0.66)
        bv, bf = blade_verts_faces((ox, oy), r.uniform(0, math.tau), h,
                                   r.uniform(0.10, 0.30), 0.027)
        base = len(verts)
        verts.extend(bv)
        faces.extend(tuple(base+j for j in f) for f in bf)
        dry = r.random() > 0.82
        for s in range(4):
            t = s/3
            c = (0.9+0.5*t, 0.85+0.3*t, 0.45) if dry else (0.55+0.4*t, 0.75+0.45*t, 0.55+0.25*t)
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
                                   r.uniform(0.05, 0.2), 0.028)
        base = len(verts); verts.extend(bv)
        faces.extend(tuple(base+j for j in f) for f in bf)
        for s in range(4):
            t = s/3
            c = (0.5+0.4*t, 0.75+0.5*t, 0.5)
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
                                   r.uniform(0.08, 0.2), 0.04)
        base = len(verts); verts.extend(bv)
        faces.extend(tuple(base+j for j in f) for f in bf)
        for s in range(4):
            t = s/3; c = (0.16+0.14*t, 0.34+0.2*t, 0.12+0.08*t)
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

build_pine(); build_rock(); build_bush(); build_log(); build_grass()
build_ridge(); build_apron(); build_soil()
build_sign("Carrots", (0.85, 0.38, 0.10))
build_sign("Pumpkins", (0.80, 0.42, 0.10))
build_sign("Wheat", (0.85, 0.68, 0.30))
build_reed(); build_flower(); build_stump()
print("ALL ASSETS DONE")
