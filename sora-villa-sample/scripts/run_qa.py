#!/usr/bin/env python3
"""Headless WebGL2 multi-angle QA capture for Sora Courtyard Villa."""
import http.server
import os
import socketserver
import threading
import time
from PIL import Image
from playwright.sync_api import sync_playwright

DIST_DIR = "/home/antigravity/sora-villa-sample/dist"
QA_DIR = "/home/antigravity/sora-villa-sample/qa"
CHROME_PATH = "/usr/bin/google-chrome"
WEBGL_ARGS = [
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
    "--no-sandbox",
]


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIST_DIR, **kwargs)

    def log_message(self, format, *args):
        pass


def start_server():
    httpd = socketserver.TCPServer(("127.0.0.1", 0), QuietHandler)
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd, port


def make_grid(paths, out_path, cols=3):
    imgs = [Image.open(p).convert("RGB").resize((640, 360)) for p in paths]
    rows = (len(imgs) + cols - 1) // cols
    sheet = Image.new("RGB", (640 * cols, 360 * rows), (20, 19, 17))
    for i, im in enumerate(imgs):
        r, c = divmod(i, cols)
        sheet.paste(im, (c * 640, r * 360))
    sheet.save(out_path)
    print(f"[qa] Grid saved: {out_path}")


def main():
    os.makedirs(QA_DIR, exist_ok=True)
    httpd, port = start_server()
    url = f"http://127.0.0.1:{port}/index.html"
    shots = [
        ("day", "gallery", False, "day_gallery.png"),
        ("day", "island", True, "day_island_drawers.png"),
        ("day", "living", False, "day_living.png"),
        ("day", "sea_view", False, "day_sea_view.png"),
        ("day", "bedroom", False, "day_bedroom.png"),
        ("day", "bath", False, "day_bath.png"),
        ("day", "street", False, "day_street.png"),
        ("day", "aerial", False, "day_aerial.png"),
        ("evening", "living", False, "evening_living.png"),
        ("evening", "pool_light", False, "evening_pool.png"),
        ("night", "pool_light", False, "night_pool.png"),
        ("night", "gallery", False, "night_gallery.png"),
    ]
    console_errs = []
    saved = []

    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROME_PATH, args=WEBGL_ARGS)
            page = browser.new_page(viewport={"width": 1280, "height": 720})
            page.on("pageerror", lambda err: console_errs.append(f"PAGEERROR: {err}"))
            page.on("console", lambda msg: console_errs.append(f"CONSOLE {msg.type}: {msg.text}") if msg.type == "error" else None)

            page.goto(url, wait_until="domcontentloaded", timeout=60000)
            page.wait_for_function("() => window.__ready === true", timeout=60000)
            time.sleep(0.4)

            for i, (mode, view, open_drawers, fname) in enumerate(shots):
                page.evaluate(f"() => {{ window.setMode('{mode}'); window.setViewpoint('{view}'); window.openDrawerSample({str(open_drawers).lower()}); window.renderFrame({1.5 + i * 0.4}); }}")
                # Allow DOM overlay repaint
                page.wait_for_timeout(650 if i == 0 else 140)
                out_p = os.path.join(QA_DIR, fname)
                page.screenshot(path=out_p, timeout=30000)
                saved.append(out_p)
                print(f"[qa] {fname}")

            browser.close()
    finally:
        httpd.shutdown()

    make_grid(saved[:9], os.path.join(QA_DIR, "qa_grid_1.png"), cols=3)
    if len(saved) > 9:
        make_grid(saved[9:], os.path.join(QA_DIR, "qa_grid_2.png"), cols=3)
    print(f"[qa] Errors count: {len(console_errs)}")
    for e in console_errs:
        print("  ", e)


if __name__ == "__main__":
    main()
