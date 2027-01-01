#!/usr/bin/env python3
"""Convert Blender .f32 bottom-up float32 RGBA lightmaps to denoised, dilated RGBM PNGs."""
import os
import sys
import numpy as np
from PIL import Image

sys.path.insert(0, "/home/antigravity/.agents/skills/baked-gi-lightmaps/scripts")
from dilate_and_pack_rgbm import masked_gaussian_denoise, dilate_gutters, encode_rgbm

ASSETS_DIR = "/home/antigravity/sora-villa-sample/public/assets"
SIZE = 512
MAX_RANGE = 4.5  # Tuned headroom for indirect GI without clipping bright bounce near windows


def main():
    for mode in ("day", "evening", "night"):
        src = os.path.join(ASSETS_DIR, f"lm_{mode}.f32")
        if not os.path.exists(src):
            raise FileNotFoundError(src)
        raw = np.fromfile(src, dtype=np.float32).reshape((SIZE, SIZE, 4))
        # Flip vertically: Blender row 0 = bottom -> PNG row 0 = top (matches glTF TEXCOORD_1 + flipY=false)
        raw = np.flipud(raw)
        rgb = np.maximum(raw[..., :3], 0.0)
        mask = raw[..., 3] > 0.5
        clean = masked_gaussian_denoise(rgb, mask, sigma=1.8)
        padded = dilate_gutters(clean, mask, iterations=10)
        rgbm = encode_rgbm(padded, max_range=MAX_RANGE)
        out = os.path.join(ASSETS_DIR, f"lm_{mode}.png")
        Image.fromarray(rgbm, mode="RGBA").save(out)
        valid_vals = clean[mask]
        mean = valid_vals.mean(axis=0) if len(valid_vals) else np.zeros(3)
        p95 = np.percentile(valid_vals, 95, axis=0) if len(valid_vals) else np.zeros(3)
        print(f"[pack] {mode}: coverage={mask.mean()*100:.1f}% mean={np.round(mean,3)} p95={np.round(p95,3)} -> {out} ({os.path.getsize(out)/1024:.1f} KB)")


if __name__ == "__main__":
    main()
