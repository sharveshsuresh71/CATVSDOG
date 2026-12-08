"""Prepare the supplied Mad Kart for the Vite game's smooth, animated vehicle rig."""
import bpy
from mathutils import Matrix, Vector

SOURCE = r"C:\Users\sweth\Downloads\kart design\mad_kart.glb"
ROOT = r"C:\Users\sweth\Downloads\CAT-VS-DOG\CAT-VS-DOG"
GLB_OUT = ROOT + r"\public\models\karts\mad-kart.glb"
BLEND_OUT = ROOT + r"\scripts\blender\mad-kart.blend"


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
        for block in list(datablocks):
            if block.users == 0:
                datablocks.remove(block)


def material_of(obj):
    return obj.data.materials[0].name if obj.data.materials else ""


def join_parts(parts, name):
    if not parts:
        return None
    bpy.ops.object.select_all(action="DESELECT")
    for obj in parts:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    result = bpy.context.object
    result.name = name
    result.data.name = name + "Geometry"
    return result


def bounds(obj):
    points = [obj.matrix_world @ Vector(corner) for corner in obj.bound_box]
    lo = Vector((min(p.x for p in points), min(p.y for p in points), min(p.z for p in points)))
    hi = Vector((max(p.x for p in points), max(p.y for p in points), max(p.z for p in points)))
    return (lo + hi) * 0.5, hi - lo


def split_axle(material_name, axle):
    sources = [obj for obj in bpy.context.scene.objects if obj.type == "MESH" and material_of(obj) == material_name]
    if not sources:
        return
    source = sources[0]
    bpy.ops.object.select_all(action="DESELECT")
    source.select_set(True)
    bpy.context.view_layer.objects.active = source
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.separate(type="LOOSE")
    bpy.ops.object.mode_set(mode="OBJECT")

    parts = [obj for obj in bpy.context.scene.objects if obj.type == "MESH" and material_of(obj) == material_name]
    sides = {"left": [], "right": []}
    for obj in parts:
        center, size = bounds(obj)
        if axle == "front":
            # The model's front axle is the separated pair of large, treaded wheel meshes.
            is_wheel = 0.18 < abs(center.x) < 0.62 and -0.56 < center.y < -0.08 and -0.52 < center.z < -0.04 and size.y > 0.25 and size.z > 0.2
        else:
            # Rear wheel rings are several loose pieces per side; group each side into one pivot.
            is_wheel = 0.25 < abs(center.x) < 0.68 and center.y > 0.38 and abs(center.z + 0.27) < 0.13 and size.y > 0.35 and size.z > 0.35
        if is_wheel:
            sides["right" if center.x > 0 else "left"].append(obj)

    used = {obj for pieces in sides.values() for obj in pieces}
    for side, pieces in sides.items():
        wheel = join_parts(pieces, f"wheel-{axle}-{side}")
        if wheel:
            bpy.context.view_layer.objects.active = wheel
            bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
            for poly in wheel.data.polygons:
                poly.use_smooth = True

    remaining = [obj for obj in bpy.context.scene.objects if obj.type == "MESH" and material_of(obj) == material_name and obj not in used and not obj.name.startswith("wheel-")]
    join_parts(remaining, f"madkart-{material_name.lower()}")


def improve_pbr_materials():
    for material in bpy.data.materials:
        if not material.use_nodes:
            continue
        shader = next((node for node in material.node_tree.nodes if node.type == "BSDF_PRINCIPLED"), None)
        if shader is None:
            continue
        name = material.name.lower()
        if "carroceria" in name:
            shader.inputs["Metallic"].default_value = 0.28
            shader.inputs["Roughness"].default_value = 0.32
            coat = shader.inputs.get("Coat Weight") or shader.inputs.get("Clearcoat")
            coat_rough = shader.inputs.get("Coat Roughness") or shader.inputs.get("Clearcoat Roughness")
            if coat:
                coat.default_value = 0.5
            if coat_rough:
                coat_rough.default_value = 0.18
        elif "chassi" in name or "engine" in name:
            shader.inputs["Metallic"].default_value = 0.68
            shader.inputs["Roughness"].default_value = 0.42
        for node in material.node_tree.nodes:
            if node.type == "TEX_IMAGE" and node.image:
                node.image.pack()


def add_front_steering_pivots():
    """Parent each front wheel under a centre pivot without changing its pose."""
    wheels = sorted(
        (obj for obj in bpy.context.scene.objects if obj.type == "MESH" and obj.name.startswith("wheel-front-")),
        key=lambda obj: obj.name,
    )
    for wheel in wheels:
        world = wheel.matrix_world.copy()
        side = "left" if "left" in wheel.name.lower() else "right"
        pivot = bpy.data.objects.new(f"steer-front-{side}", None)
        pivot.empty_display_type = "PLAIN_AXES"
        pivot.empty_display_size = 0.12
        bpy.context.collection.objects.link(pivot)
        pivot.matrix_world = world
        wheel.parent = pivot
        wheel.matrix_parent_inverse = Matrix.Identity(4)
        wheel.matrix_world = world
        print(f"FRONT PIVOT {pivot.name} -> {wheel.name}")


def add_preview_rig():
    bpy.ops.object.camera_add(location=(3.2, 3.4, 2.6))
    camera = bpy.context.object
    camera.name = "Kart Studio Camera"
    camera.rotation_euler = (Vector((0, 0, 0)) - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.lens = 55
    bpy.context.scene.camera = camera
    for name, location, power, size in (
        ("Key Softbox", (3, 1, 4), 900, 3.5),
        ("Fill Softbox", (-3, 1, 2), 550, 3.0),
        ("Rim Strip", (0, -4, 3), 1100, 2.5),
    ):
        bpy.ops.object.light_add(type="AREA", location=location)
        light = bpy.context.object
        light.name = name
        light.data.energy = power
        light.data.shape = "DISK"
        light.data.size = size
        light.rotation_euler = (Vector((0, 0, 0)) - light.location).to_track_quat("-Z", "Y").to_euler()


clear_scene()
bpy.ops.import_scene.gltf(filepath=SOURCE)
for obj in list(bpy.context.scene.objects):
    if obj.type == "MESH":
        name = material_of(obj).lower()
        if name == "carroceria":
            obj.name = "madkart-body"
        elif name == "front":
            obj.name = "madkart-front"
        elif name == "engine":
            obj.name = "madkart-engine"
        elif name == "chassi":
            obj.name = "madkart-chassi"
        elif name == "19___default":
            obj.name = "madkart-small-trim"
        for poly in obj.data.polygons:
            poly.use_smooth = True

split_axle("engine", "front")
split_axle("chassi", "rear")
add_front_steering_pivots()
improve_pbr_materials()
bpy.ops.file.pack_all()
bpy.ops.export_scene.gltf(
    filepath=GLB_OUT,
    export_format="GLB",
    export_animations=False,
    export_apply=False,
    export_extras=True,
    export_tangents=True,
    export_image_format="AUTO",
)
add_preview_rig()
bpy.context.scene.render.engine = "BLENDER_EEVEE"
bpy.context.scene.render.resolution_x = 1280
bpy.context.scene.render.resolution_y = 800
bpy.context.scene.render.resolution_percentage = 100
bpy.context.scene.view_settings.view_transform = "AgX"
bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
print("Exported Mad Kart with wheel pivots:", GLB_OUT)
