#!/usr/bin/env python3
"""
Sonar Titan texture optimizer & verifier for scripts/optimize_sonar_titan.mjs.
Strictly read-only on source GLBs.

Actions (JSON via stdin, JSON via stdout):
  - "optimize": reads embedded image byte ranges from source GLB, resizes if
    above maxSize using Lanczos, encodes optimized baseline JPEG (4:4:4
    subsampling=0 for normal/emissive/plasma maps, 4:2:0 for dark albedos),
    writes into outDir, and returns per-image metadata.
  - "verify": reads every embedded image directly from a generated GLB via
    Pillow (pil_img.load()) and returns decode validation reports.
"""

import io
import json
import os
import struct
import sys
from PIL import Image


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
    img.load()
    orig_w, orig_h = img.size
    orig_fmt = img.format
    max_size = int(job["maxSize"])
    quality = int(job.get("quality", 84))
    subsampling = int(job.get("subsampling", 2))
    tw, th = target_dims(orig_w, orig_h, max_size)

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
        subsampling=subsampling,
    )

    return {
        "id": job["id"],
        "outPath": out_path,
        "mimeType": "image/jpeg",
        "origFormat": orig_fmt,
        "origWidth": orig_w,
        "origHeight": orig_h,
        "width": tw,
        "height": th,
        "origBytes": len(raw),
        "bytes": os.path.getsize(out_path),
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
            extrema = pil_img.convert("RGB").getextrema()
            reports.append({
                "index": idx,
                "name": im.get("name", f"img_{idx}"),
                "mimeType": im.get("mimeType"),
                "format": pil_img.format,
                "mode": pil_img.mode,
                "width": pil_img.width,
                "height": pil_img.height,
                "bytes": bv["byteLength"],
                "extrema": extrema,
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
        reports = verify_glb_images(payload["path"])
        sys.stdout.write(json.dumps(reports))
    else:
        raise ValueError(f"Unknown action: {action}")


if __name__ == "__main__":
    main()
