import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import './styles.css';
import plan from './plan.json';
import { createProceduralTextures } from './textures.js';
import { createSkyDome, applyRgbMLightmapDecode } from './shaders.js';
import { buildFurnitureAndFixtures } from './furniture.js';
import { buildExteriorAndStreet } from './exterior.js';
import { VillaAudio } from './audio.js';

// Vite inlines these as data URIs when vite-plugin-singlefile builds
import shellUrl from '../public/assets/shell.glb?url';
import lmDayUrl from '../public/assets/lm_day.png?url';
import lmEveningUrl from '../public/assets/lm_evening.png?url';
import lmNightUrl from '../public/assets/lm_night.png?url';

const EYE_HEIGHT = 1.6;
const PLAYER_RADIUS = 0.28;
const LM_RANGE = 4.5;

const MODE_PRESETS = {
  day: {
    sunDir: new THREE.Vector3(0.42, 0.62, -0.66).normalize(),
    sunColor: '#fff6e8',
    sunIntensity: 2.3,
    hemiSky: '#c7dff5',
    hemiGround: '#e8d8c2',
    hemiIntensity: 0.9,
    envGain: 0.78,
    lmIntensity: 0.65,
    exposure: 0.98,
    fogColor: '#cfe2f0',
    fogNear: 55,
    fogFar: 290,
    skyZenith: '#376eb2',
    skyHorizon: '#d9e8f5',
    skyGround: '#a7b0b4',
    cloudColor: '#ffffff',
    cloudOpacity: 0.42,
    stars: 0.0,
    lampGlow: 0.35,
    streetGlow: 0.08,
    windowGlow: 0.0,
    poolGlow: 0.0,
    wallTint: '#ffffff',
    interiorLights: 10.5,
  },
  evening: {
    sunDir: new THREE.Vector3(0.68, 0.21, -0.70).normalize(),
    sunColor: '#ffc594',
    sunIntensity: 1.65,
    hemiSky: '#bca8c9',
    hemiGround: '#a6856e',
    hemiIntensity: 0.68,
    envGain: 0.56,
    lmIntensity: 0.95,
    exposure: 1.05,
    fogColor: '#c9a392',
    fogNear: 48,
    fogFar: 260,
    skyZenith: '#38466e',
    skyHorizon: '#e5a47f',
    skyGround: '#6e5c58',
    cloudColor: '#f0b899',
    cloudOpacity: 0.48,
    stars: 0.12,
    lampGlow: 2.3,
    streetGlow: 1.8,
    windowGlow: 0.78,
    poolGlow: 0.68,
    wallTint: '#f7f3ee',
    interiorLights: 13.0,
  },
  night: {
    sunDir: new THREE.Vector3(-0.35, 0.56, -0.74).normalize(),
    sunColor: '#9ab4e8',
    sunIntensity: 0.4,
    hemiSky: '#374c78',
    hemiGround: '#3d342c',
    hemiIntensity: 0.45,
    envGain: 0.28,
    lmIntensity: 1.12,
    exposure: 1.10,
    fogColor: '#131d2f',
    fogNear: 42,
    fogFar: 240,
    skyZenith: '#0a1224',
    skyHorizon: '#1f3052',
    skyGround: '#0f131b',
    cloudColor: '#2a3a58',
    cloudOpacity: 0.22,
    stars: 1.0,
    lampGlow: 3.6,
    streetGlow: 3.2,
    windowGlow: 1.9,
    poolGlow: 1.3,
    wallTint: '#f2f0ec',
    interiorLights: 16.0,
  },
};

function pointInPolygon(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1];
    const xj = poly[j][0], zj = poly[j][1];
    const intersect = (zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function getRoomAt(x, z) {
  for (const r of plan.rooms) {
    if (r.id === 'street') continue;
    if (pointInPolygon(x, z, r.polygon)) return r;
  }
  return plan.rooms.find((r) => r.id === 'street');
}

function resolveCollisions(nx, nz, r = PLAYER_RADIUS) {
  let x = THREE.MathUtils.clamp(nx, -32, 32);
  let z = THREE.MathUtils.clamp(nz, -11.3, 22.0);

  // Walls (skip ground-level door openings!)
  for (const w of plan.walls) {
    const [sx, sz] = w.start;
    const [ex, ez] = w.end;
    const dx = ex - sx, dz = ez - sz;
    const len = Math.hypot(dx, dz);
    const ux = dx / len, uz = dz / len;
    const ops = w.openings
      .filter((o) => o.type === 'door' && o.sillHeight <= 0.05)
      .sort((a, b) => a.offset - b.offset);

    const solidSegs = [];
    let cur = 0;
    for (const op of ops) {
      if (op.offset > cur + 0.01) solidSegs.push([cur, op.offset]);
      cur = op.offset + op.width;
    }
    if (cur < len - 0.01) solidSegs.push([cur, len]);

    const halfT = w.thickness * 0.5 + r;
    for (const [a, b] of solidSegs) {
      const ax = sx + ux * a, az = sz + uz * a;
      const bx = sx + ux * b, bz = sz + uz * b;
      const abx = bx - ax, abz = bz - az;
      const t = THREE.MathUtils.clamp(((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz), 0, 1);
      const cx = ax + abx * t, cz = az + abz * t;
      const ddx = x - cx, ddz = z - cz;
      const dist = Math.hypot(ddx, ddz);
      if (dist < halfT && dist > 1e-5) {
        const push = halfT - dist;
        x += (ddx / dist) * push;
        z += (ddz / dist) * push;
      }
    }
  }

  // Solid furniture & pool AABBs
  for (const c of plan.colliders) {
    const minX = c.xMin - r, maxX = c.xMax + r;
    const minZ = c.zMin - r, maxZ = c.zMax + r;
    if (x > minX && x < maxX && z > minZ && z < maxZ) {
      const dl = Math.abs(x - minX), dr = Math.abs(maxX - x);
      const dt = Math.abs(z - minZ), db = Math.abs(maxZ - z);
      const m = Math.min(dl, dr, dt, db);
      if (m === dl) x = minX;
      else if (m === dr) x = maxX;
      else if (m === dt) z = minZ;
      else z = maxZ;
    }
  }

  return [x, z];
}

async function init() {
  const loaderFill = document.getElementById('loader-fill');
  const setProgress = (p) => { if (loaderFill) loaderFill.style.width = `${p}%`; };

  const canvas = document.getElementById('scene-canvas');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    preserveDrawingBuffer: true, // clean headless screenshots & snapshots
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#cfe2f0', 55, 290);

  const initAspect = window.innerWidth / window.innerHeight;
  const camera = new THREE.PerspectiveCamera(initAspect < 1 ? 76 : 58, initAspect, 0.1, 420);
  const startView = plan.viewpoints.find((v) => v.id === 'gallery');
  camera.position.set(...startView.pos);
  let yaw = 0, pitch = 0;
  const setLookAt = (targetArr) => {
    const dir = new THREE.Vector3(...targetArr).sub(camera.position).normalize();
    yaw = Math.atan2(-dir.x, -dir.z);
    pitch = Math.asin(THREE.MathUtils.clamp(dir.y, -0.95, 0.95));
  };
  setLookAt(startView.lookAt);

  // Sky dome
  const sky = createSkyDome();
  scene.add(sky.mesh);

  // Lighting rig (1 live directional sun + hemi + subtle evening/night practical point fills)
  const sunLight = new THREE.DirectionalLight('#fff6e8', 2.35);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 70;
  const sh = 18;
  sunLight.shadow.camera.left = -sh;
  sunLight.shadow.camera.right = sh;
  sunLight.shadow.camera.top = sh;
  sunLight.shadow.camera.bottom = -sh;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight('#a8cbe8', '#d8c9b4', 0.42);
  scene.add(hemiLight);

  const practicalLights = [];
  for (const [lx, ly, lz, dist] of [
    [0.2, 3.0, -1.6, 14],
    [-3.7, 2.45, 2.35, 11],
    [-4.7, 3.0, -2.5, 11],
    [0.4, 2.6, 3.8, 10],
    [5.3, 2.5, -2.5, 10],
    [5.2, 2.5, 3.6, 9],
  ]) {
    const pl = new THREE.PointLight('#fff0d8', 0, dist, 1.3);
    pl.position.set(lx, ly, lz);
    scene.add(pl);
    practicalLights.push(pl);
  }

  setProgress(35);
  const tex = createProceduralTextures();

  // Decode base64 data URIs directly with zero fetch() calls (prevents CSP "Failed to fetch" in mobile WebViews)
  function dataUriToArrayBuffer(uri) {
    const commaIdx = uri.indexOf(',');
    const bin = atob(uri.slice(commaIdx + 1));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  // Load baked RGBM GI lightmaps (channel = 1, flipY = false!)
  const loadLm = (url) =>
    new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => {
        const t = new THREE.Texture(img);
        t.flipY = false;
        t.channel = 1; // Critical Three.js r152+ rule!
        t.colorSpace = THREE.NoColorSpace; // Raw RGBM linear data
        t.wrapS = THREE.ClampToEdgeWrapping;
        t.wrapT = THREE.ClampToEdgeWrapping;
        t.generateMipmaps = false;
        t.minFilter = THREE.LinearFilter;
        t.magFilter = THREE.LinearFilter;
        t.needsUpdate = true;
        res(t);
      };
      img.onerror = (e) => rej(new Error(`Lightmap image decode failed: ${e?.type || 'error'}`));
      img.src = url;
    });

  const gltfLoader = new GLTFLoader();
  const loadGlb = (url) =>
    new Promise((res, rej) => {
      if (url.startsWith('data:')) {
        try {
          const buf = dataUriToArrayBuffer(url);
          gltfLoader.parse(buf, '', res, rej);
        } catch (err) {
          rej(err);
        }
      } else {
        gltfLoader.load(url, res, undefined, rej);
      }
    });

  const [gltf, lmDay, lmEvening, lmNight] = await Promise.all([
    loadGlb(shellUrl),
    loadLm(lmDayUrl),
    loadLm(lmEveningUrl),
    loadLm(lmNightUrl),
  ]);
  const lightmaps = { day: lmDay, evening: lmEvening, night: lmNight };
  setProgress(70);

  // Bind procedural PBR textures + UV1 RGBM baked GI lightmaps to exported Blender shell
  const shellMats = [];
  gltf.scene.traverse((child) => {
    if (!child.isMesh) return;
    child.castShadow = true;
    child.receiveShadow = true;
    const origName = child.material?.name || child.name || '';
    const hasUv1 = !!child.geometry.attributes.uv1;
    let mat;
    if (origName.includes('travertine') || child.name.includes('travertine')) {
      mat = new THREE.MeshStandardMaterial({
        map: tex.travertine.map,
        roughnessMap: tex.travertine.roughnessMap,
        normalMap: tex.travertine.normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughness: 0.48,
        metalness: 0.03,
      });
    } else if (origName.includes('oak') || child.name.includes('floor_dining') || child.name.includes('floor_bedroom')) {
      mat = new THREE.MeshStandardMaterial({
        map: tex.oak.map,
        normalMap: tex.oak.normalMap,
        normalScale: new THREE.Vector2(0.6, 0.6),
        roughness: 0.52,
        metalness: 0.03,
      });
    } else if (origName.includes('deck') || child.name.includes('deck_')) {
      mat = new THREE.MeshStandardMaterial({
        map: tex.deck.map,
        normalMap: tex.deck.normalMap,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughness: 0.78,
      });
    } else if (origName.includes('ceiling') || child.name.includes('roof_')) {
      mat = new THREE.MeshStandardMaterial({
        map: tex.plaster.map,
        color: '#f7f4ee',
        roughness: 0.92,
      });
    } else {
      mat = new THREE.MeshStandardMaterial({
        map: tex.plaster.map,
        normalMap: tex.plaster.normalMap,
        normalScale: new THREE.Vector2(0.35, 0.35),
        color: '#f4f0e8',
        roughness: 0.88,
      });
    }

    if (hasUv1) {
      mat.lightMap = lmDay;
      mat.lightMapIntensity = MODE_PRESETS.day.lmIntensity;
      applyRgbMLightmapDecode(mat, LM_RANGE);
    }
    child.material = mat;
    shellMats.push(mat);
  });
  scene.add(gltf.scene);

  // Furniture, interactive drawers/doors/fridge, and exterior coastal street
  const { interactables, emissiveFixtures } = buildFurnitureAndFixtures(scene, tex);
  const { waterUniforms, nightWindowMats, streetLampMats } = buildExteriorAndStreet(scene, tex, plan);
  setProgress(88);

  // PMREMGenerator scene environment from procedural sky per mode
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envCache = {};
  function getEnvForMode(mode) {
    if (envCache[mode]) return envCache[mode];
    const p = MODE_PRESETS[mode];
    const envScene = new THREE.Scene();
    const envSky = createSkyDome();
    envSky.uniforms.uSunDir.value.copy(p.sunDir);
    envSky.uniforms.uZenith.value.set(p.skyZenith);
    envSky.uniforms.uHorizon.value.set(p.skyHorizon);
    envSky.uniforms.uGround.value.set(p.skyGround);
    envSky.uniforms.uSunColor.value.set(p.sunColor);
    envSky.uniforms.uCloudColor.value.set(p.cloudColor);
    envSky.uniforms.uCloudOpacity.value = p.cloudOpacity;
    envSky.uniforms.uStarIntensity.value = p.stars;
    envScene.add(envSky.mesh);
    const rt = pmrem.fromScene(envScene, 0.035);
    envCache[mode] = rt.texture;
    return rt.texture;
  }

  let currentMode = 'day';
  function applyMode(mode) {
    if (!MODE_PRESETS[mode]) return;
    currentMode = mode;
    const p = MODE_PRESETS[mode];
    sunLight.position.copy(p.sunDir).multiplyScalar(32);
    sunLight.color.set(p.sunColor);
    sunLight.intensity = p.sunIntensity;
    hemiLight.color.set(p.hemiSky);
    hemiLight.groundColor.set(p.hemiGround);
    hemiLight.intensity = p.hemiIntensity;
    practicalLights.forEach((pl) => { pl.intensity = p.interiorLights; });
    renderer.toneMappingExposure = p.exposure;
    scene.fog.color.set(p.fogColor);
    scene.fog.near = p.fogNear;
    scene.fog.far = p.fogFar;
    scene.environment = getEnvForMode(mode);
    scene.environmentIntensity = p.envGain;

    sky.uniforms.uSunDir.value.copy(p.sunDir);
    sky.uniforms.uZenith.value.set(p.skyZenith);
    sky.uniforms.uHorizon.value.set(p.skyHorizon);
    sky.uniforms.uGround.value.set(p.skyGround);
    sky.uniforms.uSunColor.value.set(p.sunColor);
    sky.uniforms.uCloudColor.value.set(p.cloudColor);
    sky.uniforms.uCloudOpacity.value = p.cloudOpacity;
    sky.uniforms.uStarIntensity.value = p.stars;

    shellMats.forEach((m) => {
      if (m.lightMap) {
        m.lightMap = lightmaps[mode];
        m.lightMapIntensity = p.lmIntensity;
      }
      if (m.color && m.roughness > 0.8) {
        m.color.set(p.wallTint);
      }
    });
    emissiveFixtures.forEach((em) => { em.emissiveIntensity = p.lampGlow; });
    streetLampMats.forEach((sm) => { sm.emissiveIntensity = p.streetGlow; });
    nightWindowMats.forEach((wm) => { wm.emissiveIntensity = p.windowGlow; });
    waterUniforms.forEach((wu) => {
      wu.uSunDir.value.copy(p.sunDir);
      wu.uSunColor.value.set(p.sunColor);
      wu.uSkyColor.value.set(p.skyHorizon);
      wu.uNightGlow.value = p.poolGlow;
    });

    document.querySelectorAll('.mode-pill button').forEach((b) => {
      b.classList.toggle('active', b.dataset.mode === mode);
    });
  }
  applyMode('day');

  // ── HUD, AUDIO, NAVIGATION & MINIMAP ──────────────────────────────────────
  const audio = new VillaAudio();
  const roomBadge = document.getElementById('room-badge');
  const tooltip = document.getElementById('hover-tooltip');
  const hint = document.getElementById('controls-hint');
  const placesDrawer = document.getElementById('places-drawer');
  const placesList = document.getElementById('places-list');
  const planModal = document.getElementById('plan-modal');
  const minimapCanvas = document.getElementById('minimap-canvas');
  const btnTour = document.getElementById('btn-tour');
  const icoPlay = document.getElementById('ico-play');
  const icoPause = document.getElementById('ico-pause');

  let walkTarget = null;
  let tourActive = false;
  let tourTime = 0;

  // Build One-Take Tour spline from plan.json
  const tourPosCurve = new THREE.CatmullRomCurve3(plan.tourPath.map((s) => new THREE.Vector3(...s.pos)), false, 'catmullrom', 0.45);
  const tourLookCurve = new THREE.CatmullRomCurve3(plan.tourPath.map((s) => new THREE.Vector3(...s.lookAt)), false, 'catmullrom', 0.45);
  const TOUR_DURATION = 40.0;

  function setTour(active) {
    tourActive = active;
    btnTour.classList.toggle('active', active);
    icoPlay.style.display = active ? 'none' : '';
    icoPause.style.display = active ? '' : 'none';
    if (active) walkTarget = null;
  }

  function jumpToViewpoint(vp) {
    setTour(false);
    walkTarget = null;
    camera.position.set(...vp.pos);
    setLookAt(vp.lookAt);
    updateRoomHUD();
  }

  // Populate Places drawer grouped by floor
  const groups = ['Ground floor', 'Outside'];
  groups.forEach((gName) => {
    const title = document.createElement('div');
    title.className = 'places-group-title';
    title.textContent = gName;
    placesList.appendChild(title);
    const grid = document.createElement('div');
    grid.className = 'places-grid';
    plan.viewpoints
      .filter((v) => v.group === gName)
      .forEach((vp) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'place-item';
        btn.textContent = vp.name;
        btn.addEventListener('click', () => {
          jumpToViewpoint(vp);
          placesDrawer.hidden = true;
        });
        grid.appendChild(btn);
      });
    placesList.appendChild(grid);
  });

  // Minimap draw + click-to-go
  const mapBounds = { xMin: -9.5, xMax: 9.5, zMin: -12.0, zMax: 9.0 };
  function drawMinimap() {
    if (planModal.hidden) return;
    const ctx = minimapCanvas.getContext('2d');
    const W = minimapCanvas.width, H = minimapCanvas.height;
    const sx = (x) => ((x - mapBounds.xMin) / (mapBounds.xMax - mapBounds.xMin)) * W;
    const sz = (z) => ((z - mapBounds.zMin) / (mapBounds.zMax - mapBounds.zMin)) * H;

    ctx.fillStyle = '#f7f4ee';
    ctx.fillRect(0, 0, W, H);

    // Terrace & pool
    const td = plan.exterior.terraceDeck;
    ctx.fillStyle = '#e6dccd';
    ctx.fillRect(sx(td.xMin), sz(td.zMin), sx(td.xMax) - sx(td.xMin), sz(td.zMax) - sz(td.zMin));
    const pl = plan.exterior.pool;
    ctx.fillStyle = '#73becc';
    ctx.fillRect(sx(pl.xMin), sz(pl.zMin), sx(pl.xMax) - sx(pl.xMin), sz(pl.zMax) - sz(pl.zMin));

    // Rooms
    for (const r of plan.rooms) {
      if (r.floorId !== 'ground') continue;
      ctx.beginPath();
      r.polygon.forEach(([px, pz], i) => (i === 0 ? ctx.moveTo(sx(px), sz(pz)) : ctx.lineTo(sx(px), sz(pz))));
      ctx.closePath();
      ctx.fillStyle = r.floorMaterial === 'oak' ? '#e5d4bc' : '#efe9df';
      ctx.fill();
    }

    // Walls
    ctx.lineCap = 'square';
    for (const w of plan.walls) {
      ctx.strokeStyle = '#2d2a26';
      ctx.lineWidth = Math.max(4, w.thickness * 26);
      ctx.beginPath();
      ctx.moveTo(sx(w.start[0]), sz(w.start[1]));
      ctx.lineTo(sx(w.end[0]), sz(w.end[1]));
      ctx.stroke();
      for (const op of w.openings) {
        const dx = w.end[0] - w.start[0], dz = w.end[1] - w.start[1];
        const l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
        ctx.strokeStyle = op.type === 'window' ? '#63a6b2' : '#c2714f';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(sx(w.start[0] + ux * op.offset), sz(w.start[1] + uz * op.offset));
        ctx.lineTo(sx(w.start[0] + ux * (op.offset + op.width)), sz(w.start[1] + uz * (op.offset + op.width)));
        ctx.stroke();
      }
    }

    // Labels
    ctx.fillStyle = '#3a342c';
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const r of plan.rooms) {
      if (r.floorId === 'ground' || r.id === 'terrace') {
        ctx.fillText(r.name, sx(r.labelPos[0]), sz(r.labelPos[1]));
      }
    }

    // Player dot & facing direction cone
    const px = sx(camera.position.x), pz = sz(camera.position.z);
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const ang = Math.atan2(fz, fx);
    ctx.fillStyle = 'rgba(184, 100, 67, 0.28)';
    ctx.beginPath();
    ctx.moveTo(px, pz);
    ctx.arc(px, pz, 34, ang - 0.5, ang + 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#b86443';
    ctx.beginPath();
    ctx.arc(px, pz, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  minimapCanvas.addEventListener('click', (e) => {
    const rect = minimapCanvas.getBoundingClientRect();
    const u = (e.clientX - rect.left) / rect.width;
    const v = (e.clientY - rect.top) / rect.height;
    const wx = mapBounds.xMin + u * (mapBounds.xMax - mapBounds.xMin);
    const wz = mapBounds.zMin + v * (mapBounds.zMax - mapBounds.zMin);
    const [cx, cz] = resolveCollisions(wx, wz);
    setTour(false);
    walkTarget = null;
    camera.position.set(cx, EYE_HEIGHT, cz);
    updateRoomHUD();
    planModal.hidden = true;
  });

  // Wire HUD buttons
  document.querySelectorAll('.mode-pill button').forEach((b) =>
    b.addEventListener('click', () => applyMode(b.dataset.mode))
  );
  btnTour.addEventListener('click', () => setTour(!tourActive));
  document.getElementById('btn-sound').addEventListener('click', () => {
    const on = audio.toggle();
    document.getElementById('ico-sound-on').style.display = on ? '' : 'none';
    document.getElementById('ico-sound-off').style.display = on ? 'none' : '';
  });
  document.getElementById('btn-places').addEventListener('click', () => {
    placesDrawer.hidden = !placesDrawer.hidden;
  });
  document.getElementById('close-places').addEventListener('click', () => {
    placesDrawer.hidden = true;
  });
  document.getElementById('btn-plan').addEventListener('click', () => {
    planModal.hidden = false;
    drawMinimap();
  });
  document.getElementById('close-plan').addEventListener('click', () => {
    planModal.hidden = true;
  });
  planModal.addEventListener('click', (e) => {
    if (e.target === planModal) planModal.hidden = true;
  });
  document.getElementById('btn-fullscreen').addEventListener('click', () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
    else document.exitFullscreen?.();
  });

  // Raycast interactive cabinetry / doors + floor click-to-walk
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const interactMeshes = interactables.flatMap((it) => it.hitMeshes);
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  let isDragging = false, dragDist = 0, lastX = 0, lastY = 0;
  let hoveredItem = null;
  const keys = new Set();

  function dismissHint() {
    hint.classList.add('hidden');
  }

  function updateHover(clientX, clientY) {
    pointerNdc.x = (clientX / window.innerWidth) * 2 - 1;
    pointerNdc.y = -(clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(interactMeshes, false);
    if (hits.length && hits[0].distance < 7.0) {
      hoveredItem = hits[0].object.userData.interactable;
      tooltip.textContent = hoveredItem.open ? hoveredItem.labelClose : hoveredItem.labelOpen;
      tooltip.style.left = `${clientX}px`;
      tooltip.style.top = `${clientY}px`;
      tooltip.hidden = false;
      canvas.classList.add('pointer-interact');
    } else {
      hoveredItem = null;
      tooltip.hidden = true;
      canvas.classList.remove('pointer-interact');
    }
  }

  canvas.addEventListener('pointerdown', (e) => {
    isDragging = true;
    dragDist = 0;
    lastX = e.clientX;
    lastY = e.clientY;
    dismissHint();
  });

  window.addEventListener('pointermove', (e) => {
    if (isDragging) {
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      dragDist += Math.hypot(dx, dy);
      lastX = e.clientX; lastY = e.clientY;
      if (dragDist > 3) {
        setTour(false);
        yaw -= dx * 0.0042;
        pitch = THREE.MathUtils.clamp(pitch - dy * 0.0038, -1.25, 1.25);
        renderer.setPixelRatio(1.0); // Dynamic resolution while rotating
      }
    }
    updateHover(e.clientX, e.clientY);
  });

  window.addEventListener('pointerup', (e) => {
    if (!isDragging) return;
    isDragging = false;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    if (dragDist < 6) {
      updateHover(e.clientX, e.clientY);
      if (hoveredItem) {
        hoveredItem.open = !hoveredItem.open;
        audio.playCabinet(hoveredItem.open);
      } else {
        // Click/tap floor to walk smoothly
        pointerNdc.x = (e.clientX / window.innerWidth) * 2 - 1;
        pointerNdc.y = -(e.clientY / window.innerHeight) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        const pt = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(floorPlane, pt)) {
          if (pt.distanceTo(camera.position) < 22) {
            const [cx, cz] = resolveCollisions(pt.x, pt.z);
            setTour(false);
            walkTarget = new THREE.Vector3(cx, EYE_HEIGHT, cz);
          }
        }
      }
    }
  });

  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      dismissHint();
      setTour(false);
      walkTarget = null;
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  window.addEventListener('resize', () => {
    const aspect = window.innerWidth / window.innerHeight;
    camera.aspect = aspect;
    camera.fov = aspect < 1 ? 76 : 58;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  function updateRoomHUD() {
    const r = getRoomAt(camera.position.x, camera.position.z);
    if (r) {
      roomBadge.textContent = r.name;
      audio.setOutdoorMix(r.floorId === 'outside' ? 1.0 : 0.0);
    }
    return r;
  }

  function applyCameraEuler() {
    camera.rotation.order = 'YXZ';
    camera.rotation.y = yaw;
    camera.rotation.x = pitch;
    camera.rotation.z = 0;
  }

  // Main render step (also exposed deterministically for headless QA & video capture!)
  let manualMode = false;
  function stepFrame(dt, elapsed) {
    sky.uniforms.uTime.value = elapsed;
    waterUniforms.forEach((wu) => { wu.uTime.value = elapsed; });
    interactables.forEach((it) => it.update(dt));

    if (tourActive && !manualMode) {
      tourTime = (tourTime + dt) % TOUR_DURATION;
      const u = tourTime / TOUR_DURATION;
      const p = tourPosCurve.getPointAt(u);
      const lk = tourLookCurve.getPointAt(u);
      camera.position.copy(p);
      setLookAt([lk.x, lk.y, lk.z]);
    } else if (!manualMode) {
      const prevX = camera.position.x, prevZ = camera.position.z;
      const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const move = new THREE.Vector3();
      if (keys.has('KeyW') || keys.has('ArrowUp')) move.add(fwd);
      if (keys.has('KeyS') || keys.has('ArrowDown')) move.sub(fwd);
      if (keys.has('KeyD') || keys.has('ArrowRight')) move.add(right);
      if (keys.has('KeyA') || keys.has('ArrowLeft')) move.sub(right);

      if (move.lengthSq() > 0) {
        move.normalize().multiplyScalar(3.4 * dt);
        const [cx, cz] = resolveCollisions(camera.position.x + move.x, camera.position.z + move.z);
        camera.position.x = cx;
        camera.position.z = cz;
        camera.position.y = EYE_HEIGHT;
      } else if (walkTarget) {
        const to = new THREE.Vector3().subVectors(walkTarget, camera.position);
        to.y = 0;
        const dist = to.length();
        if (dist < 0.08) {
          walkTarget = null;
        } else {
          const step = Math.min(dist, 3.6 * dt);
          to.normalize().multiplyScalar(step);
          const [cx, cz] = resolveCollisions(camera.position.x + to.x, camera.position.z + to.z);
          camera.position.x = cx;
          camera.position.z = cz;
          camera.position.y = EYE_HEIGHT;
        }
      }
      const walked = Math.hypot(camera.position.x - prevX, camera.position.z - prevZ);
      const room = updateRoomHUD();
      if (walked > 0.001) {
        audio.updateWalk(walked, room?.footstepSurface || 'stone');
      }
    }

    if (!manualMode) applyCameraEuler();
    if (!planModal.hidden) drawMinimap();
    renderer.render(scene, camera);
  }

  // Deterministic capture contract for Playwright QA & video muxing
  window.setMode = (m) => { applyMode(m); };
  window.setViewpoint = (id) => {
    const vp = plan.viewpoints.find((v) => v.id === id);
    if (!vp) return;
    setTour(false);
    dismissHint();
    manualMode = true;
    camera.position.set(...vp.pos);
    setLookAt(vp.lookAt);
    applyCameraEuler();
    updateRoomHUD();
  };
  window.setTourTime = (tSec) => {
    dismissHint();
    manualMode = true;
    const u = ((tSec % TOUR_DURATION) + TOUR_DURATION) % TOUR_DURATION / TOUR_DURATION;
    const p = tourPosCurve.getPointAt(u);
    const lk = tourLookCurve.getPointAt(u);
    camera.position.copy(p);
    setLookAt([lk.x, lk.y, lk.z]);
    applyCameraEuler();
    updateRoomHUD();
  };
  window.openDrawerSample = (open = true) => {
    interactables.forEach((it, i) => {
      if (it.labelOpen.includes('drawer')) {
        it.open = open;
        it.progress = open ? (i === 2 ? 0.92 : 0.72) : 0.0;
        it.update(1.0);
      }
    });
  };
  window.renderFrame = (tSec = 0) => {
    stepFrame(0.016, tSec);
  };

  // Start live loop
  setProgress(100);
  const overlay = document.getElementById('loading-overlay');
  overlay.classList.add('done');
  window.__ready = true;
  updateRoomHUD();

  let lastTs = performance.now();
  const startTs = lastTs;
  function animate(ts) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (!manualMode) stepFrame(dt, (ts - startTs) / 1000);
  }
  requestAnimationFrame(animate);
}

init().catch((err) => {
  console.error('Sora Villa init failed:', err);
  const sub = document.querySelector('.loader-sub');
  if (sub) sub.textContent = `Load error: ${err.message}`;
});
