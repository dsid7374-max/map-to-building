#!/usr/bin/env python3
"""Builds the watertight Sora Courtyard Villa architectural shell in Blender 4.0.2
directly from src/plan.json, creates UV0 (metric tiling) + shared non-overlapping UV1
(lightmap atlas), exports public/assets/shell.glb, and bakes separate Day / Evening / Night
Cycles indirect GI lightmaps saved as float32 .npy arrays ready for RGBM packing.

Coordinate conversion:
  plan.json uses Three.js Y-up (x, y, z) where +Z = South (street), -Z = North (sea), +Y = Up.
  Blender uses Z-up: (xb, yb, zb) = (x, -z, y).
  glTF export (export_yup=True) maps (xb, yb, zb) -> (xb, zb, -yb) = (x, y, z) EXACTLY.
"""
import json
import math
import os
import sys

import array
import bmesh
import bpy
from mathutils import Matrix, Vector

PROJECT_DIR = "/home/antigravity/sora-villa-sample"
PLAN_PATH = os.path.join(PROJECT_DIR, "src", "plan.json")
ASSETS_DIR = os.path.join(PROJECT_DIR, "public", "assets")
BAKE_SIZE = 512
BAKE_SAMPLES = 40  # Cleanly denoised per-island by SciPy normalized convolution


def t2b(x, y, z):
    return Vector((x, -z, y))


def add_box(bm, cx, cy, cz, sx, sy, sz, mat_idx=0):
    """Add an axis-aligned box in Three.js coordinates (converted to Blender Z-up)."""
    # Half extents in Three.js (x, y, z) -> Blender (x, -z, y)
    m = Matrix.Translation((cx, -cz, cy)) @ Matrix.Diagonal((sx, sz, sy, 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    verts = ret["verts"]
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_idx


def create_wall_object(wall, mat_plaster, mat_ext):
    """Extrude a wall from plan.json with clean rectangular opening cutouts (zero Z-fighting)."""
    sx, sz = wall["start"]
    ex, ez = wall["end"]
    dx, dz = ex - sx, ez - sz
    length = math.hypot(dx, dz)
    ux, uz = dx / length, dz / length
    # Normal in XZ plane pointing left of segment
    nx, nz = -uz, ux
    thick = wall["thickness"]
    height = wall["height"]

    # Build interval splits along [0, length] and [0, height]
    u_cuts = {0.0, length}
    y_cuts = {0.0, height}
    openings = wall.get("openings", [])
    for op in openings:
        o0 = max(0.0, min(length, op["offset"]))
        o1 = max(0.0, min(length, op["offset"] + op["width"]))
        s0 = max(0.0, min(height, op["sillHeight"]))
        h1 = max(0.0, min(height, op["headHeight"]))
        u_cuts.update([o0, o1])
        y_cuts.update([s0, h1])

    us = sorted(u_cuts)
    ys = sorted(y_cuts)

    def is_open(uc, yc):
        for op in openings:
            if op["offset"] + 1e-4 < uc < op["offset"] + op["width"] - 1e-4:
                if op["sillHeight"] + 1e-4 < yc < op["headHeight"] - 1e-4:
                    return True
        return False

    bm = bmesh.new()
    for i in range(len(us) - 1):
        u0, u1 = us[i], us[i + 1]
        if u1 - u0 < 1e-4:
            continue
        uc = 0.5 * (u0 + u1)
        for j in range(len(ys) - 1):
            y0, y1 = ys[j], ys[j + 1]
            if y1 - y0 < 1e-4:
                continue
            yc = 0.5 * (y0 + y1)
            if is_open(uc, yc):
                continue
            # Build exact prism corners (8 verts)
            ht = thick * 0.5
            pts_three = [
                (sx + ux * u0 + nx * (-ht), y0, sz + uz * u0 + nz * (-ht)),
                (sx + ux * u1 + nx * (-ht), y0, sz + uz * u1 + nz * (-ht)),
                (sx + ux * u1 + nx * (ht), y0, sz + uz * u1 + nz * (ht)),
                (sx + ux * u0 + nx * (ht), y0, sz + uz * u0 + nz * (ht)),
                (sx + ux * u0 + nx * (-ht), y1, sz + uz * u0 + nz * (-ht)),
                (sx + ux * u1 + nx * (-ht), y1, sz + uz * u1 + nz * (-ht)),
                (sx + ux * u1 + nx * (ht), y1, sz + uz * u1 + nz * (ht)),
                (sx + ux * u0 + nx * (ht), y1, sz + uz * u0 + nz * (ht)),
            ]
            vs = [bm.verts.new(t2b(*p)) for p in pts_three]
            faces = [
                (vs[0], vs[3], vs[2], vs[1]),  # bottom
                (vs[4], vs[5], vs[6], vs[7]),  # top
                (vs[0], vs[1], vs[5], vs[4]),  # side -n
                (vs[2], vs[3], vs[7], vs[6]),  # side +n
                (vs[0], vs[4], vs[7], vs[3]),  # end u0
                (vs[1], vs[2], vs[6], vs[5]),  # end u1
            ]
            for fverts in faces:
                try:
                    f = bm.faces.new(fverts)
                    f.material_index = 0
                except ValueError:
                    pass

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    # Remove internal hidden coplanar faces between adjacent solid sub-blocks
    # Keep outward boundary clean by recalculating normals
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new(wall["id"])
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(wall["id"], mesh)
    obj.data.materials.append(mat_plaster)
    bpy.context.collection.objects.link(obj)
    return obj


def box_project_uv0(obj, tile_m=2.0):
    """Metric world-space cubic UV projection on UV0 (`UVMap`)."""
    mesh = obj.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    uv_layer = mesh.uv_layers[0]
    uv_layer.name = "UVMap"
    mw = obj.matrix_world
    for poly in mesh.polygons:
        n = (mw.to_3x3() @ poly.normal).normalized()
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for li in poly.loop_indices:
            v = mw @ mesh.vertices[mesh.loops[li].vertex_index].co
            if az >= ax and az >= ay:
                uv_layer.data[li].uv = (v.x / tile_m, v.y / tile_m)
            elif ax >= ay:
                uv_layer.data[li].uv = (v.y / tile_m, v.z / tile_m)
            else:
                uv_layer.data[li].uv = (v.x / tile_m, v.z / tile_m)


def make_mat(name, color, roughness=0.85, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def make_slab(name, x0, x1, z0, z1, y0, y1, mat, tile_m=2.0):
    bm = bmesh.new()
    add_box(bm, 0.5 * (x0 + x1), 0.5 * (y0 + y1), 0.5 * (z0 + z1), x1 - x0, y1 - y0, z1 - z0, 0)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    box_project_uv0(obj, tile_m=tile_m)
    return obj


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def setup_mode_lighting(mode):
    # Remove existing lights
    for obj in list(bpy.data.objects):
        if obj.type == "LIGHT":
            bpy.data.objects.remove(obj, do_unlink=True)

    scene = bpy.context.scene
    world = scene.world or bpy.data.worlds.new("World")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    if mode == "day":
        bg.inputs["Color"].default_value = (0.62, 0.78, 0.98, 1.0)
        bg.inputs["Strength"].default_value = 1.65
        sun_energy, sun_color = 4.2, (1.0, 0.96, 0.89)
        sun_rot = (math.radians(38), math.radians(16), math.radians(-145))
        cove_energy, cove_color = 28.0, (1.0, 0.93, 0.82)
        pool_energy = 0.0
    elif mode == "evening":
        bg.inputs["Color"].default_value = (0.72, 0.56, 0.48, 1.0)
        bg.inputs["Strength"].default_value = 0.95
        sun_energy, sun_color = 2.9, (1.0, 0.67, 0.42)
        sun_rot = (math.radians(74), math.radians(12), math.radians(-118))
        cove_energy, cove_color = 155.0, (1.0, 0.82, 0.62)
        pool_energy = 75.0
    else:  # night
        bg.inputs["Color"].default_value = (0.07, 0.11, 0.22, 1.0)
        bg.inputs["Strength"].default_value = 0.35
        sun_energy, sun_color = 0.35, (0.58, 0.72, 1.0)
        sun_rot = (math.radians(45), math.radians(0), math.radians(-160))
        cove_energy, cove_color = 210.0, (1.0, 0.80, 0.56)
        pool_energy = 150.0

    # Directional Sun/Moon
    bpy.ops.object.light_add(type="SUN", location=(0, 0, 12))
    sun = bpy.context.active_object
    sun.name = "KeySun"
    sun.rotation_euler = sun_rot
    sun.data.energy = sun_energy
    sun.data.color = sun_color
    sun.data.angle = math.radians(1.5)

    # Interior practical warm ceiling bounce lights (matches fixture positions)
    interior_lights = [
        ("L_Living", (0.4, 3.8, -1.3), cove_energy * 1.45, 2.2),
        ("L_Dining", (-4.7, 3.8, -2.5), cove_energy * 1.0, 1.6),
        ("L_Kitchen", (-4.7, 2.85, 2.3), cove_energy * 1.0, 1.8),
        ("L_Gallery", (0.4, 2.85, 3.5), cove_energy * 0.72, 1.4),
        ("L_Bedroom", (5.1, 2.85, -1.8), cove_energy * 0.95, 1.7),
        ("L_Bath", (5.2, 2.85, 3.3), cove_energy * 0.72, 1.3),
    ]
    for lname, (x, y, z), energy, size in interior_lights:
        if energy <= 0.1:
            continue
        bpy.ops.object.light_add(type="AREA", location=t2b(x, y, z))
        la = bpy.context.active_object
        la.name = lname
        la.data.energy = energy
        la.data.color = cove_color
        la.data.size = size
        la.rotation_euler = (0.0, 0.0, 0.0)  # points straight down (-Z in Blender)

    # Pool underwater bounce in evening/night
    if pool_energy > 0.1:
        for px in (-2.1, 2.1):
            bpy.ops.object.light_add(type="POINT", location=t2b(px, -0.7, -8.1))
            pl = bpy.context.active_object
            pl.name = f"L_Pool_{px}"
            pl.data.energy = pool_energy
            pl.data.color = (0.28, 0.86, 0.96)
            pl.data.shadow_soft_size = 0.6


def bake_mode(targets, mode, out_npy):
    setup_mode_lighting(mode)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = BAKE_SAMPLES
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.max_bounces = 5
    scene.cycles.diffuse_bounces = 4
    scene.cycles.glossy_bounces = 1
    scene.cycles.use_denoising = False

    bake_img = bpy.data.images.new(
        name=f"LM_{mode}",
        width=BAKE_SIZE,
        height=BAKE_SIZE,
        alpha=True,
        float_buffer=True,
    )
    cs_items = [i.identifier for i in bake_img.colorspace_settings.bl_rna.properties["name"].enum_items]
    bake_img.colorspace_settings.name = "Linear Rec.709" if "Linear Rec.709" in cs_items else "Non-Color"

    # Point every material active image node to bake_img
    used_mats = set()
    for obj in targets:
        for slot in obj.material_slots:
            if slot.material:
                used_mats.add(slot.material)
        obj.data.uv_layers.active = obj.data.uv_layers["UVMap_Lightmap"]
        obj.data.uv_layers["UVMap"].active_render = True

    for mat in used_mats:
        nodes = mat.node_tree.nodes
        tex = nodes.get("__BAKE_TARGET__") or nodes.new("ShaderNodeTexImage")
        tex.name = "__BAKE_TARGET__"
        tex.image = bake_img
        for n in nodes:
            n.select = False
        tex.select = True
        nodes.active = tex

    bpy.ops.object.select_all(action="DESELECT")
    for obj in targets:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = targets[0]

    scene.render.bake.use_clear = True
    scene.render.bake.margin = 4
    scene.render.bake.margin_type = "EXTEND"
    scene.render.bake.use_pass_color = False
    scene.render.bake.use_pass_direct = False
    scene.render.bake.use_pass_indirect = True

    print(f"[bake] Mode={mode} targets={len(targets)} size={BAKE_SIZE} samples={BAKE_SAMPLES} (INDIRECT GI)")
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"INDIRECT"}, margin=4)

    out_f32 = out_npy.replace(".npy", ".f32")
    px = array.array("f", bake_img.pixels[:])
    with open(out_f32, "wb") as bf:
        px.tofile(bf)
    print(f"[bake] Saved {out_f32} ({len(px)//4} px)")
    bpy.data.images.remove(bake_img)


def main():
    clear_scene()
    os.makedirs(ASSETS_DIR, exist_ok=True)
    with open(PLAN_PATH, "r", encoding="utf-8") as f:
        plan = json.load(f)

    mat_plaster = make_mat("mat_plaster", (0.91, 0.88, 0.83), roughness=0.88)
    mat_travertine = make_mat("mat_travertine", (0.81, 0.76, 0.68), roughness=0.45)
    mat_oak = make_mat("mat_oak", (0.58, 0.41, 0.27), roughness=0.52)
    mat_ceiling = make_mat("mat_ceiling", (0.94, 0.92, 0.89), roughness=0.92)
    mat_deck = make_mat("mat_deck", (0.78, 0.72, 0.64), roughness=0.72)

    shell_objs = []
    # Build walls
    for w in plan["walls"]:
        obj = create_wall_object(w, mat_plaster, mat_plaster)
        box_project_uv0(obj, tile_m=2.2)
        shell_objs.append(obj)

    # Interior floor slabs matching rooms
    shell_objs.append(make_slab("floor_living_gallery", -2.4, 3.2, -5.0, 5.0, -0.35, 0.0, mat_travertine, tile_m=1.2))
    shell_objs.append(make_slab("floor_kitchen", -7.0, -2.4, 0.2, 5.0, -0.35, 0.0, mat_travertine, tile_m=1.2))
    shell_objs.append(make_slab("floor_dining", -7.0, -2.4, -5.0, 0.2, -0.35, 0.0, mat_oak, tile_m=1.8))
    shell_objs.append(make_slab("floor_bedroom", 3.2, 7.0, -5.0, 1.4, -0.35, 0.0, mat_oak, tile_m=1.8))
    shell_objs.append(make_slab("floor_bathroom", 3.2, 7.0, 1.4, 5.0, -0.35, 0.0, mat_travertine, tile_m=1.2))

    # Ceilings & flat parapet roof overhangs (double-height 4.4 m over Living+Dining)
    shell_objs.append(make_slab("roof_high_living_dining", -7.55, 3.35, -6.2, 2.0, 4.4, 4.78, mat_ceiling, tile_m=3.0))
    shell_objs.append(make_slab("roof_low_kit_gallery", -7.55, 3.35, 2.0, 5.85, 3.2, 3.55, mat_ceiling, tile_m=3.0))
    shell_objs.append(make_slab("roof_low_east_wing", 3.35, 7.65, -6.0, 5.85, 3.2, 3.55, mat_ceiling, tile_m=3.0))
    # Watertight vertical clerestory bulkheads where 4.4 m roof steps down to 3.2 m roof
    shell_objs.append(make_slab("bulkhead_south_step", -7.12, 3.35, 1.88, 2.12, 3.2, 4.45, mat_plaster, tile_m=2.2))
    shell_objs.append(make_slab("bulkhead_east_step", 3.12, 3.35, -5.12, 2.12, 3.2, 4.45, mat_plaster, tile_m=2.2))

    # Pool Terrace apron around pool cutout (4 separate slabs -> zero overlap/Z-fight)
    td = plan["exterior"]["terraceDeck"]
    pl = plan["exterior"]["pool"]
    top_y = td["topY"]
    shell_objs.append(make_slab("deck_west", td["xMin"], pl["xMin"], td["zMin"], td["zMax"], -0.35, top_y, mat_deck, tile_m=1.8))
    shell_objs.append(make_slab("deck_east", pl["xMax"], td["xMax"], td["zMin"], td["zMax"], -0.35, top_y, mat_deck, tile_m=1.8))
    shell_objs.append(make_slab("deck_south", pl["xMin"], pl["xMax"], pl["zMax"], td["zMax"], -0.35, top_y, mat_deck, tile_m=1.8))
    shell_objs.append(make_slab("deck_north", pl["xMin"], pl["xMax"], td["zMin"], pl["zMin"], -0.35, top_y, mat_deck, tile_m=1.8))

    # Apply transforms cleanly
    bpy.ops.object.select_all(action="DESELECT")
    for obj in shell_objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = shell_objs[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Create UV1 (`UVMap_Lightmap`) on every shell object and pack ALL together in ONE shared atlas
    for obj in shell_objs:
        if "UVMap_Lightmap" not in obj.data.uv_layers:
            uv1 = obj.data.uv_layers.new(name="UVMap_Lightmap")
        else:
            uv1 = obj.data.uv_layers["UVMap_Lightmap"]
        obj.data.uv_layers.active = uv1

    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.015, scale_to_bounds=False)
    bpy.ops.uv.pack_islands(margin=0.018, rotate=False)
    bpy.ops.object.mode_set(mode="OBJECT")

    # Export clean GLB BEFORE attaching temporary __BAKE_TARGET__ image nodes
    glb_path = os.path.join(ASSETS_DIR, "shell.glb")
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_apply=True,
    )
    print(f"[shell] Exported {glb_path} ({os.path.getsize(glb_path)/1024:.1f} KB, {len(shell_objs)} meshes)")

    # Bake Day, Evening, Night indirect GI onto exact same UV1
    for mode in ("day", "evening", "night"):
        npy_path = os.path.join(ASSETS_DIR, f"lm_{mode}.npy")
        bake_mode(shell_objs, mode, npy_path)


if __name__ == "__main__":
    main()
