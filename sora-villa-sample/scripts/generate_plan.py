#!/usr/bin/env python3
"""Single-source-of-truth plan.json generator + 2D architectural SVG/PNG redraw for Sora Courtyard Villa.

Coordinate system (Three.js metric Y-up, 1 unit = 1 m):
  +X = East, -X = West
  +Z = South (Street & Front Door), -Z = North (Pool Terrace & Sea View)
  +Y = Up (0.0 = interior finished floor)
"""
import json
import math
import os
from PIL import Image, ImageDraw, ImageFont

OUT_DIR = "/home/antigravity/sora-villa-sample"


def build_plan():
    return {
        "name": "Sora Courtyard Villa",
        "subtitle": "Coastal Architectural Walkthrough Sample",
        "units": "meters",
        "northAngleDeg": 0,
        "palette": {
            "limePlaster": "#f1ece3",
            "warmTravertine": "#d8ccba",
            "teakOak": "#8a5f3b",
            "charcoalBronze": "#2d2a26",
            "accentTerracotta": "#b86443",
        },
        "floors": [
            {
                "id": "ground",
                "name": "Ground floor",
                "elevationY": 0.0,
                "ceilingHeight": 3.2,
                "slabThickness": 0.35,
            }
        ],
        "footprint": {"xMin": -7.0, "xMax": 7.0, "zMin": -5.0, "zMax": 5.0},
        "walls": [
            # Exterior walls (thickness 0.24 m)
            {
                "id": "w_north_west",
                "start": [-7.0, -5.0],
                "end": [-2.4, -5.0],
                "thickness": 0.24,
                "height": 4.4,
                "exterior": True,
                "openings": [
                    {"id": "win_dining_n", "type": "window", "offset": 0.85, "width": 2.9, "sillHeight": 0.45, "headHeight": 3.6}
                ],
            },
            {
                "id": "w_north_living",
                "start": [-2.4, -5.0],
                "end": [3.2, -5.0],
                "thickness": 0.24,
                "height": 4.4,
                "exterior": True,
                "openings": [
                    {"id": "door_pool_slide", "type": "door", "kind": "sliding_glass", "offset": 0.55, "width": 4.5, "sillHeight": 0.0, "headHeight": 3.6}
                ],
            },
            {
                "id": "w_north_bed",
                "start": [3.2, -5.0],
                "end": [7.0, -5.0],
                "thickness": 0.24,
                "height": 3.2,
                "exterior": True,
                "openings": [
                    {"id": "win_bed_n", "type": "window", "offset": 0.55, "width": 2.7, "sillHeight": 0.35, "headHeight": 2.75}
                ],
            },
            {
                "id": "w_south_kit",
                "start": [-7.0, 5.0],
                "end": [-2.4, 5.0],
                "thickness": 0.24,
                "height": 3.2,
                "exterior": True,
                "openings": [
                    {"id": "win_kit_s", "type": "window", "offset": 1.1, "width": 2.4, "sillHeight": 1.05, "headHeight": 2.55}
                ],
            },
            {
                "id": "w_south_entry",
                "start": [-2.4, 5.0],
                "end": [3.2, 5.0],
                "thickness": 0.24,
                "height": 3.2,
                "exterior": True,
                "openings": [
                    {"id": "door_front", "type": "door", "kind": "pivot", "offset": 2.15, "width": 1.3, "sillHeight": 0.0, "headHeight": 2.65},
                    {"id": "win_entry_slit", "type": "window", "offset": 0.9, "width": 0.85, "sillHeight": 0.25, "headHeight": 2.65},
                ],
            },
            {
                "id": "w_south_bath",
                "start": [3.2, 5.0],
                "end": [7.0, 5.0],
                "thickness": 0.24,
                "height": 3.2,
                "exterior": True,
                "openings": [
                    {"id": "win_bath_s", "type": "window", "offset": 1.15, "width": 1.7, "sillHeight": 1.15, "headHeight": 2.65}
                ],
            },
            {
                "id": "w_west_dining",
                "start": [-7.0, -5.0],
                "end": [-7.0, 0.2],
                "thickness": 0.24,
                "height": 4.4,
                "exterior": True,
                "openings": [
                    {"id": "win_dining_w", "type": "window", "offset": 1.25, "width": 2.6, "sillHeight": 0.5, "headHeight": 3.5}
                ],
            },
            {
                "id": "w_west_kit",
                "start": [-7.0, 0.2],
                "end": [-7.0, 5.0],
                "thickness": 0.24,
                "height": 3.2,
                "exterior": True,
                "openings": [],
            },
            {
                "id": "w_east_bed",
                "start": [7.0, -5.0],
                "end": [7.0, 1.4],
                "thickness": 0.24,
                "height": 3.2,
                "exterior": True,
                "openings": [
                    {"id": "win_bed_e", "type": "window", "offset": 1.2, "width": 2.2, "sillHeight": 0.6, "headHeight": 2.65}
                ],
            },
            {
                "id": "w_east_bath",
                "start": [7.0, 1.4],
                "end": [7.0, 5.0],
                "thickness": 0.24,
                "height": 3.2,
                "exterior": True,
                "openings": [],
            },
            # Interior partitions (thickness 0.16 m)
            {
                "id": "w_int_living_bed",
                "start": [3.2, -5.0],
                "end": [3.2, 1.4],
                "thickness": 0.16,
                "height": 4.4,
                "exterior": False,
                "openings": [
                    {"id": "door_bed", "type": "door", "kind": "hinged", "offset": 4.7, "width": 1.0, "sillHeight": 0.0, "headHeight": 2.35}
                ],
            },
            {
                "id": "w_int_entry_bath",
                "start": [3.2, 1.4],
                "end": [3.2, 5.0],
                "thickness": 0.16,
                "height": 3.2,
                "exterior": False,
                "openings": [],
            },
            {
                "id": "w_int_bed_bath",
                "start": [3.2, 1.4],
                "end": [7.0, 1.4],
                "thickness": 0.16,
                "height": 3.2,
                "exterior": False,
                "openings": [
                    {"id": "door_bath", "type": "door", "kind": "hinged", "offset": 1.35, "width": 0.95, "sillHeight": 0.0, "headHeight": 2.35}
                ],
            },
        ],
        "rooms": [
            {
                "id": "gallery",
                "name": "Entrance Gallery",
                "floorId": "ground",
                "floorMaterial": "travertine",
                "footstepSurface": "stone",
                "ceilingHeight": 3.2,
                "polygon": [[-2.4, 2.0], [3.2, 2.0], [3.2, 5.0], [-2.4, 5.0]],
                "labelPos": [0.4, 3.5],
            },
            {
                "id": "living",
                "name": "Living / Majlis",
                "floorId": "ground",
                "floorMaterial": "travertine",
                "footstepSurface": "stone",
                "ceilingHeight": 4.4,
                "polygon": [[-2.4, -5.0], [3.2, -5.0], [3.2, 2.0], [-2.4, 2.0]],
                "labelPos": [0.4, -1.5],
            },
            {
                "id": "dining",
                "name": "Dining Nook",
                "floorId": "ground",
                "floorMaterial": "oak",
                "footstepSurface": "wood",
                "ceilingHeight": 4.4,
                "polygon": [[-7.0, -5.0], [-2.4, -5.0], [-2.4, 0.2], [-7.0, 0.2]],
                "labelPos": [-4.7, -2.5],
            },
            {
                "id": "kitchen",
                "name": "Kitchen & Island",
                "floorId": "ground",
                "floorMaterial": "travertine",
                "footstepSurface": "stone",
                "ceilingHeight": 3.2,
                "polygon": [[-7.0, 0.2], [-2.4, 0.2], [-2.4, 5.0], [-7.0, 5.0]],
                "labelPos": [-4.7, 2.6],
            },
            {
                "id": "bedroom",
                "name": "Primary Bedroom",
                "floorId": "ground",
                "floorMaterial": "oak",
                "footstepSurface": "wood",
                "ceilingHeight": 3.2,
                "polygon": [[3.2, -5.0], [7.0, -5.0], [7.0, 1.4], [3.2, 1.4]],
                "labelPos": [5.1, -1.9],
            },
            {
                "id": "bathroom",
                "name": "Bath by the Window",
                "floorId": "ground",
                "floorMaterial": "travertine",
                "footstepSurface": "stone",
                "ceilingHeight": 3.2,
                "polygon": [[3.2, 1.4], [7.0, 1.4], [7.0, 5.0], [3.2, 5.0]],
                "labelPos": [5.1, 3.3],
            },
            {
                "id": "terrace",
                "name": "Pool Terrace",
                "floorId": "outside",
                "floorMaterial": "deck",
                "footstepSurface": "outdoor",
                "ceilingHeight": None,
                "polygon": [[-8.6, -11.5], [8.6, -11.5], [8.6, -5.0], [-8.6, -5.0]],
                "labelPos": [0.0, -10.5],
            },
            {
                "id": "street",
                "name": "Coastal Lane",
                "floorId": "outside",
                "floorMaterial": "asphalt",
                "footstepSurface": "outdoor",
                "ceilingHeight": None,
                "polygon": [[-24.0, 8.5], [24.0, 8.5], [24.0, 22.0], [-24.0, 22.0]],
                "labelPos": [0.0, 15.0],
            },
        ],
        "exterior": {
            "lot": {"xMin": -10.5, "xMax": 10.5, "zMin": -12.0, "zMax": 8.8},
            "pool": {"xMin": -4.2, "xMax": 4.4, "zMin": -9.9, "zMax": -6.3, "waterY": -0.14, "floorY": -1.35},
            "terraceDeck": {"xMin": -8.6, "xMax": 8.6, "zMin": -11.6, "zMax": -5.0, "topY": -0.04},
            "frontCourt": {"xMin": -8.6, "xMax": 8.6, "zMin": 5.0, "zMax": 8.6, "topY": -0.18},
            "streetY": -0.35,
        },
        "colliders": [
            # Furniture solid AABBs (minX, maxX, minZ, maxZ) derived from layout below
            {"id": "c_island", "xMin": -5.12, "xMax": -4.08, "zMin": 1.15, "zMax": 3.55},
            {"id": "c_kit_west", "xMin": -6.92, "xMax": -6.18, "zMin": 0.3, "zMax": 4.88},
            {"id": "c_sofa_main", "xMin": -1.45, "xMax": 1.55, "zMin": -1.1, "zMax": -0.1},
            {"id": "c_sofa_chaise", "xMin": 0.55, "xMax": 1.55, "zMin": -2.85, "zMax": -1.1},
            {"id": "c_coffee", "xMin": -0.95, "xMax": 0.25, "zMin": -2.4, "zMax": -1.45},
            {"id": "c_dining", "xMin": -5.55, "xMax": -3.85, "zMin": -3.55, "zMax": -1.45},
            {"id": "c_bed", "xMin": 4.25, "xMax": 6.65, "zMin": -3.75, "zMax": -1.65},
            {"id": "c_wardrobe", "xMin": 6.22, "xMax": 6.9, "zMin": -0.9, "zMax": 1.1},
            {"id": "c_tub", "xMin": 4.75, "xMax": 6.55, "zMin": 3.85, "zMax": 4.72},
            {"id": "c_vanity", "xMin": 3.35, "xMax": 4.15, "zMin": 2.35, "zMax": 3.75},
            {"id": "c_console", "xMin": -1.6, "xMax": -0.35, "zMin": 3.8, "zMax": 4.45},
            {"id": "c_pool", "xMin": -4.2, "xMax": 4.4, "zMin": -9.9, "zMax": -6.3},
        ],
        "viewpoints": [
            {"id": "entrance", "name": "Front arrival", "group": "Outside", "pos": [0.4, 1.6, 8.1], "lookAt": [0.4, 1.55, -2.5]},
            {"id": "gallery", "name": "Entrance Gallery", "group": "Ground floor", "pos": [0.4, 1.6, 4.15], "lookAt": [0.35, 1.5, -5.5]},
            {"id": "living", "name": "Living / Majlis", "group": "Ground floor", "pos": [-1.8, 1.6, 0.8], "lookAt": [0.9, 1.25, -4.6]},
            {"id": "coffee", "name": "Coffee table", "group": "Ground floor", "pos": [1.85, 1.45, -3.55], "lookAt": [-0.35, 0.85, -1.35]},
            {"id": "island", "name": "Kitchen Island", "group": "Ground floor", "pos": [-2.48, 1.82, 2.35], "lookAt": [-4.72, 0.65, 2.35]},
            {"id": "dining", "name": "Dining Nook", "group": "Ground floor", "pos": [-3.0, 1.6, -1.0], "lookAt": [-5.2, 1.2, -3.4]},
            {"id": "bedroom", "name": "Primary Bedroom", "group": "Ground floor", "pos": [3.85, 1.6, 0.55], "lookAt": [5.55, 1.15, -3.35]},
            {"id": "bath", "name": "Bath by the window", "group": "Ground floor", "pos": [4.35, 1.6, 2.15], "lookAt": [5.8, 0.95, 4.55]},
            {"id": "sea_view", "name": "Sea view", "group": "Outside", "pos": [0.4, 1.65, -5.55], "lookAt": [0.1, 1.1, -26.0]},
            {"id": "pool_light", "name": "Pool terrace", "group": "Outside", "pos": [6.3, 1.65, -9.8], "lookAt": [-0.5, 1.25, -4.2]},
            {"id": "street", "name": "Coastal lane", "group": "Outside", "pos": [-10.5, 2.1, 15.8], "lookAt": [0.5, 1.7, 3.0]},
            {"id": "aerial", "name": "Aerial overview", "group": "Outside", "pos": [-13.5, 12.5, -15.5], "lookAt": [0.2, 1.2, -0.5]},
        ],
        "tourPath": [
            {"pos": [-8.5, 2.0, 14.5], "lookAt": [0.4, 1.8, 4.2], "dwell": 1.2, "room": "Coastal Lane"},
            {"pos": [0.4, 1.6, 7.6], "lookAt": [0.4, 1.55, 2.0], "dwell": 0.9, "room": "Front Arrival"},
            {"pos": [0.4, 1.6, 3.9], "lookAt": [0.3, 1.5, -4.8], "dwell": 1.3, "room": "Entrance Gallery"},
            {"pos": [-2.7, 1.6, 2.6], "lookAt": [-4.9, 1.0, 2.3], "dwell": 1.6, "room": "Kitchen & Island"},
            {"pos": [-3.0, 1.6, -0.9], "lookAt": [-5.0, 1.15, -3.5], "dwell": 1.2, "room": "Dining Nook"},
            {"pos": [-1.2, 1.6, -1.0], "lookAt": [0.4, 1.3, -6.5], "dwell": 1.5, "room": "Living / Majlis"},
            {"pos": [0.4, 1.65, -5.6], "lookAt": [0.2, 1.15, -24.0], "dwell": 1.6, "room": "Pool Terrace"},
            {"pos": [5.4, 1.6, -8.8], "lookAt": [-0.3, 1.3, -4.0], "dwell": 1.4, "room": "Sea View"},
            {"pos": [3.9, 1.6, 0.3], "lookAt": [5.6, 1.2, -3.4], "dwell": 1.3, "room": "Primary Bedroom"},
            {"pos": [4.3, 1.6, 2.1], "lookAt": [5.7, 1.0, 4.4], "dwell": 1.2, "room": "Bath by the Window"},
        ],
    }


def render_svg(plan, svg_path):
    scale = 42.0
    pad_x, pad_y = 130, 110
    min_x, max_x = -8.8, 8.8
    min_z, max_z = -11.8, 7.2
    w_px = int((max_x - min_x) * scale + pad_x * 2)
    h_px = int((max_z - min_z) * scale + pad_y * 2)

    def tx(x):
        return pad_x + (x - min_x) * scale

    def tz(z):
        return pad_y + (z - min_z) * scale

    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w_px} {h_px}" width="{w_px}" height="{h_px}" font-family="system-ui, -apple-system, sans-serif">',
        '<rect width="100%" height="100%" fill="#f7f4ee"/>',
        f'<text x="{pad_x}" y="48" font-size="24" font-weight="600" fill="#2d2a26">{plan["name"]}</text>',
        f'<text x="{pad_x}" y="72" font-size="13" fill="#6f6659">Floor Plan Redraw from plan.json  ·  Scale 1 unit = 1 m  ·  Ground Floor (14.0 m × 10.0 m)</text>',
    ]

    # Terrace deck & pool
    td = plan["exterior"]["terraceDeck"]
    parts.append(
        f'<rect x="{tx(td["xMin"]):.1f}" y="{tz(td["zMin"]):.1f}" width="{(td["xMax"]-td["xMin"])*scale:.1f}" height="{(td["zMax"]-td["zMin"])*scale:.1f}" fill="#e6dccd" stroke="#bfb29f" stroke-width="1.5"/>'
    )
    pl = plan["exterior"]["pool"]
    parts.append(
        f'<rect x="{tx(pl["xMin"]):.1f}" y="{tz(pl["zMin"]):.1f}" width="{(pl["xMax"]-pl["xMin"])*scale:.1f}" height="{(pl["zMax"]-pl["zMin"])*scale:.1f}" rx="4" fill="#85c4cf" stroke="#4d8f9c" stroke-width="2"/>'
    )
    parts.append(
        f'<text x="{tx((pl["xMin"]+pl["xMax"])/2):.1f}" y="{tz((pl["zMin"]+pl["zMax"])/2)+4:.1f}" text-anchor="middle" font-size="12" fill="#1e5360" letter-spacing="1.5">INFINITY POOL · SEA VIEW (N)</text>'
    )

    # Rooms fill
    room_fills = {
        "travertine": "#efe9df",
        "oak": "#e3d1b9",
    }
    for r in plan["rooms"]:
        if r["floorId"] != "ground":
            continue
        pts = " ".join(f'{tx(p[0]):.1f},{tz(p[1]):.1f}' for p in r["polygon"])
        parts.append(f'<polygon points="{pts}" fill="{room_fills.get(r["floorMaterial"], "#f1ece3")}" stroke="none"/>')

    # Furniture outlines
    for col in plan["colliders"]:
        if col["id"] == "c_pool":
            continue
        x0, x1 = tx(col["xMin"]), tx(col["xMax"])
        z0, z1 = tz(col["zMin"]), tz(col["zMax"])
        parts.append(
            f'<rect x="{x0:.1f}" y="{z0:.1f}" width="{x1-x0:.1f}" height="{z1-z0:.1f}" rx="3" fill="#fffaf2" stroke="#b5a592" stroke-width="1.2"/>'
        )

    # Walls with cutout segments
    for wall in plan["walls"]:
        sx, sz = wall["start"]
        ex, ez = wall["end"]
        dx, dz = ex - sx, ez - sz
        length = math.hypot(dx, dz)
        ux, uz = dx / length, dz / length
        ops = sorted(wall["openings"], key=lambda o: o["offset"])
        cursor = 0.0
        sw = max(4.0, wall["thickness"] * scale)

        def seg(a, b, color="#2d2a26", width=sw):
            parts.append(
                f'<line x1="{tx(sx+ux*a):.1f}" y1="{tz(sz+uz*a):.1f}" x2="{tx(sx+ux*b):.1f}" y2="{tz(sz+uz*b):.1f}" stroke="{color}" stroke-width="{width:.1f}" stroke-linecap="square"/>'
            )

        for op in ops:
            o0 = op["offset"]
            o1 = o0 + op["width"]
            if o0 > cursor + 1e-3:
                seg(cursor, o0)
            if op["type"] == "window":
                seg(o0, o1, color="#5f9ea8", width=4.0)
            else:
                seg(o0, o1, color="#b86443", width=3.5)
            cursor = o1
        if cursor < length - 1e-3:
            seg(cursor, length)

    # Room labels
    for r in plan["rooms"]:
        if r["floorId"] != "ground":
            continue
        lx, lz = r["labelPos"]
        parts.append(
            f'<text x="{tx(lx):.1f}" y="{tz(lz):.1f}" text-anchor="middle" font-size="13" font-weight="600" fill="#2d2a26">{r["name"]}</text>'
        )

    # Street label
    parts.append(
        f'<text x="{tx(0):.1f}" y="{tz(6.35):.1f}" text-anchor="middle" font-size="12" fill="#6f6659" letter-spacing="1.8">FRONT APPROACH · STREET (S)</text>'
    )

    # North arrow & scale bar
    nx, ny = w_px - 75, 58
    parts.append(f'<circle cx="{nx}" cy="{ny}" r="22" fill="none" stroke="#2d2a26" stroke-width="1.5"/>')
    parts.append(f'<polygon points="{nx},{ny-16} {nx-6},{ny+6} {nx},{ny+1} {nx+6},{ny+6}" fill="#2d2a26"/>')
    parts.append(f'<text x="{nx}" y="{ny-25}" text-anchor="middle" font-size="11" font-weight="700" fill="#2d2a26">N</text>')

    sbx, sby = pad_x, h_px - 42
    parts.append(f'<rect x="{sbx}" y="{sby}" width="{5*scale:.1f}" height="6" fill="#2d2a26"/>')
    parts.append(f'<rect x="{sbx+scale:.1f}" y="{sby}" width="{scale:.1f}" height="6" fill="#f7f4ee" stroke="#2d2a26" stroke-width="1"/>')
    parts.append(f'<rect x="{sbx+3*scale:.1f}" y="{sby}" width="{scale:.1f}" height="6" fill="#f7f4ee" stroke="#2d2a26" stroke-width="1"/>')
    parts.append(f'<text x="{sbx}" y="{sby-6}" font-size="11" fill="#2d2a26">0 m</text>')
    parts.append(f'<text x="{sbx+5*scale:.1f}" y="{sby-6}" text-anchor="end" font-size="11" fill="#2d2a26">5 m</text>')
    parts.append("</svg>")

    with open(svg_path, "w", encoding="utf-8") as f:
        f.write("\n".join(parts))


def render_png(plan, png_path):
    scale = 52
    pad_x, pad_y = 110, 110
    min_x, max_x = -8.8, 8.8
    min_z, max_z = -11.8, 7.2
    w_px = int((max_x - min_x) * scale + pad_x * 2)
    h_px = int((max_z - min_z) * scale + pad_y * 2)
    img = Image.new("RGB", (w_px, h_px), (247, 244, 238))
    d = ImageDraw.Draw(img)

    try:
        font_lg = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 28)
        font_md = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 15)
        font_sm = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 13)
    except Exception:
        font_lg = font_md = font_sm = ImageFont.load_default()

    def tx(x):
        return pad_x + (x - min_x) * scale

    def tz(z):
        return pad_y + (z - min_z) * scale

    d.text((pad_x, 32), plan["name"], fill=(45, 42, 38), font=font_lg)
    d.text((pad_x, 68), "Single-Source-of-Truth Floor Plan (1 unit = 1 m)  ·  14.0 m × 10.0 m + Pool Terrace", fill=(111, 102, 89), font=font_sm)

    td = plan["exterior"]["terraceDeck"]
    d.rectangle([tx(td["xMin"]), tz(td["zMin"]), tx(td["xMax"]), tz(td["zMax"])], fill=(230, 220, 205), outline=(185, 172, 155), width=2)
    pl = plan["exterior"]["pool"]
    d.rectangle([tx(pl["xMin"]), tz(pl["zMin"]), tx(pl["xMax"]), tz(pl["zMax"])], fill=(120, 192, 206), outline=(65, 134, 148), width=3)
    d.text((tx(0.1), tz(-8.1)), "INFINITY POOL  ·  SEA VIEW (N)", fill=(24, 72, 84), font=font_sm, anchor="mm")

    fills = {"travertine": (239, 233, 223), "oak": (227, 209, 185)}
    for r in plan["rooms"]:
        if r["floorId"] != "ground":
            continue
        pts = [(tx(p[0]), tz(p[1])) for p in r["polygon"]]
        d.polygon(pts, fill=fills.get(r["floorMaterial"], (241, 236, 227)))

    for col in plan["colliders"]:
        if col["id"] == "c_pool":
            continue
        d.rounded_rectangle([tx(col["xMin"]), tz(col["zMin"]), tx(col["xMax"]), tz(col["zMax"])], radius=4, fill=(255, 250, 242), outline=(168, 154, 138), width=2)

    for wall in plan["walls"]:
        sx, sz = wall["start"]
        ex, ez = wall["end"]
        dx, dz = ex - sx, ez - sz
        length = math.hypot(dx, dz)
        ux, uz = dx / length, dz / length
        cursor = 0.0
        sw = max(6, int(wall["thickness"] * scale))
        for op in sorted(wall["openings"], key=lambda o: o["offset"]):
            o0, o1 = op["offset"], op["offset"] + op["width"]
            if o0 > cursor + 1e-3:
                d.line([(tx(sx+ux*cursor), tz(sz+uz*cursor)), (tx(sx+ux*o0), tz(sz+uz*o0))], fill=(45, 42, 38), width=sw)
            col = (84, 152, 164) if op["type"] == "window" else (184, 100, 67)
            d.line([(tx(sx+ux*o0), tz(sz+uz*o0)), (tx(sx+ux*o1), tz(sz+uz*o1))], fill=col, width=5)
            cursor = o1
        if cursor < length - 1e-3:
            d.line([(tx(sx+ux*cursor), tz(sz+uz*cursor)), (tx(sx+ux*length), tz(sz+uz*length))], fill=(45, 42, 38), width=sw)

    for r in plan["rooms"]:
        if r["floorId"] != "ground":
            continue
        lx, lz = r["labelPos"]
        d.text((tx(lx), tz(lz)), r["name"], fill=(45, 42, 38), font=font_md, anchor="mm")

    d.text((tx(0), tz(6.3)), "FRONT APPROACH  ·  CURVED COASTAL LANE (S)", fill=(111, 102, 89), font=font_sm, anchor="mm")

    # Legend + North
    nx, ny = w_px - 78, 60
    d.ellipse([nx-24, ny-24, nx+24, ny+24], outline=(45, 42, 38), width=2)
    d.polygon([(nx, ny-18), (nx-7, ny+8), (nx, ny+2), (nx+7, ny+8)], fill=(45, 42, 38))
    d.text((nx, ny-32), "N", fill=(45, 42, 38), font=font_sm, anchor="mm")

    sbx, sby = pad_x, h_px - 44
    d.rectangle([sbx, sby, sbx + 5 * scale, sby + 8], fill=(45, 42, 38))
    d.rectangle([sbx + scale, sby+1, sbx + 2*scale, sby+7], fill=(247, 244, 238))
    d.rectangle([sbx + 3*scale, sby+1, sbx + 4*scale, sby+7], fill=(247, 244, 238))
    d.text((sbx, sby - 14), "0 m", fill=(45, 42, 38), font=font_sm)
    d.text((sbx + 5 * scale, sby - 14), "5 m", fill=(45, 42, 38), font=font_sm, anchor="ra")

    d.text((w_px - pad_x, h_px - 44), "Walls: charcoal  ·  Windows: teal  ·  Doors: terracotta", fill=(111, 102, 89), font=font_sm, anchor="ra")
    img.save(png_path)


def main():
    plan = build_plan()
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(os.path.join(OUT_DIR, "src"), exist_ok=True)
    plan_path = os.path.join(OUT_DIR, "src", "plan.json")
    with open(plan_path, "w", encoding="utf-8") as f:
        json.dump(plan, f, indent=2)
    svg_path = os.path.join(OUT_DIR, "public", "assets", "floor_plan.svg")
    png_path = os.path.join(OUT_DIR, "public", "assets", "floor_plan.png")
    render_svg(plan, svg_path)
    render_png(plan, png_path)
    print(f"[plan] Wrote {plan_path}, {svg_path}, {png_path}")


if __name__ == "__main__":
    main()
