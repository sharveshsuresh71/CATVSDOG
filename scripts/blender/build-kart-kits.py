import bpy, math, os, sys
SRC = "/home/claude/car/Models/GLB format"
OUT = sys.argv[sys.argv.index("--") + 1]
os.makedirs(OUT, exist_ok=True)
# game kart class -> Kenney car
MAP = {"speed": "race", "monster": "suv", "rocket": "race-future",
       "sports": "sedan-sports", "legendary": "suv-luxury"}
TARGET_LEN = 3.1   # large: a clearly bigger kart than the game's original length range

def set_input(node, name, value):
    if name in node.inputs:
        node.inputs[name].default_value = value

def refine(obj):
    is_wheel = obj.name.startswith("wheel")
    for slot in obj.material_slots:
        if not slot.material: continue
        mat = slot.material.copy(); slot.material = mat
        b = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        if is_wheel:
            set_input(b, "Metallic", 0.0); set_input(b, "Roughness", 0.85)
        else:
            set_input(b, "Metallic", 0.35); set_input(b, "Roughness", 0.3)
            set_input(b, "Coat Weight", 0.8); set_input(b, "Coat Roughness", 0.05)
    for p in obj.data.polygons: p.use_smooth = True
    if not is_wheel:
        bev = obj.modifiers.new("Bevel", 'BEVEL')
        bev.width = 0.01; bev.segments = 2
        bev.limit_method = 'ANGLE'; bev.angle_limit = math.radians(35)

def select_only(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]

def world_bounds(objs):
    xs, ys, zs = [], [], []
    for o in objs:
        for v in o.bound_box:
            w = o.matrix_world @ __import__('mathutils').Vector(v)
            xs.append(w.x); ys.append(w.y); zs.append(w.z)
    return (min(xs), max(xs)), (min(ys), max(ys)), (min(zs), max(zs))

for profile, kenney in MAP.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, kenney + ".glb"))
    objs = [o for o in bpy.data.objects if o.type == 'MESH']
    wheels_f = [o for o in objs if o.name.startswith("wheel-front")]
    wheels_b = [o for o in objs if o.name.startswith("wheel-back")]
    fy = sum(o.location.y for o in wheels_f) / max(1, len(wheels_f))
    by = sum(o.location.y for o in wheels_b) / max(1, len(wheels_b))
    # Blender -Y is forward so it exports to glTF +Z (the game's forward).
    if fy > by:
        select_only(objs)
        for o in objs: o.rotation_euler.z += math.pi
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    # centre on x/y, sit on the ground at z=0
    (x0, x1), (y0, y1), (z0, z1) = world_bounds(objs)
    select_only(objs)
    for o in objs: o.location += __import__('mathutils').Vector((-(x0+x1)/2, -(y0+y1)/2, -z0))
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
    (_, _), (y0, y1), (_, _) = world_bounds(objs)
    s = TARGET_LEN / (y1 - y0)
    select_only(objs)
    for o in objs: o.scale = (s, s, s)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    # wheel origins at their centres so spinning and steering pivot correctly
    for o in objs:
        if o.name.startswith("wheel"):
            select_only([o])
            bpy.ops.object.origin_set(type='ORIGIN_GEOMETRY', center='BOUNDS')
    for o in objs: refine(o)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, profile + ".glb"), export_format='GLB', use_selection=False)
    names = sorted(o.name for o in objs)
    wpos = {o.name: tuple(round(c, 3) for c in o.location) for o in objs if o.name.startswith("wheel")}
    print("KIT", profile, kenney, "scaleTo", TARGET_LEN, "wheels", wpos, "objs", names)
