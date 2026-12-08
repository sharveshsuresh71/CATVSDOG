"""Create an editable sedan scene and a GLB with independently animated wheels.

Run with Blender 4.x or 5.x from this project. The original sedan.glb is left untouched.
"""
import bpy
import bmesh
import math
import os


ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SOURCE = os.path.join(ROOT, "public", "models", "racing", "sedan.glb")
OUT_GLB = os.path.join(ROOT, "public", "models", "racing", "sedan-premium.glb")
OUT_BLEND = os.path.join(os.path.dirname(__file__), "sedan-premium.blend")

# Blender coordinates for the imported car. It points down -Y and its axle is +X.
# These centres come from the imported tire geometry, after applying the GLB root transform.
WHEELS = (
    ("wheelFrontLeft", 2.88, -4.44, 1.05),
    ("wheelFrontRight", -2.88, -4.44, 1.05),
    ("wheelBackLeft", 2.88, 4.89, 1.05),
    ("wheelBackRight", -2.88, 4.89, 1.05),
)
MAX_HALF_WIDTH = 0.38
MAX_RADIUS = 1.18


def connected_components(mesh_obj):
    bm = bmesh.new()
    bm.from_mesh(mesh_obj.data)
    bm.verts.ensure_lookup_table()
    visited = set()
    components = []
    for vertex in bm.verts:
        if vertex.index in visited:
            continue
        stack = [vertex]
        visited.add(vertex.index)
        indices = []
        while stack:
            current = stack.pop()
            indices.append(current.index)
            for edge in current.link_edges:
                neighbour = edge.other_vert(current)
                if neighbour.index not in visited:
                    visited.add(neighbour.index)
                    stack.append(neighbour)
        components.append(indices)
    bm.free()
    return components


def component_wheel(points):
    for name, cx, cy, cz in WHEELS:
        inside = all(
            abs(point.x - cx) <= MAX_HALF_WIDTH
            and math.hypot(point.y - cy, point.z - cz) <= MAX_RADIUS
            for point in points
        )
        if inside:
            return name
    return None


def keep_vertices(mesh_obj, keep_indices):
    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj
    bpy.ops.object.mode_set(mode="EDIT")
    bm = bmesh.from_edit_mesh(mesh_obj.data)
    bm.verts.ensure_lookup_table()
    bm.select_mode = {"VERT"}
    for vertex in bm.verts:
        vertex.select_set(vertex.index in keep_indices)
    bm.select_flush_mode()
    bmesh.update_edit_mesh(mesh_obj.data)
    bpy.ops.mesh.delete(type="VERT")
    bpy.ops.object.mode_set(mode="OBJECT")


# Start with a clean editable scene and import the original textured model.
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=SOURCE)
body = next(obj for obj in bpy.context.scene.objects if obj.type == "MESH" and obj.name == "Sedan")
bpy.ops.object.select_all(action="DESELECT")
body.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

wheel_vertices = {name: set() for name, _, _, _ in WHEELS}
for indices in connected_components(body):
    points = [body.data.vertices[index].co for index in indices]
    name = component_wheel(points)
    if name:
        wheel_vertices[name].update(indices)

for name, indices in wheel_vertices.items():
    print(f"WHEEL {name}: {len(indices)} vertices")
    if len(indices) < 100:
        raise RuntimeError(f"Could not isolate the complete {name} wheel assembly")

all_wheel_vertices = set().union(*wheel_vertices.values())
for name, _, _, _ in WHEELS:
    wheel = body.copy()
    wheel.data = body.data.copy()
    wheel.name = name
    wheel.data.name = name + "Mesh"
    bpy.context.collection.objects.link(wheel)
    keep_vertices(wheel, wheel_vertices[name])
    bpy.ops.object.select_all(action="DESELECT")
    wheel.select_set(True)
    bpy.context.view_layer.objects.active = wheel
    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")

keep_vertices(body, set(range(len(body.data.vertices))) - all_wheel_vertices)
body.name = "SedanBody"
body.data.name = "SedanBodyMesh"

# Smooth only faces that already have a smooth normal in the imported car.
for obj in (body, *(bpy.data.objects[name] for name, _, _, _ in WHEELS)):
    for polygon in obj.data.polygons:
        polygon.use_smooth = True

# Pack the imported texture into the editable .blend; export an independent GLB for the game.
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
bpy.ops.object.select_all(action="DESELECT")
body.select_set(True)
for name, _, _, _ in WHEELS:
    bpy.data.objects[name].select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=True,
                          export_animations=False, export_apply=True)
print(f"EXPORTED {OUT_GLB}")
