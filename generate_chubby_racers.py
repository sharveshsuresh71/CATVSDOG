"""
Cat vs Dog - chubby racer generator (Blender 4.x / 5.x).

Run once inside Blender (Scripting tab > Open > Run Script), or from a terminal:
  blender -b --python generate_chubby_racers.py -- "C:/path/to/CAT-VS-DOG/public/models/racers"

Writes ten GLBs named racer-<id>.glb (tiger, snowball, shadow, orangecat, ninjacat,
goldenretriever, bulldog, husky, corgi, dalmatian). Each is one joined mesh with its
own colours, about 6k-11k triangles. Origin is at the base; scale is 1.3 m tall.
"""
import bpy, os, sys, math, random
from mathutils import Vector

# ---- output folder: command-line argument after "--", else the default below ----
if "--" in sys.argv:
    OUT = sys.argv[sys.argv.index("--") + 1]
else:
    OUT = os.path.join(os.path.expanduser("~"), "Downloads", "CAT-VS-DOG", "public", "models", "racers")
os.makedirs(OUT, exist_ok=True)


def clear_all():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    for coll in (bpy.data.meshes, bpy.data.metaballs):
        for m in list(coll):
            if m.users == 0:
                coll.remove(m)
    for m in list(bpy.data.materials):
        if m.users == 0:
            bpy.data.materials.remove(m)


def mkmat(name, hexc, rough=0.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    h = hexc.lstrip('#')
    rgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    b.inputs["Base Color"].default_value = (*[c ** 2.2 for c in rgb], 1.0)
    b.inputs["Roughness"].default_value = rough
    return m


def sph(loc, scale, m, seg=24):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=seg, ring_count=seg // 2, location=loc)
    o = bpy.context.active_object
    o.scale = scale
    o.data.materials.append(m)
    bpy.ops.object.transform_apply(scale=True)
    bpy.ops.object.shade_smooth()
    return o


def cone3(loc, scale, rot, m):
    bpy.ops.mesh.primitive_cone_add(vertices=3, radius1=1, depth=2, location=loc)
    o = bpy.context.active_object
    o.scale = scale
    o.rotation_euler = rot
    o.data.materials.append(m)
    bpy.ops.object.transform_apply(scale=True, rotation=True)
    bpy.ops.object.shade_smooth()
    return o


def blob_body(name, elems, m):
    """Organic torso/limbs/tail as one metaball, converted to a mesh."""
    mb = bpy.data.metaballs.new(name + '_mb')
    mb.resolution = 0.04
    mb.render_resolution = 0.04
    ob = bpy.data.objects.new(name, mb)
    bpy.context.collection.objects.link(ob)
    for typ, co, rad, stiff in elems:
        e = mb.elements.new(type=typ)
        e.co = Vector(co)
        e.radius = rad
        e.stiffness = stiff
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    ob.data.materials.append(m)
    bpy.ops.object.convert(target='MESH')
    o = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    return o


SPECIES = {
    'tiger':           dict(kind='cat', fur='#ff9a3c', belly='#fff4e0', dark='#6b2f14', eye='#9be94f', ear_in='#ff9fbf', tail='long', stripes=True),
    'snowball':        dict(kind='cat', fur='#fbfcff', belly='#ffffff', dark='#a9d4f0', eye='#5fc7ff', ear_in='#ffb6c9', tail='bushy'),
    'shadow':          dict(kind='cat', fur='#3d3f63', belly='#9a9cc2', dark='#1c1d33', eye='#ff7fb0', ear_in='#ff7fb0', tail='spiky'),
    'orangecat':       dict(kind='cat', fur='#ffad4f', belly='#fff3dc', dark='#c46a2e', eye='#9be94f', ear_in='#ff9fbf', tail='long', stripes=True),
    'ninjacat':        dict(kind='cat', fur='#2b2e48', belly='#6d7291', dark='#14162a', eye='#ff4f6d', ear_in='#ff4f6d', tail='bushy', band=True),
    'goldenretriever': dict(kind='dog', fur='#f2bf66', belly='#fff6e0', dark='#b07a3e', eye='#3b2a1a', ear_in='#b07a3e', tail='bushy', snout=0.2),
    'bulldog':         dict(kind='dog', fur='#cfa07f', belly='#fbe9d6', dark='#6b4848', eye='#2a1d1d', ear_in='#6b4848', tail='short', snout=0.12),
    'husky':           dict(kind='dog', fur='#93aec3', belly='#f8fcfa', dark='#3c5264', eye='#7fd3ff', ear_in='#3c5264', tail='bushy', snout=0.2, mask=True),
    'corgi':           dict(kind='dog', fur='#e8995a', belly='#fff6e2', dark='#9a5536', eye='#3b2a1a', ear_in='#9a5536', tail='short', snout=0.15, short=True),
    'dalmatian':       dict(kind='dog', fur='#fbf9f2', belly='#ffffff', dark='#2b2d3a', eye='#3b2a1a', ear_in='#2b2d3a', tail='long', snout=0.17, spots=True),
}


def build(rid, s):
    P = []
    fur = mkmat(rid + '_fur', s['fur'], 0.55)
    bel = mkmat(rid + '_belly', s['belly'], 0.55)
    dk = mkmat(rid + '_dark', s['dark'], 0.55)
    iris = mkmat(rid + '_iris', s['eye'], 0.12)
    black = mkmat(rid + '_black', '#15131a', 0.2)
    white = mkmat(rid + '_white', '#ffffff', 0.08)
    pink = mkmat(rid + '_pink', s['ear_in'], 0.4)
    blush = mkmat(rid + '_blush', '#ff7f9e', 0.5)
    band = mkmat(rid + '_band', '#e8384f', 0.35)
    sn = s.get('snout', 0.0)
    short = s.get('short', False)
    legz = 0.08 if short else 0.11

    # torso, shoulders, stubby legs and tail as one organic metaball
    E = [('BALL', (0, 0, 0.34), 0.36, 1.0),
         ('ELLIPSOID', (0, 0.05, 0.2), 0.26, 1.0)]
    for sx in (-1, 1):
        E.append(('BALL', (sx * 0.24, -0.02, 0.5), 0.14, 0.8))
        E.append(('BALL', (sx * 0.17, -0.14, legz), 0.17, 0.9))
    tl = {'long': 6, 'bushy': 5, 'spiky': 5, 'short': 3}[s['tail']]
    tr = {'long': 0.09, 'bushy': 0.15, 'spiky': 0.08, 'short': 0.13}[s['tail']]
    for i in range(tl):
        E.append(('BALL', (0, 0.24 + 0.12 * i, 0.28 + 0.08 * i), tr - 0.012 * i, 1.0))
    P.append(blob_body(rid + '_body', E, fur))

    # chubby head
    P.append(sph((0, 0, 0.86), (0.5, 0.46, 0.46), fur))
    if s.get('mask'):
        P.append(sph((0, -0.3, 0.97), (0.36, 0.14, 0.2), dk))
    for sx in (-1, 1):
        P.append(sph((sx * 0.4, -0.02, 0.76), (0.2, 0.18, 0.2), fur))   # cheek puffs
        P.append(sph((sx * 0.36, -0.36, 0.78), (0.1, 0.05, 0.07), blush))

    # belly and muzzle
    P.append(sph((0, -0.15, 0.36), (0.26, 0.14, 0.24), bel))
    if s['kind'] == 'cat':
        P.append(sph((0, -0.44, 0.8), (0.12, 0.06, 0.08), bel))
        P.append(sph((0, -0.5, 0.84), (0.05, 0.04, 0.04), pink))
    else:
        P.append(sph((0, -0.42, 0.74), (0.12 + sn * 0.4, 0.1, 0.1 + sn * 0.2), bel))
        P.append(sph((0, -0.52, 0.79), (0.065, 0.05, 0.05), black))

    # big glossy eyes with highlights
    for sx in (-1, 1):
        ex = sx * 0.2
        P.append(sph((ex, -0.42, 0.9), (0.14, 0.07, 0.16), black))
        P.append(sph((ex, -0.45, 0.92), (0.1, 0.05, 0.12), iris))
        P.append(sph((ex + 0.04, -0.5, 0.96), (0.04, 0.03, 0.04), white))

    # ears: cats pointed, dogs floppy
    for sx in (-1, 1):
        if s['kind'] == 'cat':
            P.append(cone3((sx * 0.3, -0.02, 1.2), (0.16, 0.1, 0.26), (0, 0, sx * -0.3), fur))
            P.append(cone3((sx * 0.3, -0.05, 1.18), (0.08, 0.05, 0.16), (0, 0, sx * -0.3), pink))
        else:
            P.append(sph((sx * 0.44, 0.0, 0.8), (0.16, 0.14, 0.3), dk))

    if s.get('band'):   # ninja headband
        P.append(sph((0, 0, 1.0), (0.5, 0.48, 0.07), band))
        P.append(sph((0.48, 0.05, 1.02), (0.12, 0.05, 0.16), band))

    # arms and feet
    for sx in (-1, 1):
        P.append(sph((sx * 0.32, -0.08, 0.4), (0.12, 0.12, 0.18), fur))
        P.append(sph((sx * 0.25, -0.34, 0.5), (0.11, 0.11, 0.11), fur))
        P.append(sph((sx * 0.17, -0.25, 0.06), (0.17, 0.19, 0.09), dk))

    if s.get('stripes'):
        for x in (-0.16, 0.0, 0.16):
            P.append(sph((x, -0.5, 1.2), (0.035, 0.05, 0.12), dk))
    if s.get('spots'):
        rnd = random.Random(11)
        n = 0
        while n < 14:
            d = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)))
            if d.length < 0.2:
                continue
            d.normalize()
            if d.y < -0.4 or d.z < -0.2:
                continue
            loc = Vector((0, 0, 0.34)) + Vector((d.x * 0.36, d.y * 0.36, d.z * 0.36))
            P.append(sph(tuple(loc), (0.08, 0.06, 0.08), dk))
            n += 1
    return P


results = {}
for rid, s in SPECIES.items():
    clear_all()
    parts = build(rid, s)
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = 'racer-' + rid
    obj.scale = (1.3, 1.3, 1.3)
    bpy.ops.object.transform_apply(scale=True)
    path = os.path.join(OUT, 'racer-' + rid + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True)
    results[rid] = len(obj.data.polygons)
    print("Exported", path, "triangles:", results[rid])
