import bpy
import bmesh
import json
import math
import os
from collections import deque
import numpy as np

PROJECT_DIR = r"C:\Users\cjcc1\.gemini\antigravity\scratch\tiktok-fanclub-ipad"
OUT_MODELS_DIR = os.path.join(PROJECT_DIR, "public", "models")
OUT_TEX_DIR = os.path.join(PROJECT_DIR, "public", "models", "textures")
OUT_BLEND_DIR = os.path.join(PROJECT_DIR, "blender_project")

os.makedirs(OUT_MODELS_DIR, exist_ok=True)
os.makedirs(OUT_TEX_DIR, exist_ok=True)
os.makedirs(OUT_BLEND_DIR, exist_ok=True)

PLAQUES = [
    {
        "index": 1,
        "tierMin": 1,
        "tierMax": 9,
        "slug": "tier1_acero_rubi",
        "name": "FORJA ACERO RUBÍ",
        "path": r"C:/Users/cjcc1/.gemini/antigravity/brain/72735977-0f4f-4eb5-a0c3-f1cfd2023d95/.user_uploaded/media_1797203969060_425a7616.jpg",
        "edgeRgb": [0.48, 0.36, 0.30],
        "emissiveBoost": 0.45,
        "metalBias": 0.86,
        "roughBias": 0.22,
        "reliefDepth": 0.18,
        "blackThresh": 0.068,
        "clearUpperHaloSky": False,
        "sockets": {
            "avatar": {"cx": 0.500, "cy": 0.305, "rx": 0.204, "ry": 0.166},
            "nameplate": {"cx": 0.500, "cy": 0.708, "w": 0.720, "h": 0.112},
            "level": {"cx": 0.500, "cy": 0.885, "rx": 0.082, "ry": 0.068},
        },
    },
    {
        "index": 2,
        "tierMin": 10,
        "tierMax": 19,
        "slug": "tier2_cristal_esmeralda",
        "name": "ESCUDO CRISTAL ZAFIRO",
        "path": r"C:/Users/cjcc1/.gemini/antigravity/brain/72735977-0f4f-4eb5-a0c3-f1cfd2023d95/.user_uploaded/media_1797204063789_b994fbac.jpg",
        "edgeRgb": [0.42, 0.76, 0.84],
        "emissiveBoost": 0.72,
        "metalBias": 0.90,
        "roughBias": 0.18,
        "reliefDepth": 0.21,
        "blackThresh": 0.095,
        "clearUpperHaloSky": False,
        "sockets": {
            "avatar": {"cx": 0.500, "cy": 0.386, "rx": 0.134, "ry": 0.144},
            "nameplate": {"cx": 0.500, "cy": 0.662, "w": 0.548, "h": 0.098},
            "level": {"cx": 0.500, "cy": 0.838, "rx": 0.056, "ry": 0.066},
        },
    },
    {
        "index": 3,
        "tierMin": 20,
        "tierMax": 29,
        "slug": "tier3_oro_imperial",
        "name": "ORO IMPERIAL 24K",
        "path": r"C:/Users/cjcc1/.gemini/antigravity/brain/72735977-0f4f-4eb5-a0c3-f1cfd2023d95/.user_uploaded/media_1797204112505_5f776423.jpg",
        "edgeRgb": [0.92, 0.72, 0.28],
        "emissiveBoost": 0.60,
        "metalBias": 0.95,
        "roughBias": 0.15,
        "reliefDepth": 0.22,
        "blackThresh": 0.088,
        "clearUpperHaloSky": False,
        "sockets": {
            "avatar": {"cx": 0.500, "cy": 0.448, "rx": 0.124, "ry": 0.114},
            "nameplate": {"cx": 0.500, "cy": 0.706, "w": 0.550, "h": 0.100},
            "level": {"cx": 0.500, "cy": 0.865, "rx": 0.054, "ry": 0.058},
        },
    },
    {
        "index": 4,
        "tierMin": 30,
        "tierMax": 39,
        "slug": "tier4_mvp_diamante",
        "name": "MVP DIAMANTE CRISTAL",
        "path": r"C:/Users/cjcc1/.gemini/antigravity/brain/72735977-0f4f-4eb5-a0c3-f1cfd2023d95/.user_uploaded/media_1797204138995_c4b4058d.jpg",
        "edgeRgb": [0.72, 0.90, 1.0],
        "emissiveBoost": 0.90,
        "metalBias": 0.92,
        "roughBias": 0.12,
        "reliefDepth": 0.24,
        "blackThresh": 0.115,
        "clearUpperHaloSky": True,
        "sockets": {
            "avatar": {"cx": 0.500, "cy": 0.478, "rx": 0.122, "ry": 0.102},
            "nameplate": {"cx": 0.500, "cy": 0.728, "w": 0.568, "h": 0.100},
            "level": {"cx": 0.500, "cy": 0.888, "rx": 0.058, "ry": 0.060},
        },
    },
    {
        "index": 5,
        "tierMin": 40,
        "tierMax": 44,
        "slug": "tier5_mvp_cosmico",
        "name": "MVP ESPECTRO CÓSMICO",
        "path": r"C:/Users/cjcc1/.gemini/antigravity/brain/72735977-0f4f-4eb5-a0c3-f1cfd2023d95/.user_uploaded/media_1797204167393_cd1ff5f6.jpg",
        "edgeRgb": [0.78, 0.52, 0.98],
        "emissiveBoost": 1.0,
        "metalBias": 0.92,
        "roughBias": 0.13,
        "reliefDepth": 0.25,
        "blackThresh": 0.125,
        "clearUpperHaloSky": True,
        "sockets": {
            "avatar": {"cx": 0.500, "cy": 0.508, "rx": 0.124, "ry": 0.116},
            "nameplate": {"cx": 0.500, "cy": 0.768, "w": 0.518, "h": 0.110},
            "level": {"cx": 0.500, "cy": 0.886, "rx": 0.066, "ry": 0.062},
        },
    },
    {
        "index": 6,
        "tierMin": 45,
        "tierMax": 50,
        "slug": "tier6_mythic_holo_50",
        "name": "HOLOGRÁFICO SUPREMO",
        "path": r"C:/Users/cjcc1/.gemini/antigravity/brain/72735977-0f4f-4eb5-a0c3-f1cfd2023d95/.user_uploaded/media_1797204200850_e38c41b4.jpg",
        "edgeRgb": [0.98, 0.75, 0.22],
        "emissiveBoost": 1.12,
        "metalBias": 0.96,
        "roughBias": 0.09,
        "reliefDepth": 0.27,
        "blackThresh": 0.115,
        "clearUpperHaloSky": True,
        "goldBoost": True,
        "sockets": {
            "avatar": {"cx": 0.500, "cy": 0.502, "rx": 0.105, "ry": 0.095},
            "nameplate": {"cx": 0.500, "cy": 0.742, "w": 0.518, "h": 0.104},
            "level": {"cx": 0.500, "cy": 0.892, "rx": 0.062, "ry": 0.060},
        },
    },
]


def load_image_numpy_topdown(filepath):
    """Carga imagen via Blender en formato numpy float32 (H, W, 4) con y=0 arriba."""
    img = bpy.data.images.load(filepath, check_existing=False)
    w, h = img.size
    arr = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(arr)
    bpy.data.images.remove(img)
    arr = arr.reshape((h, w, 4))
    arr = np.flipud(arr).copy()  # y=0 arriba para análisis intuitivo
    return arr


def save_rgba_topdown(arr_topdown, out_path, colorspace="sRGB"):
    """Guarda un array numpy float32 (H, W, 4) (y=0 arriba) como PNG via Blender."""
    h, w, _ = arr_topdown.shape
    flipped = np.flipud(np.clip(arr_topdown, 0.0, 1.0)).astype(np.float32)
    img = bpy.data.images.new(os.path.basename(out_path), width=w, height=h, alpha=True)
    img.colorspace_settings.name = colorspace
    img.pixels.foreach_set(flipped.ravel())
    img.filepath_raw = out_path
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


def box_blur_2d(grid, radius=2, passes=2):
    """Desenfoque separable rápido en NumPy puro (sin SciPy)."""
    out = grid.astype(np.float32)
    k = 2 * radius + 1
    for _ in range(passes):
        # Horizontal
        pad = np.pad(out, ((0, 0), (radius, radius)), mode="edge")
        cs = np.cumsum(np.pad(pad, ((0, 0), (1, 0)), mode="constant"), axis=1)
        out = (cs[:, k:] - cs[:, :-k]) / float(k)
        # Vertical
        pad = np.pad(out, ((radius, radius), (0, 0)), mode="edge")
        cs = np.cumsum(np.pad(pad, ((1, 0), (0, 0)), mode="constant"), axis=0)
        out = (cs[k:, :] - cs[:-k, :]) / float(k)
    return out


def compute_exterior_alpha(rgba, black_thresh=0.085, clear_upper_sky=False):
    """Flood-fill desde los bordes exteriores + limpieza de huecos negros bajo halo/corona."""
    h, w, _ = rgba.shape
    max_rgb = np.max(rgba[:, :, :3], axis=2)
    is_dark = max_rgb <= black_thresh

    visited = np.zeros((h, w), dtype=np.uint8)
    q = deque()

    for x in range(w):
        if is_dark[0, x] and not visited[0, x]:
            visited[0, x] = 1
            q.append((0, x))
        if is_dark[h - 1, x] and not visited[h - 1, x]:
            visited[h - 1, x] = 1
            q.append((h - 1, x))
    for y in range(h):
        if is_dark[y, 0] and not visited[y, 0]:
            visited[y, 0] = 1
            q.append((y, 0))
        if is_dark[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = 1
            q.append((y, w - 1))

    # Limpiar cielo negro encerrado dentro del halo superior (entre corona y escudo)
    if clear_upper_sky:
        y_limit = int(h * 0.37)
        for y in range(int(h * 0.10), y_limit):
            for x in range(int(w * 0.24), int(w * 0.76)):
                if max_rgb[y, x] <= black_thresh * 0.82 and not visited[y, x]:
                    visited[y, x] = 1
                    q.append((y, x))

    while q:
        cy, cx = q.popleft()
        if cy > 0 and is_dark[cy - 1, cx] and not visited[cy - 1, cx]:
            visited[cy - 1, cx] = 1
            q.append((cy - 1, cx))
        if cy < h - 1 and is_dark[cy + 1, cx] and not visited[cy + 1, cx]:
            visited[cy + 1, cx] = 1
            q.append((cy + 1, cx))
        if cx > 0 and is_dark[cy, cx - 1] and not visited[cy, cx - 1]:
            visited[cy, cx - 1] = 1
            q.append((cy, cx - 1))
        if cx < w - 1 and is_dark[cy, cx + 1] and not visited[cy, cx + 1]:
            visited[cy, cx + 1] = 1
            q.append((cy, cx + 1))

    exterior = visited.astype(bool)
    alpha = (~exterior).astype(np.float32)

    # Anti-aliasing suave y dilatación de borde (elimina dientes de sierra y halo oscuro)
    ext_dilated = box_blur_2d(exterior.astype(np.float32), radius=2, passes=2) > 0.015
    rim = (~exterior) & ext_dilated
    soft_ramp = np.clip((max_rgb - black_thresh * 0.72) / 0.14, 0.0, 1.0)
    alpha[rim] = np.minimum(alpha[rim], soft_ramp[rim])
    alpha = np.where(exterior, 0.0, alpha)

    # Suavizado sub-píxel de la silueta alpha para eliminar escalonado (dientes de sierra)
    alpha_smooth = box_blur_2d(alpha, radius=1, passes=2)
    alpha = np.clip((alpha_smooth - 0.18) / 0.64, 0.0, 1.0)
    alpha = np.where(exterior & (alpha_smooth < 0.22), 0.0, alpha)

    return alpha, exterior


def find_connected_components(mask, min_pixels=250):
    """Encuentra componentes conexos de una máscara booleana (resolución reducida para rapidez)."""
    h, w = mask.shape
    visited = np.zeros((h, w), dtype=np.uint8)
    comps = []
    ys, xs = np.nonzero(mask)
    for y0, x0 in zip(ys, xs):
        if visited[y0, x0]:
            continue
        q = deque([(int(y0), int(x0))])
        visited[y0, x0] = 1
        pts_y = []
        pts_x = []
        while q:
            cy, cx = q.popleft()
            pts_y.append(cy)
            pts_x.append(cx)
            for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not visited[ny, nx]:
                    visited[ny, nx] = 1
                    q.append((ny, nx))
        count = len(pts_y)
        if count >= min_pixels:
            py = np.array(pts_y)
            px = np.array(pts_x)
            y_min, y_max = int(py.min()), int(py.max())
            x_min, x_max = int(px.min()), int(px.max())
            comps.append({
                "count": count,
                "cx": float(px.mean()) / w,
                "cy": float(py.mean()) / h,
                "x0": float(x_min) / w,
                "x1": float(x_max) / w,
                "y0": float(y_min) / h,
                "y1": float(y_max) / h,
                "w": float(x_max - x_min + 1) / w,
                "h": float(y_max - y_min + 1) / h,
                "mask_coords": (py, px),
            })
    return comps


def build_socket_masks(h, w, sockets):
    avatar_info = dict(sockets["avatar"])
    name_info = dict(sockets["nameplate"])
    level_info = dict(sockets["level"])

    yy, xx = np.mgrid[0:h, 0:w]
    xn = xx / float(w)
    yn = yy / float(h)

    av_dist = np.sqrt(((xn - avatar_info["cx"]) / max(avatar_info["rx"] * 0.96, 1e-4)) ** 2 +
                      ((yn - avatar_info["cy"]) / max(avatar_info["ry"] * 0.96, 1e-4)) ** 2)
    avatar_mask = np.clip((1.03 - av_dist) / 0.08, 0.0, 1.0).astype(np.float32)

    nm_dx = np.abs(xn - name_info["cx"]) / max(name_info["w"] * 0.48, 1e-4)
    nm_dy = np.abs(yn - name_info["cy"]) / max(name_info["h"] * 0.46, 1e-4)
    name_mask = np.clip((1.02 - np.maximum(nm_dx, nm_dy)) / 0.08, 0.0, 1.0).astype(np.float32)

    lv_dist = np.sqrt(((xn - level_info["cx"]) / max(level_info["rx"] * 0.95, 1e-4)) ** 2 +
                      ((yn - level_info["cy"]) / max(level_info["ry"] * 0.95, 1e-4)) ** 2)
    level_mask = np.clip((1.02 - lv_dist) / 0.10, 0.0, 1.0).astype(np.float32)

    return avatar_info, name_info, level_info, avatar_mask, name_mask, level_mask


def dilate_rgb_edges(rgb, alpha, iterations=4):
    """Propaga el color RGB de los bordes opacos hacia afuera (4px) para que el filtrado lineal WebGL nunca mezcle negro."""
    out = rgb.copy()
    valid = alpha > 0.45
    for _ in range(iterations):
        # Promedio de vecinos válidos para rellenar píxeles transparentes adyacentes
        v_f = valid.astype(np.float32)
        num = np.zeros_like(out)
        den = np.zeros_like(v_f)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            rolled_rgb = np.roll(np.roll(out, dy, axis=0), dx, axis=1)
            rolled_v = np.roll(np.roll(v_f, dy, axis=0), dx, axis=1)
            num += rolled_rgb * rolled_v[:, :, None]
            den += rolled_v
        fill_mask = (~valid) & (den > 0.5)
        out[fill_mask] = num[fill_mask] / den[fill_mask, None]
        valid = valid | fill_mask
    return out


def generate_pbr_maps(rgba, alpha, exterior, avatar_mask, name_mask, level_mask, spec):
    """Genera texturas PBR mejoradas: Albedo nitidizado con dilatación de borde, Height, Normal, ORM, Emissive y Holo Mask."""
    h, w, _ = rgba.shape
    rgb = rgba[:, :, :3].copy()

    # 1. Albedo mejorado (micro-contraste suave sin quemar blancos + dilatación RGB en bordes)
    lum = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]
    lum_blur = box_blur_2d(lum, radius=2, passes=2)
    detail = lum - lum_blur
    enhanced_rgb = np.clip(rgb + detail[:, :, None] * 0.38, 0.0, 0.96)
    mean_c = np.mean(enhanced_rgb, axis=2, keepdims=True)
    enhanced_rgb = np.clip(mean_c + (enhanced_rgb - mean_c) * 1.08, 0.0, 0.96)

    # Realce selectivo de bordes y filigrana DORADA 24K en Nivel 50 (sin tocar alas ni obsidiana!)
    if spec.get("goldBoost"):
        r_c = enhanced_rgb[:, :, 0]
        g_c = enhanced_rgb[:, :, 1]
        b_c = enhanced_rgb[:, :, 2]
        warmth = np.clip((r_c - b_c - 0.035) / 0.16, 0.0, 1.0) * np.clip((g_c - b_c - 0.01) / 0.14, 0.0, 1.0)
        not_dark = np.clip((lum - 0.14) / 0.18, 0.0, 1.0)
        gold_mask = warmth * not_dark * alpha
        # Profundizar tonos oro 24K reales: R rico, G cálido, reducir B para máximo lustre dorado!
        gold_r = np.clip(r_c * 1.18 + 0.04, 0.0, 0.98)
        gold_g = np.clip(g_c * 0.98, 0.0, 0.86)
        gold_b = np.clip(b_c * 0.42, 0.0, 0.48)
        enhanced_rgb[:, :, 0] = r_c * (1.0 - gold_mask) + gold_r * gold_mask
        enhanced_rgb[:, :, 1] = g_c * (1.0 - gold_mask) + gold_g * gold_mask
        enhanced_rgb[:, :, 2] = b_c * (1.0 - gold_mask) + gold_b * gold_mask

    enhanced_rgb = dilate_rgb_edges(enhanced_rgb, alpha, iterations=4)
    albedo_rgba = np.dstack([enhanced_rgb, alpha])

    # 2. Heightmap esculpido 3D:
    #    - Luminancia suavizada + detalles finos dan relieve a alas, biseles y filigrana
    #    - Bordes exteriores se biselan suavemente hacia abajo
    #    - Cavidades de Avatar y Nameplate se hunden en Z para verdadera rotoscopia 3D!
    macro_h = box_blur_2d(lum, radius=6, passes=2)
    mid_h = box_blur_2d(lum, radius=2, passes=2)
    edge_bevel = np.clip(box_blur_2d(alpha, radius=5, passes=2), 0.0, 1.0)

    height = (0.35 + 0.42 * macro_h + 0.23 * mid_h) * (0.25 + 0.75 * edge_bevel)
    # Realzar corona y bisel superior
    height = np.clip(height, 0.0, 1.0)
    # Hundir cavidad de Avatar y Nameplate (recorte 3D real!)
    height = height * (1.0 - 0.78 * avatar_mask) + 0.06 * avatar_mask
    height = height * (1.0 - 0.80 * name_mask) + 0.06 * name_mask
    height = height * (1.0 - 0.35 * level_mask)
    height = np.where(exterior, 0.0, np.clip(height, 0.0, 1.0))

    # 3. Normal Map en espacio tangente (gradientes Scharr sobre relieve fino + medio)
    n_src = 0.55 * box_blur_2d(height, radius=1, passes=1) + 0.45 * mid_h * (1.0 - 0.75 * np.maximum(avatar_mask, name_mask))
    gy, gx = np.gradient(n_src)
    strength = 4.2
    nx = -gx * strength
    ny = gy * strength  # Y hacia arriba en espacio tangente OpenGL/glTF
    nz = np.ones_like(nx)
    norm_len = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    normal_rgba = np.dstack([
        (nx / norm_len) * 0.5 + 0.5,
        (ny / norm_len) * 0.5 + 0.5,
        (nz / norm_len) * 0.5 + 0.5,
        np.ones((h, w), dtype=np.float32),
    ])

    # 4. ORM Map (R=AO, G=Roughness, B=Metallic) estándar glTF 2.0
    ao = np.clip(0.55 + 0.45 * height, 0.0, 1.0)
    sat = np.max(rgb, axis=2) - np.min(rgb, axis=2)
    cavity = np.maximum(avatar_mask, name_mask)

    metallic = np.clip(spec["metalBias"] * (0.55 + 0.55 * lum) * (1.0 - 0.82 * cavity), 0.05, 0.98)
    roughness = np.clip(spec["roughBias"] + (1.0 - lum) * 0.24 - sat * 0.08, 0.08, 0.58)
    # Vidrio de obsidiana en cavidades = brillante pero no metálico
    roughness = roughness * (1.0 - cavity) + 0.14 * cavity
    orm_rgba = np.dstack([ao, roughness, metallic, np.ones((h, w), dtype=np.float32)])

    # 5. Emissive Map (solo cristales luminosos, gemas y brillos de alta energía)
    glow_factor = np.clip((lum - 0.42) * 1.45 + sat * 0.95 - 0.35, 0.0, 1.0)
    glow_factor *= (1.0 - cavity) * alpha
    emissive_rgb = np.clip(enhanced_rgb * (glow_factor[:, :, None] ** 1.35) * spec["emissiveBoost"], 0.0, 1.0)
    emissive_rgba = np.dstack([emissive_rgb, np.ones((h, w), dtype=np.float32)])

    # 6. Máscara Holográfica (alas, corona y marcos metálicos; EXCLUYE avatar y nameplate para legibilidad perfecta!)
    holo_m = np.clip((0.35 + 0.65 * lum + 0.4 * sat) * alpha * (1.0 - 0.95 * cavity), 0.0, 1.0)
    holo_rgba = np.dstack([holo_m, holo_m, holo_m, alpha])

    return albedo_rgba, height, normal_rgba, orm_rgba, emissive_rgba, holo_rgba


def generate_backside_maps(crop_rgba, alpha, avatar_info, spec):
    """
    Genera un reverso de medallón de coleccionista forjado en metal con relieve estructural real:
    - Costillas forjadas de las alas, corona y escudo derivadas del diseño frontal (nunca negro plano!)
    - Bisel perimetral metálico nítido siguiendo la silueta exacta de la placa
    - Sello heráldico central ultranítido: aro moleteado de 60 muescas estilo relojería suiza,
      estrella de brújula facetada de 8 puntas con caras biseladas 3D y núcleo hexagonal!
    """
    h, w = alpha.shape
    rgb_front = crop_rgba[:, :, :3]
    lum = 0.299 * rgb_front[:, :, 0] + 0.587 * rgb_front[:, :, 1] + 0.114 * rgb_front[:, :, 2]

    # 1. Estructura metálica forjada derivada de las alas/corona reales (relieve de chapa estampada por detrás)
    lum_soft = box_blur_2d(lum, radius=5, passes=2)
    lum_mid = box_blur_2d(lum, radius=2, passes=1)
    wing_ridges = np.clip((lum_mid - lum_soft) * 2.8 + 0.5, 0.0, 1.0)
    wing_edges = np.clip(np.abs(lum - lum_mid) * 5.0, 0.0, 1.0)
    forged_armor = np.clip(0.32 * lum_soft + 0.42 * wing_ridges + 0.26 * wing_edges, 0.0, 1.0)

    # Coordenadas centradas en el cuerpo sólido del escudo (evita cruzar huecos de la corona)
    cy_center = float(np.clip(avatar_info["cy"] + 0.06, 0.50, 0.58))
    yy, xx = np.mgrid[0:h, 0:w]
    aspect = h / float(w)
    xn = (xx / float(w) - 0.5) * 2.0
    yn = (yy / float(h) - cy_center) * 2.0 * aspect
    r = np.sqrt(xn * xn + yn * yn)
    ang = np.arctan2(yn, xn)

    # 2. Marco metálico biselado nítido siguiendo el contorno exacto de la placa
    alpha_soft = box_blur_2d(alpha, radius=5, passes=2)
    alpha_mid = box_blur_2d(alpha, radius=1, passes=1)
    rim_band = np.clip((alpha_mid - alpha_soft) * 5.2, 0.0, 1.0)
    rim_band = np.clip((rim_band - 0.12) / 0.68, 0.0, 1.0) * alpha

    # Micro-cepillado horizontal + fibra geométrica fina de metal CNC
    brushed = 0.5 + 0.5 * np.sin(yy * 1.45 + np.sin(xx * 0.04) * 1.2)
    guilloche = 0.5 + 0.5 * np.sin((xn + yn) * 84.0) * np.sin((xn - yn) * 84.0)

    # 3. Sello Heráldico de Coleccionista ultranítido (dentro del escudo sólido)
    # Aros finos maquinados (alta nitidez!)
    outer_ring = np.exp(-((r - 0.34) / 0.009) ** 2)
    bezel_inner = np.exp(-((r - 0.285) / 0.0065) ** 2)
    mid_ring = np.exp(-((r - 0.175) / 0.0055) ** 2)

    # Anillo moleteado de 48 muescas de precisión (como caja de reloj de lujo / moneda de colección)
    ticks_band = np.clip(1.0 - np.abs(r - 0.312) / 0.022, 0.0, 1.0)
    ticks_pattern = np.clip((np.cos(ang * 48.0) - 0.1) * 2.4, 0.0, 1.0)
    reeding = ticks_band * ticks_pattern

    # Estrella de brújula facetada de 8 puntas con geometría SDF afilada (4 puntas mayores + 4 diagonales)
    ax, ay = np.abs(xn), np.abs(yn)
    # 4 puntas cardinales afiladas (forma astroidal / brújula)
    d_card = (ax ** 0.58 + ay ** 0.58) ** (1.0 / 0.58)
    star_main = np.clip((0.265 - d_card) / 0.012, 0.0, 1.0)
    # 4 puntas diagonales rotadas 45°
    xr = (xn + yn) * 0.70710678
    yr = (xn - yn) * 0.70710678
    d_diag = (np.abs(xr) ** 0.58 + np.abs(yr) ** 0.58) ** (1.0 / 0.58)
    star_sub = np.clip((0.205 - d_diag) / 0.012, 0.0, 1.0)
    star_mask = np.maximum(star_main, star_sub)

    # Facetas 3D biseladas en cada punta de la estrella (una mitad iluminada, la otra sombreada!)
    facet_card = np.where((xn * yn) >= 0.0, 1.0, 0.42)
    facet_diag = np.where((xr * yr) >= 0.0, 0.92, 0.38)
    star_shade = np.where(star_main >= star_sub, facet_card, facet_diag) * star_mask

    # Núcleo hexagonal central elevado + rombo interior grabado
    hex_d = np.maximum(ax, 0.5 * ax + 0.8660254 * ay)
    hex_rim = np.exp(-((hex_d - 0.088) / 0.0065) ** 2)
    hex_fill = np.clip((0.084 - hex_d) / 0.008, 0.0, 1.0)
    diamond_d = ax + ay
    inner_diamond = np.exp(-((diamond_d - 0.052) / 0.0055) ** 2)

    # Enmascarar el sello dentro de la zona central para no cortar bordes exteriores
    seal_zone = np.clip((0.365 - r) / 0.018, 0.0, 1.0) * alpha
    # Fondo hundido oscuro del medallón central (hace destacar la estrella brillante!)
    medallion_recess = np.clip((0.335 - r) / 0.012, 0.0, 1.0) * alpha

    # Combinar grabado metálico brillante
    engraving = np.clip(
        rim_band * 0.92 +
        outer_ring * 0.96 +
        bezel_inner * 0.85 +
        reeding * 0.72 +
        mid_ring * 0.65 +
        star_shade * 0.96 +
        hex_rim * 0.95 +
        inner_diamond * 0.90,
        0.0, 1.0
    ) * alpha

    # Paleta metálica de lujo personalizada por tier
    er, eg, eb = spec["edgeRgb"]
    metal_hi = np.array([min(1.0, er * 1.08), min(1.0, eg * 1.06), min(1.0, eb * 1.05)], dtype=np.float32)
    gunmetal_lo = np.array([0.08 + er * 0.07, 0.09 + eg * 0.07, 0.12 + eb * 0.08], dtype=np.float32)
    gunmetal_hi = np.array([0.19 + er * 0.16, 0.20 + eg * 0.15, 0.24 + eb * 0.16], dtype=np.float32)

    # Cuerpo forjado de alas/corona (gunmetal esculpido con relieve real de las alas!)
    armor_t = np.clip(forged_armor * 0.78 + brushed * 0.12 + guilloche * 0.10, 0.0, 1.0)
    armor_t = armor_t * (1.0 - 0.55 * medallion_recess) + (0.14 + 0.14 * guilloche) * (0.55 * medallion_recess)
    rgb = gunmetal_lo[None, None, :] * (1.0 - armor_t[:, :, None]) + gunmetal_hi[None, None, :] * armor_t[:, :, None]

    # Filigrana sutil metálica en los bordes internos de las plumas de las alas
    feather_inlay = np.clip((wing_edges - 0.18) * 1.6, 0.0, 1.0) * (1.0 - medallion_recess) * alpha
    rgb = rgb * (1.0 - feather_inlay[:, :, None] * 0.42) + metal_hi[None, None, :] * (feather_inlay[:, :, None] * 0.42)

    # Interior del hexágono central en obsidiana pulida
    obs = np.array([0.05, 0.06, 0.09], dtype=np.float32)
    rgb = rgb * (1.0 - hex_fill[:, :, None] * 0.85) + obs[None, None, :] * (hex_fill[:, :, None] * 0.85)

    # Aplicar grabados de metal precioso encima
    rgb = rgb * (1.0 - engraving[:, :, None] * 0.90) + metal_hi[None, None, :] * (engraving[:, :, None] * 0.94)

    # Matiz prismático holográfico fino en Nivel 50 y Nivel 40-44 sobre las aristas del sello
    if spec.get("goldBoost") or spec["index"] == 5:
        prism_r = 0.5 + 0.5 * np.cos(ang * 3.0 + r * 9.0)
        prism_g = 0.5 + 0.5 * np.cos(ang * 3.0 + r * 9.0 + 2.094)
        prism_b = 0.5 + 0.5 * np.cos(ang * 3.0 + r * 9.0 + 4.188)
        prism = np.dstack([prism_r, prism_g, prism_b])
        holo_accent = np.clip(outer_ring + star_mask * 0.85 + inner_diamond, 0.0, 1.0) * seal_zone
        rgb = np.clip(rgb + prism * holo_accent[:, :, None] * 0.20, 0.0, 0.94)

    rgb = dilate_rgb_edges(np.clip(rgb, 0.0, 0.94), alpha, iterations=4)
    back_rgba = np.dstack([rgb, alpha])

    # Normal Map de relieve CNC + alas forjadas + estrella biselada 3D
    back_h = np.clip(
        0.18 * alpha +
        0.26 * forged_armor * (1.0 - 0.65 * medallion_recess) * alpha +
        0.52 * engraving +
        0.04 * guilloche * medallion_recess,
        0.0, 1.0
    )
    gy, gx = np.gradient(back_h)
    strength = 5.4
    nx = -gx * strength
    ny = gy * strength
    nz = np.ones_like(nx)
    nlen = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    back_norm = np.dstack([
        (nx / nlen) * 0.5 + 0.5,
        (ny / nlen) * 0.5 + 0.5,
        (nz / nlen) * 0.5 + 0.5,
        np.ones((h, w), dtype=np.float32),
    ])

    return back_rgba, back_norm, back_h


def build_blender_3d_plaque(spec, height_map, back_height_map, alpha_map, tex_paths, world_w, world_h):
    """
    Construye una placa 3D esculpida en Blender 5.2 SIN dientes de sierra:
    - Cara frontal con relieve 3D suave + margen alpha acolchado (silueta 100% anti-aliased por alpha)
    - 6 capas de espesor metálico 3D escalonadas con el mismo alpha suave (grosor físico limpio sin escalones voxel!)
    """
    bm = bmesh.new()
    h, w = height_map.shape

    cols = 128
    rows = int(round(cols * (h / float(w))))
    relief_depth = spec["reliefDepth"]

    xs_idx = np.linspace(0, w - 1, cols + 1).astype(int)
    ys_idx = np.linspace(0, h - 1, rows + 1).astype(int)

    # Expandir el área de malla +3 celdas fuera del contorno alpha para que NINGÚN borde poligonal corte la silueta!
    raw_active = np.zeros((rows, cols), dtype=np.float32)
    for r in range(rows):
        y0, y1 = ys_idx[r], ys_idx[r + 1]
        for c in range(cols):
            x0, x1 = xs_idx[c], xs_idx[c + 1]
            if np.max(alpha_map[y0:y1 + 1, x0:x1 + 1]) > 0.02:
                raw_active[r, c] = 1.0
    cell_active = box_blur_2d(raw_active, radius=2, passes=1) > 0.01

    uv_layer = bm.loops.layers.uv.new("UVMap")

    def add_relief_shell(z_offset, height_mult, mat_idx, flip_winding=False, custom_hmap=None):
        h_src = custom_hmap if custom_hmap is not None else height_map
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
                px = (u - 0.5) * world_w
                py = (0.5 - v_top) * world_h
                pz = z_offset + float(h_src[ys_idx[r], xs_idx[c]]) * relief_depth * height_mult
                verts[(r, c)] = bm.verts.new((px, py, pz))

        for r in range(rows):
            for c in range(cols):
                if not cell_active[r, c]:
                    continue
                v00 = verts[(r, c)]
                v10 = verts[(r, c + 1)]
                v11 = verts[(r + 1, c + 1)]
                v01 = verts[(r + 1, c)]
                uvs_f = [
                    (c / float(cols), 1.0 - r / float(rows)),
                    (c / float(cols), 1.0 - (r + 1) / float(rows)),
                    ((c + 1) / float(cols), 1.0 - (r + 1) / float(rows)),
                    ((c + 1) / float(cols), 1.0 - r / float(rows)),
                ]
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

    # 1. Cara frontal esculpida PBR (Material 0)
    add_relief_shell(0.0, 1.0, 0, flip_winding=False)

    # 2. Capas suaves de espesor metálico 3D (Material 1, con el MISMO alpha suave -> 0 dientes de sierra!)
    depth_slices = [-0.022, -0.044, -0.066, -0.088, -0.110]
    for z_sl in depth_slices:
        add_relief_shell(z_sl, 0.35, 1, flip_winding=False)

    # 3. Cara trasera esculpida de medallón coleccionista (Material 2, con relieve real hacia -Z!)
    add_relief_shell(-0.120, -0.45, 2, flip_winding=True, custom_hmap=back_height_map)

    # Nota: NO llamar recalc_face_normals sobre láminas abiertas; nuestro winding ya orienta MatFront a +Z y MatBack a -Z!

    mesh = bpy.data.meshes.new(f"PlaqueMesh_{spec['index']}")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(f"Plaque_{spec['index']}_{spec['slug']}", mesh)
    bpy.context.collection.objects.link(obj)

    # Material 0: Frente PBR con Albedo + Normal + ORM + Emissive
    mat_front = bpy.data.materials.new(name=f"MatFront_{spec['index']}")
    mat_front.use_nodes = True
    nt = mat_front.node_tree
    nt.nodes.clear()

    out_node = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out_node.inputs["Surface"])

    tex_albedo = nt.nodes.new("ShaderNodeTexImage")
    img_albedo = bpy.data.images.load(tex_paths["albedo"], check_existing=False)
    img_albedo.colorspace_settings.name = "sRGB"
    tex_albedo.image = img_albedo
    nt.links.new(tex_albedo.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex_albedo.outputs["Alpha"], bsdf.inputs["Alpha"])

    tex_orm = nt.nodes.new("ShaderNodeTexImage")
    img_orm = bpy.data.images.load(tex_paths["orm"], check_existing=False)
    img_orm.colorspace_settings.name = "Non-Color"
    tex_orm.image = img_orm
    sep_orm = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(tex_orm.outputs["Color"], sep_orm.inputs["Color"])
    nt.links.new(sep_orm.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep_orm.outputs["Blue"], bsdf.inputs["Metallic"])

    tex_norm = nt.nodes.new("ShaderNodeTexImage")
    img_norm = bpy.data.images.load(tex_paths["normal"], check_existing=False)
    img_norm.colorspace_settings.name = "Non-Color"
    tex_norm.image = img_norm
    norm_node = nt.nodes.new("ShaderNodeNormalMap")
    norm_node.inputs["Strength"].default_value = 1.05
    nt.links.new(tex_norm.outputs["Color"], norm_node.inputs["Color"])
    nt.links.new(norm_node.outputs["Normal"], bsdf.inputs["Normal"])

    tex_em = nt.nodes.new("ShaderNodeTexImage")
    img_em = bpy.data.images.load(tex_paths["emissive"], check_existing=False)
    img_em.colorspace_settings.name = "sRGB"
    tex_em.image = img_em
    if "Emission Color" in bsdf.inputs:
        nt.links.new(tex_em.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = 0.25

    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.55
        bsdf.inputs["Coat Roughness"].default_value = 0.14

    # Material 1: Capas de espesor metálico suave (usa el mismo Alpha suave de Albedo -> CERO dientes de sierra!)
    mat_side = bpy.data.materials.new(name=f"MatSide_{spec['index']}")
    mat_side.use_nodes = True
    snt = mat_side.node_tree
    snt.nodes.clear()
    s_out = snt.nodes.new("ShaderNodeOutputMaterial")
    s_bsdf = snt.nodes.new("ShaderNodeBsdfPrincipled")
    snt.links.new(s_bsdf.outputs["BSDF"], s_out.inputs["Surface"])

    s_tex = snt.nodes.new("ShaderNodeTexImage")
    s_tex.image = img_albedo
    er, eg, eb = spec["edgeRgb"]
    edge_mult = 0.92 if spec.get("goldBoost") else 0.72
    s_bsdf.inputs["Base Color"].default_value = (er * edge_mult, eg * edge_mult, eb * edge_mult, 1.0)
    s_bsdf.inputs["Metallic"].default_value = 0.92
    s_bsdf.inputs["Roughness"].default_value = 0.22
    snt.links.new(s_tex.outputs["Alpha"], s_bsdf.inputs["Alpha"])

    # Material 2: Reverso grabado de medallón coleccionista (Albedo grabado + Normal Map + Alpha suave)
    mat_back = bpy.data.materials.new(name=f"MatBack_{spec['index']}")
    mat_back.use_nodes = True
    bnt = mat_back.node_tree
    bnt.nodes.clear()
    b_out = bnt.nodes.new("ShaderNodeOutputMaterial")
    b_bsdf = bnt.nodes.new("ShaderNodeBsdfPrincipled")
    bnt.links.new(b_bsdf.outputs["BSDF"], b_out.inputs["Surface"])

    b_tex = bnt.nodes.new("ShaderNodeTexImage")
    img_back = bpy.data.images.load(tex_paths["back"], check_existing=False)
    img_back.colorspace_settings.name = "sRGB"
    b_tex.image = img_back
    bnt.links.new(b_tex.outputs["Color"], b_bsdf.inputs["Base Color"])
    bnt.links.new(b_tex.outputs["Alpha"], b_bsdf.inputs["Alpha"])

    b_ntex = bnt.nodes.new("ShaderNodeTexImage")
    img_bnorm = bpy.data.images.load(tex_paths["back_normal"], check_existing=False)
    img_bnorm.colorspace_settings.name = "Non-Color"
    b_ntex.image = img_bnorm
    b_norm = bnt.nodes.new("ShaderNodeNormalMap")
    b_norm.inputs["Strength"].default_value = 1.25
    bnt.links.new(b_ntex.outputs["Color"], b_norm.inputs["Color"])
    bnt.links.new(b_norm.outputs["Normal"], b_bsdf.inputs["Normal"])

    b_bsdf.inputs["Metallic"].default_value = 0.72
    b_bsdf.inputs["Roughness"].default_value = 0.34

    obj.data.materials.append(mat_front)
    obj.data.materials.append(mat_side)
    obj.data.materials.append(mat_back)

    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj

    glb_path = os.path.join(OUT_MODELS_DIR, f"plaque_{spec['index']}.glb")
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_materials="EXPORT",
        export_normals=True,
        export_texcoords=True,
        export_image_format="AUTO",
    )

    return obj, glb_path


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    metadata = {"plaques": []}

    for spec in PLAQUES:
        idx = spec["index"]
        print(f"[Blender] Procesando Placa {idx}: {spec['name']} ...")
        raw_rgba = load_image_numpy_topdown(spec["path"])
        alpha_full, ext_full = compute_exterior_alpha(
            raw_rgba,
            black_thresh=spec.get("blackThresh", 0.085),
            clear_upper_sky=spec.get("clearUpperHaloSky", False),
        )

        # Recorte ajustado al bounding box real de la placa (+3% margen simétrico)
        ys, xs = np.nonzero(~ext_full)
        h0, w0, _ = raw_rgba.shape
        y_min, y_max = int(ys.min()), int(ys.max())
        x_min, x_max = int(xs.min()), int(xs.max())
        half_w = max(w0 // 2 - x_min, x_max - w0 // 2)
        pad_x = int(half_w * 0.03)
        pad_y = int((y_max - y_min) * 0.025)
        cx0 = w0 // 2
        cx_min = max(0, cx0 - half_w - pad_x)
        cx_max = min(w0, cx0 + half_w + pad_x)
        cy_min = max(0, y_min - pad_y)
        cy_max = min(h0, y_max + pad_y)

        crop_rgba = raw_rgba[cy_min:cy_max, cx_min:cx_max].copy()
        crop_alpha = alpha_full[cy_min:cy_max, cx_min:cx_max].copy()
        crop_ext = ext_full[cy_min:cy_max, cx_min:cx_max].copy()
        ch, cw, _ = crop_rgba.shape

        # Máscaras rotoscópicas calibradas al milímetro para cada placa
        avatar_info, name_info, level_info, av_mask, nm_mask, lv_mask = build_socket_masks(ch, cw, spec["sockets"])

        # Generar texturas PBR mejoradas + reverso grabado coleccionable
        albedo_rgba, height_map, normal_rgba, orm_rgba, emissive_rgba, holo_rgba = generate_pbr_maps(
            crop_rgba, crop_alpha, crop_ext, av_mask, nm_mask, lv_mask, spec
        )
        back_rgba, back_norm_rgba, back_height_map = generate_backside_maps(crop_rgba, crop_alpha, avatar_info, spec)

        prefix = f"plaque_{idx}"
        tex_paths = {
            "albedo": os.path.join(OUT_TEX_DIR, f"{prefix}_albedo.png"),
            "normal": os.path.join(OUT_TEX_DIR, f"{prefix}_normal.png"),
            "orm": os.path.join(OUT_TEX_DIR, f"{prefix}_orm.png"),
            "emissive": os.path.join(OUT_TEX_DIR, f"{prefix}_emissive.png"),
            "holo": os.path.join(OUT_TEX_DIR, f"{prefix}_holo.png"),
            "back": os.path.join(OUT_TEX_DIR, f"{prefix}_back.png"),
            "back_normal": os.path.join(OUT_TEX_DIR, f"{prefix}_back_normal.png"),
        }

        save_rgba_topdown(albedo_rgba, tex_paths["albedo"], "sRGB")
        save_rgba_topdown(normal_rgba, tex_paths["normal"], "Non-Color")
        save_rgba_topdown(orm_rgba, tex_paths["orm"], "Non-Color")
        save_rgba_topdown(emissive_rgba, tex_paths["emissive"], "sRGB")
        save_rgba_topdown(holo_rgba, tex_paths["holo"], "sRGB")
        save_rgba_topdown(back_rgba, tex_paths["back"], "sRGB")
        save_rgba_topdown(back_norm_rgba, tex_paths["back_normal"], "Non-Color")

        # Dimensiones en mundo 3D normalizadas a altura = 4.6 unidades
        world_h = 4.6
        world_w = world_h * (cw / float(ch))

        obj, glb_path = build_blender_3d_plaque(spec, height_map, back_height_map, crop_alpha, tex_paths, world_w, world_h)
        # Separar objetos en el archivo .blend para inspección cómoda en Blender
        obj.location.x = (idx - 3.5) * 5.2

        # Convertir coordenadas normalizadas (0..1 top-down) a coordenadas locales 3D del GLB!
        def to_local_3d(nx, ny):
            return [round((nx - 0.5) * world_w, 4), round((0.5 - ny) * world_h, 4)]

        av_3d = to_local_3d(avatar_info["cx"], avatar_info["cy"])
        nm_3d = to_local_3d(name_info["cx"], name_info["cy"])
        lv_3d = to_local_3d(level_info["cx"], level_info["cy"])

        metadata["plaques"].append({
            "index": idx,
            "tierMin": spec["tierMin"],
            "tierMax": spec["tierMax"],
            "slug": spec["slug"],
            "name": spec["name"],
            "glbUrl": f"/models/plaque_{idx}.glb",
            "albedoUrl": f"/models/textures/{prefix}_albedo.png",
            "holoMaskUrl": f"/models/textures/{prefix}_holo.png",
            "emissiveUrl": f"/models/textures/{prefix}_emissive.png",
            "worldWidth": round(world_w, 4),
            "worldHeight": round(world_h, 4),
            "reliefDepth": spec["reliefDepth"],
            "sockets": {
                "avatar": {
                    **avatar_info,
                    "x3d": av_3d[0],
                    "y3d": av_3d[1],
                    "radius3d": round(min(avatar_info["rx"] * world_w, avatar_info["ry"] * world_h) * 0.98, 4),
                },
                "nameplate": {
                    **name_info,
                    "x3d": nm_3d[0],
                    "y3d": nm_3d[1],
                    "width3d": round(name_info["w"] * world_w * 0.88, 4),
                    "height3d": round(name_info["h"] * world_h * 0.78, 4),
                },
                "level": {
                    **level_info,
                    "x3d": lv_3d[0],
                    "y3d": lv_3d[1],
                    "radius3d": round(min(level_info["rx"] * world_w, level_info["ry"] * world_h) * 0.92, 4),
                },
            },
        })
        print(f"  OK -> {glb_path} | Avatar={avatar_info} | Nameplate={name_info} | Level={level_info}")

    meta_path = os.path.join(OUT_MODELS_DIR, "plaques_meta.json")
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2, ensure_ascii=False)

    blend_path = os.path.join(OUT_BLEND_DIR, "mvp_plaques.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"[Blender] COMPLETADO! .blend guardado en {blend_path} y metadata en {meta_path}")


if __name__ == "__main__":
    main()
