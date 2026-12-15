"""
Descompone cada Cápsula Cyber-Luxury (1..6) en capas 100% COMPLETAS y LIMPIAS usando
FLUX 3 Image Klein Edit localmente en ComfyUI (RTX 3080, 100% gratis, alineación 768x1024):
  - frame_clean.png     : Chasis completo de cristal y metal con TODAS las piezas removidas y rellenadas limpiamente (0 huecos!)
  - crown_clean.png     : Corona / cresta superior completa y cerrada sobre fondo negro puro #000000
  - wings_clean.png     : Alas cristalinas izq/der completas y cerradas sobre fondo negro puro #000000 (Tiers 4-6)
  - ring_clean.png      : Aro circular del avatar 100% completo con centro hueco negro puro #000000
  - nameplate_clean.png : Placa del nombre 100% completa y limpia sobre fondo negro puro #000000
  - level_gem_clean.png : Gema inferior del nivel 100% completa sobre fondo negro puro #000000
  - base_clean.png      : Pedestal blindado inferior 100% completo sobre fondo negro puro #000000
"""

import argparse
import io
import json
import os
import sys
import time
import urllib.parse
import urllib.request
import uuid

COMFY_URL = "http://127.0.0.1:8188"
PROJECT_ROOT = r"C:\Users\cjcc1\.gemini\antigravity\scratch\tiktok-fanclub-ipad"
UPLOAD_DIR = r"C:\Users\cjcc1\.gemini\antigravity\brain\72735977-0f4f-4eb5-a0c3-f1cfd2023d95\.user_uploaded"
PARTS_OUT_DIR = os.path.join(PROJECT_ROOT, "public", "models", "capsules", "ai_parts")
os.makedirs(PARTS_OUT_DIR, exist_ok=True)

CAPSULE_SPECS = {
    1: {
        "file": os.path.join(UPLOAD_DIR, "media_1797233671711_283c262d.jpg"),
        "material": "matte dark forged carbon-steel frame with glowing crimson ruby energy glass side tubes",
        "crown_desc": "the top metallic ruby diamond crest emblem",
        "ring_desc": "the circular dark carbon-steel riveted avatar bezel ring",
        "nameplate_desc": "the lower horizontal dark steel-framed obsidian nameplate plaque",
        "gem_desc": "the small bottom hexagonal dark ruby-trimmed level gem housing",
        "base_desc": "the bottom trapezoidal dark forged carbon-steel pedestal stand",
        "has_wings": False,
    },
    2: {
        "file": os.path.join(UPLOAD_DIR, "media_1797233679522_de7e34d5.jpg"),
        "material": "brushed titanium frame with glowing electric sapphire-blue transparent crystal side tubes",
        "crown_desc": "the top brushed-titanium and glowing sapphire-crystal chevron crown crest",
        "ring_desc": "the circular brushed-titanium and sapphire-blue riveted avatar bezel ring",
        "nameplate_desc": "the lower horizontal titanium-framed obsidian nameplate plaque",
        "gem_desc": "the small bottom faceted sapphire-blue crystal gem housing",
        "base_desc": "the bottom trapezoidal brushed-titanium pedestal stand",
        "has_wings": False,
    },
    3: {
        "file": os.path.join(UPLOAD_DIR, "media_1797233686339_92a9fd72.jpg"),
        "material": "ornate 24k imperial gold armored frame with glowing golden-amber transparent crystal side tubes",
        "crown_desc": "the top 24k gold and diamond-crystal winged chevron crown crest",
        "ring_desc": "the circular 24k imperial gold riveted avatar bezel ring",
        "nameplate_desc": "the lower horizontal 24k gold-framed obsidian nameplate plaque",
        "gem_desc": "the small bottom faceted diamond-and-gold level gem housing",
        "base_desc": "the bottom trapezoidal 24k imperial gold pedestal stand",
        "has_wings": False,
    },
    4: {
        "file": os.path.join(UPLOAD_DIR, "media_1797233693343_4ce416fc.jpg"),
        "material": "mirror-silver platinum frame with glowing cyan-ice quantum diamond transparent glass side tubes",
        "crown_desc": "the top platinum and faceted diamond-crystal chevron crown crest",
        "wings_desc": "the symmetrical left and right faceted ice-diamond crystal wing blades protruding from the upper outer sides",
        "ring_desc": "the circular mirror-platinum riveted avatar bezel ring",
        "nameplate_desc": "the lower horizontal platinum-framed obsidian nameplate plaque",
        "gem_desc": "the small bottom faceted clear diamond crystal gem housing",
        "base_desc": "the bottom trapezoidal mirror-platinum pedestal stand",
        "has_wings": True,
    },
    5: {
        "file": os.path.join(UPLOAD_DIR, "media_1797233699569_2b2b9f75.jpg"),
        "material": "antique bronze-titanium cyber-arcane frame with swirling purple-cyan cosmic nebula transparent glass side tubes",
        "crown_desc": "the top ornate bronze-and-amethyst crystal spiked halo crown crest",
        "wings_desc": "the symmetrical left and right glowing amethyst-purple and electric-cyan crystal wing blades protruding from the mid outer sides",
        "ring_desc": "the circular engraved bronze-titanium riveted avatar bezel ring",
        "nameplate_desc": "the lower horizontal bronze-framed obsidian nameplate plaque",
        "gem_desc": "the small bottom faceted dark obsidian and bronze level gem housing",
        "base_desc": "the bottom trapezoidal engraved bronze pedestal stand",
        "has_wings": True,
    },
    6: {
        "file": os.path.join(UPLOAD_DIR, "media_1797233705116_bc573867.jpg"),
        "material": "24k royal gold and mirror-platinum frame with glowing iridescent rainbow-prism transparent crystal side tubes",
        "crown_desc": "the top ornate 24k gold royal crown and diamond astrolabe halo crest",
        "wings_desc": "the symmetrical left and right translucent iridescent rainbow-prism crystal and gold feather wings protruding from the upper outer sides",
        "ring_desc": "the circular 24k gold and iridescent crystal riveted avatar bezel ring",
        "nameplate_desc": "the lower horizontal 24k gold-framed obsidian nameplate plaque",
        "gem_desc": "the small bottom faceted diamond-and-gold hexagonal level gem housing",
        "base_desc": "the bottom trapezoidal 24k gold armored pedestal stand",
        "has_wings": True,
    },
}


def upload_image(filepath, target_name):
    boundary = uuid.uuid4().hex
    with open(filepath, "rb") as f:
        data = f.read()
    body = io.BytesIO()
    body.write(f"--{boundary}\r\n".encode())
    body.write(f'Content-Disposition: form-data; name="image"; filename="{target_name}"\r\n'.encode())
    body.write(b"Content-Type: image/jpeg\r\n\r\n")
    body.write(data)
    body.write(f"\r\n--{boundary}\r\n".encode())
    body.write(b'Content-Disposition: form-data; name="overwrite"\r\n\r\ntrue\r\n')
    body.write(f"--{boundary}--\r\n".encode())
    req = urllib.request.Request(
        f"{COMFY_URL}/upload/image",
        data=body.getvalue(),
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        res = json.loads(resp.read().decode("utf-8"))
        return res.get("name", target_name)


def build_flux3_edit_workflow(input_image_name, prompt_text, filename_prefix, seed=424242, steps=16):
    # API-format workflow matching image_flux3_klein_distilled_image_edit.json with local RTX 3080 models
    return {
        "1": {
            "class_type": "UNETLoader",
            "inputs": {
                "unet_name": "flux3_image_klein_sd_int8_convrot.safetensors",
                "weight_dtype": "default",
            },
        },
        "2": {
            "class_type": "CLIPLoader",
            "inputs": {
                "clip_name": "qwen3vl_4b_fp8_scaled.safetensors",
                "type": "flux3",
                "device": "default",
            },
        },
        "3": {
            "class_type": "VAELoader",
            "inputs": {
                "vae_name": "flux2-vae.safetensors",
            },
        },
        "11": {
            "class_type": "LoadImage",
            "inputs": {
                "image": input_image_name,
            },
        },
        "4": {
            "class_type": "CLIPTextEncode",
            "inputs": {
                "clip": ["2", 0],
                "text": prompt_text,
            },
        },
        "32": {
            "class_type": "ConditioningZeroOut",
            "inputs": {
                "conditioning": ["4", 0],
            },
        },
        "17": {
            "class_type": "ReferenceMultiLatent",
            "inputs": {
                "positive": ["4", 0],
                "negative": ["32", 0],
                "vae": ["3", 0],
                "resolution": "keep resolution",
                "images.image0": ["11", 0],
            },
        },
        "7": {
            "class_type": "KSampler",
            "inputs": {
                "model": ["1", 0],
                "positive": ["17", 0],
                "negative": ["17", 1],
                "latent_image": ["17", 2],
                "seed": seed,
                "steps": steps,
                "cfg": 1.0,
                "sampler_name": "euler",
                "scheduler": "simple",
                "denoise": 1.0,
            },
        },
        "8": {
            "class_type": "VAEDecode",
            "inputs": {
                "samples": ["7", 0],
                "vae": ["3", 0],
            },
        },
        "9": {
            "class_type": "SaveImage",
            "inputs": {
                "images": ["8", 0],
                "filename_prefix": filename_prefix,
            },
        },
    }


def run_prompt_and_download(workflow, out_path, timeout_s=240):
    payload = json.dumps({"prompt": workflow, "client_id": "capsule-decomposer"}).encode("utf-8")
    req = urllib.request.Request(
        f"{COMFY_URL}/prompt",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        queued = json.loads(resp.read().decode("utf-8"))
    prompt_id = queued["prompt_id"]

    t0 = time.time()
    while time.time() - t0 < timeout_s:
        time.sleep(1.5)
        with urllib.request.urlopen(f"{COMFY_URL}/history/{prompt_id}", timeout=20) as resp:
            hist = json.loads(resp.read().decode("utf-8"))
        if prompt_id in hist:
            entry = hist[prompt_id]
            status = entry.get("status", {})
            if status.get("status_str") == "error":
                raise RuntimeError(f"ComfyUI error: {json.dumps(status)[:600]}")
            outputs = entry.get("outputs", {})
            for node_out in outputs.values():
                imgs = node_out.get("images") or []
                if imgs:
                    img_info = imgs[0]
                    q = urllib.parse.urlencode({
                        "filename": img_info["filename"],
                        "subfolder": img_info.get("subfolder", ""),
                        "type": img_info.get("type", "output"),
                    })
                    with urllib.request.urlopen(f"{COMFY_URL}/view?{q}", timeout=30) as img_resp:
                        with open(out_path, "wb") as f:
                            f.write(img_resp.read())
                    return out_path
            raise RuntimeError(f"Prompt {prompt_id} finished with no images")
    raise TimeoutError(f"Timed out waiting for prompt {prompt_id}")


def build_jobs_for_tier(tier_idx, spec):
    wings_clause = "and the side crystal wings " if spec["has_wings"] else ""
    jobs = [
        (
            "frame_clean",
            (
                f"Edit the reference image <ref_image_0> while keeping the exact same camera framing, scale, proportions, "
                f"vertical alignment, lighting, and solid pure pitch-black (#000000) background. "
                f"Completely remove {spec['crown_desc']}, {wings_clause}{spec['ring_desc']}, {spec['nameplate_desc']}, "
                f"{spec['gem_desc']}, and {spec['base_desc']}. "
                f"Cleanly reconstruct and fill in the complete rectangular base capsule chassis underneath: "
                f"a seamless continuous horizontal top energy glass bar connecting the top left and top right corners, "
                f"unbroken vertical side energy crystal pillars of the {spec['material']}, "
                f"a seamless continuous horizontal bottom energy glass bar connecting the bottom left and bottom right corners, "
                f"and a completely smooth, uniform, blank dark obsidian-black crystal glass interior center panel with subtle realistic dark glass reflections and zero holes or missing areas. "
                f"Keep the exact outer capsule frame dimensions and position identical to <ref_image_0>."
            ),
            1001 + tier_idx * 10,
        ),
        (
            "crown_clean",
            (
                f"From the reference image <ref_image_0>, isolate ONLY {spec['crown_desc']} at its exact original size, "
                f"exact pixel position near the top center, exact materials, colors, and lighting, floating on a completely solid pure pitch-black (#000000) background. "
                f"Remove the entire rectangular capsule frame, top horizontal glass bar, side pillars, wings, circular avatar ring, nameplate, level gem, and bottom base completely. "
                f"Finish the bottom mounting edge of the crown cleanly as a complete, self-contained 3D metallic-and-crystal emblem piece with sharp symmetrical edges and zero cut-off frame bars attached."
            ),
            2001 + tier_idx * 10,
        ),
        (
            "ring_clean",
            (
                f"From the reference image <ref_image_0>, isolate ONLY {spec['ring_desc']} at its exact original size, "
                f"exact circular center position, exact materials, rivets, colors, and lighting, floating on a completely solid pure pitch-black (#000000) background. "
                f"Make both the inside hole of the ring and the entire outside area completely solid pure pitch-black (#000000). "
                f"Remove the capsule frame, dark glass panel, side pillars, crown, wings, nameplate, level gem, and base completely, leaving ONLY the clean complete circular metallic ring."
            ),
            3001 + tier_idx * 10,
        ),
        (
            "nameplate_clean",
            (
                f"From the reference image <ref_image_0>, isolate ONLY {spec['nameplate_desc']} at its exact original size, "
                f"exact lower-center position, exact beveled metallic trim, glossy dark obsidian inner surface, colors, and lighting, floating on a completely solid pure pitch-black (#000000) background. "
                f"Remove the capsule frame, side pillars, avatar ring, crown, wings, level gem, and bottom base completely, leaving ONLY the clean complete horizontal nameplate module with sharp finished outer edges."
            ),
            4001 + tier_idx * 10,
        ),
        (
            "level_gem_clean",
            (
                f"From the reference image <ref_image_0>, isolate ONLY {spec['gem_desc']} at its exact original size, "
                f"exact bottom-center position, exact faceted crystal and metallic bezel, colors, and lighting, floating on a completely solid pure pitch-black (#000000) background. "
                f"Remove the capsule frame, bottom horizontal glass bar, pedestal base, nameplate, avatar ring, crown, and wings completely, leaving ONLY the complete standalone faceted level gem badge."
            ),
            5001 + tier_idx * 10,
        ),
        (
            "base_clean",
            (
                f"From the reference image <ref_image_0>, isolate ONLY the low flat horizontal {spec['base_desc']} "
                f"from the very bottom edge, centered horizontally on a completely solid pure pitch-black (#000000) background. "
                f"Show ONLY the low flat horizontal beveled metallic base plinth slab with a clean flat top ledge and completely empty solid pitch-black space above it. "
                f"Do NOT include any circular ring, vertical bracket, stand post, glass frame, crystal pillars, level gem, nameplate, crown, or wings."
            ),
            6005 + tier_idx * 10,
        ),
    ]
    if spec["has_wings"]:
        jobs.append((
            "wings_clean",
            (
                f"From the reference image <ref_image_0>, isolate ONLY {spec['wings_desc']} at their exact original size, "
                f"exact left and right positions, exact translucent crystal facets, metallic trim, colors, and lighting, floating on a completely solid pure pitch-black (#000000) background. "
                f"Remove the entire rectangular capsule frame, vertical side glass pillars, top crown, circular avatar ring, nameplate, level gem, and bottom base completely. "
                f"Cleanly finish the inner metallic root edge of each wing so both wings are complete, standalone, symmetrical 3D wing blades with zero vertical pillar strips attached."
            ),
            7001 + tier_idx * 10,
        ))
    return jobs


def wait_for_comfyui(timeout_s=120):
    t0 = time.time()
    while time.time() - t0 < timeout_s:
        try:
            with urllib.request.urlopen(f"{COMFY_URL}/system_stats", timeout=3) as resp:
                if resp.status == 200:
                    print("[ComfyUI] Servidor listo en 127.0.0.1:8188!", flush=True)
                    return True
        except Exception:
            time.sleep(2.0)
    raise TimeoutError("ComfyUI no respondió a tiempo en 127.0.0.1:8188")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--tiers", default="6", help="Comma-separated tier indices (e.g. 6 or 1,2,3,4,5)")
    ap.add_argument("--parts", default="", help="Optional comma-separated part keys to generate")
    ap.add_argument("--steps", type=int, default=16)
    ap.add_argument("--force", action="store_true")
    args = ap.parse_args()

    wait_for_comfyui(120)
    part_filter = {p.strip() for p in args.parts.split(",") if p.strip()}
    tiers = [int(x.strip()) for x in args.tiers.split(",") if x.strip()]
    for t in tiers:
        spec = CAPSULE_SPECS[t]
        tier_dir = os.path.join(PARTS_OUT_DIR, f"tier_{t}")
        os.makedirs(tier_dir, exist_ok=True)
        print(f"\n=== TIER {t}: Subiendo referencia a ComfyUI ===", flush=True)
        uploaded_name = upload_image(spec["file"], f"capsule_ref_{t}.jpg")
        jobs = build_jobs_for_tier(t, spec)
        for part_key, prompt_text, seed in jobs:
            if part_filter and part_key not in part_filter:
                continue
            out_path = os.path.join(tier_dir, f"{part_key}.png")
            if os.path.exists(out_path) and not args.force:
                print(f"  [SKIP] {part_key}.png ya existe", flush=True)
                continue
            t0 = time.time()
            print(f"  [GEN] Tier {t} -> {part_key}.png ...", flush=True)
            if part_key == "frame_clean":
                # Paso 1: remover corona, alas, nameplate, gema y base
                stage1_path = os.path.join(tier_dir, "_frame_stage1.png")
                if not os.path.exists(stage1_path) or args.force:
                    wf1 = build_flux3_edit_workflow(uploaded_name, prompt_text, f"cap{t}_frame_s1", seed=seed, steps=args.steps)
                    run_prompt_and_download(wf1, stage1_path)
                # Paso 2: remover el aro circular central del Paso 1 para dejar el cristal interior 100% limpio y continuo!
                stage1_up = upload_image(stage1_path, f"capsule_frame_s1_{t}.png")
                prompt_s2 = (
                    f"Edit the reference image <ref_image_0> while keeping the exact same rectangular outer metallic-and-crystal capsule frame, "
                    f"all four corner brackets, all four glowing energy glass bars, framing, size, lighting, and solid pure pitch-black (#000000) background 100% unchanged. "
                    f"Completely remove {spec['ring_desc']} from the center of the dark glass panel, "
                    f"and fill the entire interior center smoothly with uniform blank dark obsidian-black crystal glass with subtle dark satin glass reflections. "
                    f"Leave NO circle, NO ring, NO bezel, NO groove, and NO mark in the center glass."
                )
                wf2 = build_flux3_edit_workflow(stage1_up, prompt_s2, f"cap{t}_frame_s2", seed=seed + 77, steps=args.steps)
                run_prompt_and_download(wf2, out_path)
            else:
                wf = build_flux3_edit_workflow(uploaded_name, prompt_text, f"cap{t}_{part_key}", seed=seed, steps=args.steps)
                run_prompt_and_download(wf, out_path)
            print(f"  [OK]  Tier {t} -> {part_key}.png ({time.time() - t0:.1f}s)", flush=True)


if __name__ == "__main__":
    main()
