"""
Blender 5.2 LTS Pipeline v2 · Colección 2: Cápsulas Cyber-Luxury Multi-Pieza 3D (Capas Completas + Inpainting)
---------------------------------------------------------------------------------------------------------------
Construye 6 archivos .glb articulados (capsule_1.glb .. capsule_6.glb) a partir de capas 100% COMPLETAS
generadas con FLUX 3 Image Klein Edit (public/models/capsules/ai_parts/tier_X/):
  - Part_Frame       : Chasis base 100% COMPLETO y rellenado (0 huecos detrás de las piezas móviles!)
  - Part_Crown       : Corona / cresta superior 100% completa (sin barra cortada!)
  - Part_AvatarRing  : Aro circular hueco 360° 100% completo (gira limpiamente sobre cristal continuo!)
  - Part_Nameplate   : Placa de nombre 100% completa y cerrada (desliza con las letras 3D!)
  - Part_LevelGem    : Gema hexagonal de nivel 100% completa (pulsa con el número 3D!)
  - Part_Base        : Pedestal blindado inferior 100% completo (con tope plano intacto!)
  - Part_WingLeft    : Ala cristalina izquierda 100% completa con pivote exacto en su raíz interior (Tiers 4-6)
  - Part_WingRight   : Ala cristalina derecha 100% completa con pivote exacto en su raíz interior (Tiers 4-6)
  - Part_Back        : Reverso coleccionista vitral lunar holográfico (@insommnia__) con máscara RGB 3 canales

Uso:
  & "H:\Blender\blender.exe" --factory-startup --background --python scripts/blender_build_capsules.py -- --tiers 6
  & "H:\Blender\blender.exe" --factory-startup --background --python scripts/blender_build_capsules.py
"""

import argparse
import json
import math
import os
import sys
from collections import deque

import bpy
import bmesh
import numpy as np

PROJECT_ROOT = r"C:\Users\cjcc1\.gemini\antigravity\scratch\tiktok-fanclub-ipad"
UPLOAD_DIR = r"C:\Users\cjcc1\.gemini\antigravity\brain\72735977-0f4f-4eb5-a0c3-f1cfd2023d95\.user_uploaded"
OUT_MODELS_DIR = os.path.join(PROJECT_ROOT, "public", "models", "capsules")
OUT_TEX_DIR = os.path.join(OUT_MODELS_DIR, "textures")
AI_PARTS_DIR = os.path.join(OUT_MODELS_DIR, "ai_parts")
os.makedirs(OUT_TEX_DIR, exist_ok=True)

BACK_ART_FILE = os.path.join(UPLOAD_DIR, "media_1797233719356_e4d157ab.jpg")

# Dimensiones unificadas del chasis rectangular (Part_Frame) en unidades 3D
FRAME_W = 3.06
FRAME_H = 4.12
WORLD_W = 3.85  # Ancho de encuadre visual con alas/pedestal
WORLD_H = 4.78  # Alto de encuadre visual con corona/pedestal

# Coordenadas exactas de montaje de cada pieza independiente sobre el chasis
AV_X, AV_Y = 0.0, 0.44
AV_OUTER_D = 1.88
NM_X, NM_Y = 0.0, -1.04
NM_TARGET_W = 2.16
LV_X, LV_Y = 0.0, -1.86
LV_TARGET_W = 0.64
BASE_X, BASE_Y = 0.0, -2.14
BASE_TARGET_W = 3.36
CROWN_X, CROWN_Y = 0.0, 2.04

CAPSULE_SPECS = [
    {
        "index": 1,
        "tierMin": 1,
        "tierMax": 9,
        "slug": "vault-carbon-ruby",
        "name": "BÓVEDA CARBONO RUBÍ",
        "reliefDepth": 0.14,
        "edgeRgb": (0.72, 0.24, 0.28),
        "hasWings": False,
        "crownW": 1.38,
        "crownMaxH": 0.88,
        "goldBoost": False,
    },
    {
        "index": 2,
        "tierMin": 10,
        "tierMax": 19,
        "slug": "capsule-titanium-sapphire",
        "name": "CÁPSULA TITANIO ZAFIRO",
        "reliefDepth": 0.15,
        "edgeRgb": (0.48, 0.78, 0.96),
        "hasWings": False,
        "crownW": 1.56,
        "crownMaxH": 0.94,
        "goldBoost": False,
    },
    {
        "index": 3,
        "tierMin": 20,
        "tierMax": 29,
        "slug": "relic-gold-24k",
        "name": "RELIQUIA ORO IMPERIAL 24K",
        "reliefDepth": 0.16,
        "edgeRgb": (0.94, 0.75, 0.30),
        "hasWings": False,
        "crownW": 1.72,
        "crownMaxH": 0.96,
        "goldBoost": True,
    },
    {
        "index": 4,
        "tierMin": 30,
        "tierMax": 39,
        "slug": "mvp-quantum-diamond",
        "name": "MVP DIAMANTE CUÁNTICO",
        "reliefDepth": 0.17,
        "edgeRgb": (0.72, 0.90, 1.0),
        "hasWings": True,
        "crownW": 1.72,
        "crownMaxH": 1.04,
        "wingY": 0.62,
        "wingW": 1.56,
        "wingMaxH": 2.55,
        "worldWidth": 4.85,
        "goldBoost": False,
    },
    {
        "index": 5,
        "tierMin": 40,
        "tierMax": 44,
        "slug": "mvp-cosmic-nebula",
        "name": "MVP NÚCLEO CÓSMICO",
        "reliefDepth": 0.18,
        "edgeRgb": (0.78, 0.56, 0.96),
        "hasWings": True,
        "crownW": 1.98,
        "crownMaxH": 1.18,
        "wingY": 0.52,
        "wingW": 1.74,
        "wingMaxH": 2.80,
        "worldWidth": 5.00,
        "goldBoost": False,
    },
    {
        "index": 6,
        "tierMin": 45,
        "tierMax": 50,
        "slug": "relic-supreme-holo",
        "name": "RELIQUIA SUPREMA HOLO",
        "reliefDepth": 0.19,
        "edgeRgb": (0.96, 0.78, 0.34),
        "hasWings": True,
        "crownW": 2.18,
        "crownMaxH": 1.28,
        "wingY": 0.56,
        "wingW": 1.78,
        "wingMaxH": 2.88,
        "worldWidth": 5.10,
        "goldBoost": True,
    },
]


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def load_image_rgba_topdown(filepath):
    img = bpy.data.images.load(filepath, check_existing=False)
    w, h = img.size[0], img.size[1]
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


def flood_fill_black(rgba, dark_thresh=0.068, also_flood_center=False, punch_interior_holes=False):
    """
    Extrae máscara alfa limpia rellenando por inundación desde los bordes exteriores (y opcionalmente
    desde el centro exacto para el aro circular hueco).
    Cuando punch_interior_holes=True (coronas caladas y alas), elimina también TODOS los vacíos negros
    encerrados dentro de arcos/filigranas (>= 45 px) para que sean 100% transparentes!
    """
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

    if also_flood_center:
        cy, cx = h // 2, w // 2
        for dy in range(-12, 13, 4):
            for dx in range(-12, 13, 4):
                yy, xx = cy + dy, cx + dx
                if 0 <= yy < h and 0 <= xx < w and is_dark[yy, xx] and not visited[yy, xx]:
                    visited[yy, xx] = True; q.append((yy, xx))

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
        # Eliminar cualquier vacío negro interior encerrado por arcos dorados o cristal (>= 45 píxeles)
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
                    if len(comp) >= 45:
                        for cy, cx in comp:
                            visited[cy, cx] = True

    fg = (~visited).astype(np.float32)
    # Suavizado anti-aliasing limpio en los bordes (cero dientes de sierra y cero halo negro)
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


def tight_crop_part(rgba, alpha, pad=8):
    ys, xs = np.where(alpha > 0.12)
    if len(ys) == 0:
        return rgba, alpha
    h, w = alpha.shape
    y0 = max(0, int(ys.min()) - pad)
    y1 = min(h, int(ys.max()) + 1 + pad)
    x0 = max(0, int(xs.min()) - pad)
    x1 = min(w, int(xs.max()) + 1 + pad)
    return rgba[y0:y1, x0:x1].copy(), alpha[y0:y1, x0:x1].copy()


def build_pbr_maps(rgb, alpha, gold_boost=False, is_frame=False):
    """
    Genera Albedo mejorado (dilatado en bordes), Height map, Normal map y ORM para cada pieza completa!
    """
    h, w = alpha.shape
    lum = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]
    sat = np.max(rgb, axis=2) - np.min(rgb, axis=2)
    lum_blur = box_blur_2d(lum, radius=2, passes=1)
    detail = lum - lum_blur

    enh = np.clip(rgb + detail[:, :, None] * 0.34, 0.0, 0.96)
    if gold_boost:
        gold_mask = np.clip((rgb[:, :, 0] - rgb[:, :, 2] - 0.10) * 3.0, 0.0, 1.0)
        enh[:, :, 0] = np.clip(enh[:, :, 0] + gold_mask * 0.07, 0.0, 0.96)
        enh[:, :, 1] = np.clip(enh[:, :, 1] + gold_mask * 0.04, 0.0, 0.95)
        enh[:, :, 2] = np.clip(enh[:, :, 2] - gold_mask * 0.03, 0.0, 0.94)
    enh = dilate_rgb_edges(enh, alpha, iterations=4)
    albedo_rgba = np.dstack([enh, alpha])

    # Relieve suave (borde redondeado hacia el interior + micro-relieve por luminancia)
    bevel = np.clip(box_blur_2d(alpha, radius=5, passes=2), 0.0, 1.0)
    height = (0.30 * bevel + 0.55 * box_blur_2d(lum, radius=2, passes=1) + 0.15 * sat) * alpha
    if is_frame:
        # En el chasis principal, el cristal interior plano queda ligeramente hundido y los pilares metálicos resaltan!
        yy, xx = np.mgrid[0:h, 0:w]
        nx = xx / float(max(1, w - 1))
        ny = yy / float(max(1, h - 1))
        edge_band = np.clip(
            np.maximum.reduce([
                np.clip((0.17 - nx) / 0.05, 0.0, 1.0),
                np.clip((nx - 0.83) / 0.05, 0.0, 1.0),
                np.clip((0.12 - ny) / 0.04, 0.0, 1.0),
                np.clip((ny - 0.88) / 0.04, 0.0, 1.0),
            ]),
            0.0, 1.0
        )
        height = (height * 0.55 + edge_band * 0.45) * alpha

    gy, gx = np.gradient(height)
    nx_n = -gx * 3.6
    ny_n = gy * 3.6
    nz_n = np.ones_like(gx)
    nlen = np.sqrt(nx_n * nx_n + ny_n * ny_n + nz_n * nz_n) + 1e-6
    normal_rgba = np.dstack([
        (nx_n / nlen) * 0.5 + 0.5,
        (ny_n / nlen) * 0.5 + 0.5,
        (nz_n / nlen) * 0.5 + 0.5,
        np.ones((h, w), dtype=np.float32),
    ])

    metal_map = np.clip(0.18 + lum * 0.55 + sat * 0.20, 0.08, 0.84) * alpha
    rough_map = np.clip(0.68 - lum * 0.30 - sat * 0.12, 0.24, 0.88)
    ao_map = np.clip(0.55 + 0.45 * height, 0.35, 1.0)
    orm_rgba = np.dstack([ao_map, rough_map, metal_map, np.ones((h, w), dtype=np.float32)])
    return albedo_rgba, height, normal_rgba, orm_rgba


def build_frame_energy_mask(rgb, alpha):
    """
    Construye la máscara de energía 3 canales (capsule_X_energy.png) en el espacio UV exacto de frame_clean.png:
      R = 4 tubos de cristal luminosos (izquierdo, derecho, superior, inferior)
      G = Esquinas metálicas y remaches de lujo
      B = Cristal interior oscuro (para el escáner láser biométrico, evitando las zonas de avatar/nombre!)
    """
    h, w = alpha.shape
    lum = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]
    sat = np.max(rgb, axis=2) - np.min(rgb, axis=2)
    yy, xx = np.mgrid[0:h, 0:w]
    nx = xx / float(max(1, w - 1))
    ny = yy / float(max(1, h - 1))

    # Tubos laterales + superior + inferior en el chasis completo
    left_rail = np.clip((nx - 0.02) / 0.025, 0.0, 1.0) * np.clip((0.155 - nx) / 0.025, 0.0, 1.0) * np.clip((ny - 0.13) / 0.03, 0.0, 1.0) * np.clip((0.87 - ny) / 0.03, 0.0, 1.0)
    right_rail = np.clip((nx - 0.845) / 0.025, 0.0, 1.0) * np.clip((0.98 - nx) / 0.025, 0.0, 1.0) * np.clip((ny - 0.13) / 0.03, 0.0, 1.0) * np.clip((0.87 - ny) / 0.03, 0.0, 1.0)
    top_rail = np.clip((nx - 0.18) / 0.03, 0.0, 1.0) * np.clip((0.82 - nx) / 0.03, 0.0, 1.0) * np.clip((ny - 0.015) / 0.02, 0.0, 1.0) * np.clip((0.115 - ny) / 0.02, 0.0, 1.0)
    bot_rail = np.clip((nx - 0.18) / 0.03, 0.0, 1.0) * np.clip((0.82 - nx) / 0.03, 0.0, 1.0) * np.clip((ny - 0.885) / 0.02, 0.0, 1.0) * np.clip((0.985 - ny) / 0.02, 0.0, 1.0)
    rails = np.clip(left_rail + right_rail + top_rail + bot_rail, 0.0, 1.0)

    # Interior de cristal (evitando el círculo central del avatar y la zona de la placa del nombre)
    inner_box = np.clip((nx - 0.15) / 0.03, 0.0, 1.0) * np.clip((0.85 - nx) / 0.03, 0.0, 1.0) * np.clip((ny - 0.11) / 0.03, 0.0, 1.0) * np.clip((0.89 - ny) / 0.03, 0.0, 1.0)
    # Coordenadas normalizadas aproximadas de avatar (y=+0.44 -> ny=0.393) y nameplate (y=-1.04 -> ny=0.752)
    av_d = np.sqrt(((nx - 0.50) * FRAME_W) ** 2 + ((0.50 - ny) * FRAME_H - AV_Y) ** 2)
    av_hole = np.clip((0.76 - av_d) / 0.08, 0.0, 1.0)
    nm_dx = np.abs((nx - 0.50) * FRAME_W)
    nm_dy = np.abs((0.50 - ny) * FRAME_H - NM_Y)
    nm_hole = np.clip((0.98 - nm_dx) / 0.08, 0.0, 1.0) * np.clip((0.32 - nm_dy) / 0.06, 0.0, 1.0)

    ch_r = np.clip(rails * (0.35 + 0.95 * np.clip((lum - 0.10) * 1.9 + sat * 1.3, 0.0, 1.0)), 0.0, 1.0) * alpha
    corners = np.clip((1.0 - inner_box) * (1.0 - rails), 0.0, 1.0)
    ch_g = np.clip(corners * (0.25 + 0.85 * lum + 0.55 * sat), 0.0, 1.0) * alpha
    ch_b = np.clip(inner_box * (1.0 - np.clip(av_hole + nm_hole, 0.0, 1.0)), 0.0, 1.0) * alpha
    return np.dstack([ch_r, ch_g, ch_b, alpha])


def generate_backside_art_maps(back_rgba_full):
    """
    Prepara el reverso artístico vitral lunar de @insommnia__ con máscara facial protegida (B),
    luna llena (R) y vitral/flores holográficas (G).
    """
    # Recortar limpiamente la tarjeta del reverso (x=72..696, y=64..954)
    crop = back_rgba_full[64:954, 72:696].copy()
    alpha = flood_fill_black(crop, dark_thresh=0.072)
    rgb = crop[:, :, :3].copy()
    h, w, _ = crop.shape
    lum = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]
    sat = np.max(rgb, axis=2) - np.min(rgb, axis=2)

    lum_blur = box_blur_2d(lum, radius=2, passes=1)
    enh = np.clip(rgb + (lum - lum_blur)[:, :, None] * 0.28, 0.0, 0.96)
    enh = dilate_rgb_edges(enh, alpha, iterations=4)
    back_albedo = np.dstack([enh, alpha])

    yy, xx = np.mgrid[0:h, 0:w]
    rx = xx + 72.0
    ry = yy + 64.0

    face_d = np.sqrt(((rx - 384.0) / 86.0) ** 2 + ((ry - 432.0) / 102.0) ** 2)
    face_protect = np.clip((1.15 - face_d) / 0.35, 0.0, 1.0)

    moon_d = np.sqrt((rx - 384.0) ** 2 + (ry - 388.0) ** 2)
    moon_zone = np.clip((145.0 - moon_d) / 28.0, 0.0, 1.0) * np.clip((lum - 0.36) / 0.28, 0.0, 1.0) * (1.0 - face_protect)

    win_mask = (
        np.clip((rx - 168.0) / 10.0, 0.0, 1.0) *
        np.clip((600.0 - rx) / 10.0, 0.0, 1.0) *
        np.clip((ry - 205.0) / 10.0, 0.0, 1.0) *
        np.clip((820.0 - ry) / 10.0, 0.0, 1.0)
    )
    body_d = np.sqrt(((rx - 384.0) / 138.0) ** 2 + ((ry - 565.0) / 230.0) ** 2)
    outer_art = np.clip((body_d - 0.78) / 0.32, 0.0, 1.0) * win_mask

    side_tubes = (
        (np.clip((rx - 102.0) / 8.0, 0.0, 1.0) * np.clip((164.0 - rx) / 8.0, 0.0, 1.0)) +
        (np.clip((rx - 604.0) / 8.0, 0.0, 1.0) * np.clip((666.0 - rx) / 8.0, 0.0, 1.0))
    ) * np.clip((ry - 140.0) / 15.0, 0.0, 1.0) * np.clip((880.0 - ry) / 15.0, 0.0, 1.0)

    ch_r = np.clip(moon_zone + (outer_art * np.clip(0.5 - lum, 0.0, 0.5) * 1.4), 0.0, 1.0) * alpha
    ch_g = np.clip(outer_art * (0.45 + 0.75 * lum + 0.85 * sat) + side_tubes * (0.4 + 0.8 * lum), 0.0, 1.0) * (1.0 - face_protect) * alpha
    ch_b = np.clip(face_protect, 0.0, 1.0) * alpha
    back_mask = np.dstack([ch_r, ch_g, ch_b, alpha])

    back_h = (0.35 + 0.45 * box_blur_2d(lum, radius=2, passes=1)) * alpha
    back_h = back_h * (1.0 - 0.65 * face_protect) + 0.55 * face_protect * alpha
    gy, gx = np.gradient(back_h)
    nx_n, ny_n, nz_n = -gx * 3.0, gy * 3.0, np.ones_like(gx)
    nlen = np.sqrt(nx_n * nx_n + ny_n * ny_n + nz_n * nz_n) + 1e-6
    back_norm = np.dstack([
        (nx_n / nlen) * 0.5 + 0.5,
        (ny_n / nlen) * 0.5 + 0.5,
        (nz_n / nlen) * 0.5 + 0.5,
        np.ones((h, w), dtype=np.float32),
    ])
    return back_albedo, back_norm, back_mask, back_h, alpha


def create_material(name, albedo_path, normal_path=None, orm_path=None, metal_val=0.45, rough_val=0.42, is_side=False, edge_rgb=(0.8, 0.8, 0.8)):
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
        bsdf.inputs["Roughness"].default_value = 0.26
        nt.links.new(tex_alb.outputs["Alpha"], bsdf.inputs["Alpha"])
        return mat

    nt.links.new(tex_alb.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex_alb.outputs["Alpha"], bsdf.inputs["Alpha"])

    if orm_path:
        tex_orm = nt.nodes.new("ShaderNodeTexImage")
        tex_orm.image = bpy.data.images.load(orm_path, check_existing=True)
        tex_orm.image.colorspace_settings.name = "Non-Color"
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(tex_orm.outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
        nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
    else:
        bsdf.inputs["Metallic"].default_value = metal_val
        bsdf.inputs["Roughness"].default_value = rough_val

    if normal_path:
        tex_n = nt.nodes.new("ShaderNodeTexImage")
        tex_n.image = bpy.data.images.load(normal_path, check_existing=True)
        tex_n.image.colorspace_settings.name = "Non-Color"
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = 0.88
        nt.links.new(tex_n.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def build_independent_part(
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
    cols=84,
    flip_back=False,
):
    """
    Construye una pieza 3D 100% independiente a partir de su propia textura completa recortada [0..1],
    posicionada en center_xy con su pivote de rotación/ensamblaje exacto en pivot_xy!
    """
    h, w = alpha_map.shape
    rows = max(16, int(round(cols * (h / float(max(1, w))))))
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

    def add_shell(z_off, h_mult, mat_idx, flip_winding=False, mirror_u=False):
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
                if mirror_u:
                    u0, u1 = 1.0 - u0, 1.0 - u1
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

    if flip_back:
        add_shell(z_front, -0.35, 0, flip_winding=True, mirror_u=True)
    else:
        add_shell(z_front, 1.0, 0, flip_winding=False, mirror_u=False)
        if mat_side and depth_slices:
            for z_sl in depth_slices:
                add_shell(z_front + z_sl, 0.35, 1, flip_winding=False, mirror_u=False)

    mesh = bpy.data.meshes.new(f"Mesh_{obj_name}")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(obj_name, mesh)
    obj.location = (px, py, 0.0)
    obj.data.materials.append(mat_front)
    if mat_side and not flip_back:
        obj.data.materials.append(mat_side)
    bpy.context.collection.objects.link(obj)
    return obj


def measure_ring_inner_radius_ratio(ring_alpha):
    """Mide el radio interior exacto del aro hueco (fracción del diámetro total) para encajar el avatar al píxel!"""
    h, w = ring_alpha.shape
    cy, cx = h * 0.5, w * 0.5
    max_r = min(h, w) * 0.5
    radii = []
    for ang in np.linspace(0, 2 * math.pi, 36, endpoint=False):
        dx, dy = math.cos(ang), math.sin(ang)
        for r in range(int(max_r * 0.15), int(max_r * 0.95)):
            x = int(round(cx + dx * r))
            y = int(round(cy + dy * r))
            if 0 <= x < w and 0 <= y < h and ring_alpha[y, x] > 0.5:
                radii.append(r / float(max_r))
                break
    if not radii:
        return 0.78
    return float(np.clip(np.median(radii), 0.68, 0.86))


def fit_size(w_px, h_px, target_w, max_h=None):
    aspect = w_px / float(max(1, h_px))
    w3 = target_w
    h3 = w3 / max(0.05, aspect)
    if max_h is not None and h3 > max_h:
        h3 = max_h
        w3 = h3 * aspect
    return w3, h3


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--tiers", default="1,2,3,4,5,6")
    args = ap.parse_args(argv)
    wanted = {int(x.strip()) for x in args.tiers.split(",") if x.strip()}

    clear_scene()
    print("[Blender Capsules v2] Procesando reverso vitral (@insommnia__)...")
    back_raw = load_image_rgba_topdown(BACK_ART_FILE)
    back_albedo, back_norm, back_mask, back_h, back_alpha = generate_backside_art_maps(back_raw)
    back_albedo_path = os.path.join(OUT_TEX_DIR, "capsule_back_albedo.png")
    back_norm_path = os.path.join(OUT_TEX_DIR, "capsule_back_normal.png")
    back_mask_path = os.path.join(OUT_TEX_DIR, "capsule_back_mask.png")
    save_rgba_topdown(back_albedo, back_albedo_path, "sRGB")
    save_rgba_topdown(back_norm, back_norm_path, "Non-Color")
    save_rgba_topdown(back_mask, back_mask_path, "sRGB")

    meta_path = os.path.join(OUT_MODELS_DIR, "capsules_meta.json")
    existing_caps = {}
    if os.path.exists(meta_path):
        try:
            with open(meta_path, "r", encoding="utf-8") as f:
                old = json.load(f)
            for item in old.get("capsules", []):
                existing_caps[int(item["index"])] = item
        except Exception:
            pass

    for spec in CAPSULE_SPECS:
        idx = spec["index"]
        if idx not in wanted:
            continue
        tier_dir = os.path.join(AI_PARTS_DIR, f"tier_{idx}")
        if not os.path.exists(os.path.join(tier_dir, "frame_clean.png")):
            print(f"  [SKIP] Tier {idx}: falta {tier_dir}\\frame_clean.png")
            continue

        print(f"\n[Blender Capsules v2] Construyendo Cápsula {idx}: {spec['name']} (capas completas AI)...")
        clear_scene()
        prefix = f"capsule_{idx}"
        relief = spec["reliefDepth"]
        edge_rgb = spec["edgeRgb"]
        gold_boost = spec["goldBoost"]

        parts_built = []
        created_objs = []

        def prepare_and_build_part(
            part_key,
            obj_name,
            mat_prefix,
            center_xy,
            pivot_xy,
            target_w,
            max_h,
            z_front,
            depth_slices,
            cols=76,
            also_flood_center=False,
            punch_interior_holes=False,
            is_frame=False,
            force_size=None,
            raw_override=None,
            alpha_override=None,
        ):
            if raw_override is not None and alpha_override is not None:
                c_rgba, c_alpha = raw_override, alpha_override
            else:
                src_path = os.path.join(tier_dir, f"{part_key}.png")
                raw = load_image_rgba_topdown(src_path)
                al = flood_fill_black(
                    raw,
                    dark_thresh=0.072,
                    also_flood_center=also_flood_center,
                    punch_interior_holes=punch_interior_holes,
                )
                c_rgba, c_alpha = tight_crop_part(raw, al, pad=8)

            h_px, w_px = c_alpha.shape
            albedo_rgba, h_map, norm_rgba, orm_rgba = build_pbr_maps(c_rgba[:, :, :3], c_alpha, gold_boost=gold_boost, is_frame=is_frame)

            p_alb = os.path.join(OUT_TEX_DIR, f"{prefix}_{part_key}_alb.png")
            p_nrm = os.path.join(OUT_TEX_DIR, f"{prefix}_{part_key}_nrm.png")
            p_orm = os.path.join(OUT_TEX_DIR, f"{prefix}_{part_key}_orm.png")
            save_rgba_topdown(albedo_rgba, p_alb, "sRGB")
            save_rgba_topdown(norm_rgba, p_nrm, "Non-Color")
            save_rgba_topdown(orm_rgba, p_orm, "Non-Color")

            if is_frame:
                en_rgba = build_frame_energy_mask(c_rgba[:, :, :3], c_alpha)
                save_rgba_topdown(en_rgba, os.path.join(OUT_TEX_DIR, f"{prefix}_energy.png"), "sRGB")

            if force_size is not None:
                pw, ph = force_size
            else:
                pw, ph = fit_size(w_px, h_px, target_w, max_h)

            mat_f = create_material(f"{mat_prefix}_{idx}", p_alb, p_nrm, p_orm)
            mat_s = create_material(f"CapSide_{part_key}_{idx}", p_alb, is_side=True, edge_rgb=edge_rgb) if depth_slices else None

            obj = build_independent_part(
                obj_name, c_alpha, h_map, pw, ph, center_xy, pivot_xy,
                z_front, relief, depth_slices, mat_f, mat_s, cols=cols
            )
            if obj:
                parts_built.append(obj_name)
                created_objs.append(obj)
            return obj, pw, ph, c_alpha

        # 1. CHASIS BASE COMPLETO (0 HUECOS!)
        prepare_and_build_part(
            "frame_clean", "Part_Frame", "CapFront_Frame",
            (0.0, 0.0), (0.0, 0.0), FRAME_W, None,
            0.0, [-0.032, -0.064, -0.096, -0.128], cols=96,
            is_frame=True, force_size=(FRAME_W, FRAME_H)
        )

        # 2. CORONA SUPERIOR COMPLETA CON TRANSPARENCIA CALADA REAL EN ARCOS (0 VACÍOS NEGROS!)
        _, cw, ch, _ = prepare_and_build_part(
            "crown_clean", "Part_Crown", "CapFront_Crown",
            (CROWN_X, CROWN_Y + 0.12), (CROWN_X, CROWN_Y - 0.08),
            spec["crownW"], spec["crownMaxH"],
            0.068, [-0.026, -0.052, -0.078], cols=84,
            punch_interior_holes=True
        )

        # 3. ARO CIRCULAR DEL AVATAR 100% HUECO (pivote exacto en su centro para giro 360°!)
        _, rw, rh, ring_alpha = prepare_and_build_part(
            "ring_clean", "Part_AvatarRing", "CapFront_Ring",
            (AV_X, AV_Y), (AV_X, AV_Y),
            AV_OUTER_D, AV_OUTER_D,
            0.056, [-0.022, -0.044], cols=84,
            also_flood_center=True, force_size=(AV_OUTER_D, AV_OUTER_D)
        )
        inner_ratio = measure_ring_inner_radius_ratio(ring_alpha)
        av_rad3d = (AV_OUTER_D * 0.5) * inner_ratio * 1.03  # ligero solape limpio debajo del borde interno del aro

        # 4. PLACA DEL NOMBRE COMPLETA (pivote exacto en su centro para deslizar junto a las letras 3D!)
        _, nm_w3, nm_h3, _ = prepare_and_build_part(
            "nameplate_clean", "Part_Nameplate", "CapFront_Nameplate",
            (NM_X, NM_Y), (NM_X, NM_Y),
            NM_TARGET_W, 0.86,
            0.052, [-0.020, -0.040], cols=76
        )

        # 5. GEMA DE NIVEL COMPLETA (pivote en su centro para pulsar junto al número 3D!)
        _, lv_w3, lv_h3, _ = prepare_and_build_part(
            "level_gem_clean", "Part_LevelGem", "CapFront_Level",
            (LV_X, LV_Y), (LV_X, LV_Y),
            LV_TARGET_W, 0.56,
            0.078, [-0.022, -0.044], cols=64
        )

        # 6. PEDESTAL INFERIOR COMPLETO (con su tope plano intacto debajo del chasis!)
        prepare_and_build_part(
            "base_clean", "Part_Base", "CapFront_Base",
            (BASE_X, BASE_Y), (BASE_X, BASE_Y),
            BASE_TARGET_W, 0.72,
            -0.018, [-0.032, -0.064, -0.096, -0.128], cols=76
        )

        # 7. ALAS CRISTALINAS ARTICULADAS COMPLETAS Y AMPLIAS (Tiers 4, 5 y 6 -> 100% caladas sin vacíos negros!)
        wings_file = os.path.join(tier_dir, "wings_clean.png")
        if spec.get("hasWings") and os.path.exists(wings_file):
            w_raw = load_image_rgba_topdown(wings_file)
            w_al = flood_fill_black(w_raw, dark_thresh=0.072, punch_interior_holes=True)
            wh_full, ww_full = w_al.shape
            mid_x = ww_full // 2

            wl_rgba, wl_al = tight_crop_part(w_raw[:, :mid_x].copy(), w_al[:, :mid_x].copy(), pad=8)
            wr_rgba, wr_al = tight_crop_part(w_raw[:, mid_x:].copy(), w_al[:, mid_x:].copy(), pad=8)

            wy = spec.get("wingY", 0.62)
            wt_w = spec.get("wingW", 1.48)
            wt_h = spec.get("wingMaxH", 2.55)
            wl_w3, wl_h3 = fit_size(wl_al.shape[1], wl_al.shape[0], wt_w, wt_h)
            wr_w3, wr_h3 = fit_size(wr_al.shape[1], wr_al.shape[0], wt_w, wt_h)

            # Anclaje pegado al borde exterior del riel en reposo (0 espacio vacío); al aletear o girar se separa hacia afuera sin traspasar la carta!
            hinge_x = FRAME_W * 0.478
            prepare_and_build_part(
                "wing_left", "Part_WingLeft", "CapFront_WingL",
                (-hinge_x - wl_w3 * 0.45, wy), (-hinge_x, wy),
                wl_w3, wl_h3,
                -0.014, [-0.024, -0.048], cols=80,
                force_size=(wl_w3, wl_h3), raw_override=wl_rgba, alpha_override=wl_al
            )
            prepare_and_build_part(
                "wing_right", "Part_WingRight", "CapFront_WingR",
                (hinge_x + wr_w3 * 0.45, wy), (hinge_x, wy),
                wr_w3, wr_h3,
                -0.014, [-0.024, -0.048], cols=80,
                force_size=(wr_w3, wr_h3), raw_override=wr_rgba, alpha_override=wr_al
            )

        # 8. REVERSO ARTÍSTICO COMPLETO (@insommnia__ vitral lunar holográfico!)
        mat_back = create_material(f"CapBack_Art_{idx}", back_albedo_path, back_norm_path, None, metal_val=0.14, rough_val=0.54)
        o_back = build_independent_part(
            "Part_Back", back_alpha, back_h, FRAME_W * 1.01, FRAME_H * 1.03,
            (0.0, -0.02), (0.0, 0.0),
            -0.144, relief * 0.65, [], mat_back, None, cols=96, flip_back=True
        )
        if o_back:
            parts_built.append("Part_Back")
            created_objs.append(o_back)

        # Exportar GLB multi-pieza con jerarquía y pivotes intactos!
        bpy.ops.object.select_all(action="DESELECT")
        for o in created_objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = created_objs[0]

        glb_path = os.path.join(OUT_MODELS_DIR, f"{prefix}.glb")
        bpy.ops.export_scene.gltf(
            filepath=glb_path,
            export_format="GLB",
            use_selection=True,
            export_normals=True,
            export_texcoords=True,
            export_materials="EXPORT",
            export_image_format="AUTO",
        )

        existing_caps[idx] = {
            "index": idx,
            "tierMin": spec["tierMin"],
            "tierMax": spec["tierMax"],
            "slug": spec["slug"],
            "name": spec["name"],
            "glbUrl": f"/models/capsules/{prefix}.glb",
            "energyMaskUrl": f"/models/capsules/textures/{prefix}_energy.png",
            "backMaskUrl": "/models/capsules/textures/capsule_back_mask.png",
            "worldWidth": round(spec.get("worldWidth", WORLD_W), 4),
            "worldHeight": round(WORLD_H + 0.14, 4),
            "reliefDepth": relief,
            "hasWings": bool(spec.get("hasWings")),
            "parts": parts_built,
            "sockets": {
                "avatar": {
                    "x3d": round(AV_X, 4),
                    "y3d": round(AV_Y, 4),
                    "radius3d": round(av_rad3d, 4),
                },
                "nameplate": {
                    "x3d": round(NM_X, 4),
                    "y3d": round(NM_Y, 4),
                    "width3d": round(nm_w3 * 0.80, 4),
                    "height3d": round(nm_h3 * 0.72, 4),
                },
                "level": {
                    "x3d": round(LV_X, 4),
                    "y3d": round(LV_Y, 4),
                    "radius3d": round(min(lv_w3, lv_h3) * 0.38, 4),
                },
            },
        }
        print(f"  OK -> {glb_path} | Piezas ({len(parts_built)}): {', '.join(parts_built)} | avR={av_rad3d:.3f}")

    metadata = {
        "collection": "capsules",
        "version": 2,
        "generatedBy": "Blender 5.2 LTS + FLUX 3 Image Klein (Complete Layered Cyber-Luxury Capsules)",
        "backMaskUrl": "/models/capsules/textures/capsule_back_mask.png",
        "capsules": [existing_caps[k] for k in sorted(existing_caps.keys())],
    }
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2, ensure_ascii=False)
    print(f"\n[Blender Capsules v2] COMPLETADO! Metadata guardada en {meta_path}")


if __name__ == "__main__":
    main()
