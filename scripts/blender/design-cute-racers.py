"""Create soft, toy-like seated cat and dog racers from Blender meshes.

The source GLBs stay untouched. These new rigged copies use the round proportions,
large glossy eyes, blush, and simple color blocking from the supplied reference.
"""
import bpy
import math
import os
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "models", "drivers")


def reset_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.armatures, bpy.data.actions):
        for block in list(datablocks):
            if block.users == 0:
                datablocks.remove(block)


def material(name, color, roughness=0.58, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1.0)
    mat.use_nodes = True
    shader = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = (*color, 1.0)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    return mat


PARTS = []


def weight_to(obj, bone):
    group = obj.vertex_groups.new(name=bone)
    group.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
    PARTS.append(obj)
    return obj


def orb(name, location, scale, mat, bone="root", segments=32):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=24, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    for face in obj.data.polygons:
        face.use_smooth = True
    return weight_to(obj, bone)


def cone(name, location, radius, depth, mat, bone="head"):
    bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=radius, radius2=0.025, depth=depth, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale.y = 0.52
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    for face in obj.data.polygons:
        face.use_smooth = True
    return weight_to(obj, bone)


def curve_mesh(name, points, mat, bone="head", bevel=0.012):
    data = bpy.data.curves.new(name, "CURVE")
    data.dimensions = "3D"
    data.resolution_u = 16
    data.bevel_depth = bevel
    data.bevel_resolution = 4
    spline = data.splines.new("BEZIER")
    spline.bezier_points.add(len(points) - 1)
    for point, co in zip(spline.bezier_points, points):
        point.co = co
        point.handle_left_type = "AUTO"
        point.handle_right_type = "AUTO"
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.object
    obj.select_set(False)
    return weight_to(obj, bone)


def add_pet_parts(kind):
    cat = kind == "cat"
    coat = material(f"{kind}_warm_coat", (0.92, 0.48, 0.20) if cat else (0.72, 0.48, 0.30), 0.82)
    dark = material(f"{kind}_markings", (0.50, 0.23, 0.11) if cat else (0.34, 0.21, 0.16), 0.78)
    cream = material(f"{kind}_cream", (1.00, 0.86, 0.67), 0.84)
    pink = material(f"{kind}_blush", (1.00, 0.40, 0.50), 0.48)
    inner = material(f"{kind}_ear_inner", (0.96, 0.36, 0.50), 0.72)
    ink = material(f"{kind}_eyes_nose", (0.055, 0.035, 0.045), 0.16)
    shine = material(f"{kind}_eye_glints", (1.0, 0.96, 0.88), 0.12)
    gold = material(f"{kind}_tag", (1.00, 0.67, 0.16), 0.28, 0.18)

    # Rounded seated body, little paws, and a large head like the reference toy figures.
    orb(f"{kind}_body", (0, 0.03, 0.50), (0.34, 0.31, 0.43), coat, "root")
    orb(f"{kind}_belly", (0, -0.245, 0.47), (0.235, 0.075, 0.27), cream, "root")
    for side in (-1, 1):
        orb(f"{kind}_leg_{side}", (side * 0.18, -0.015, 0.18), (0.16, 0.21, 0.14), coat, "root")
        orb(f"{kind}_paw_{side}", (side * 0.30, -0.19, 0.56), (0.14, 0.17, 0.14), coat, "root")

    orb(f"{kind}_head", (0, -0.015, 1.04), (0.49, 0.42, 0.47), coat, "head", 40)
    # Eyes sit on the forward (-Y) face and have a small warm iris and bright catchlight.
    for side in (-1, 1):
        orb(f"{kind}_eye_white_{side}", (side * 0.18, -0.396, 1.12), (0.105, 0.047, 0.125), shine, "head")
        orb(f"{kind}_iris_{side}", (side * 0.18, -0.435, 1.115), (0.078, 0.041, 0.096), gold, "head")
        orb(f"{kind}_pupil_{side}", (side * 0.18, -0.469, 1.115), (0.056, 0.025, 0.076), ink, "head")
        orb(f"{kind}_glint_{side}", (side * 0.205, -0.493, 1.153), (0.025, 0.014, 0.03), shine, "head", 20)
        orb(f"{kind}_cheek_{side}", (side * 0.31, -0.386, 0.94), (0.105, 0.035, 0.063), pink, "head")

    if cat:
        for side in (-1, 1):
            cone(f"cat_pointed_ear_{side}", (side * 0.30, -0.005, 1.44), 0.205, 0.43, coat)
            cone(f"cat_inner_ear_{side}", (side * 0.30, -0.125, 1.435), 0.112, 0.29, inner)
            # Three fine cheek whiskers on each side.
            for row in range(3):
                z = 0.91 + row * 0.045
                curve_mesh(f"cat_whisker_{side}_{row}", [(side * 0.34, -0.43, z), (side * 0.46, -0.435, z + (row - 1) * 0.035), (side * 0.56, -0.42, z + (row - 1) * 0.07)], cream, "head", 0.006)
        orb("cat_muzzle_left", (-0.085, -0.435, 0.895), (0.105, 0.062, 0.073), cream, "head")
        orb("cat_muzzle_right", (0.085, -0.435, 0.895), (0.105, 0.062, 0.073), cream, "head")
        orb("cat_pink_nose", (0, -0.496, 0.92), (0.043, 0.022, 0.03), inner, "head")
        for x in (-0.22, 0, 0.22):
            curve_mesh(f"cat_forehead_stripe_{x}", [(x, -0.37, 1.37), (x * 0.82, -0.42, 1.31), (x * 0.7, -0.445, 1.26)], dark, "head", 0.018)
        curve_mesh("cat_smile", [(-0.07, -0.489, 0.85), (0, -0.50, 0.82), (0.07, -0.489, 0.85)], dark, "head", 0.009)
    else:
        for side in (-1, 1):
            orb(f"dog_floppy_ear_{side}", (side * 0.45, -0.015, 1.02), (0.19, 0.16, 0.34), dark, "head")
        orb("dog_muzzle", (0, -0.405, 0.91), (0.19, 0.09, 0.13), cream, "head")
        orb("dog_nose", (0, -0.493, 0.955), (0.062, 0.03, 0.042), ink, "head")
        curve_mesh("dog_smile", [(-0.09, -0.48, 0.85), (0, -0.49, 0.82), (0.09, -0.48, 0.85)], dark, "head", 0.009)
        # A bright collar and tiny muzzle freckles keep the dog face open and friendly.
        for side in (-1, 1):
            for j in range(2):
                orb(f"dog_freckle_{side}_{j}", (side * (0.105 + j * 0.055), -0.493, 0.90 + (j % 2) * 0.045), (0.012, 0.009, 0.012), dark, "head", 12)
        collar = material("dog_coral_collar", (0.95, 0.14, 0.28), 0.44)
        bpy.ops.mesh.primitive_torus_add(major_radius=0.29, minor_radius=0.035, major_segments=40, minor_segments=12, location=(0, 0.02, 0.76))
        ring = bpy.context.object
        ring.name = "dog_collar"
        ring.data.materials.append(collar)
        for face in ring.data.polygons:
            face.use_smooth = True
        weight_to(ring, "root")
        orb("dog_collar_tag", (0, -0.30, 0.70), (0.06, 0.035, 0.08), gold, "root", 20)

    # A curved tail is its own animated bone-weighted mesh.
    if cat:
        tail_points = [(0.0, 0.30, 0.52), (0.22, 0.42, 0.68), (0.25, 0.50, 0.98), (0.08, 0.53, 1.02)]
    else:
        tail_points = [(0.0, 0.30, 0.49), (0.18, 0.44, 0.54), (0.22, 0.52, 0.74), (0.06, 0.56, 0.78)]
    curve_mesh(f"{kind}_curled_tail", tail_points, coat, "tail", 0.075 if cat else 0.09)


def create_rig(kind):
    data = bpy.data.armatures.new(f"{kind}_toy_rig")
    rig = bpy.data.objects.new(f"{kind}_toy_rig", data)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    root = data.edit_bones.new("root")
    root.head = (0, 0, 0.05)
    root.tail = (0, 0, 0.78)
    head = data.edit_bones.new("head")
    head.head = (0, 0, 0.78)
    head.tail = (0, 0, 1.28)
    head.parent = root
    tail = data.edit_bones.new("tail")
    tail.head = (0, 0.25, 0.52)
    tail.tail = (0, 0.55, 0.76)
    tail.parent = root
    bpy.ops.object.mode_set(mode="OBJECT")
    rig.select_set(False)
    return rig


def join_skinned_parts(kind, rig):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in PARTS:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = PARTS[0]
    bpy.ops.object.join()
    mesh = bpy.context.object
    mesh.name = f"{kind}_toy_mesh"
    mesh.data.name = f"{kind}_toy_geometry"
    modifier = mesh.modifiers.new("toy_rig", "ARMATURE")
    modifier.object = rig
    mesh.parent = rig
    mesh.matrix_parent_inverse = rig.matrix_world.inverted()
    mesh.select_set(False)
    return mesh


def add_idle(rig, kind):
    scene = bpy.context.scene
    scene.frame_start = 1
    scene.frame_end = 60
    scene.render.fps = 30
    rig.animation_data_create()
    action = bpy.data.actions.new("idle")
    rig.animation_data.action = action
    scene.frame_set(1)
    for frame, a in zip((1, 16, 31, 46, 60), (0, 0.055, 0, -0.055, 0)):
        scene.frame_set(frame)
        head = rig.pose.bones["head"]
        head.rotation_mode = "XYZ"
        head.rotation_euler.x = a
        head.rotation_euler.z = a * 0.55
        head.keyframe_insert(data_path="rotation_euler", frame=frame, group="head")
        tail = rig.pose.bones["tail"]
        tail.rotation_mode = "XYZ"
        tail.rotation_euler.z = a * (5.0 if kind == "cat" else 8.0)
        tail.keyframe_insert(data_path="rotation_euler", frame=frame, group="tail")
    scene.frame_set(1)


def add_studio(kind):
    # A simple Blender preview setup; export selection excludes the studio.
    floor = material("studio_floor", (0.80, 0.73, 0.54), 0.9)
    bpy.ops.mesh.primitive_plane_add(size=8, location=(0, 0, -0.035))
    bpy.context.object.name = "Studio floor"
    bpy.context.object.data.materials.append(floor)
    bpy.ops.object.camera_add(location=(2.9, -5.2, 2.0))
    camera = bpy.context.object
    camera.name = "Pet portrait camera"
    camera.rotation_euler = (Vector((0, 0, 0.78)) - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.lens = 56
    bpy.context.scene.camera = camera
    bpy.ops.object.light_add(type="AREA", location=(-3, -4, 4))
    bpy.context.object.name = "Soft key"
    bpy.context.object.data.energy = 430
    bpy.context.object.data.shape = "DISK"
    bpy.context.object.data.size = 4
    bpy.ops.object.light_add(type="AREA", location=(3, 0, 2.8))
    bpy.context.object.name = "Warm fill"
    bpy.context.object.data.energy = 220
    bpy.context.object.data.size = 3
    bpy.context.scene.render.engine = "BLENDER_EEVEE"
    bpy.context.scene.render.resolution_x = 800
    bpy.context.scene.render.resolution_y = 800
    bpy.context.scene.render.resolution_percentage = 75
    bpy.context.scene.world.color = (0.72, 0.68, 0.53)


def build(kind):
    reset_scene()
    PARTS.clear()
    add_pet_parts(kind)
    rig = create_rig(kind)
    mesh = join_skinned_parts(kind, rig)
    add_idle(rig, kind)
    add_studio(kind)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "scripts", "blender", f"cute-{kind}-racer.blend"))
    bpy.ops.object.select_all(action="DESELECT")
    rig.select_set(True)
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(OUT, f"mount-{kind}-cute.glb"),
        export_format="GLB",
        use_selection=True,
        export_animations=True,
        export_frame_range=True,
        export_yup=True,
        export_cameras=False,
        export_lights=False,
    )
    print(f"CREATED {kind} Blender project and animated GLB")


os.makedirs(OUT, exist_ok=True)
build("cat")
build("dog")
