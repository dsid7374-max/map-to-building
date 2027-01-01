import * as THREE from 'three';
import { createWaterMaterial } from './shaders.js';

/**
 * Exterior coastal context:
 *  - Infinity plunge pool (mosaic basin + animated GLSL water + underwater glow)
 *  - Teak sun loungers + linen umbrella
 *  - Front travertine stepping stones, garden walls, teak gate
 *  - Instanced palm trees & planters (never blocking hero sea view!)
 *  - Continuous curved coastal lane + sidewalks + street lamps + varied neighboring villas
 *  - 360° sea & coastal headland horizon ring (no void edges from any window!)
 */
export function buildExteriorAndStreet(scene, tex, plan) {
  const waterUniforms = [];
  const nightWindowMats = [];
  const streetLampMats = [];

  const matPoolMosaic = new THREE.MeshStandardMaterial({ map: tex.poolMosaic, roughness: 0.25 });
  const matDeck = new THREE.MeshStandardMaterial({
    map: tex.deck.map,
    normalMap: tex.deck.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.78,
  });
  const matWall = new THREE.MeshStandardMaterial({
    map: tex.plaster.map,
    normalMap: tex.plaster.normalMap,
    color: '#ede6d9',
    roughness: 0.88,
  });
  const matTeak = new THREE.MeshStandardMaterial({
    map: tex.oak.map,
    color: '#9c7149',
    roughness: 0.56,
  });
  const matLinen = new THREE.MeshStandardMaterial({
    map: tex.fabric.map,
    color: '#f2ece2',
    roughness: 0.9,
  });
  const matSand = new THREE.MeshStandardMaterial({ color: '#d7c6ab', roughness: 0.96 });
  const matGrass = new THREE.MeshStandardMaterial({ color: '#5c724d', roughness: 0.95 });
  const matRoad = new THREE.MeshStandardMaterial({ color: '#393b3e', roughness: 0.92 });
  const matCurb = new THREE.MeshStandardMaterial({ color: '#bdb5a7', roughness: 0.88 });
  const matLampBulb = new THREE.MeshStandardMaterial({
    color: '#fff1d6',
    emissive: '#ffcb80',
    emissiveIntensity: 0.15,
    roughness: 0.4,
  });
  streetLampMats.push(matLampBulb);

  // ── 1. GROUND TERRAIN & 360° COASTAL SEA HORIZON ──────────────────────────
  const landGeo = new THREE.PlaneGeometry(360, 190);
  const land = new THREE.Mesh(landGeo, matSand);
  land.rotation.x = -Math.PI * 0.5;
  land.position.set(0, -0.37, 84);
  land.receiveShadow = true;
  scene.add(land);

  // Lush coastal lawn around the villa sides and front courtyard
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), matGrass);
  lawn.rotation.x = -Math.PI * 0.5;
  lawn.position.set(0, -0.32, 0.5);
  lawn.receiveShadow = true;
  scene.add(lawn);

  // Vast Arabian-Sea-style ocean stretching North to horizon (360° distant coastal closure)
  const seaMat = createWaterMaterial({
    shallowColor: '#3ea4b8',
    deepColor: '#0e4c66',
    opacity: 0.97,
    scale: 0.18,
    isPool: false,
  });
  waterUniforms.push(seaMat.uniforms);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(620, 340, 24, 16), seaMat);
  sea.rotation.x = -Math.PI * 0.5;
  sea.position.set(0, -0.58, -172);
  scene.add(sea);

  // Subtle distant coastal headlands on West & East horizons
  const matHill = new THREE.MeshStandardMaterial({ color: '#8f988c', roughness: 0.98 });
  for (const [hx, hz, sx, sy, sz] of [
    [-125, -145, 78, 18, 42],
    [135, -160, 92, 24, 48],
    [-145, -20, 55, 16, 120],
    [145, -15, 62, 20, 130],
    [0, 138, 190, 22, 55],
  ]) {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), matHill);
    hill.scale.set(sx, sy, sz);
    hill.position.set(hx, -2.5, hz);
    scene.add(hill);
  }

  // ── 2. INFINITY PLUNGE POOL + TERRACE PROPS ───────────────────────────────
  const pl = plan.exterior.pool;
  const pw = pl.xMax - pl.xMin;
  const pd = pl.zMax - pl.zMin;
  const pcx = 0.5 * (pl.xMin + pl.xMax);
  const pcz = 0.5 * (pl.zMin + pl.zMax);
  const pDepth = pl.waterY - pl.floorY;

  const pFloor = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd), matPoolMosaic);
  pFloor.rotation.x = -Math.PI * 0.5;
  pFloor.position.set(pcx, pl.floorY, pcz);
  scene.add(pFloor);

  // Pool interior walls
  const addPoolWall = (w, h, x, y, z, ry) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), matPoolMosaic);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    scene.add(m);
  };
  const wy = pl.floorY + pDepth * 0.5 + 0.08;
  addPoolWall(pw, pDepth + 0.16, pcx, wy, pl.zMax, Math.PI);
  addPoolWall(pw, pDepth + 0.16, pcx, wy, pl.zMin, 0);
  addPoolWall(pd, pDepth + 0.16, pl.xMin, wy, pcz, Math.PI * 0.5);
  addPoolWall(pd, pDepth + 0.16, pl.xMax, wy, pcz, -Math.PI * 0.5);

  const poolWaterMat = createWaterMaterial({
    shallowColor: '#56cbd4',
    deepColor: '#12708a',
    opacity: 0.78,
    scale: 1.0,
    isPool: true,
  });
  waterUniforms.push(poolWaterMat.uniforms);
  const poolSurface = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd, 24, 16), poolWaterMat);
  poolSurface.rotation.x = -Math.PI * 0.5;
  poolSurface.position.set(pcx, pl.waterY, pcz);
  scene.add(poolSurface);

  // Teak sun loungers (placed cleanly on West side of pool deck, clear of sightline!)
  for (const lz of [-7.5, -8.8]) {
    const lr = new THREE.Group();
    lr.position.set(-6.15, -0.04, lz);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.24, 0.68), matTeak);
    frame.position.y = 0.18;
    frame.castShadow = true;
    lr.add(frame);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.09, 0.62), matLinen);
    pad.position.y = 0.34;
    lr.add(pad);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.62), matLinen);
    back.position.set(-0.62, 0.52, 0);
    back.rotation.z = 0.55;
    lr.add(back);
    scene.add(lr);
  }
  // Poolside umbrella
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 2.35, 10), matTeak);
  pole.position.set(-6.2, 1.13, -8.15);
  scene.add(pole);
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.38, 0.38, 8), matLinen);
  canopy.position.set(-6.2, 2.35, -8.15);
  canopy.castShadow = true;
  scene.add(canopy);

  // ── 3. FRONT APPROACH, GARDEN WALLS & GATE ────────────────────────────────
  // Stepping stones leading straight to front door (x = 0.4)
  for (let i = 0; i < 4; i++) {
    const stone = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.62), matDeck);
    stone.position.set(0.4, -0.22, 5.65 + i * 0.85);
    stone.receiveShadow = true;
    scene.add(stone);
  }
  // Low limestone front garden boundary walls
  for (const [cx, sx] of [[-5.1, 7.6], [5.9, 7.0]]) {
    const gw = new THREE.Mesh(new THREE.BoxGeometry(sx, 1.15, 0.24), matWall);
    gw.position.set(cx, 0.24, 8.7);
    gw.castShadow = true;
    gw.receiveShadow = true;
    scene.add(gw);
  }

  // ── 4. INSTANCED COASTAL PALM TREES (never blocking hero sea view!) ───────
  const palmPositions = [
    [-8.6, -10.8, 1.05, 0.2],
    [8.2, -10.4, 1.15, -0.15],
    [-9.2, -4.5, 0.92, 0.3],
    [9.1, -3.2, 1.0, -0.2],
    [-7.6, 6.8, 0.85, 0.1],
    [7.8, 6.5, 0.92, -0.1],
    [-19.5, 11.2, 1.05, 0.15],
    [18.5, 12.0, 1.12, -0.18],
    [-14.0, 22.8, 0.96, 0.25],
    [12.5, 22.2, 1.02, -0.15],
    [-29.0, 17.5, 1.1, 0.12],
    [29.5, 19.0, 0.98, -0.1],
  ];
  const matTrunk = new THREE.MeshStandardMaterial({ color: '#7d654d', roughness: 0.92 });
  const matFrond = new THREE.MeshStandardMaterial({ color: '#46693e', roughness: 0.78, side: THREE.DoubleSide });

  const frondGeo = new THREE.ConeGeometry(0.28, 2.3, 5, 6);
  // Gently bend the palm frond downward in local space for realistic tropical arch!
  const fp = frondGeo.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const yy = fp.getY(i) + 1.15;
    fp.setY(i, yy);
    fp.setZ(i, fp.getZ(i) * 0.22 + (yy * yy) * 0.28);
  }
  frondGeo.computeVertexNormals();
  const frondsPerPalm = 12;
  const frondInst = new THREE.InstancedMesh(frondGeo, matFrond, palmPositions.length * frondsPerPalm);
  const dummy = new THREE.Object3D();
  let fi = 0;

  palmPositions.forEach(([px, pz, scale, lean]) => {
    const h = 4.9 * scale;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * scale, 0.2 * scale, h, 8), matTrunk);
    trunk.position.set(px + lean * 0.6, h * 0.5 - 0.35, pz);
    trunk.rotation.z = -lean * 0.35;
    trunk.castShadow = true;
    scene.add(trunk);

    const topX = px + lean * 1.4;
    const topY = h - 0.38;
    for (let k = 0; k < frondsPerPalm; k++) {
      const tier = k % 2;
      const ang = (k / frondsPerPalm) * Math.PI * 2 + scale;
      dummy.position.set(topX, topY + tier * 0.14, pz);
      dummy.rotation.set(0, ang, 0);
      dummy.rotateX(tier === 0 ? 0.65 : 1.05);
      dummy.scale.setScalar(scale * (tier === 0 ? 0.88 : 1.05));
      dummy.updateMatrix();
      frondInst.setMatrixAt(fi++, dummy.matrix);
    }
  });
  frondInst.instanceMatrix.needsUpdate = true;
  scene.add(frondInst);

  // Coastal planter shrubs framing corners & front garden wall (clear of hero sightline)
  const matShrub = new THREE.MeshStandardMaterial({ color: '#4d6f44', roughness: 0.92 });
  for (const [bx, bz, s] of [
    [-8.0, -9.8, 0.72], [7.9, -9.6, 0.78], [-8.0, 5.7, 0.58], [7.9, 5.8, 0.62],
    [-2.8, 7.6, 0.52], [3.6, 7.5, 0.55], [-5.6, 7.7, 0.62], [6.2, 7.7, 0.6],
  ]) {
    const sh = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 1), matShrub);
    sh.scale.set(1.25, 0.72, 1.15);
    sh.position.set(bx, -0.32 + s * 0.42, bz);
    sh.castShadow = true;
    scene.add(sh);
  }

  // ── 5. CURVED NEIGHBORHOOD STREET, LAMPS & VARIED VILLAS ──────────────────
  // Road spline gently curving away East and West (never ends abruptly!)
  const roadPts = [];
  for (let i = -14; i <= 14; i++) {
    const x = i * 5.8;
    const curveZ = 14.5 + (i * i) * 0.19 * (i < 0 ? 1 : -0.72);
    roadPts.push(new THREE.Vector3(x, -0.34, curveZ));
  }
  const roadCurve = new THREE.CatmullRomCurve3(roadPts);
  const segs = 90;
  const roadWidth = 6.2;
  const roadVerts = [];
  const roadIdx = [];
  const sidewalkVerts = [];
  const swIdx = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = roadCurve.getPoint(t);
    const tan = roadCurve.getTangent(t).normalize();
    const nrm = new THREE.Vector3(-tan.z, 0, tan.x);
    const hw = roadWidth * 0.5;
    const pL = p.clone().addScaledVector(nrm, -hw);
    const pR = p.clone().addScaledVector(nrm, hw);
    roadVerts.push(pL.x, pL.y, pL.z, pR.x, pR.y, pR.z);

    // Sidewalks flanking both edges
    const sL = p.clone().addScaledVector(nrm, -(hw + 1.6));
    const sR = p.clone().addScaledVector(nrm, hw + 1.6);
    sidewalkVerts.push(sL.x, -0.29, sL.z, sR.x, -0.29, sR.z);

    if (i < segs) {
      const a = i * 2;
      roadIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      swIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const rGeo = new THREE.BufferGeometry();
  rGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadVerts, 3));
  rGeo.setIndex(roadIdx);
  rGeo.computeVertexNormals();
  const roadMesh = new THREE.Mesh(rGeo, matRoad);
  roadMesh.receiveShadow = true;
  scene.add(roadMesh);

  const swGeo = new THREE.BufferGeometry();
  swGeo.setAttribute('position', new THREE.Float32BufferAttribute(sidewalkVerts, 3));
  swGeo.setIndex(swIdx);
  swGeo.computeVertexNormals();
  const swMesh = new THREE.Mesh(swGeo, matCurb);
  swMesh.position.y = -0.015;
  swMesh.receiveShadow = true;
  scene.add(swMesh);

  // Street lamps along the curved road
  for (let i = 1; i < 10; i++) {
    const t = i / 10;
    const p = roadCurve.getPoint(t);
    const tan = roadCurve.getTangent(t).normalize();
    const nrm = new THREE.Vector3(-tan.z, 0, tan.x);
    const lp = p.clone().addScaledVector(nrm, i % 2 === 0 ? -3.65 : 3.65);
    const poleL = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 3.6, 8), new THREE.MeshStandardMaterial({ color: '#2b2926', metalness: 0.7, roughness: 0.4 }));
    poleL.position.set(lp.x, 1.48, lp.z);
    scene.add(poleL);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), matLampBulb);
    bulb.position.set(lp.x, 3.35, lp.z);
    scene.add(bulb);
  }

  // Varied architectural neighboring coastal villas with overhangs, teak bands & recessed glazing
  const neighbors = [
    { x: -16.5, z: 27.5, w: 11, h: 6.2, d: 8.5, col: '#eae2d3' },
    { x: -0.5, z: 30.5, w: 12.5, h: 4.8, d: 9.0, col: '#e3d9c8' },
    { x: 15.0, z: 26.5, w: 10.5, h: 6.8, d: 8.2, col: '#efe9df' },
    { x: -24.0, z: -0.5, w: 9.5, h: 5.4, d: 8.5, col: '#e7dfd2' },
    { x: 25.0, z: -1.0, w: 10.2, h: 5.2, d: 8.6, col: '#ece4d7' },
    { x: 34.0, z: 23.0, w: 11.0, h: 4.5, d: 8.5, col: '#dfd4c3' },
    { x: -33.5, z: 31.0, w: 10.0, h: 5.6, d: 8.0, col: '#ece6dc' },
  ];
  const nWinMat = new THREE.MeshStandardMaterial({
    color: '#4e5d66',
    emissive: '#ffcf87',
    emissiveIntensity: 0.0,
    roughness: 0.14,
  });
  nightWindowMats.push(nWinMat);

  neighbors.forEach((n, idx) => {
    const ng = new THREE.Group();
    ng.position.set(n.x, -0.35 + n.h * 0.5, n.z);
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(n.w, n.h, n.d),
      new THREE.MeshStandardMaterial({ color: n.col, roughness: 0.9 })
    );
    body.castShadow = true;
    body.receiveShadow = true;
    ng.add(body);
    // Flat overhanging parapet eaves
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(n.w + 1.1, 0.38, n.d + 1.1),
      new THREE.MeshStandardMaterial({ color: '#cfc4b2', roughness: 0.85 })
    );
    roof.position.y = n.h * 0.5 + 0.1;
    ng.add(roof);
    // Teak horizontal architectural facade band
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(n.w + 0.25, 0.42, n.d + 0.25),
      matTeak
    );
    band.position.y = -0.15;
    ng.add(band);
    // Mid-level overhanging slab on two-story villas
    if (n.h > 5.3) {
      const midSlab = new THREE.Mesh(
        new THREE.BoxGeometry(n.w + 0.8, 0.24, n.d + 0.8),
        new THREE.MeshStandardMaterial({ color: '#dfd6c7', roughness: 0.86 })
      );
      midSlab.position.y = 0.08;
      ng.add(midSlab);
    }
    // Framed architectural windows facing the street
    for (let wx = -1; wx <= 1; wx++) {
      if ((wx + idx) % 2 === 0 || n.h > 5.5) {
        const winFrame = new THREE.Mesh(
          new THREE.BoxGeometry(2.3, 1.72, 0.16),
          new THREE.MeshStandardMaterial({ color: '#3b352f', roughness: 0.5 })
        );
        winFrame.position.set(wx * 3.1, n.h * 0.18, -n.d * 0.5 - 0.04);
        ng.add(winFrame);
        const win = new THREE.Mesh(new THREE.BoxGeometry(2.08, 1.5, 0.18), nWinMat);
        win.position.set(wx * 3.1, n.h * 0.18, -n.d * 0.5 - 0.05);
        ng.add(win);
      }
    }
    scene.add(ng);
  });

  return { waterUniforms, nightWindowMats, streetLampMats };
}
