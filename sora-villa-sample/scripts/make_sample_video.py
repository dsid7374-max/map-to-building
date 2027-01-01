#!/usr/bin/env python3
"""Renders a 16-second 1280x720 24fps H.264 MP4 sample tour with procedural stereo ambient WAV music."""
import http.server
import os
import socketserver
import subprocess
import threading
import numpy as np
import soundfile as sf
from playwright.sync_api import sync_playwright

DIST_DIR = "/home/antigravity/sora-villa-sample/dist"
OUT_DIR = "/home/antigravity/sora-villa-sample/qa"
CHROME_PATH = "/usr/bin/google-chrome"
WEBGL_ARGS = [
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
    "--no-sandbox",
]
DURATION = 16.0
FPS = 24
WIDTH, HEIGHT = 1280, 720


def synthesize_music(wav_path, duration=DURATION, sr=44100):
    t = np.linspace(0, duration, int(sr * duration), endpoint=False)
    # Warm coastal ambient pad chord progression (Fmaj7 -> Em7 -> Dm7 -> Cmaj7)
    chords = [
        [174.61, 220.00, 261.63, 329.63],
        [164.81, 196.00, 246.94, 293.66],
        [146.83, 174.61, 220.00, 261.63],
        [130.81, 196.00, 246.94, 329.63],
    ]
    left = np.zeros_like(t)
    right = np.zeros_like(t)
    seg = duration / len(chords)
    for ci, notes in enumerate(chords):
        mask = np.clip(1.0 - np.abs((t - (ci + 0.5) * seg) / (seg * 0.62)), 0.0, 1.0)
        env = mask * mask * (3 - 2 * mask)
        for ni, f in enumerate(notes):
            pan = 0.25 + 0.5 * (ni / max(1, len(notes) - 1))
            sig = (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * (f * 1.003) * t)) * env * 0.065
            left += sig * (1.0 - pan * 0.5)
            right += sig * (0.5 + pan * 0.5)

    # Gentle sparse harp-like arpeggio accents
    arp = [392.0, 440.0, 523.25, 329.63, 392.0, 523.25, 587.33, 440.0]
    for k, f in enumerate(arp):
        t0 = k * (duration / len(arp))
        dt = t - t0
        a_env = np.where(dt >= 0, np.exp(-dt * 2.1) * np.minimum(dt / 0.04, 1.0), 0.0)
        pluck = np.sin(2 * np.pi * f * np.maximum(dt, 0)) * a_env * 0.055
        left += pluck * (0.8 if k % 2 == 0 else 0.45)
        right += pluck * (0.45 if k % 2 == 0 else 0.8)

    # Subtle coastal ocean wash
    rng = np.random.default_rng(7)
    noise = rng.normal(0, 1, len(t))
    # Simple moving average low-pass
    kernel = np.ones(48) / 48.0
    wash = np.convolve(noise, kernel, mode="same")
    tide = 0.55 + 0.45 * np.sin(2 * np.pi * t / 8.0)
    left += wash * tide * 0.06
    right += np.roll(wash, 200) * tide * 0.06

    # Fade in/out cleanly
    fade = np.minimum(np.minimum(t / 0.8, (duration - t) / 1.2), 1.0)
    stereo = np.stack([left * fade, right * fade], axis=-1)
    peak = np.max(np.abs(stereo)) + 1e-6
    stereo = (stereo / peak) * 0.78
    sf.write(wav_path, stereo, sr)
    print(f"[video] Synthesized soundtrack: {wav_path}")


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIST_DIR, **kwargs)

    def log_message(self, format, *args):
        pass


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    wav_path = os.path.join(OUT_DIR, "soundtrack.wav")
    out_mp4 = os.path.join(OUT_DIR, "sora_villa_tour.mp4")
    synthesize_music(wav_path)

    httpd = socketserver.TCPServer(("127.0.0.1", 0), QuietHandler)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    total_frames = int(DURATION * FPS)
    cmd = [
        "ffmpeg", "-y",
        "-framerate", str(FPS),
        "-f", "image2pipe", "-vcodec", "png", "-i", "-",
        "-i", wav_path,
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-movflags", "+faststart",
        "-c:a", "aac", "-b:a", "192k", "-shortest",
        out_mp4,
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROME_PATH, args=WEBGL_ARGS)
            page = browser.new_page(viewport={"width": WIDTH, "height": HEIGHT})
            page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="domcontentloaded", timeout=60000)
            page.wait_for_function("() => window.__ready === true", timeout=60000)
            # Map 16s video over the 40s continuous tour spline, smoothly switching Day -> Evening -> Night
            last_mode = None
            for i in range(total_frames):
                t = i / float(FPS)
                frac = t / DURATION
                mode = "day" if frac < 0.42 else ("evening" if frac < 0.74 else "night")
                if mode != last_mode:
                    page.evaluate(f"() => window.setMode('{mode}')")
                    last_mode = mode
                tour_t = 5.0 + frac * 26.0
                page.evaluate(f"() => {{ window.setTourTime({tour_t:.4f}); window.openDrawerSample(true); window.renderFrame({t:.4f}); }}")
                png = page.screenshot(type="png", timeout=30000)
                proc.stdin.write(png)
                if (i + 1) % 60 == 0 or i + 1 == total_frames:
                    print(f"[video] {i + 1}/{total_frames} frames ({t:.1f}s, mode={mode})")
            browser.close()
    finally:
        if proc.stdin:
            proc.stdin.close()
        rc = proc.wait()
        httpd.shutdown()
        if rc != 0:
            raise RuntimeError(f"ffmpeg exited with code {rc}")
    print(f"[video] Done: {out_mp4} ({os.path.getsize(out_mp4)/1024:.0f} KB)")


if __name__ == "__main__":
    main()
