"""Create a light, road-free scenic set from the supplied CC-BY Dryptopia map."""
import os
import tempfile
import zipfile
from collections import defaultdict

import bpy
from mathutils import Vector

SOURCE_ZIP = r"C:\Users\sweth\Downloads\assest\bbr2_-_dryptopia.zip"
ROOT = r"C:\Users\sweth\Downloads\CAT-VS-DOG\CAT-VS-DOG"
GLB_OUT = os.path.join(ROOT, "public", "models", "racing", "dryptopia-scenery.glb")
BLEND_OUT = os.path.join(ROOT, "scripts", "blender", "dryptopia-scenery.blend")


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
        for datablock in list(datablocks):
            if datablock.users == 0:
                datablocks.remove(datablock)


def main():
    with tempfile.TemporaryDirectory(prefix="dryptopia-") as temp:
        with zipfile.ZipFile(SOURCE_ZIP) as archive:
            archive.extractall(temp)
        source_scene = os.path.join(temp, "scene.gltf")
        clear_scene()
        bpy.ops.import_scene.gltf(filepath=source_scene)

    # Remove the baked sand floor and marked road surface. The game supplies its own
    # matching asphalt and collision track, so the imported scene remains scenery only.
    for obj in list(bpy.context.scene.objects):
        if obj.type != "MESH":
            bpy.data.objects.remove(obj, do_unlink=True)
            continue
        materials = [mat.name.lower() for mat in obj.data.materials if mat]
        if not materials or any("natural_sand" in name for name in materials):
            bpy.data.objects.remove(obj, do_unlink=True)

    # Combine static meshes by material to keep the browser scene manageable while
    # retaining the supplied texture sets and each object's world placement.
    groups = defaultdict(list)
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            key = tuple(sorted(mat.name for mat in obj.data.materials if mat))
            if key:
                groups[key].append(obj)
    for key, objects in groups.items():
        if len(objects) < 2:
            objects[0].name = "Dryptopia_" + "_".join(key)
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for obj in objects:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = objects[0]
        bpy.ops.object.join()
        objects[0].name = "Dryptopia_" + "_".join(key)

    bpy.ops.object.select_all(action="DESELECT")
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    for obj in meshes:
        obj.select_set(True)
        world_matrix = obj.matrix_world.copy()
        obj.parent = None
        obj.matrix_world = world_matrix
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.file.pack_all()
    bpy.ops.export_scene.gltf(filepath=GLB_OUT, export_format="GLB", use_selection=True, export_apply=True)

    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    print(f"Prepared {len(meshes)} material-batched scenic meshes: {GLB_OUT}")


if __name__ == "__main__":
    main()
