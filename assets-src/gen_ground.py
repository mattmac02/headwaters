# Headwaters R4.5 ground texture bake.
# Multi-layer meadow PBR authored in Blender procedural shaders and
# baked with Cycles: diffuse (grass layers, blade speckle, soil,
# straw, pebbles), height for the normal map, and roughness.
# Edges are crossfade-blended so the tile wraps without a seam.
# Run: blender -b --python gen_ground.py -- <tex_dir>
import bpy, math, os, sys

TEX = sys.argv[sys.argv.index("--") + 1]
os.makedirs(TEX, exist_ok=True)
SIZE = 2048

def reset():
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete()

def node(mat, type, x, y):
    n = mat.node_tree.nodes.new(type); n.location = (x, y); return n

def link(mat, a, ao, b, bi):
    mat.node_tree.links.new(a.outputs[ao], b.inputs[bi])

def ramp(mat, x, y, stops):
    r = node(mat, 'ShaderNodeValToRGB', x, y)
    els = r.color_ramp.elements
    els[0].position, els[0].color = stops[0][0], stops[0][1]
    els[1].position, els[1].color = stops[-1][0], stops[-1][1]
    for pos, col in stops[1:-1]:
        e = els.new(pos); e.color = col
    return r

def noise(mat, x, y, scale, detail=6.0, rough=0.75):
    n = node(mat, 'ShaderNodeTexNoise', x, y)
    n.inputs['Scale'].default_value = scale
    n.inputs['Detail'].default_value = detail
    n.inputs['Roughness'].default_value = rough
    return n

def mixrgb(mat, x, y, blend='MIX', fac=0.5):
    m = node(mat, 'ShaderNodeMixRGB', x, y)
    m.blend_type = blend; m.inputs[0].default_value = fac
    return m

def build_material(mode):
    """mode: diffuse | height | rough. Same noise fields drive all
    three so colour, relief and sheen agree."""
    m = bpy.data.materials.new("Ground_" + mode)
    m.use_nodes = True
    out = m.node_tree.nodes["Material Output"]
    emit = node(m, 'ShaderNodeEmission', 900, 0)
    link(m, emit, 'Emission', out, 'Surface')
    coord = node(m, 'ShaderNodeTexCoord', -1200, 0)

    patch = noise(m, -950, 350, 3.2, 6)          # meadow patchiness
    clump = noise(m, -950, 80, 15.0, 7)          # grass clumps
    blade = noise(m, -950, -190, 85.0, 5, 0.62)  # blade speckle
    soiln = noise(m, -950, -450, 5.5, 6)         # worn soil
    for n in (patch, clump, blade, soiln):
        link(m, coord, 'UV', n, 'Vector')
    vor = node(m, 'ShaderNodeTexVoronoi', -950, -700)
    vor.inputs['Scale'].default_value = 42.0
    link(m, coord, 'UV', vor, 'Vector')
    peb = node(m, 'ShaderNodeTexVoronoi', -950, -950)
    peb.inputs['Scale'].default_value = 20.0
    link(m, coord, 'UV', peb, 'Vector')

    if mode == 'height':
        a = mixrgb(m, -300, 200, 'MULTIPLY', 0.6)
        link(m, clump, 'Fac', a, 1); link(m, blade, 'Fac', a, 2)
        b = mixrgb(m, 0, 60, 'MULTIPLY', 0.45)
        link(m, a, 'Color', b, 1); link(m, vor, 'Distance', b, 2)
        c = mixrgb(m, 300, 0, 'MIX', 0.35)
        link(m, b, 'Color', c, 1); link(m, patch, 'Fac', c, 2)
        link(m, c, 'Color', emit, 'Color')
        return m

    if mode == 'rough':
        base = ramp(m, -600, 200, [(0.3, (0.92, 0.92, 0.92, 1)),
                                   (0.7, (1.0, 1.0, 1.0, 1))])
        link(m, clump, 'Fac', base, 'Fac')
        soilmask = ramp(m, -600, -450, [(0.52, (0, 0, 0, 1)),
                                        (0.68, (1, 1, 1, 1))])
        link(m, soiln, 'Fac', soilmask, 'Fac')
        mix = mixrgb(m, -250, 0)
        mix.inputs[2].default_value = (0.78, 0.78, 0.78, 1)
        link(m, soilmask, 'Color', mix, 0)
        link(m, base, 'Color', mix, 1)
        pebmask = ramp(m, -600, -950, [(0.0, (1, 1, 1, 1)),
                                       (0.16, (0, 0, 0, 1))])
        link(m, peb, 'Distance', pebmask, 'Fac')
        mix2 = mixrgb(m, 100, 0)
        mix2.inputs[2].default_value = (0.62, 0.62, 0.62, 1)
        link(m, pebmask, 'Color', mix2, 0)
        link(m, mix, 'Color', mix2, 1)
        link(m, mix2, 'Color', emit, 'Color')
        return m

    # diffuse: deep meadow to fresh green by patch, clump shading,
    # straw flecks, soil wear, pale pebbles, blade speckle on top
    meadow = ramp(m, -620, 350, [(0.2, (0.13, 0.27, 0.08, 1)),
                                 (0.5, (0.24, 0.42, 0.15, 1)),
                                 (0.78, (0.42, 0.58, 0.24, 1))])
    link(m, patch, 'Fac', meadow, 'Fac')
    clumpshade = ramp(m, -620, 80, [(0.28, (0.5, 0.58, 0.46, 1)),
                                    (0.72, (1.35, 1.42, 1.16, 1))])
    link(m, clump, 'Fac', clumpshade, 'Fac')
    a = mixrgb(m, -300, 260, 'MULTIPLY', 0.85)
    link(m, meadow, 'Color', a, 1); link(m, clumpshade, 'Color', a, 2)
    strawmask = ramp(m, -620, -190, [(0.62, (0, 0, 0, 1)),
                                     (0.8, (0.55, 0.55, 0.55, 1))])
    link(m, blade, 'Fac', strawmask, 'Fac')
    b = mixrgb(m, -60, 160)
    b.inputs[2].default_value = (0.55, 0.48, 0.24, 1)
    link(m, strawmask, 'Color', b, 0); link(m, a, 'Color', b, 1)
    soilmask = ramp(m, -620, -450, [(0.52, (0, 0, 0, 1)),
                                    (0.68, (1, 1, 1, 1))])
    link(m, soiln, 'Fac', soilmask, 'Fac')
    soilcol = ramp(m, -380, -450, [(0.4, (0.16, 0.11, 0.06, 1)),
                                   (0.75, (0.32, 0.23, 0.13, 1))])
    link(m, clump, 'Fac', soilcol, 'Fac')
    c = mixrgb(m, 180, 60)
    link(m, soilmask, 'Color', c, 0)
    link(m, b, 'Color', c, 1); link(m, soilcol, 'Color', c, 2)
    pebmask = ramp(m, -620, -950, [(0.0, (0.9, 0.9, 0.9, 1)),
                                   (0.15, (0, 0, 0, 1))])
    link(m, peb, 'Distance', pebmask, 'Fac')
    d = mixrgb(m, 420, 0)
    d.inputs[2].default_value = (0.52, 0.5, 0.45, 1)
    link(m, pebmask, 'Color', d, 0); link(m, c, 'Color', d, 1)
    # tiny meadow flower flecks where the voronoi cells pinch
    fleckmask = ramp(m, -380, -950, [(0.0, (0.16, 0.16, 0.16, 1)),
                                     (0.02, (0, 0, 0, 1))])
    link(m, peb, 'Distance', fleckmask, 'Fac')
    f = mixrgb(m, 540, 120)
    f.inputs[2].default_value = (0.72, 0.64, 0.4, 1)
    link(m, fleckmask, 'Color', f, 0); link(m, d, 'Color', f, 1)
    speckle = ramp(m, -380, -700, [(0.18, (0.55, 0.62, 0.52, 1)),
                                   (0.82, (1.45, 1.5, 1.24, 1))])
    link(m, vor, 'Distance', speckle, 'Fac')
    e = mixrgb(m, 650, 0, 'MULTIPLY', 0.5)
    link(m, f, 'Color', e, 1); link(m, speckle, 'Color', e, 2)
    link(m, e, 'Color', emit, 'Color')
    return m

def bake(material, filepath):
    reset()
    bpy.ops.mesh.primitive_plane_add(size=2, location=(0, 0, 0))
    plane = bpy.context.active_object
    plane.data.materials.append(material)
    img = bpy.data.images.new("BakeTarget", SIZE, SIZE, alpha=False)
    node_img = material.node_tree.nodes.new('ShaderNodeTexImage')
    node_img.image = img
    material.node_tree.nodes.active = node_img
    node_img.select = True
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 4
    scene.cycles.device = 'CPU'
    bpy.ops.object.bake(type='EMIT', use_clear=True)
    # crossfade a border band with the wrapped copy: seamless tile
    import numpy as np
    w, h = img.size
    px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
    band = 160
    fx = np.minimum(np.arange(w), w - 1 - np.arange(w)) / band
    fy = np.minimum(np.arange(h), h - 1 - np.arange(h)) / band
    f = np.minimum(1.0, np.minimum(fx[None, :], fy[:, None]))
    f = f * f * (3 - 2 * f)
    wrapped = np.roll(px, (h // 2, w // 2), axis=(0, 1))
    out = wrapped * (1 - f[..., None]) + px * f[..., None]
    img.pixels = out.reshape(-1).tolist()
    img.filepath_raw = filepath
    img.file_format = 'JPEG'
    img.save()
    bpy.data.images.remove(img)
    print("BAKED", filepath)

def normal_from_height(height_path, normal_path, strength=3.2):
    import numpy as np
    img = bpy.data.images.load(height_path)
    w, h = img.size
    px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
    lum = px[..., :3].mean(axis=2)
    dx = (np.roll(lum, -1, axis=1) - np.roll(lum, 1, axis=1)) * strength
    dy = (np.roll(lum, -1, axis=0) - np.roll(lum, 1, axis=0)) * strength
    inv = 1.0 / np.sqrt(dx * dx + dy * dy + 1.0)
    out = np.empty((h, w, 4), dtype=np.float32)
    out[..., 0] = (-dx * inv) * 0.5 + 0.5
    out[..., 1] = (-dy * inv) * 0.5 + 0.5
    out[..., 2] = inv * 0.5 + 0.5
    out[..., 3] = 1.0
    nimg = bpy.data.images.new("NormalBake", w, h, alpha=False)
    nimg.pixels = out.reshape(-1).tolist()
    nimg.filepath_raw = normal_path
    nimg.file_format = 'JPEG'
    nimg.save()
    print("NORMAL", normal_path)

bake(build_material('diffuse'), os.path.join(TEX, "blender_ground_diff.jpg"))
height_tmp = os.path.join(TEX, "_ground_height.jpg")
bake(build_material('height'), height_tmp)
normal_from_height(height_tmp, os.path.join(TEX, "blender_ground_nor.jpg"))
os.remove(height_tmp)
bake(build_material('rough'), os.path.join(TEX, "blender_ground_rough.jpg"))
print("GROUND DONE")
