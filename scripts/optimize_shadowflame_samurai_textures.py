#!/usr/bin/env python3
"""
Shadowflame Samurai (Kurogane) texture optimizer, sampler & verifier for
scripts/optimize_shadowflame_samurai.mjs. Strictly read-only on source GLBs.

Actions (JSON via stdin, JSON via stdout):
  - "optimize": reads embedded image byte ranges from the source GLB, resizes
    with Lanczos and re-encodes:
      * kind "albedo"   -> baseline JPEG (4:2:0 unless subsampling given)
      * kind "normal"   -> palette/RGB PNG -> RGB, resized, XYZ re-normalised
                           (numpy when available), baseline JPEG 4:4:4
      * kind "mr"       -> glTF metallicRoughness (G=rough, B=metal), R forced
                           to 255, baseline JPEG 4:4:4
      * kind "emissive" -> baseline JPEG 4:4:4
      * kind "rgba_png" -> RGBA kept, palette-quantised PNG (full alpha in
                           tRNS) with optimize=True
    Returns per-image metadata.
  - "sample": nearest-neighbour samples RGBA of an embedded image at a flat
    list of UVs (glTF convention: v=0 is top row, REPEAT wrap).
  - "verify": decodes every embedded image of a generated GLB with Pillow
    (img.load()) and reports format/mode/size/extrema.
"""

import io
import json
import math
import os
import struct
import sys

from PIL import Image

try:
    import numpy as np  # optional, only used for normal-map renormalisation
except Exception:  # pragma: no cover
    np = None


def read_range(path, offset, length):
    with open(path, "rb") as f:
        f.seek(offset)
        return f.read(length)


def open_image(job):
    raw = read_range(job["glbPath"], job["offset"], job["length"])
    img = Image.open(io.BytesIO(raw))
    img.load()
    return img, raw


def target_dims(w, h, max_size):
    if max(w, h) <= max_size:
        return w, h
    if w >= h:
        return max_size, max(1, round(h * max_size / w))
    return max(1, round(w * max_size / h)), max_size


def renormalize_normal(rgb):
    if np is None:
        return rgb
    a = np.asarray(rgb, dtype=np.float32) / 255.0 * 2.0 - 1.0
    a[..., 2] = np.maximum(a[..., 2], 0.0)
    n = np.sqrt((a * a).sum(axis=2, keepdims=True))
    n[n < 1e-6] = 1.0
    a = a / n
    out = np.clip(np.round((a * 0.5 + 0.5) * 255.0), 0, 255).astype(np.uint8)
    return Image.fromarray(out, "RGB")


def process_job(job, out_dir):
    img, raw = open_image(job)
    orig_w, orig_h = img.size
    orig_fmt = img.format
    orig_mode = img.mode
    kind = job.get("kind", "albedo")
    max_size = int(job["maxSize"])
    quality = int(job.get("quality", 82))
    tw, th = target_dims(orig_w, orig_h, max_size)

    if kind == "rgba_png":
        rgba = img.convert("RGBA")
        if (tw, th) != rgba.size:
            rgba = rgba.resize((tw, th), Image.Resampling.LANCZOS)
        colors = int(job.get("colors", 256))
        q = rgba.quantize(colors=colors, method=Image.Quantize.FASTOCTREE,
                          dither=Image.Dither.FLOYDSTEINBERG)
        out_path = os.path.join(out_dir, f"{job['id']}.png")
        q.save(out_path, format="PNG", optimize=True)
        mime = "image/png"
        # alpha fidelity stats vs. resized RGBA
        a_src = rgba.getchannel("A")
        a_q = q.convert("RGBA").getchannel("A")
        hist_src = a_src.histogram()
        hist_q = a_q.histogram()
        alpha_stats = {
            "srcCut": sum(hist_src[:128]) / (tw * th),
            "outCut": sum(hist_q[:128]) / (tw * th),
            "srcMid": sum(hist_src[16:240]) / (tw * th),
            "outMid": sum(hist_q[16:240]) / (tw * th),
        }
    else:
        rgb = img.convert("RGB")
        if (tw, th) != rgb.size:
            rgb = rgb.resize((tw, th), Image.Resampling.LANCZOS)
        if kind == "normal":
            rgb = renormalize_normal(rgb)
        elif kind == "mr":
            _, g, b = rgb.split()
            r = Image.new("L", rgb.size, 255)
            rgb = Image.merge("RGB", (r, g, b))
        default_sub = 2 if kind == "albedo" else 0
        subsampling = int(job.get("subsampling", default_sub))
        out_path = os.path.join(out_dir, f"{job['id']}.jpg")
        rgb.save(out_path, format="JPEG", quality=quality, optimize=True,
                 progressive=False, subsampling=subsampling)
        mime = "image/jpeg"
        alpha_stats = None

    res = {
        "id": job["id"],
        "kind": kind,
        "outPath": out_path,
        "mimeType": mime,
        "origFormat": orig_fmt,
        "origMode": orig_mode,
        "origWidth": orig_w,
        "origHeight": orig_h,
        "width": tw,
        "height": th,
        "origBytes": len(raw),
        "bytes": os.path.getsize(out_path),
    }
    if alpha_stats is not None:
        res["alpha"] = alpha_stats
    return res


def sample_job(job):
    img, _ = open_image(job)
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    uvs = job["uvs"]
    out = []
    for i in range(0, len(uvs), 2):
        u = uvs[i] - math.floor(uvs[i])
        v = uvs[i + 1] - math.floor(uvs[i + 1])
        x = min(w - 1, max(0, int(u * w)))
        y = min(h - 1, max(0, int(v * h)))
        out.extend(px[x, y])
    return {"id": job.get("id"), "width": w, "height": h, "rgba": out}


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
    action = payload.get("action", "optimize")
    if action == "optimize":
        out_dir = payload["outDir"]
        os.makedirs(out_dir, exist_ok=True)
        results = [process_job(job, out_dir) for job in payload["jobs"]]
        sys.stdout.write(json.dumps(results))
    elif action == "sample":
        sys.stdout.write(json.dumps([sample_job(job) for job in payload["jobs"]]))
    elif action == "verify":
        sys.stdout.write(json.dumps(verify_glb_images(payload["path"])))
    else:
        raise ValueError(f"Unknown action: {action}")


if __name__ == "__main__":
    main()
