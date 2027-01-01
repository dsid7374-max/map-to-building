import * as THREE from 'three';

// Deterministic PRNG for repeatable procedural PBR textures
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function periodicNoise2D(size, freq, seed) {
  const rng = mulberry32(seed);
  const grid = new Float32Array(freq * freq);
  for (let i = 0; i < grid.length; i++) grid[i] = rng();
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const gy = (y / size) * freq;
    const y0 = Math.floor(gy) % freq;
    const y1 = (y0 + 1) % freq;
    const fy = gy - Math.floor(gy);
    const sy = fy * fy * (3 - 2 * fy);
    for (let x = 0; x < size; x++) {
      const gx = (x / size) * freq;
      const x0 = Math.floor(gx) % freq;
      const x1 = (x0 + 1) % freq;
      const fx = gx - Math.floor(gx);
      const sx = fx * fx * (3 - 2 * fx);
      const n00 = grid[y0 * freq + x0];
      const n10 = grid[y0 * freq + x1];
      const n01 = grid[y1 * freq + x0];
      const n11 = grid[y1 * freq + x1];
      const nx0 = n00 + (n10 - n00) * sx;
      const nx1 = n01 + (n11 - n01) * sx;
      out[y * size + x] = nx0 + (nx1 - nx0) * sy;
    }
  }
  return out;
}

function fbmPeriodic(size, seed, octaves = [4, 8, 16, 32]) {
  const out = new Float32Array(size * size);
  let amp = 0.5, norm = 0;
  for (let i = 0; i < octaves.length; i++) {
    const n = periodicNoise2D(size, octaves[i], seed + i * 97);
    for (let p = 0; p < out.length; p++) out[p] += n[p] * amp;
    norm += amp;
    amp *= 0.5;
  }
  for (let p = 0; p < out.length; p++) out[p] /= norm;
  return out;
}

function heightToNormalCanvas(heights, size, strength = 1.6) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      const len = Math.hypot(dx, dy, 1.0);
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      img.data[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      img.data[idx + 2] = Math.round(((1.0 / len) * 0.5 + 0.5) * 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function makeTex(canvas, isColor = true, repeat = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 4;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return tex;
}

export function createProceduralTextures() {
  const size = 256;

  // 1. Lime plaster (walls & ceilings) — warm crisp near-white
  const pFbm = fbmPeriodic(size, 11, [4, 8, 16, 32]);
  const pFine = periodicNoise2D(size, 64, 41);
  const pAlb = document.createElement('canvas');
  pAlb.width = pAlb.height = size;
  const pCtx = pAlb.getContext('2d');
  const pImg = pCtx.createImageData(size, size);
  const pH = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    const v = pFbm[i] * 0.72 + pFine[i] * 0.28;
    pH[i] = v;
    const shade = 236 + (v - 0.5) * 16;
    pImg.data[i * 4] = Math.min(255, shade + 2);
    pImg.data[i * 4 + 1] = Math.min(255, shade - 1);
    pImg.data[i * 4 + 2] = Math.min(255, shade - 6);
    pImg.data[i * 4 + 3] = 255;
  }
  pCtx.putImageData(pImg, 0, 0);
  const plaster = {
    map: makeTex(pAlb, true),
    normalMap: makeTex(heightToNormalCanvas(pH, size, 0.9), false),
  };

  // 2. Honed travertine tile (living, gallery, kitchen, bath) — 2x2 tiles per UV repeat (1.2 m)
  const tFbm = fbmPeriodic(size, 23, [4, 8, 16, 32]);
  const tAlb = document.createElement('canvas');
  const tRgh = document.createElement('canvas');
  tAlb.width = tAlb.height = tRgh.width = tRgh.height = size;
  const tCtx = tAlb.getContext('2d');
  const rCtx = tRgh.getContext('2d');
  const tImg = tCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const tH = new Float32Array(size * size);
  const rngT = mulberry32(71);
  const tileTint = [rngT() * 10 - 5, rngT() * 10 - 5, rngT() * 10 - 5, rngT() * 10 - 5];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const gx = x % 128, gy = y % 128;
      const grout = gx < 2 || gy < 2;
      const tid = Math.floor(y / 128) * 2 + Math.floor(x / 128);
      const vein = Math.sin((y / size) * Math.PI * 10 + tFbm[i] * 5.0) * 0.5 + 0.5;
      const v = tFbm[i] * 0.65 + vein * 0.35;
      tH[i] = grout ? 0.1 : 0.6 + v * 0.3;
      if (grout) {
        tImg.data[i * 4] = 178;
        tImg.data[i * 4 + 1] = 169;
        tImg.data[i * 4 + 2] = 156;
        rImg.data[i * 4] = rImg.data[i * 4 + 1] = rImg.data[i * 4 + 2] = 225;
      } else {
        const dt = tileTint[tid];
        tImg.data[i * 4] = 216 + (v - 0.5) * 26 + dt;
        tImg.data[i * 4 + 1] = 205 + (v - 0.5) * 24 + dt * 0.9;
        tImg.data[i * 4 + 2] = 189 + (v - 0.5) * 22 + dt * 0.7;
        const rr = 82 + (1.0 - v) * 58;
        rImg.data[i * 4] = rImg.data[i * 4 + 1] = rImg.data[i * 4 + 2] = rr;
      }
      tImg.data[i * 4 + 3] = rImg.data[i * 4 + 3] = 255;
    }
  }
  tCtx.putImageData(tImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const travertine = {
    map: makeTex(tAlb, true),
    roughnessMap: makeTex(tRgh, false),
    normalMap: makeTex(heightToNormalCanvas(tH, size, 1.4), false),
  };

  // 3. Natural teak / oak wood plank (bedroom, dining, cabinetry)
  const wFbm = fbmPeriodic(size, 57, [4, 8, 16, 32]);
  const wAlb = document.createElement('canvas');
  wAlb.width = wAlb.height = size;
  const wCtx = wAlb.getContext('2d');
  const wImg = wCtx.createImageData(size, size);
  const wH = new Float32Array(size * size);
  const rngW = mulberry32(93);
  const plankCount = 8;
  const plankH = size / plankCount;
  const plankShifts = Array.from({ length: plankCount }, () => (rngW() - 0.5) * 24);
  for (let y = 0; y < size; y++) {
    const pid = Math.floor(y / plankH);
    const localY = y % plankH;
    const seamY = localY < 1.5;
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const stagger = (pid * 89) % size;
      const seamX = ((x + stagger) % size) < 1.5;
      const seam = seamY || seamX;
      const grain = Math.sin((y / plankH) * Math.PI * 4.5 + wFbm[i] * 7.0 + Math.sin(x / 22) * 0.6) * 0.5 + 0.5;
      const s = plankShifts[pid];
      wH[i] = seam ? 0.1 : 0.55 + grain * 0.35;
      if (seam) {
        wImg.data[i * 4] = 88;
        wImg.data[i * 4 + 1] = 63;
        wImg.data[i * 4 + 2] = 43;
      } else {
        wImg.data[i * 4] = Math.min(255, Math.max(0, 162 + (grain - 0.5) * 34 + s));
        wImg.data[i * 4 + 1] = Math.min(255, Math.max(0, 121 + (grain - 0.5) * 26 + s * 0.78));
        wImg.data[i * 4 + 2] = Math.min(255, Math.max(0, 84 + (grain - 0.5) * 18 + s * 0.55));
      }
      wImg.data[i * 4 + 3] = 255;
    }
  }
  wCtx.putImageData(wImg, 0, 0);
  const oak = {
    map: makeTex(wAlb, true),
    normalMap: makeTex(heightToNormalCanvas(wH, size, 1.3), false),
  };

  // 4. Exterior limestone terrace pavers
  const dFbm = fbmPeriodic(size, 109, [4, 8, 16, 32]);
  const dAlb = document.createElement('canvas');
  dAlb.width = dAlb.height = size;
  const dCtx = dAlb.getContext('2d');
  const dImg = dCtx.createImageData(size, size);
  const dH = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const seam = (x % 64 < 2) || (y % 64 < 2);
      const v = dFbm[i];
      dH[i] = seam ? 0.12 : 0.65 + v * 0.25;
      if (seam) {
        dImg.data[i * 4] = 152;
        dImg.data[i * 4 + 1] = 142;
        dImg.data[i * 4 + 2] = 128;
      } else {
        dImg.data[i * 4] = 204 + (v - 0.5) * 28;
        dImg.data[i * 4 + 1] = 191 + (v - 0.5) * 26;
        dImg.data[i * 4 + 2] = 171 + (v - 0.5) * 24;
      }
      dImg.data[i * 4 + 3] = 255;
    }
  }
  dCtx.putImageData(dImg, 0, 0);
  const deck = {
    map: makeTex(dAlb, true),
    normalMap: makeTex(heightToNormalCanvas(dH, size, 1.7), false),
  };

  // 5. Woven boucle / linen fabric texture
  const fAlb = document.createElement('canvas');
  fAlb.width = fAlb.height = 128;
  const fCtx = fAlb.getContext('2d');
  const fImg = fCtx.createImageData(128, 128);
  const fH = new Float32Array(128 * 128);
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const i = y * 128 + x;
      const weave = ((Math.sin(x * 1.4) + Math.sin(y * 1.4)) * 0.25 + 0.5) * 0.7 + ((x + y) % 4 === 0 ? 0.3 : 0.0);
      fH[i] = weave;
      const c = 224 + (weave - 0.5) * 28;
      fImg.data[i * 4] = c;
      fImg.data[i * 4 + 1] = c - 4;
      fImg.data[i * 4 + 2] = c - 12;
      fImg.data[i * 4 + 3] = 255;
    }
  }
  fCtx.putImageData(fImg, 0, 0);
  const fabric = {
    map: makeTex(fAlb, true, 3),
    normalMap: makeTex(heightToNormalCanvas(fH, 128, 1.1), false, 3),
  };

  // 6. Pool aqua mosaic tile
  const mAlb = document.createElement('canvas');
  mAlb.width = mAlb.height = 128;
  const mCtx = mAlb.getContext('2d');
  const rngM = mulberry32(211);
  mCtx.fillStyle = '#cde4e8';
  mCtx.fillRect(0, 0, 128, 128);
  for (let gy = 0; gy < 8; gy++) {
    for (let gx = 0; gx < 8; gx++) {
      const shade = Math.round(rngM() * 26);
      mCtx.fillStyle = `rgb(${56 + shade}, ${148 + shade}, ${170 + Math.round(shade * 0.7)})`;
      mCtx.fillRect(gx * 16 + 1, gy * 16 + 1, 14, 14);
    }
  }
  const poolMosaic = makeTex(mAlb, true, 4);

  // 7. Original procedural abstract coastal wall artworks (no external assets)
  function makeArt(palette, seed) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 320;
    const ctx = c.getContext('2d');
    const r = mulberry32(seed);
    ctx.fillStyle = palette[0];
    ctx.fillRect(0, 0, 256, 320);
    // Warm sunlit horizon arch motif
    ctx.fillStyle = palette[1];
    ctx.beginPath();
    ctx.arc(128, 175, 86, Math.PI, 0);
    ctx.lineTo(214, 285);
    ctx.lineTo(42, 285);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = palette[2];
    ctx.beginPath();
    ctx.arc(138, 132, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = palette[3];
    ctx.lineWidth = 4;
    for (let k = 0; k < 5; k++) {
      ctx.beginPath();
      const yy = 212 + k * 14;
      ctx.moveTo(42, yy);
      ctx.bezierCurveTo(100, yy - 8 + r() * 16, 155, yy + 8 - r() * 16, 214, yy);
      ctx.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  const artLiving = makeArt(['#efe7da', '#c8805c', '#e6b88a', '#2e4a52'], 301);
  const artBed = makeArt(['#e9e3d8', '#7d9ca0', '#d8b78b', '#413a33'], 401);
  const artGallery = makeArt(['#ebe4d6', '#314c54', '#c97e57', '#e6dcc8'], 501);

  return { plaster, travertine, oak, deck, fabric, poolMosaic, artLiving, artBed, artGallery };
}
