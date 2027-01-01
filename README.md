# Map to Building — Sora Courtyard Villa 3D Walkthrough

Interactive **3D architectural home walkthrough** built with **100% free/open-source tooling** — zero paid assets, zero external CDNs, and zero `fetch()` calls (works seamlessly on mobile browsers, GitHub Pages, and offline).

### Live Demo (GitHub Pages)
**[Open Sora Courtyard Villa Walkthrough →](https://dsid7374-max.github.io/map-to-building/)**

---

## Preview Gallery

| Entrance Gallery (Day) | Kitchen & Open Drawers |
| :---: | :---: |
| ![Entrance Gallery](media/day_gallery.png) | ![Kitchen Drawers](media/day_island_drawers.png) |
| **Evening Pool Terrace** | **Night Pool & Stars** |
| ![Evening Pool](media/evening_pool.png) | ![Night Pool](media/night_pool.png) |
| **Primary Bedroom** | **2D Floor Plan (`plan.json`)** |
| ![Primary Bedroom](media/day_bedroom.png) | ![Floor Plan](media/floor_plan.png) |

A rendered 16-second tour video with procedurally synthesized stereo ambient music is available at [`media/sora_villa_tour.mp4`](media/sora_villa_tour.mp4).

## Features
- **Single-source-of-truth metric plan (`1 unit = 1 m`):** [`sora-villa-sample/src/plan.json`](sora-villa-sample/src/plan.json) drives the 2D SVG/PNG redraw, Blender shell, collision system, interactive minimap, and camera tour spline.
- **Baked Global Illumination (GI):** Headless Blender 4.0.2 Cycles indirect irradiance baked onto a shared non-overlapping UV1 atlas separately for **Day**, **Evening**, and **Night**, post-denoised per island and dilated into RGBM PNGs (`lightMap.channel = 1`, `flipY = false`).
- **Procedural PBR, Water & Sky:** Seamless tileable lime plaster, travertine, oak planks, deck pavers, fabric, pool mosaic, original wall art, GLSL pool/ocean water shaders, and a Day/Evening/Night sky dome with clouds and twinkling stars.
- **Interactive Controls & HUD:** Drag/swipe to look, click/tap floor or `WASD`/Arrows to walk, clickable sliding kitchen drawers (mugs, stacked plates/bowls, cutlery divider), hinged fridge, wardrobe, front pivot door, bedroom/bath doors, and sliding pool glass door with hover tooltips, `< Places >` drawer, interactive `Plan` minimap (`click anywhere to go`), one-take tour spline, and surface-aware procedural Web Audio footsteps/foley/ambience/music.
- **Zero-Fetch Single-File Bundle:** Root [`index.html`](index.html) (`2.26 MB`) inlines Three.js, `shell.glb`, and all 3 lightmap PNGs; `shell.glb` is parsed directly via `atob()` + `GLTFLoader.parse()` for full compatibility with mobile browsers and strict CSP iframes.

## Rebuild Locally
```bash
cd sora-villa-sample
python3 scripts/generate_plan.py
blender --background --python scripts/build_and_bake_shell.py
python3 scripts/pack_lightmaps.py
npm install && npm run build
```
