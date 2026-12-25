#!/usr/bin/env python3
"""
Batch texture optimizer for scripts/extract_trees.mjs.
Reads a JSON job list from stdin, extracts raw images directly (read-only) from
source GLB byte ranges, applies alpha-safe resizing, pyramid edge-bleed, and
optimal JPEG/PNG encoding, and emits JSON metadata to stdout.
"""

import io
import json
import os
import sys
from PIL import Image, ImageFilter


def pyramid_fill_rgb(rgba_img: Image.Image) -> Image.Image:
    """
    Fill transparent regions of an RGBA image with nearest-neighbor opaque RGB
    using mipmap pull-push compositing (pure Pillow, fast and halo-free).
    """
    levels = [rgba_img]
    cur = rgba_img
    while cur.width > 1 or cur.height > 1:
        nw = max(1, cur.width // 2)
        nh = max(1, cur.height // 2)
        cur = cur.resize((nw, nh), Image.Resampling.BILINEAR)
        levels.append(cur)

    # Bottom-most 1x1 level becomes opaque fallback base color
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

    if mode == "alpha_foliage":
        rgba = img.convert("RGBA")
        if (tw, th) != rgba.size:
            rgba = rgba.resize((tw, th), Image.Resampling.LANCZOS)

        orig_a = rgba.getchannel("A")
        alpha_min, alpha_max = orig_a.getextrema()
        has_alpha = True
        hist = orig_a.histogram()
        total_px = tw * th
        opaque_pct = round(100.0 * sum(hist[128:]) / max(1, total_px), 2)

        # Pyramid-fill transparent pixels so bilinear filtering at cutout edges
        # never bleeds dark halos, then zero deep-background RGB (>2px away)
        # so PNG DEFLATE compresses empty regions aggressively.
        bleed_rgb = pyramid_fill_rgb(rgba)
        halo_mask = orig_a.filter(ImageFilter.MaxFilter(5))
        halo_bin = halo_mask.point(lambda v: 255 if v > 0 else 0)
        black_bg = Image.new("RGB", (tw, th), (0, 0, 0))
        clean_rgb = Image.composite(bleed_rgb, black_bg, halo_bin)
        out_img = clean_rgb.convert("RGBA")
        out_img.putalpha(orig_a)

        out_path = os.path.join(out_dir, f"{job['id']}.png")
        out_img.save(out_path, format="PNG", optimize=True, compress_level=9)
        mime_type = "image/png"

    elif mode == "opaque_albedo":
        if img.mode in ("RGBA", "LA") or ("transparency" in img.info):
            rgba = img.convert("RGBA")
            if (tw, th) != rgba.size:
                rgba = rgba.resize((tw, th), Image.Resampling.LANCZOS)
            a_ext = rgba.getchannel("A").getextrema()
            if a_ext[0] < 250:
                rgb = pyramid_fill_rgb(rgba)
            else:
                rgb = rgba.convert("RGB")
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
        # Use 4:4:4 chroma (subsampling=0) so normal XY & PBR channels stay crisp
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
    }


def main():
    payload = json.loads(sys.stdin.read())
    out_dir = payload["outDir"]
    os.makedirs(out_dir, exist_ok=True)
    results = []
    for job in payload["jobs"]:
        results.append(process_job(job, out_dir))
    sys.stdout.write(json.dumps(results))


if __name__ == "__main__":
    main()
