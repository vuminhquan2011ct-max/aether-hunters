#!/usr/bin/env python3
"""
Aldrich / Aetherion texture converter, sampler & verifier for
scripts/optimize_aldrich.mjs. Strictly READ-ONLY on source GLBs.

Converts all 3 source KHR_materials_pbrSpecularGlossiness texture pairs
(Gwyndolin, Aldrich, Weapon) into standard glTF 2.0 pbrMetallicRoughness
textures (baseColor + metallicRoughness G=roughness, B=metallic, R=255),
resizes with Lanczos, and compresses cleanly for <= 5.0 MB total GLB.

Actions (JSON via stdin, JSON via stdout):
  - "sample": nearest-neighbour samples RGBA of an embedded image at a flat
    list of UVs (glTF convention: v=0 is top row, REPEAT wrap).
  - "convert_aldrich": converts Gwyndolin / Aldrich / Weapon SpecGloss pairs
    into 7 optimized MetalRough images in outDir.
  - "verify": decodes every embedded image of a generated GLB with Pillow
    (img.load()) and reports format/mode/size/bytes/extrema.
"""

import io
import json
import math
import os
import struct
import sys

import numpy as np
from PIL import Image

 
def read_range(path, offset, length):
    with open(path, "rb") as f:
        f.seek(offset)
        return f.read(length)


def open_image(glb_path, offset, length):
    raw = read_range(glb_path, offset, length)
    img = Image.open(io.BytesIO(raw))
    img.load()
    return img, raw


def srgb_to_linear(c):
    c = np.clip(c, 0.0, 1.0)
    return np.where(c <= 0.04045, c / 12.92, np.power((c + 0.055) / 1.055, 2.4))


def linear_to_srgb(c):
    c = np.clip(c, 0.0, 1.0)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1.0 / 2.4) - 0.055)


def perceived_brightness(lin_rgb):
    return np.sqrt(
        0.299 * lin_rgb[..., 0] ** 2
        + 0.587 * lin_rgb[..., 1] ** 2
        + 0.114 * lin_rgb[..., 2] ** 2
    )


def khronos_specgloss_to_metalrough(diff_lin, spec_lin):
    """Official Khronos glTF 2.0 Specular-Glossiness -> Metallic-Roughness math."""
    eps = 0.04
    max_spec = np.max(spec_lin, axis=-1)
    one_minus_spec = 1.0 - max_spec

    b_diff = perceived_brightness(diff_lin)
    b_spec = perceived_brightness(spec_lin)

    a = eps
    b = b_diff * one_minus_spec / (1.0 - eps) + b_spec - 2.0 * eps
    c = eps - b_spec
    disc = np.maximum(b * b - 4.0 * a * c, 0.0)
    metallic = np.where(
        b_spec < eps,
        0.0,
        np.clip((-b + np.sqrt(disc)) / (2.0 * a), 0.0, 1.0),
    )

    m3 = metallic[..., None]
    oms3 = one_minus_spec[..., None]
    base_from_diff = diff_lin * (oms3 / (1.0 - eps) / np.maximum(1.0 - m3, 1e-4))
    base_from_spec = (spec_lin - eps * (1.0 - m3)) / np.maximum(m3, 1e-4)
    t = (m3 * m3)
    base_lin = np.clip(base_from_diff * (1.0 - t) + base_from_spec * t, 0.0, 1.0)
    return base_lin, metallic


def to_u8(arr):
    return np.clip(np.round(arr * 255.0), 0, 255).astype(np.uint8)


def save_jpeg(img_rgb, out_path, quality=82, subsampling=2):
    img_rgb.save(
        out_path,
        format="JPEG",
        quality=quality,
        optimize=True,
        progressive=False,
        subsampling=subsampling,
    )
    return os.path.getsize(out_path)


def save_mr_jpeg(rough_f32, metal_f32, target_size, out_path, quality=80):
    h, w = rough_f32.shape
    mr = np.empty((h, w, 3), dtype=np.uint8)
    mr[..., 0] = 255
    mr[..., 1] = to_u8(rough_f32)
    mr[..., 2] = to_u8(metal_f32)
    pil = Image.fromarray(mr, "RGB")
    if pil.size != tuple(target_size):
        pil = pil.resize(tuple(target_size), Image.Resampling.LANCZOS)
        # Keep R channel strictly clean at 255 after Lanczos
        _, g, b = pil.split()
        r = Image.new("L", pil.size, 255)
        pil = Image.merge("RGB", (r, g, b))
    size = save_jpeg(pil, out_path, quality=quality, subsampling=0)
    return pil.size, size


def convert_aldrich(payload):
    glb_path = payload["glbPath"]
    out_dir = payload["outDir"]
    os.makedirs(out_dir, exist_ok=True)
    imgs = payload["images"]  # list of 6 {offset, length}
    mats = payload["materials"]  # dict: gwyndolin, aldrich, weapon with specularFactor, glossinessFactor
    opts = payload.get("options", {})

    results = []

    # ------------------------------------------------------------------
    # 1. Gwyndolin (img[0] RGBA diffuse, img[1] RGBA specGloss)
    # ------------------------------------------------------------------
    gw_diff_pil, gw_diff_raw = open_image(glb_path, imgs[0]["offset"], imgs[0]["length"])
    gw_sg_pil, gw_sg_raw = open_image(glb_path, imgs[1]["offset"], imgs[1]["length"])
    gw_base_size = tuple(opts.get("gwyndolinBaseSize", [1024, 1024]))
    gw_mr_size = tuple(opts.get("gwyndolinMrSize", [512, 512]))

    gw_diff_rgba = gw_diff_pil.convert("RGBA").resize(gw_base_size, Image.Resampling.LANCZOS)
    gw_sg_rgba = gw_sg_pil.convert("RGBA").resize(gw_base_size, Image.Resampling.LANCZOS)

    diff_arr = np.asarray(gw_diff_rgba, dtype=np.float32) / 255.0
    sg_arr = np.asarray(gw_sg_rgba, dtype=np.float32) / 255.0

    gw_spec_fac = np.array(mats["gwyndolin"]["specularFactor"], dtype=np.float32)
    gw_gloss_fac = float(mats["gwyndolin"]["glossinessFactor"])

    diff_lin = srgb_to_linear(diff_arr[..., :3])
    spec_lin = srgb_to_linear(sg_arr[..., :3]) * gw_spec_fac
    base_lin, metal = khronos_specgloss_to_metalrough(diff_lin, spec_lin)

    # Preserve non-metallic cloth/skin while letting gold sunburst crown & metal gleam cleanly.
    # Raw glossinessFactor is 0.209 while img[1].A carries [0..1] (med 0.17, crown up to 1.0).
    raw_gloss = sg_arr[..., 3]
    eff_gloss = np.clip(raw_gloss * max(gw_gloss_fac * 2.65, 0.52) + 0.04, 0.04, 0.84)
    rough = np.clip(1.0 - eff_gloss, 0.16, 0.95)
    # Suppress stray low-level metallic noise on dielectric skin/cloth; keep crown crisp
    metal = np.clip(np.where(metal < 0.14, metal * 0.35, metal), 0.0, 0.82)

    # Subtle linear readability lift for dark Dark Souls robes without washing out mist
    alpha_f = diff_arr[..., 3]
    lift_mask = np.clip((alpha_f - 0.25) / 0.5, 0.0, 1.0)[..., None]
    base_lin_lifted = np.clip(base_lin * (1.0 + 0.18 * lift_mask) + 0.005 * lift_mask * (1.0 - base_lin), 0.0, 1.0)
    base_srgb_u8 = to_u8(linear_to_srgb(base_lin_lifted))
    alpha_u8 = to_u8(alpha_f)

    # 1a. gwyndolin_base_opaque (1024x1024 baseline JPEG Q82)
    gw_opq_path = os.path.join(out_dir, "gwyndolin_base_opaque.jpg")
    gw_opq_q = int(opts.get("gwyndolinJpegQ", 82))
    gw_opq_bytes = save_jpeg(Image.fromarray(base_srgb_u8, "RGB"), gw_opq_path, quality=gw_opq_q, subsampling=2)
    results.append({
        "id": "gwyndolin_base_opaque",
        "outPath": gw_opq_path,
        "mimeType": "image/jpeg",
        "width": gw_base_size[0],
        "height": gw_base_size[1],
        "origBytes": len(gw_diff_raw),
        "bytes": gw_opq_bytes,
    })

    # 1b. gwyndolin_base_rgba (1024x1024 optimized RGBA PNG)
    gw_rgba_path = os.path.join(out_dir, "gwyndolin_base_rgba.png")
    rgba_u8 = np.dstack([base_srgb_u8, alpha_u8])
    gw_rgba_pil = Image.fromarray(rgba_u8, "RGBA")
    rgba_mode = opts.get("gwyndolinRgbaMode", "auto")
    if rgba_mode == "quant256":
        q_pil = gw_rgba_pil.quantize(colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG)
        q_pil.save(gw_rgba_path, format="PNG", optimize=True)
    else:
        gw_rgba_pil.save(gw_rgba_path, format="PNG", optimize=True)
        if rgba_mode == "auto" and os.path.getsize(gw_rgba_path) > 950_000:
            q_pil = gw_rgba_pil.quantize(colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG)
            q_pil.save(gw_rgba_path, format="PNG", optimize=True)
    gw_rgba_bytes = os.path.getsize(gw_rgba_path)
    results.append({
        "id": "gwyndolin_base_rgba",
        "outPath": gw_rgba_path,
        "mimeType": "image/png",
        "width": gw_base_size[0],
        "height": gw_base_size[1],
        "origBytes": len(gw_diff_raw),
        "bytes": gw_rgba_bytes,
    })

    # 1c. gwyndolin_mr (512x512 4:4:4 JPEG Q80)
    gw_mr_path = os.path.join(out_dir, "gwyndolin_mr.jpg")
    mr_wh, gw_mr_bytes = save_mr_jpeg(rough, metal, gw_mr_size, gw_mr_path, quality=80)
    results.append({
        "id": "gwyndolin_mr",
        "outPath": gw_mr_path,
        "mimeType": "image/jpeg",
        "width": mr_wh[0],
        "height": mr_wh[1],
        "origBytes": len(gw_sg_raw),
        "bytes": gw_mr_bytes,
        "stats": {
            "roughMean": round(float(rough.mean()), 4),
            "roughP02": round(float(np.percentile(rough, 2)), 4),
            "roughP95": round(float(np.percentile(rough, 95)), 4),
            "metalMean": round(float(metal.mean()), 4),
            "metalP98": round(float(np.percentile(metal, 98)), 4),
            "metalMax": round(float(metal.max()), 4),
        },
    })

    # ------------------------------------------------------------------
    # 2. Aldrich Sludge (img[2] RGBA diffuse, img[3] RGB specGloss - no alpha!)
    # Material JSON uses metallicFactor=0.15, roughnessFactor=0.30 modulated by aldrich_mr.
    # ------------------------------------------------------------------
    al_diff_pil, al_diff_raw = open_image(glb_path, imgs[2]["offset"], imgs[2]["length"])
    al_sg_pil, al_sg_raw = open_image(glb_path, imgs[3]["offset"], imgs[3]["length"])
    al_base_size = tuple(opts.get("aldrichBaseSize", [1024, 1024]))
    al_mr_size = tuple(opts.get("aldrichMrSize", [512, 512]))

    al_diff_rgb = al_diff_pil.convert("RGB").resize(al_base_size, Image.Resampling.LANCZOS)
    al_sg_rgb = al_sg_pil.convert("RGB").resize(al_base_size, Image.Resampling.LANCZOS)

    al_diff_arr = np.asarray(al_diff_rgb, dtype=np.float32) / 255.0
    al_sg_arr = np.asarray(al_sg_rgb, dtype=np.float32) / 255.0

    al_gloss_fac = float(mats["aldrich"]["glossinessFactor"])  # ~0.8183
    al_diff_lin = srgb_to_linear(al_diff_arr)
    al_spec_lin = srgb_to_linear(al_sg_arr)

    # Rich wet eldritch crimson-purple sludge: preserve diffuse colors with subtle fold lift
    al_base_lin = np.clip(al_diff_lin * 1.12 + 0.004 * (1.0 - al_diff_lin), 0.0, 1.0)
    al_base_u8 = to_u8(linear_to_srgb(al_base_lin))

    # Derive roughness & sheen variation from specGloss RGB luminance + glossinessFactor (0.818 -> base rough 0.182)
    spec_lum = 0.2126 * al_spec_lin[..., 0] + 0.7152 * al_spec_lin[..., 1] + 0.0722 * al_spec_lin[..., 2]
    lum_norm = np.clip(spec_lum / 0.22, 0.0, 1.0)
    # Material multiplies by roughnessFactor=0.30 -> target effRough [0.18..0.29], stored G in [0.60..0.96]
    base_rough_eff = np.clip((1.0 - al_gloss_fac) + (1.0 - lum_norm) * 0.11, 0.17, 0.29)
    al_mr_g = np.clip(base_rough_eff / 0.30, 0.56, 0.96)
    # Material multiplies by metallicFactor=0.15 -> target effMetal [0.04..0.15], stored B in [0.25..0.98]
    al_mr_b = np.clip(0.25 + 0.73 * lum_norm, 0.20, 0.98)

    al_base_path = os.path.join(out_dir, "aldrich_base.jpg")
    al_base_bytes = save_jpeg(Image.fromarray(al_base_u8, "RGB"), al_base_path, quality=82, subsampling=2)
    results.append({
        "id": "aldrich_base",
        "outPath": al_base_path,
        "mimeType": "image/jpeg",
        "width": al_base_size[0],
        "height": al_base_size[1],
        "origBytes": len(al_diff_raw),
        "bytes": al_base_bytes,
    })

    al_mr_path = os.path.join(out_dir, "aldrich_mr.jpg")
    mr_wh, al_mr_bytes = save_mr_jpeg(al_mr_g, al_mr_b, al_mr_size, al_mr_path, quality=80)
    results.append({
        "id": "aldrich_mr",
        "outPath": al_mr_path,
        "mimeType": "image/jpeg",
        "width": mr_wh[0],
        "height": mr_wh[1],
        "origBytes": len(al_sg_raw),
        "bytes": al_mr_bytes,
        "stats": {
            "mrGMean": round(float(al_mr_g.mean()), 4),
            "effRoughMean": round(float((al_mr_g * 0.30).mean()), 4),
            "mrBMean": round(float(al_mr_b.mean()), 4),
            "effMetalMean": round(float((al_mr_b * 0.15).mean()), 4),
        },
    })

    # ------------------------------------------------------------------
    # 3. Weapon (img[4] RGB diffuse, img[5] RGBA specGloss, 1024x4096)
    # Material JSON uses metallicFactor=0.65, roughnessFactor=0.45 modulated by weapon_mr.
    # ------------------------------------------------------------------
    wp_diff_pil, wp_diff_raw = open_image(glb_path, imgs[4]["offset"], imgs[4]["length"])
    wp_sg_pil, wp_sg_raw = open_image(glb_path, imgs[5]["offset"], imgs[5]["length"])
    wp_base_size = tuple(opts.get("weaponBaseSize", [512, 2048]))
    wp_mr_size = tuple(opts.get("weaponMrSize", [256, 1024]))

    wp_diff_rgb = wp_diff_pil.convert("RGB").resize(wp_base_size, Image.Resampling.LANCZOS)
    wp_sg_rgba = wp_sg_pil.convert("RGBA").resize(wp_base_size, Image.Resampling.LANCZOS)

    wp_diff_arr = np.asarray(wp_diff_rgb, dtype=np.float32) / 255.0
    wp_sg_arr = np.asarray(wp_sg_rgba, dtype=np.float32) / 255.0

    wp_spec_fac = np.array(mats["weapon"]["specularFactor"], dtype=np.float32)
    wp_gloss_fac = float(mats["weapon"]["glossinessFactor"])

    wp_diff_lin = srgb_to_linear(wp_diff_arr)
    wp_spec_lin = srgb_to_linear(wp_sg_arr[..., :3]) * wp_spec_fac
    wp_base_lin, wp_metal = khronos_specgloss_to_metalrough(wp_diff_lin, wp_spec_lin)

    # Lift aged bronze-gold readability slightly so dark shaft isn't pure black
    wp_base_lin = np.clip(wp_base_lin * 1.25 + 0.008 * (1.0 - wp_base_lin), 0.0, 1.0)
    wp_base_u8 = to_u8(linear_to_srgb(wp_base_lin))

    wp_raw_rough = np.clip(1.0 - wp_sg_arr[..., 3] * wp_gloss_fac, 0.14, 0.96)
    # Material multiplies by roughnessFactor=0.45 -> effRough [0.22..0.43] (glossy blade, matte shaft)
    wp_mr_g = np.clip(0.48 + 0.50 * wp_raw_rough, 0.48, 0.96)
    # Material multiplies by metallicFactor=0.65 -> effMetal [0.10..0.65]
    wp_mr_b = np.clip(0.15 + 0.85 * wp_metal, 0.15, 1.0)

    wp_base_path = os.path.join(out_dir, "weapon_base.jpg")
    wp_base_bytes = save_jpeg(Image.fromarray(wp_base_u8, "RGB"), wp_base_path, quality=82, subsampling=2)
    results.append({
        "id": "weapon_base",
        "outPath": wp_base_path,
        "mimeType": "image/jpeg",
        "width": wp_base_size[0],
        "height": wp_base_size[1],
        "origBytes": len(wp_diff_raw),
        "bytes": wp_base_bytes,
    })

    wp_mr_path = os.path.join(out_dir, "weapon_mr.jpg")
    mr_wh, wp_mr_bytes = save_mr_jpeg(wp_mr_g, wp_mr_b, wp_mr_size, wp_mr_path, quality=80)
    results.append({
        "id": "weapon_mr",
        "outPath": wp_mr_path,
        "mimeType": "image/jpeg",
        "width": mr_wh[0],
        "height": mr_wh[1],
        "origBytes": len(wp_sg_raw),
        "bytes": wp_mr_bytes,
        "stats": {
            "effRoughMean": round(float((wp_mr_g * 0.45).mean()), 4),
            "effMetalMean": round(float((wp_mr_b * 0.65).mean()), 4),
            "effMetalP95": round(float(np.percentile(wp_mr_b * 0.65, 95)), 4),
        },
    })

    return results


def sample_job(job):
    img, _ = open_image(job["glbPath"], job["offset"], job["length"])
    rgba = img.convert("RGBA")
    arr = np.asarray(rgba, dtype=np.uint8)
    h, w, _ = arr.shape
    uvs = np.asarray(job["uvs"], dtype=np.float64).reshape(-1, 2)
    u = uvs[:, 0] - np.floor(uvs[:, 0])
    v = uvs[:, 1] - np.floor(uvs[:, 1])
    xs = np.clip((u * w).astype(np.int32), 0, w - 1)
    ys = np.clip((v * h).astype(np.int32), 0, h - 1)
    if job.get("alphaOnly"):
        vals = arr[ys, xs, 3].tolist()
        return {"id": job.get("id"), "width": w, "height": h, "alpha": vals}
    vals = arr[ys, xs].reshape(-1).tolist()
    return {"id": job.get("id"), "width": w, "height": h, "rgba": vals}


def verify_glb_images(glb_path):
    with open(glb_path, "rb") as f:
        hdr = f.read(20)
        magic, ver, _total, jlen, jtype = struct.unpack_from("<5I", hdr, 0)
        if magic != 0x46546C67 or ver != 2 or jtype != 0x4E4F534A:
            raise ValueError(f"Invalid GLB header in {glb_path}")
        gltf = json.loads(f.read(jlen).decode("utf-8"))
        bhdr = f.read(8)
        _blen, btype = struct.unpack_from("<2I", bhdr, 0)
        if btype != 0x004E4942:
            raise ValueError(f"Missing BIN chunk in {glb_path}")
        bin_off = 20 + jlen + 8
        reports = []
        for idx, im in enumerate(gltf.get("images", [])):
            bv = gltf["bufferViews"][im["bufferView"]]
            f.seek(bin_off + bv.get("byteOffset", 0))
            raw = f.read(bv["byteLength"])
            pil_img = Image.open(io.BytesIO(raw))
            pil_img.load()
            rep = {
                "index": idx,
                "name": im.get("name", f"img_{idx}"),
                "mimeType": im.get("mimeType"),
                "format": pil_img.format,
                "mode": pil_img.mode,
                "width": pil_img.width,
                "height": pil_img.height,
                "bytes": bv["byteLength"],
                "extrema": pil_img.convert("RGB").getextrema(),
            }
            if pil_img.mode in ("RGBA", "P", "LA") or "transparency" in pil_img.info:
                rep["alphaExtrema"] = pil_img.convert("RGBA").getchannel("A").getextrema()
            reports.append(rep)
        return reports


def main():
    payload = json.loads(sys.stdin.read())
    action = payload.get("action")
    if action == "convert_aldrich":
        sys.stdout.write(json.dumps(convert_aldrich(payload)))
    elif action == "sample":
        sys.stdout.write(json.dumps([sample_job(job) for job in payload["jobs"]]))
    elif action == "verify":
        sys.stdout.write(json.dumps(verify_glb_images(payload["path"])))
    else:
        raise ValueError(f"Unknown action: {action}")


if __name__ == "__main__":
    main()
