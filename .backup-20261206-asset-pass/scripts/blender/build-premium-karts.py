"""Build five named, PBR-ready kart GLBs for Cat vs Dog.

Run with Blender 4.x or 5.x:
  blender --background --python scripts/blender/build-premium-karts.py

The exported vehicles use Blender's -Y-forward convention, which the game's GLTF loader maps
to Three.js +Z-forward. Each wheel assembly is named so the game can steer and spin it.
"""
import bpy
import math
import os
from mathutils import Vector


ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "models", "premium-karts")
os.makedirs(OUT, exist_ok=True)


def material(name, color, metallic=0.0, roughness=0.5, coat=0.0, alpha=1.0, emission=None):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, alpha)
    mat.use_nodes = True
    bsdf = next(node for node in mat.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    def set_input(key, value):
        if key in bsdf.inputs:
            bsdf.inputs[key].default_value = value
    set_input("Base Color", (*color, alpha))
    set_input("Metallic", metallic)
    set_input("Roughness", roughness)
    set_input("Coat Weight", coat)
    set_input("Coat Roughness", 0.12)
    set_input("Alpha", alpha)
    if emission:
        set_input("Emission Color", (*emission, 1.0))
        set_input("Emission Strength", 2.5)
    if alpha < 1.0:
        mat.surface_render_method = "DITHERED"
    return mat


PAINT = material("BodyPaint", (0.08, 0.42, 0.58), 0.18, 0.24, 0.85)
TRIM = material("GraphiteTrim", (0.035, 0.045, 0.06), 0.25, 0.38, 0.15)
RUBBER = material("TireRubber", (0.018, 0.021, 0.026), 0.0, 0.82)
ALLOY = material("WheelAlloy", (0.54, 0.63, 0.7), 0.8, 0.24, 0.25)
GLASS = material("CabinGlass", (0.045, 0.14, 0.19), 0.12, 0.14, 0.7, 0.8)
LIGHT = material("HeadlampLens", (0.85, 0.93, 1.0), 0.05, 0.2, 0.3, emission=(0.75, 0.88, 1.0))
TAIL = material("TailLampLens", (0.7, 0.035, 0.025), 0.05, 0.2, 0.25, emission=(0.8, 0.025, 0.01))
RADIATOR = material("RadiatorMesh", (0.035, 0.05, 0.06), 0.42, 0.7)
ACCENT = material("RaceAccent", (0.92, 0.42, 0.055), 0.28, 0.26, 0.6)
INTERIOR = material("InteriorFabric", (0.065, 0.085, 0.105), 0.0, 0.78)


def mesh_object(name, vertices, faces, mat, smooth=False):
    data = bpy.data.meshes.new(name + "Mesh")
    data.from_pydata(vertices, [], faces)
    data.materials.append(mat)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    if smooth:
        for poly in data.polygons:
            poly.use_smooth = True
    return obj


def bevel(obj, width=0.035, segments=3):
    mod = obj.modifiers.new("Soft automotive edge", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(28)
    obj.modifiers.new("Weighted body normals", "WEIGHTED_NORMAL")
    return obj


def cube(name, location, scale, mat, radius=0.025, rotation=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = scale
    if rotation:
        obj.rotation_euler = rotation
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if radius:
        bevel(obj, radius)
    return obj


def cylinder(name, location, radius, depth, mat, axis_x=False, vertices=32):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=location)
    obj = bpy.context.object
    obj.name = name
    if axis_x:
        obj.rotation_euler[1] = math.pi / 2
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = len(poly.vertices) == 4
    bevel(obj, 0.012, 2)
    return obj


def sphere(name, location, scale, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def body_shell(name, sections, mat):
    ring = [(-0.72, 0.0), (0.72, 0.0), (1.0, 0.38), (0.84, 0.70),
            (0.58, 1.0), (-0.58, 1.0), (-0.84, 0.70), (-1.0, 0.38)]
    vertices = []
    for y, half_width, z_bottom, z_top in sections:
        height = z_top - z_bottom
        for x_factor, z_factor in ring:
            vertices.append((half_width * x_factor, y, z_bottom + height * z_factor))
    faces = []
    n = len(ring)
    for section in range(len(sections) - 1):
        for i in range(n):
            a = section * n + i
            b = section * n + (i + 1) % n
            c = (section + 1) * n + (i + 1) % n
            d = (section + 1) * n + i
            faces.append((a, b, c, d))
    faces.append(tuple(range(n - 1, -1, -1)))
    faces.append(tuple((len(sections) - 1) * n + i for i in range(n)))
    return mesh_object(name, vertices, faces, mat, smooth=True)


def wheel(label, x, y, z, radius, width):
    side = "Left" if x > 0 else "Right"
    axle = "Front" if y < 0 else "Back"
    prefix = f"wheel{axle}{side}"
    bpy.ops.mesh.primitive_torus_add(major_segments=40, minor_segments=12, major_radius=radius * 0.72,
                                     minor_radius=radius * 0.28, location=(x, y, z))
    tire = bpy.context.object
    tire.name = prefix + "Tire"
    tire.rotation_euler[1] = math.pi / 2
    tire.scale.y = width / (radius * 2.0)
    tire.data.materials.append(RUBBER)
    for poly in tire.data.polygons:
        poly.use_smooth = True
    # Separate wheel-named parts are independently pivoted by the existing wheel rig.
    outer_x = x + (1 if x > 0 else -1) * width * 0.12
    cylinder(prefix + "Rim", (outer_x, y, z), radius * 0.52, width * 0.25, ALLOY, axis_x=True)
    cylinder(prefix + "Hub", (outer_x + (1 if x > 0 else -1) * width * 0.14, y, z), radius * 0.2, width * 0.12, TRIM, axis_x=True, vertices=20)
    for i in range(5):
        a = (2 * math.pi * i) / 5
        sphere(prefix + f"Lug{i + 1}",
               (outer_x + (1 if x > 0 else -1) * width * 0.23,
                y + math.sin(a) * radius * 0.34,
                z + math.cos(a) * radius * 0.34),
               (width * 0.045, radius * 0.055, radius * 0.055), ALLOY)


def windscreen(name, y, bottom_z, top_z, half_width_bottom, half_width_top, mat, slope=0.0):
    # A clean glass surface on the sloping front/rear edge of the cabin.
    dy = -slope if y < 0 else slope
    vertices = [(-half_width_bottom, y, bottom_z), (half_width_bottom, y, bottom_z),
                (half_width_top, y + dy, top_z), (-half_width_top, y + dy, top_z)]
    return mesh_object(name, vertices, [(0, 1, 2, 3)], mat)


def build_vehicle(profile):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    # Front is Blender -Y; the game handles GLTF's Y-up conversion consistently.
    monster = profile == "monster"
    width = 1.62 if monster else (1.56 if profile == "rocket" else 1.5)
    length = 3.35 if monster else 3.1
    wheel_r = 0.43 if monster else 0.34
    wheel_w = 0.32 if monster else 0.22
    wheel_x = 0.69 if monster else 0.59
    front_y = -1.02 if monster else -0.92
    rear_y = 1.0 if monster else 0.91
    wheel_z = wheel_r
    body_floor = 0.36 if monster else 0.28
    body_roof = 1.57 if monster else 1.26

    # Swept body shell, detailed wheel arches, side skirts and front splitter.
    sections = [(-length / 2, 0.46, body_floor + 0.09, body_floor + 0.34),
                (-length * 0.43, width * 0.43, body_floor, body_floor + 0.63),
                (-length * 0.24, width * 0.49, body_floor, body_floor + 0.77),
                (0.0, width * 0.5, body_floor, body_floor + 0.82),
                (length * 0.30, width * 0.49, body_floor, body_floor + 0.78),
                (length * 0.46, width * 0.44, body_floor + 0.04, body_floor + 0.63),
                (length / 2, 0.47, body_floor + 0.1, body_floor + 0.37)]
    body_shell("BodyPaint_SweptShell", sections, PAINT)
    cube("BodyPaint_Hood", (0, -0.78, body_floor + 0.68), (width * 0.74, 0.82, 0.12), PAINT, 0.08)
    cube("GraphiteFrontSplitter", (0, -length / 2 + 0.015, body_floor + 0.06), (width * 1.03, 0.24, 0.06), TRIM, 0.02)
    cube("GraphiteRearDiffuser", (0, length / 2 - 0.04, body_floor + 0.1), (width * 0.78, 0.22, 0.09), TRIM, 0.02)
    for s in (-1, 1):
        cube(f"GraphiteSideSill_{s}", (s * width * 0.43, 0.08, body_floor + 0.12), (0.12, 1.38, 0.13), TRIM, 0.03)
        # Sculpted fender shoulders above each wheel.
        for y in (front_y, rear_y):
            sphere(f"BodyPaint_Fender_{s}_{y}", (s * wheel_x, y, wheel_z + 0.25), (0.14, wheel_r * 1.2, 0.22), PAINT)

    # Class-specific cabin and roof profiles keep the lineup readable.
    if profile == "rocket":
        # Open-wheel cockpit with raised side pods and a compact driver's fairing.
        cube("BodyPaint_CockpitFairing", (0, -0.02, body_floor + 0.79), (0.72, 0.88, 0.34), PAINT, 0.12)
        cube("CabinGlass_WrapScreen", (0, -0.37, body_floor + 0.97), (0.58, 0.05, 0.22), GLASS, 0.025, (math.radians(-18), 0, 0))
        for s in (-1, 1):
            cube(f"GraphiteSidePod_{s}", (s * 0.57, 0.05, body_floor + 0.37), (0.27, 1.06, 0.24), TRIM, 0.08)
        cube("RaceAccentFrontWing", (0, -length / 2 - 0.06, body_floor + 0.13), (width * 1.18, 0.12, 0.08), ACCENT, 0.025)
        cube("RaceAccentRearWing", (0, length / 2 - 0.08, body_floor + 0.79), (width * 1.06, 0.11, 0.08), ACCENT, 0.025)
        for s in (-1, 1):
            cube(f"GraphiteWingStanchion_{s}", (s * 0.35, length / 2 - 0.07, body_floor + 0.63), (0.05, 0.1, 0.28), TRIM, 0.018)
    else:
        cabin_len = 1.25 if profile == "speed" else 1.42
        cabin_y = 0.02 if profile == "legendary" else -0.01
        # Tapered roof volume with distinct glass surfaces and a leather cockpit.
        cube("BodyPaint_Roof", (0, cabin_y + 0.06, body_floor + 1.02), (width * 0.67, cabin_len * 0.68, 0.22), PAINT, 0.085)
        windscreen("CabinGlass_Windshield", -cabin_len * 0.28, body_floor + 0.68, body_floor + 1.13,
                   width * 0.38, width * 0.29, GLASS, 0.27)
        windscreen("CabinGlass_Rear", cabin_len * 0.37, body_floor + 0.69, body_floor + 1.13,
                   width * 0.37, width * 0.29, GLASS, 0.24)
        for s in (-1, 1):
            cube(f"CabinGlass_Side_{s}", (s * width * 0.385, cabin_y, body_floor + 0.94),
                 (0.035, cabin_len * 0.47, 0.34), GLASS, 0.035)
            cube(f"InteriorSeat_{s}", (s * 0.22, cabin_y + 0.05, body_floor + 0.48), (0.34, 0.36, 0.4), INTERIOR, 0.08)
        cube("Dashboard", (0, -cabin_len * 0.34, body_floor + 0.68), (width * 0.48, 0.12, 0.12), TRIM, 0.035)
        if profile in ("speed", "sports", "legendary"):
            wing_width = width * (1.08 if profile != "legendary" else 0.94)
            cube("RaceAccentRearWing", (0, length * 0.42, body_floor + 0.88), (wing_width, 0.13, 0.07), ACCENT, 0.025)
            for s in (-1, 1):
                cube(f"GraphiteWingSupport_{s}", (s * width * 0.3, length * 0.42, body_floor + 0.73), (0.055, 0.12, 0.25), TRIM, 0.018)

    # Realistic lamps, mesh grille, door hardware, mirrors and service vents.
    cube("GraphiteFrontGrille", (0, -length * 0.48, body_floor + 0.27), (width * 0.33, 0.025, 0.14), RADIATOR, 0.018)
    for s in (-1, 1):
        cube(f"Headlamp_{s}", (s * width * 0.31, -length * 0.475, body_floor + 0.46), (0.22, 0.035, 0.095), LIGHT, 0.03)
        cube(f"TailLamp_{s}", (s * width * 0.3, length * 0.475, body_floor + 0.43), (0.25, 0.035, 0.075), TAIL, 0.025)
        cube(f"DoorHandle_{s}", (s * width * 0.49, 0.05, body_floor + 0.43), (0.035, 0.16, 0.035), ALLOY, 0.012)
        sphere(f"Mirror_{s}", (s * width * 0.48, -0.48, body_floor + 0.76), (0.1, 0.15, 0.07), TRIM)
    for i in range(5):
        cube(f"HoodVent_{i}", ((i - 2) * 0.12, -0.92, body_floor + 0.79), (0.045, 0.22, 0.025), TRIM, 0.012)

    # Monster body adds a raised shell, exposed chassis rails and oversized all-terrain rubber.
    if monster:
        cube("BodyPaintMonster_Cab", (0, -0.12, body_floor + 0.94), (1.16, 1.22, 0.69), PAINT, 0.14)
        for s in (-1, 1):
            cube(f"ChassisRail_{s}", (s * 0.56, 0.05, 0.24), (0.13, 2.25, 0.14), TRIM, 0.025)
        cube("MonsterFrontBullBar", (0, -length * 0.51, 0.55), (width * 1.1, 0.15, 0.19), ALLOY, 0.035)
        cube("MonsterRoofRack", (0, 0.0, body_floor + 1.37), (1.22, 1.2, 0.07), TRIM, 0.025)

    for s in (-1, 1):
        wheel("wheel", s * wheel_x, front_y, wheel_z, wheel_r, wheel_w)
        wheel("wheel", s * wheel_x, rear_y, wheel_z, wheel_r, wheel_w)

    # Export clean transforms and no cameras/lights. Use embedded PBR materials in each GLB.
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    filepath = os.path.join(OUT, profile + ".glb")
    bpy.ops.export_scene.gltf(filepath=filepath, export_format="GLB", use_selection=True,
                              export_apply=True, export_animations=False)
    print(f"EXPORTED {profile}: {filepath}; {len(meshes)} mesh objects")


for name in ("speed", "sports", "rocket", "legendary", "monster"):
    build_vehicle(name)
