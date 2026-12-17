"""
Blender 5.2 LTS Pipeline · Podio Real 3D Articulado (Top 3 Batallas & Donadores)
--------------------------------------------------------------------------------
Construye `public/models/podium/royal_podium.glb` + `public/models/podium/podium_meta.json`
con 4 piezas 3D independientes con relieve esculpido y materiales PBR metálicos:
  - Pillar_1   : Columna Central Oro Imperial 24K (#1) con leones alados y banderines
  - Crown_Top  : Corona Real de Diamantes calada (flota, gira y brilla sobre el #1!)
  - Pillar_2   : Columna Izquierda Plata / Zafiro (#2)
  - Pillar_3   : Columna Derecha Bronce Rosa / Amatista (#3)

Uso:
  & "H:\Blender\blender.exe" --factory-startup --background --python scripts/blender_build_podium.py
"""

import json
import math
import os
from collections import deque

import bpy
import bmesh
import numpy as np

PROJECT_ROOT = r"C:\Users\cjcc1\.gemini\antigravity\scratch\tiktok-fanclub-ipad"
SRC_IMAGE = r"C:\Users\cjcc1\.gemini\antigravity\brain\72735977-0f4f-4eb5-a0c3-f1cfd2023d95\.user_uploaded\media_1797498239593_4e050845.jpg"
OUT_DIR = os.path.join(PROJECT_ROOT, "public", "models", "podium")
OUT_TEX_DIR = os.path.join(OUT_DIR, "textures")
os.makedirs(OUT_TEX_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def load_rgba_topdown(filepath):
    img = bpy.data.images.load(filepath, check_existing=False)
    w, h = img.size
    pixels = np.array(img.pixels[:], dtype=np.float32).reshape((h, w, 4))
    bpy.data.images.remove(img)
    return np.flipud(pixels)


def save_rgba_topdown(arr, filepath, colorspace="sRGB"):
    h, w, _ = arr.shape
    flipped = np.flipud(np.clip(arr, 0.0, 1.0)).astype(np.float32)
    img = bpy.data.images.new(name=os.path.basename(filepath), width=w, height=h, alpha=True)
    img.colorspace_settings.name = colorspace
    img.pixels.foreach_set(flipped.ravel())
    img.filepath_raw = filepath
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


def box_blur_2d(arr, radius=2, passes=1):
    out = arr.astype(np.float32, copy=True)
    for _ in range(passes):
        if radius <= 0:
            break
        k = 2 * radius + 1
        pad_x = np.pad(out, ((0, 0), (radius, radius)), mode="edge")
        csum = np.cumsum(np.pad(pad_x, ((0, 0), (1, 0)), mode="constant"), axis=1)
        out = (csum[:, k:] - csum[:, :-k]) / float(k)
        pad_y = np.pad(out, ((radius, radius), (0, 0)), mode="edge")
        csum = np.cumsum(np.pad(pad_y, ((1, 0), (0, 0)), mode="constant"), axis=0)
        out = (csum[k:, :] - csum[:-k, :]) / float(k)
    return out


def flood_fill_black(rgba, dark_thresh=0.068, punch_interior_holes=False):
    h, w, _ = rgba.shape
    rgb = rgba[:, :, :3]
    mx = np.max(rgb, axis=2)
    lum = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]
    is_dark = (mx < dark_thresh) | (lum < dark_thresh * 0.72)

    visited = np.zeros((h, w), dtype=np.bool_)
    q = deque()
    for x in range(w):
        if is_dark[0, x] and not visited[0, x]:
            visited[0, x] = True; q.append((0, x))
        if is_dark[h - 1, x] and not visited[h - 1, x]:
            visited[h - 1, x] = True; q.append((h - 1, x))
    for y in range(h):
        if is_dark[y, 0] and not visited[y, 0]:
            visited[y, 0] = True; q.append((y, 0))
        if is_dark[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = True; q.append((y, w - 1))

    while q:
        y, x = q.popleft()
        if y > 0 and is_dark[y - 1, x] and not visited[y - 1, x]:
            visited[y - 1, x] = True; q.append((y - 1, x))
        if y + 1 < h and is_dark[y + 1, x] and not visited[y + 1, x]:
            visited[y + 1, x] = True; q.append((y + 1, x))
        if x > 0 and is_dark[y, x - 1] and not visited[y, x - 1]:
            visited[y, x - 1] = True; q.append((y, x - 1))
        if x + 1 < w and is_dark[y, x + 1] and not visited[y, x + 1]:
            visited[y, x + 1] = True; q.append((y, x + 1))

    if punch_interior_holes:
        hole_cand = ((mx < max(dark_thresh, 0.115)) & (lum < max(dark_thresh * 0.85, 0.085))) & (~visited)
        h_vis = np.zeros((h, w), dtype=np.bool_)
        for sy in range(h):
            for sx in range(w):
                if hole_cand[sy, sx] and not h_vis[sy, sx]:
                    comp = [(sy, sx)]
                    hq = deque([(sy, sx)])
                    h_vis[sy, sx] = True
                    while hq:
                        cy, cx = hq.popleft()
                        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                            ny, nx = cy + dy, cx + dx
                            if 0 <= ny < h and 0 <= nx < w and hole_cand[ny, nx] and not h_vis[ny, nx]:
                                h_vis[ny, nx] = True
                                hq.append((ny, nx))
                                comp.append((ny, nx))
                    if len(comp) >= 40:
                        for cy, cx in comp:
                            visited[cy, cx] = True

    fg = (~visited).astype(np.float32)
    soft = box_blur_2d(fg, radius=1, passes=1)
    alpha = np.clip((soft - 0.18) / 0.64, 0.0, 1.0)
    return alpha


def dilate_rgb_edges(rgb, alpha, iterations=4):
    out = rgb.copy()
    mask = alpha > 0.25
    for _ in range(iterations):
        dil = np.zeros_like(out)
        cnt = np.zeros(mask.shape, dtype=np.float32)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            sh_m = np.roll(np.roll(mask, dy, axis=0), dx, axis=1)
            sh_c = np.roll(np.roll(out, dy, axis=0), dx, axis=1)
            dil += sh_c * sh_m[:, :, None]
            cnt += sh_m.astype(np.float32)
        fill = (~mask) & (cnt > 0)
        out[fill] = dil[fill] / cnt[fill, None]
        mask = mask | fill
    return out


def build_pbr_maps(rgb, alpha, gold_boost=False, metal_bias=0.55):
    h, w = alpha.shape
    lum = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]
    sat = np.max(rgb, axis=2) - np.min(rgb, axis=2)
    lum_blur = box_blur_2d(lum, radius=2, passes=1)
    detail = lum - lum_blur

    enh = np.clip(rgb + detail[:, :, None] * 0.36, 0.0, 0.96)
    if gold_boost:
        gold_mask = np.clip((rgb[:, :, 0] - rgb[:, :, 2] - 0.08) * 3.0, 0.0, 1.0)
        enh[:, :, 0] = np.clip(enh[:, :, 0] + gold_mask * 0.07, 0.0, 0.96)
        enh[:, :, 1] = np.clip(enh[:, :, 1] + gold_mask * 0.04, 0.0, 0.95)
        enh[:, :, 2] = np.clip(enh[:, :, 2] - gold_mask * 0.02, 0.0, 0.94)
    enh = dilate_rgb_edges(enh, alpha, iterations=4)
    albedo_rgba = np.dstack([enh, alpha])

    # Relieve 3D: biseles brillantes de oro/plata/bronce + leones sobresalen sobre mármol oscuro
    edge_soft = box_blur_2d(alpha, radius=5, passes=2)
    bevel = np.clip(edge_soft * 1.45, 0.0, 1.0)
    relief_lum = box_blur_2d(lum, radius=2, passes=1)
    height = np.clip((0.32 * bevel + 0.68 * (0.28 + 0.72 * relief_lum)) * alpha, 0.0, 1.0)

    gy, gx = np.gradient(height)
    nx_n, ny_n, nz_n = -gx * 3.8, gy * 3.8, np.ones_like(gx)
    nlen = np.sqrt(nx_n * nx_n + ny_n * ny_n + nz_n * nz_n) + 1e-6
    normal_rgba = np.dstack([
        (nx_n / nlen) * 0.5 + 0.5,
        (ny_n / nlen) * 0.5 + 0.5,
        (nz_n / nlen) * 0.5 + 0.5,
        np.ones((h, w), dtype=np.float32),
    ])

    metal_map = np.clip(0.18 + lum * metal_bias + sat * 0.22, 0.08, 0.86) * alpha
    rough_map = np.clip(0.66 - lum * 0.32 - sat * 0.10, 0.22, 0.86)
    ao_map = np.clip(0.55 + 0.45 * height, 0.35, 1.0)
    orm_rgba = np.dstack([ao_map, rough_map, metal_map, np.ones((h, w), dtype=np.float32)])
    return albedo_rgba, height, normal_rgba, orm_rgba


def create_material(name, albedo_path, normal_path=None, orm_path=None, is_side=False, edge_rgb=(0.85, 0.72, 0.32)):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out_n = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out_n.inputs["Surface"])

    tex_alb = nt.nodes.new("ShaderNodeTexImage")
    tex_alb.image = bpy.data.images.load(albedo_path, check_existing=True)
    tex_alb.image.colorspace_settings.name = "sRGB"

    if is_side:
        bsdf.inputs["Base Color"].default_value = (edge_rgb[0], edge_rgb[1], edge_rgb[2], 1.0)
        bsdf.inputs["Metallic"].default_value = 0.84
        bsdf.inputs["Roughness"].default_value = 0.28
        nt.links.new(tex_alb.outputs["Alpha"], bsdf.inputs["Alpha"])
        return mat

    nt.links.new(tex_alb.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex_alb.outputs["Alpha"], bsdf.inputs["Alpha"])

    if normal_path:
        tex_n = nt.nodes.new("ShaderNodeTexImage")
        tex_n.image = bpy.data.images.load(normal_path, check_existing=True)
        tex_n.image.colorspace_settings.name = "Non-Color"
        n_map = nt.nodes.new("ShaderNodeNormalMap")
        n_map.inputs["Strength"].default_value = 1.05
        nt.links.new(tex_n.outputs["Color"], n_map.inputs["Color"])
        nt.links.new(n_map.outputs["Normal"], bsdf.inputs["Normal"])

    if orm_path:
        tex_orm = nt.nodes.new("ShaderNodeTexImage")
        tex_orm.image = bpy.data.images.load(orm_path, check_existing=True)
        tex_orm.image.colorspace_settings.name = "Non-Color"
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(tex_orm.outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
        nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    return mat


def build_relief_part_mesh(
    obj_name,
    alpha_map,
    height_map,
    part_w,
    part_h,
    center_xy,
    pivot_xy,
    z_front,
    relief_depth,
    depth_slices,
    mat_front,
    mat_side=None,
    cols=80,
):
    h, w = alpha_map.shape
    rows = max(18, int(round(cols * (h / float(max(1, w))))))
    xs_idx = np.linspace(0, w - 1, cols + 1).astype(int)
    ys_idx = np.linspace(0, h - 1, rows + 1).astype(int)

    raw_active = np.zeros((rows, cols), dtype=np.float32)
    for r in range(rows):
        y0, y1 = ys_idx[r], ys_idx[r + 1]
        for c in range(cols):
            x0, x1 = xs_idx[c], xs_idx[c + 1]
            if np.max(alpha_map[y0:y1 + 1, x0:x1 + 1]) > 0.02:
                raw_active[r, c] = 1.0
    if np.max(raw_active) < 0.5:
        return None
    cell_active = box_blur_2d(raw_active, radius=1, passes=1) > 0.01

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    cx, cy = center_xy
    px, py = pivot_xy

    def add_shell(z_off, h_mult, mat_idx, flip_winding=False):
        verts = {}
        for r in range(rows + 1):
            for c in range(cols + 1):
                needed = False
                for dr in (-1, 0):
                    for dc in (-1, 0):
                        rr, cc = r + dr, c + dc
                        if 0 <= rr < rows and 0 <= cc < cols and cell_active[rr, cc]:
                            needed = True
                            break
                    if needed:
                        break
                if not needed:
                    continue
                u = c / float(cols)
                v_top = r / float(rows)
                wx = cx + (u - 0.5) * part_w
                wy = cy + (0.5 - v_top) * part_h
                wz = z_off + float(height_map[ys_idx[r], xs_idx[c]]) * relief_depth * h_mult
                verts[(r, c)] = bm.verts.new((wx - px, wy - py, wz))

        for r in range(rows):
            for c in range(cols):
                if not cell_active[r, c]:
                    continue
                v00 = verts[(r, c)]
                v10 = verts[(r, c + 1)]
                v11 = verts[(r + 1, c + 1)]
                v01 = verts[(r + 1, c)]
                u0 = c / float(cols)
                u1 = (c + 1) / float(cols)
                v0 = 1.0 - r / float(rows)
                v1 = 1.0 - (r + 1) / float(rows)
                uvs_f = [(u0, v0), (u0, v1), (u1, v1), (u1, v0)]
                try:
                    if flip_winding:
                        f = bm.faces.new((v00, v10, v11, v01))
                        uvs = [uvs_f[0], uvs_f[3], uvs_f[2], uvs_f[1]]
                    else:
                        f = bm.faces.new((v00, v01, v11, v10))
                        uvs = uvs_f
                    f.material_index = mat_idx
                    f.smooth = True
                    for loop, uv in zip(f.loops, uvs):
                        loop[uv_layer].uv = uv
                except ValueError:
                    pass

    add_shell(z_front, 1.0, 0, flip_winding=False)
    if mat_side and depth_slices:
        for z_sl in depth_slices:
            add_shell(z_front + z_sl, 0.35, 1, flip_winding=False)
        # Reverso metálico oscuro sólido para que se vea limpio al girar ligeramente
        add_shell(z_front + depth_slices[-1] - 0.02, -0.15, 1, flip_winding=True)

    mesh = bpy.data.meshes.new(f"Mesh_{obj_name}")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(obj_name, mesh)
    obj.location = (px, py, 0.0)
    obj.data.materials.append(mat_front)
    if mat_side:
        obj.data.materials.append(mat_side)
    bpy.context.collection.objects.link(obj)
    return obj


def build_podium():
    clear_scene()
    rgba_full = load_rgba_topdown(SRC_IMAGE)
    H, W, _ = rgba_full.shape
    global_alpha = flood_fill_black(rgba_full, dark_thresh=0.068, punch_interior_holes=False)

    # Bounding box global del podio completo (x=[34..733], y=[122..901])
    ys, xs = np.where(global_alpha > 0.15)
    gx0, gx1 = int(xs.min()), int(xs.max())
    gy0, gy1 = int(ys.min()), int(ys.max())
    gw = gx1 - gx0 + 1
    gh = gy1 - gy0 + 1

    # Escala del mundo 3D: alto total = 5.05 unidades (centro exacto en (0, 0))
    WORLD_H = 5.05
    PX_TO_WORLD = WORLD_H / float(gh)
    WORLD_W = gw * PX_TO_WORLD
    gcx = (gx0 + gx1) * 0.5
    gcy = (gy0 + gy1) * 0.5

    def px_to_world(px, py):
        return ((px - gcx) * PX_TO_WORLD, (gcy - py) * PX_TO_WORLD)

    # Máscara exacta de las 4 piezas independientes:
    # - Crown_Top: y <= 298, x en [260..510] (con huecos interiores calados!)
    # - Pillar_1 (Oro Centro): y > 298, x entre la curva de costura izquierda y derecha
    # - Pillar_2 (Plata Izq):  y > 298, x a la izquierda de la costura izquierda
    # - Pillar_3 (Bronce Der): y > 298, x a la derecha de la costura derecha
    yy, xx = np.mgrid[0:H, 0:W]

    # Costuras precisas que respetan banderines dorados arriba y base dorada ancha abajo
    # Izquierda: x=260 en y<=530 (incluye banderín izq de Pillar 1!), x=286 en y=540..760, baja suavemente a x=236 en la base y>=810
    split_L_y = np.interp(yy, [298, 510, 540, 765, 815, 920], [260, 260, 286, 286, 236, 232])
    # Derecha:   x=508 en y<=530 (incluye banderín der de Pillar 1!), x=480 en y=540..760, abre suavemente a x=532 en la base y>=810
    split_R_y = np.interp(yy, [298, 510, 540, 765, 815, 920], [508, 508, 480, 480, 532, 536])

    crown_mask_region = (yy <= 299) & (xx >= 255) & (xx <= 515)
    p1_mask_region = (yy > 298) & (xx >= split_L_y) & (xx <= split_R_y)
    p2_mask_region = (yy > 298) & (xx < split_L_y + 10)   # +10px solape detrás de Pillar_1 -> 0 grietas!
    p3_mask_region = (yy > 298) & (xx > split_R_y - 10)   # -10px solape detrás de Pillar_1 -> 0 grietas!

    # Para la corona, recalcular flood-fill con punch_interior_holes=True para calado dorado limpio!
    crown_crop_raw = rgba_full[110:304, 255:515].copy()
    crown_alpha_local = flood_fill_black(crown_crop_raw, dark_thresh=0.075, punch_interior_holes=True)
    crown_alpha_full = np.zeros((H, W), dtype=np.float32)
    crown_alpha_full[110:304, 255:515] = crown_alpha_local
    crown_alpha_full *= crown_mask_region.astype(np.float32)

    parts_spec = [
        {
            "name": "Pillar_2",
            "slug": "pillar2_silver",
            "alpha_full": global_alpha * p2_mask_region.astype(np.float32),
            "z_front": -0.02,
            "relief": 0.16,
            "slices": [-0.05, -0.12],
            "gold_boost": False,
            "metal_bias": 0.62,
            "edge_rgb": (0.74, 0.82, 0.94),
            "cols": 48,
        },
        {
            "name": "Pillar_3",
            "slug": "pillar3_bronze",
            "alpha_full": global_alpha * p3_mask_region.astype(np.float32),
            "z_front": -0.02,
            "relief": 0.16,
            "slices": [-0.05, -0.12],
            "gold_boost": False,
            "metal_bias": 0.60,
            "edge_rgb": (0.86, 0.56, 0.44),
            "cols": 48,
        },
        {
            "name": "Pillar_1",
            "slug": "pillar1_gold",
            "alpha_full": global_alpha * p1_mask_region.astype(np.float32),
            "z_front": 0.08,
            "relief": 0.19,
            "slices": [-0.06, -0.14],
            "gold_boost": True,
            "metal_bias": 0.68,
            "edge_rgb": (0.94, 0.74, 0.24),
            "cols": 56,
        },
        {
            "name": "Crown_Top",
            "slug": "crown_top",
            "alpha_full": crown_alpha_full,
            "z_front": 0.13,
            "relief": 0.20,
            "slices": [-0.05, -0.12],
            "gold_boost": True,
            "metal_bias": 0.72,
            "edge_rgb": (0.98, 0.82, 0.30),
            "cols": 46,
        },
    ]

    part_pivots = {}
    for spec in parts_spec:
        af = spec["alpha_full"]
        pys, pxs = np.where(af > 0.10)
        pad = 6
        y0 = max(0, int(pys.min()) - pad)
        y1 = min(H, int(pys.max()) + 1 + pad)
        x0 = max(0, int(pxs.min()) - pad)
        x1 = min(W, int(pxs.max()) + 1 + pad)

        sub_rgb = rgba_full[y0:y1, x0:x1, :3].copy()
        sub_alpha = af[y0:y1, x0:x1].copy()
        # Suavizar ligeramente los bordes de costura
        sub_alpha = np.clip(box_blur_2d(sub_alpha, radius=1, passes=1), 0.0, 1.0)

        alb_rgba, height_map, norm_rgba, orm_rgba = build_pbr_maps(
            sub_rgb, sub_alpha, gold_boost=spec["gold_boost"], metal_bias=spec["metal_bias"]
        )

        alb_p = os.path.join(OUT_TEX_DIR, f"{spec['slug']}_albedo.png")
        norm_p = os.path.join(OUT_TEX_DIR, f"{spec['slug']}_normal.png")
        orm_p = os.path.join(OUT_TEX_DIR, f"{spec['slug']}_orm.png")
        save_rgba_topdown(alb_rgba, alb_p, "sRGB")
        save_rgba_topdown(norm_rgba, norm_p, "Non-Color")
        save_rgba_topdown(orm_rgba, orm_p, "Non-Color")

        mat_front = create_material(f"Mat_{spec['name']}", alb_p, norm_p, orm_p, is_side=False)
        mat_side = create_material(f"Mat_{spec['name']}_Side", alb_p, is_side=True, edge_rgb=spec["edge_rgb"])

        cx_px = (x0 + x1) * 0.5
        cy_px = (y0 + y1) * 0.5
        wx, wy = px_to_world(cx_px, cy_px)
        pw = (x1 - x0) * PX_TO_WORLD
        ph = (y1 - y0) * PX_TO_WORLD

        # Pivote en el centro de cada pieza para animación limpia de ascenso / flotación
        build_relief_part_mesh(
            obj_name=spec["name"],
            alpha_map=sub_alpha,
            height_map=height_map,
            part_w=pw,
            part_h=ph,
            center_xy=(wx, wy),
            pivot_xy=(wx, wy),
            z_front=spec["z_front"],
            relief_depth=spec["relief"],
            depth_slices=spec["slices"],
            mat_front=mat_front,
            mat_side=mat_side,
            cols=spec["cols"],
        )
        part_pivots[spec["name"]] = {"x": round(wx, 4), "y": round(wy, 4), "z": 0.0, "zFront": spec["z_front"]}

    # Exportar GLB único con texturas embebidas (ultra rápido de cargar en iPad y Render!)
    glb_path = os.path.join(OUT_DIR, "royal_podium.glb")
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=88,
        export_yup=True,
    )

    # Calcular coordenadas 3D exactas de los sockets (Avatar, Nameplate y Shaft de Puntaje) para #1, #2, #3
    # Medidas exactas extraídas de los píxeles de la imagen original (768x1024):
    raw_slots = {
        "1": {
            "pillar": "Pillar_1",
            "accent": "#ffd166",
            "accent2": "#f59e0b",
            "avatar_px": (383.5, 451.0, 52.0),         # cx, cy, radius
            "nameplate_px": (383.5, 552.5, 165.0, 32.0),
            "shaft_px": (383.5, 672.0, 118.0, 130.0),
            "zSurface": 0.08 + 0.19 * 0.65,
        },
        "2": {
            "pillar": "Pillar_2",
            "accent": "#7dd3fc",
            "accent2": "#38bdf8",
            "avatar_px": (175.5, 436.5, 50.0),
            "nameplate_px": (173.5, 593.0, 148.0, 30.0),
            "shaft_px": (174.0, 690.0, 108.0, 118.0),
            "zSurface": -0.02 + 0.16 * 0.65,
        },
        "3": {
            "pillar": "Pillar_3",
            "accent": "#f0abfc",
            "accent2": "#fb923c",
            "avatar_px": (591.0, 493.0, 49.5),
            "nameplate_px": (593.5, 648.5, 148.0, 30.0),
            "shaft_px": (594.0, 718.0, 108.0, 96.0),
            "zSurface": -0.02 + 0.16 * 0.65,
        },
    }

    slots_3d = {}
    for rank_str, info in raw_slots.items():
        piv = part_pivots[info["pillar"]]
        ax, ay = px_to_world(info["avatar_px"][0], info["avatar_px"][1])
        ar = info["avatar_px"][2] * PX_TO_WORLD
        nx, ny = px_to_world(info["nameplate_px"][0], info["nameplate_px"][1])
        nw = info["nameplate_px"][2] * PX_TO_WORLD
        nh = info["nameplate_px"][3] * PX_TO_WORLD
        sx, sy = px_to_world(info["shaft_px"][0], info["shaft_px"][1])
        sw = info["shaft_px"][2] * PX_TO_WORLD
        sh = info["shaft_px"][3] * PX_TO_WORLD

        # Guardamos coordenadas LOCALES relativas al pivote de su propio pilar -> así el avatar,
        # nombre y puntaje SUBEN Y BAJAN PEGADOS a su pilar durante la animación!
        slots_3d[rank_str] = {
            "pillar": info["pillar"],
            "accent": info["accent"],
            "accent2": info["accent2"],
            "zSurface": round(info["zSurface"], 4),
            "avatar": {
                "lx": round(ax - piv["x"], 4),
                "ly": round(ay - piv["y"], 4),
                "radius3d": round(ar, 4),
            },
            "nameplate": {
                "lx": round(nx - piv["x"], 4),
                "ly": round(ny - piv["y"], 4),
                "width3d": round(nw, 4),
                "height3d": round(nh, 4),
            },
            "shaft": {
                "lx": round(sx - piv["x"], 4),
                "ly": round(sy - piv["y"], 4),
                "width3d": round(sw, 4),
                "height3d": round(sh, 4),
            },
        }

    meta = {
        "model": "/models/podium/royal_podium.glb",
        "worldWidth": round(WORLD_W, 4),
        "worldHeight": round(WORLD_H, 4),
        "parts": part_pivots,
        "slots": slots_3d,
    }
    meta_path = os.path.join(OUT_DIR, "podium_meta.json")
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)

    print(f"[OK] Royal Podium GLB exported: {glb_path} ({os.path.getsize(glb_path) / 1024:.1f} KB)")
    print(f"[OK] Meta saved: {meta_path}")


if __name__ == "__main__":
    build_podium()
