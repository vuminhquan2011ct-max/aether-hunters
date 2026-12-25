#!/usr/bin/env python3
"""
Dragon-specific texture optimizer & verifier for scripts/optimize_dragons.mjs.
Strictly read-only on source GLBs. Supports:
  - action: "optimize" -> extracts raw embedded images by byte range, applies
    alpha-safe resizing, 2px pyramid RGB edge-bleed, paletted RGBA PNG or
    4:4:4/4:2:0 JPEG encoding, and writes optimized files into outDir.
  - action: "verify" -> re-reads generated GLB embedded images via Pillow to
    verify clean decoding, dimensions, and intact RGBA alpha channels.
"""

import io
import json
import os
import struct
import sys
from PIL import Image, ImageFilter


def pyramid_fill_rgb(rgba_img: Image.Image) -> Image.Image:
    """
    Fill transparent regions of an RGBA image with nearest-neighbor opaque RGB
    using mipmap pull-push compositing (halo-free bilinear cutout filtering).
    """
    levels = [rgba_img]
    cur = rgba_img
    while cur.width > 1 or cur.height > 1:
        nw = max(1, cur.width // 2)
        nh = max(1, cur.height // 2)
        cur = cur.resize((nw, nh), Image.Resampling.BILINEAR)
        levels.append(cur)

    base = levels[-1]
    r, g, b, _ = base.getpixel((0, 0))
    filled = Image.new("RGBA", base.size, (r, g, b, 255))

    for lvl in reversed(levels[:-1]):
        up = filled.resize(lvl.size, Image.Resampling.BILINEAR)
        filled = Image.alpha_composite(up, lvl)

    return filled.convert("RGB")


def target_dims(w: int, h: int, max_size: int):
    if max(w, h) <= max_size:
        return w, h
    if w >= h:
        return max_size, max(1, round(h * max_size / w))
    return max(1, round(w * max_size / h)), max_size


def process_job(job: dict, out_dir: str) -> dict:
    with open(job["glbPath"], "rb") as f:
        f.seek(job["offset"])
        raw = f.read(job["length"])

    img = Image.open(io.BytesIO(raw))
    orig_w, orig_h = img.size
    mode = job["mode"]
    max_size = int(job["maxSize"])
    quality = int(job.get("quality", 85))
    tw, th = target_dims(orig_w, orig_h, max_size)

    has_alpha = False
    alpha_min = 255
    alpha_max = 255
    opaque_pct = 100.0
    alpha_err_px = 0

    if mode in ("alpha_paletted", "alpha_rgba"):
        rgba = img.convert("RGBA")
        if (tw, th) != rgba.size:
            rgba = rgba.resize((tw, th), Image.Resampling.LANCZOS)

        # Snap crisp binary alpha for alphaMode=MASK cutout (raw 4K has 0% semi-alpha)
        orig_a = rgba.getchannel("A").point(lambda v: 255 if v >= 128 else 0)
        rgba_bin = rgba.copy()
        rgba_bin.putalpha(orig_a)

        alpha_min, alpha_max = orig_a.getextrema()
        has_alpha = True
        hist = orig_a.histogram()
        total_px = tw * th
        opaque_pct = round(100.0 * sum(hist[128:]) / max(1, total_px), 2)

        # 2px pyramid RGB edge-bleed around cutout edges (MaxFilter(5) = radius 2px)
        bleed_rgb = pyramid_fill_rgb(rgba_bin)
        halo_mask = orig_a.filter(ImageFilter.MaxFilter(5))
        halo_bin = halo_mask.point(lambda v: 255 if v > 0 else 0)
        black_bg = Image.new("RGB", (tw, th), (0, 0, 0))
        clean_rgb = Image.composite(bleed_rgb, black_bg, halo_bin)
        out_rgba = clean_rgb.convert("RGBA")
        out_rgba.putalpha(orig_a)

        out_path = os.path.join(out_dir, f"{job['id']}.png")
        if mode == "alpha_paletted":
            colors = int(job.get("colors", 256))
            pal_img = out_rgba.quantize(
                colors=colors,
                method=Image.Quantize.FASTOCTREE,
                dither=Image.Dither.NONE,
            )
            pal_img.save(out_path, format="PNG", optimize=True, compress_level=9)
            # Verify decoded binary alpha matches 100%
            dec_a = Image.open(out_path).convert("RGBA").getchannel("A")
            alpha_min, alpha_max = dec_a.getextrema()
            oa_b = orig_a.tobytes()
            da_b = dec_a.tobytes()
            alpha_err_px = sum(1 for x, y in zip(oa_b, da_b) if (x >= 128) != (y >= 128))
        else:
            out_rgba.save(out_path, format="PNG", optimize=True, compress_level=9)
        mime_type = "image/png"

    elif mode == "opaque_albedo":
        if img.mode in ("RGBA", "LA") or ("transparency" in img.info):
            rgba = img.convert("RGBA")
            if (tw, th) != rgba.size:
                rgba = rgba.resize((tw, th), Image.Resampling.LANCZOS)
            a_ext = rgba.getchannel("A").getextrema()
            rgb = pyramid_fill_rgb(rgba) if a_ext[0] < 250 else rgba.convert("RGB")
        else:
            rgb = img.convert("RGB")
            if (tw, th) != rgb.size:
                rgb = rgb.resize((tw, th), Image.Resampling.LANCZOS)

        out_path = os.path.join(out_dir, f"{job['id']}.jpg")
        rgb.save(
            out_path,
            format="JPEG",
            quality=quality,
            optimize=True,
            progressive=False,
        )
        mime_type = "image/jpeg"

    elif mode in ("normal", "data_rgb"):
        rgb = img.convert("RGB")
        if (tw, th) != rgb.size:
            rgb = rgb.resize((tw, th), Image.Resampling.LANCZOS)

        out_path = os.path.join(out_dir, f"{job['id']}.jpg")
        # 4:4:4 chroma (subsampling=0) keeps tangent-space normal XY & PBR channels crisp
        rgb.save(
            out_path,
            format="JPEG",
            quality=quality,
            optimize=True,
            progressive=False,
            subsampling=0,
        )
        mime_type = "image/jpeg"

    else:
        raise ValueError(f"Unknown texture mode: {mode}")

    return {
        "id": job["id"],
        "outPath": out_path,
        "mimeType": mime_type,
        "width": tw,
        "height": th,
        "origWidth": orig_w,
        "origHeight": orig_h,
        "bytes": os.path.getsize(out_path),
        "hasAlpha": has_alpha,
        "alphaMin": alpha_min,
        "alphaMax": alpha_max,
        "opaquePct": opaque_pct,
        "alphaErrPx": alpha_err_px,
    }


def verify_glb_images(glb_path: str) -> list:
    with open(glb_path, "rb") as f:
        hdr = f.read(20)
        magic, ver, total_len, jlen, jtype = struct.unpack_from("<5I", hdr, 0)
        if magic != 0x46546C67 or ver != 2 or jtype != 0x4E4F534A:
            raise ValueError(f"Invalid GLB header in {glb_path}")
        gltf = json.loads(f.read(jlen).decode("utf-8"))
        bhdr = f.read(8)
        blen, btype = struct.unpack_from("<2I", bhdr, 0)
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
            has_trans = (
                pil_img.mode in ("RGBA", "LA")
                or ("transparency" in pil_img.info)
            )
            a_min, a_max = 255, 255
            opaque_pct = 100.0
            if has_trans:
                a_ch = pil_img.convert("RGBA").getchannel("A")
                a_min, a_max = a_ch.getextrema()
                hist = a_ch.histogram()
                opaque_pct = round(100.0 * sum(hist[128:]) / max(1, pil_img.width * pil_img.height), 2)
            reports.append({
                "index": idx,
                "name": im.get("name", f"img_{idx}"),
                "mimeType": im.get("mimeType"),
                "format": pil_img.format,
                "mode": pil_img.mode,
                "width": pil_img.width,
                "height": pil_img.height,
                "bytes": bv["byteLength"],
                "hasAlpha": has_trans,
                "alphaMin": a_min,
                "alphaMax": a_max,
                "opaquePct": opaque_pct,
            })
        return reports


def main():
    payload = json.loads(sys.stdin.read())
    action = payload.get("action", "optimize")
    if action == "optimize":
        out_dir = payload["outDir"]
        os.makedirs(out_dir, exist_ok=True)
        results = [process_job(job, out_dir) for job in payload["jobs"]]
        sys.stdout.write(json.dumps(results))
    elif action == "verify":
        out = {}
        for item in payload["files"]:
            out[item["id"]] = verify_glb_images(item["path"])
        sys.stdout.write(json.dumps(out))
    else:
        raise ValueError(f"Unknown action: {action}")


if __name__ == "__main__":
    main()
