import * as THREE from 'three';

function addRoundedBox(parent, w, h, d, x, y, z, mat, r = 0) {
  const geo = r > 0 ? new THREE.BoxGeometry(w, h, d) : new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/**
 * Builds crafted multi-part furniture, doors, glazing, interactive kitchen drawers/fridge
 * with modeled contents inside (plates, bowls, cutlery divider, mugs, bottles), and lamps.
 */
export function buildFurnitureAndFixtures(scene, tex) {
  const interactables = []; // { hitMesh, labelOpen, labelClose, state, target, update(dt) }
  const emissiveFixtures = []; // updated by lighting mode

  const matOak = new THREE.MeshStandardMaterial({
    map: tex.oak.map,
    normalMap: tex.oak.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    color: '#e8d7c0',
    roughness: 0.48,
    metalness: 0.03,
  });
  const matTeakDark = new THREE.MeshStandardMaterial({
    color: '#9c724c',
    map: tex.oak.map,
    roughness: 0.50,
    metalness: 0.03,
  });
  const matMarble = new THREE.MeshStandardMaterial({
    map: tex.travertine.map,
    normalMap: tex.travertine.normalMap,
    roughness: 0.24,
    metalness: 0.04,
    color: '#fffcf7',
  });
  const matBoucle = new THREE.MeshStandardMaterial({
    map: tex.fabric.map,
    normalMap: tex.fabric.normalMap,
    color: '#fffaf2',
    roughness: 0.88,
  });
  const matTerracotta = new THREE.MeshStandardMaterial({
    map: tex.fabric.map,
    color: '#c9714d',
    roughness: 0.86,
  });
  const matSage = new THREE.MeshStandardMaterial({
    map: tex.fabric.map,
    color: '#829c94',
    roughness: 0.86,
  });
  const matBrass = new THREE.MeshStandardMaterial({
    color: '#d4ae66',
    roughness: 0.26,
    metalness: 0.88,
  });
  const matBronze = new THREE.MeshStandardMaterial({
    color: '#34302b',
    roughness: 0.36,
    metalness: 0.6,
  });
  const matCeramic = new THREE.MeshStandardMaterial({
    color: '#fffdf9',
    roughness: 0.20,
    metalness: 0.02,
  });
  const matCeramicAccent = new THREE.MeshStandardMaterial({
    color: '#cf825f',
    roughness: 0.30,
  });
  const matGlass = new THREE.MeshPhysicalMaterial({
    color: '#dfeff2',
    transparent: true,
    opacity: 0.20,
    roughness: 0.06,
    metalness: 0.0,
    reflectivity: 0.9,
    depthWrite: false,
  });
  const matJute = new THREE.MeshStandardMaterial({
    map: tex.fabric.map,
    normalMap: tex.fabric.normalMap,
    color: '#dfd0b8',
    roughness: 0.95,
  });
  const matLampGlow = new THREE.MeshStandardMaterial({
    color: '#fff3dc',
    emissive: '#ffcf91',
    emissiveIntensity: 0.35,
    roughness: 0.5,
  });
  emissiveFixtures.push(matLampGlow);

  // ── 1. WINDOW MULLIONS & GLAZING ──────────────────────────────────────────
  function addWindow(cx, cz, width, sillY, headY, alongX = true) {
    const g = new THREE.Group();
    const h = headY - sillY;
    const cy = sillY + h * 0.5;
    g.position.set(cx, cy, cz);
    if (!alongX) g.rotation.y = Math.PI * 0.5;
    const fw = 0.065, fd = 0.14;
    addRoundedBox(g, width, fw, fd, 0, h / 2 - fw / 2, 0, matBronze);
    addRoundedBox(g, width, fw, fd, 0, -h / 2 + fw / 2, 0, matBronze);
    addRoundedBox(g, fw, h, fd, -width / 2 + fw / 2, 0, 0, matBronze);
    addRoundedBox(g, fw, h, fd, width / 2 - fw / 2, 0, 0, matBronze);
    if (width > 1.8) {
      addRoundedBox(g, 0.045, h, fd * 0.85, 0, 0, 0, matBronze);
    }
    const glass = new THREE.Mesh(new THREE.BoxGeometry(width - 0.1, h - 0.1, 0.025), matGlass);
    g.add(glass);
    scene.add(g);
  }
  addWindow(-4.7, -5.0, 2.9, 0.45, 3.6, true);
  addWindow(5.1, -5.0, 2.7, 0.35, 2.75, true);
  addWindow(-4.7, 5.0, 2.4, 1.05, 2.55, true);
  addWindow(-1.075, 5.0, 0.85, 0.25, 2.65, true);
  addWindow(5.2, 5.0, 1.7, 1.15, 2.65, true);
  addWindow(-7.0, -2.45, 2.6, 0.5, 3.5, false);
  addWindow(7.0, -2.7, 2.2, 0.6, 2.65, false);

  // Sliding glass pool door (interactive: slides open to pool terrace!)
  const poolDoorGroup = new THREE.Group();
  poolDoorGroup.position.set(0.4, 1.8, -5.0);
  addRoundedBox(poolDoorGroup, 4.5, 0.08, 0.18, 0, 1.76, 0, matBronze);
  addRoundedBox(poolDoorGroup, 4.5, 0.04, 0.18, 0, -1.78, 0, matBronze);
  addRoundedBox(poolDoorGroup, 0.08, 3.6, 0.18, -2.21, 0, 0, matBronze);
  addRoundedBox(poolDoorGroup, 0.08, 3.6, 0.18, 2.21, 0, 0, matBronze);
  // Fixed right panel
  const fixedPanel = new THREE.Mesh(new THREE.BoxGeometry(2.22, 3.48, 0.03), matGlass);
  fixedPanel.position.set(1.09, 0, -0.02);
  poolDoorGroup.add(fixedPanel);
  // Sliding left panel
  const slidePanel = new THREE.Group();
  slidePanel.position.set(-1.1, 0, 0.03);
  const sGlass = new THREE.Mesh(new THREE.BoxGeometry(2.22, 3.48, 0.03), matGlass);
  slidePanel.add(sGlass);
  addRoundedBox(slidePanel, 0.07, 3.5, 0.07, 1.09, 0, 0, matBronze);
  addRoundedBox(slidePanel, 0.07, 3.5, 0.07, -1.09, 0, 0, matBronze);
  addRoundedBox(slidePanel, 0.03, 0.55, 0.08, 0.94, -0.3, 0.06, matBrass);
  poolDoorGroup.add(slidePanel);
  scene.add(poolDoorGroup);
  const poolDoorItem = {
    open: false,
    progress: 0,
    hitMeshes: [sGlass],
    labelOpen: 'Open pool sliding door',
    labelClose: 'Close pool sliding door',
    update(dt) {
      const target = this.open ? 1 : 0;
      this.progress += (target - this.progress) * Math.min(1, dt * 5.0);
      slidePanel.position.x = -1.1 + this.progress * 1.9;
    },
  };
  sGlass.userData.interactable = poolDoorItem;
  interactables.push(poolDoorItem);

  // Pivot Front Door (interactive hinged teak door)
  const frontPivot = new THREE.Group();
  frontPivot.position.set(-0.25 + 0.08, 1.32, 5.0);
  const fDoor = addRoundedBox(frontPivot, 1.24, 2.6, 0.08, 0.62, 0, 0, matTeakDark);
  // Vertical decorative teak slats on front door
  for (let i = 0; i < 6; i++) {
    addRoundedBox(frontPivot, 0.04, 2.54, 0.025, 0.14 + i * 0.19, 0, 0.048, matOak);
  }
  addRoundedBox(frontPivot, 0.035, 0.85, 0.07, 1.06, -0.08, 0.07, matBrass);
  addRoundedBox(frontPivot, 0.035, 0.85, 0.07, 1.06, -0.08, -0.07, matBrass);
  scene.add(frontPivot);
  // Open slightly on load for welcoming entrance sightline? Keep closed or clickable; let's open 62° smoothly on click!
  const frontDoorItem = {
    open: true, // welcoming arrival sightline through villa to sea!
    progress: 0.78,
    hitMeshes: [fDoor],
    labelOpen: 'Open front door',
    labelClose: 'Close front door',
    update(dt) {
      const target = this.open ? 1 : 0;
      this.progress += (target - this.progress) * Math.min(1, dt * 4.5);
      frontPivot.rotation.y = -this.progress * 1.28;
    },
  };
  fDoor.userData.interactable = frontDoorItem;
  interactables.push(frontDoorItem);

  // Bedroom & Bathroom interior hinged doors
  function addHingedDoor(x, z, width, rotBase, openSign) {
    const p = new THREE.Group();
    p.position.set(x, 1.175, z);
    p.rotation.y = rotBase;
    const panel = addRoundedBox(p, width, 2.34, 0.055, width / 2, 0, 0, matOak);
    addRoundedBox(p, 0.11, 0.025, 0.11, width - 0.12, -0.14, 0, matBrass);
    scene.add(p);
    const item = {
      open: true,
      progress: 0.85,
      hitMeshes: [panel],
      labelOpen: 'Open door',
      labelClose: 'Close door',
      update(dt) {
        const target = this.open ? 1 : 0;
        this.progress += (target - this.progress) * Math.min(1, dt * 5.0);
        p.rotation.y = rotBase + openSign * this.progress * 1.32;
      },
    };
    panel.userData.interactable = item;
    interactables.push(item);
  }
  addHingedDoor(3.2, -0.3, 0.98, Math.PI * 0.5, -1);
  addHingedDoor(4.55, 1.4, 0.92, 0, 1);

  // ── 2. LIVING / MAJLIS ────────────────────────────────────────────────────
  // Large woven jute rug
  const rug = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.025, 2.9), matJute);
  rug.position.set(0.2, 0.013, -1.65);
  rug.receiveShadow = true;
  scene.add(rug);

  // L-shaped cream boucle sofa
  const sofa = new THREE.Group();
  // Base plinth
  addRoundedBox(sofa, 2.95, 0.18, 0.96, 0.05, 0.12, -0.58, matOak);
  addRoundedBox(sofa, 0.96, 0.18, 1.85, 1.05, 0.12, -1.98, matOak);
  // Seat cushions
  for (let i = 0; i < 3; i++) {
    addRoundedBox(sofa, 0.9, 0.19, 0.82, -0.88 + i * 0.93, 0.305, -0.62, matBoucle);
  }
  addRoundedBox(sofa, 0.86, 0.19, 1.65, 1.05, 0.305, -1.9, matBoucle);
  // Backrest & arms
  addRoundedBox(sofa, 2.95, 0.54, 0.2, 0.05, 0.52, -0.18, matBoucle);
  addRoundedBox(sofa, 0.2, 0.44, 0.92, -1.36, 0.42, -0.58, matBoucle);
  // Throw pillows (terracotta + sage accent)
  addRoundedBox(sofa, 0.42, 0.38, 0.12, -1.02, 0.56, -0.36, matTerracotta);
  addRoundedBox(sofa, 0.42, 0.38, 0.12, 0.08, 0.56, -0.36, matSage);
  addRoundedBox(sofa, 0.42, 0.38, 0.12, 1.08, 0.56, -0.44, matTerracotta);
  scene.add(sofa);

  // Travertine plinth coffee table + books + tea tray
  const ct = new THREE.Group();
  addRoundedBox(ct, 1.18, 0.08, 0.82, -0.35, 0.34, -1.92, matMarble);
  addRoundedBox(ct, 0.32, 0.3, 0.62, -0.68, 0.15, -1.92, matMarble);
  addRoundedBox(ct, 0.32, 0.3, 0.62, -0.02, 0.15, -1.92, matMarble);
  // Art books & ceramic vase
  addRoundedBox(ct, 0.28, 0.035, 0.22, -0.55, 0.4, -1.96, matTerracotta);
  addRoundedBox(ct, 0.24, 0.03, 0.19, -0.55, 0.435, -1.96, matCeramic);
  const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 0.22, 16), matCeramicAccent);
  vase.position.set(-0.08, 0.49, -1.86);
  vase.castShadow = true;
  ct.add(vase);
  scene.add(ct);

  // Framed original art on East Living wall (x = 3.11)
  function addFramedArt(x, y, z, w, h, rotY, artTex) {
    const fg = new THREE.Group();
    fg.position.set(x, y, z);
    fg.rotation.y = rotY;
    addRoundedBox(fg, w + 0.08, h + 0.08, 0.045, 0, 0, 0, matOak);
    const canvasMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: artTex, roughness: 0.78 })
    );
    canvasMesh.position.z = 0.025;
    fg.add(canvasMesh);
    scene.add(fg);
  }
  addFramedArt(3.10, 1.85, -2.5, 1.45, 1.8, -Math.PI * 0.5, tex.artLiving);
  addFramedArt(-1.05, 1.72, 4.86, 0.9, 1.15, Math.PI, tex.artGallery);
  addFramedArt(5.1, 1.75, -1.8 + 3.09, 1.1, 1.35, Math.PI, tex.artBed);

  // Double-height linen & brass pendant over living area
  const pendant = new THREE.Group();
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.55, 8), matBrass);
  cord.position.set(0.1, 3.62, -1.65);
  pendant.add(cord);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.52, 0.34, 24, 1, true), matLampGlow);
  shade.material = matLampGlow.clone();
  shade.material.side = THREE.DoubleSide;
  shade.position.set(0.1, 2.86, -1.65);
  pendant.add(shade);
  emissiveFixtures.push(shade.material);
  scene.add(pendant);

  // Entrance console table
  const con = new THREE.Group();
  addRoundedBox(con, 1.25, 0.06, 0.42, -0.95, 0.78, 4.12, matOak);
  addRoundedBox(con, 0.06, 0.75, 0.38, -1.48, 0.375, 4.12, matOak);
  addRoundedBox(con, 0.06, 0.75, 0.38, -0.42, 0.375, 4.12, matOak);
  const cBowl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), matCeramic);
  cBowl.material = matCeramic.clone();
  cBowl.material.side = THREE.DoubleSide;
  cBowl.position.set(-0.95, 0.94, 4.12);
  con.add(cBowl);
  scene.add(con);

  // ── 3. DINING NOOK ────────────────────────────────────────────────────────
  const dg = new THREE.Group();
  addRoundedBox(dg, 1.55, 0.065, 2.15, -4.7, 0.74, -2.5, matOak);
  for (const [lx, lz] of [[-5.25, -3.25], [-4.15, -3.25], [-5.25, -1.75], [-4.15, -1.75]]) {
    addRoundedBox(dg, 0.09, 0.72, 0.09, lx, 0.36, lz, matOak);
  }
  // 6 sculpted chairs
  for (const cz of [-3.1, -2.5, -1.9]) {
    for (const side of [-1, 1]) {
      const cx = -4.7 + side * 0.92;
      addRoundedBox(dg, 0.46, 0.05, 0.46, cx, 0.45, cz, matOak);
      addRoundedBox(dg, 0.42, 0.05, 0.42, cx, 0.49, cz, matBoucle);
      addRoundedBox(dg, 0.05, 0.36, 0.46, cx + side * 0.21, 0.68, cz, matOak);
      for (const [dx, dz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) {
        addRoundedBox(dg, 0.04, 0.44, 0.04, cx + dx, 0.22, cz + dz, matOak);
      }
    }
  }
  scene.add(dg);

  // ── 4. KITCHEN & INTERACTIVE ISLAND (with drawers & contents!) ────────────
  // West wall counter run
  const kit = new THREE.Group();
  addRoundedBox(kit, 0.66, 0.88, 4.5, -6.54, 0.44, 2.6, matOak);
  addRoundedBox(kit, 0.72, 0.05, 4.56, -6.52, 0.905, 2.6, matMarble);
  // Sink recess + brass gooseneck faucet
  addRoundedBox(kit, 0.46, 0.02, 0.68, -6.48, 0.935, 2.6, matBronze);
  const fStem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.34, 12), matBrass);
  fStem.position.set(-6.75, 1.09, 2.6);
  kit.add(fStem);
  const fArc = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.015, 8, 16, Math.PI), matBrass);
  fArc.position.set(-6.66, 1.25, 2.6);
  kit.add(fArc);
  // Upper cabinets
  addRoundedBox(kit, 0.38, 0.82, 3.3, -6.68, 2.15, 2.05, matCeramic);
  scene.add(kit);

  // Interactive Fridge (tall unit at South-West corner, opens on click showing shelves & bottles!)
  const fridgeBox = new THREE.Group();
  fridgeBox.position.set(-6.52, 1.05, 4.46);
  // Hollow fridge shell
  addRoundedBox(fridgeBox, 0.68, 2.1, 0.04, 0, 0, 0.38, matCeramic);
  addRoundedBox(fridgeBox, 0.68, 2.1, 0.04, 0, 0, -0.38, matCeramic);
  addRoundedBox(fridgeBox, 0.04, 2.1, 0.8, -0.32, 0, 0, matCeramic);
  addRoundedBox(fridgeBox, 0.68, 0.05, 0.8, 0, 1.025, 0, matCeramic);
  addRoundedBox(fridgeBox, 0.68, 0.05, 0.8, 0, -1.025, 0, matCeramic);
  // Shelves + jars + bottles inside fridge!
  for (const sy of [-0.45, 0.0, 0.45]) {
    addRoundedBox(fridgeBox, 0.56, 0.02, 0.72, -0.02, sy, 0, matGlass);
  }
  const bCols = ['#558c6c', '#d4874d', '#d9e8e6', '#7289a6'];
  for (let i = 0; i < 4; i++) {
    const bt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.046, 0.24, 12),
      new THREE.MeshStandardMaterial({ color: bCols[i], roughness: 0.22 })
    );
    bt.position.set(-0.08 + (i % 2) * 0.16, 0.13 + Math.floor(i / 2) * 0.45, -0.18 + i * 0.11);
    fridgeBox.add(bt);
  }
  // Hinged fridge door facing East (+X)
  const fridgeDoorPivot = new THREE.Group();
  fridgeDoorPivot.position.set(0.35, 0, -0.39);
  const fPanel = addRoundedBox(fridgeDoorPivot, 0.06, 2.06, 0.79, 0, 0, 0.395, matCeramic);
  addRoundedBox(fridgeDoorPivot, 0.025, 0.62, 0.025, 0.05, 0.12, 0.68, matBrass);
  fridgeBox.add(fridgeDoorPivot);
  scene.add(fridgeBox);
  const fridgeItem = {
    open: false,
    progress: 0,
    hitMeshes: [fPanel],
    labelOpen: 'Open fridge',
    labelClose: 'Close fridge',
    update(dt) {
      const target = this.open ? 1 : 0;
      this.progress += (target - this.progress) * Math.min(1, dt * 5.0);
      fridgeDoorPivot.rotation.y = this.progress * 1.48;
    },
  };
  fPanel.userData.interactable = fridgeItem;
  interactables.push(fridgeItem);

  // Kitchen Island (x = -4.6, z = 2.35) with 3 interactive sliding drawers facing Living room (+X)!
  const island = new THREE.Group();
  island.position.set(-4.6, 0, 2.35);
  // Core hollow carcass
  addRoundedBox(island, 0.96, 0.88, 0.08, 0, 0.44, -1.12, matOak);
  addRoundedBox(island, 0.96, 0.88, 0.08, 0, 0.44, 1.12, matOak);
  addRoundedBox(island, 0.08, 0.88, 2.32, -0.46, 0.44, 0, matOak);
  addRoundedBox(island, 0.96, 0.08, 2.32, 0, 0.04, 0, matOak);
  // Marble waterfall countertop overhang
  addRoundedBox(island, 1.12, 0.06, 2.46, 0.06, 0.91, 0, matMarble);
  // Decor bowl on island
  const iBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.1, 0.09, 20), matCeramic);
  iBowl.position.set(0.05, 0.985, -0.45);
  island.add(iBowl);
  for (let o = 0; o < 3; o++) {
    const lemon = new THREE.Mesh(
      new THREE.SphereGeometry(0.04, 10, 10),
      new THREE.MeshStandardMaterial({ color: o === 0 ? '#e3b84f' : '#c97b4c', roughness: 0.55 })
    );
    lemon.position.set(0.01 + o * 0.055, 1.01, -0.47 + (o % 2) * 0.05);
    island.add(lemon);
  }

  // 3 Interactive sliding drawers (with cutlery tray, stacked plates/bowls, mugs inside!)
  const drawerLabels = [
    ['Open cutlery drawer', 'Close cutlery drawer'],
    ['Open plates drawer', 'Close plates drawer'],
    ['Open mugs drawer', 'Close mugs drawer'],
  ];
  const drawerZ = [-0.72, 0.0, 0.72];
  drawerZ.forEach((dz, idx) => {
    const dgUnit = new THREE.Group();
    dgUnit.position.set(0, 0.52, dz);
    // Drawer box (slides along +X toward living room!)
    const front = addRoundedBox(dgUnit, 0.045, 0.34, 0.67, 0.47, 0, 0, matOak);
    addRoundedBox(dgUnit, 0.02, 0.025, 0.22, 0.515, 0.08, 0, matBrass); // brass pull
    addRoundedBox(dgUnit, 0.78, 0.025, 0.62, 0.06, -0.13, 0, matTeakDark);
    addRoundedBox(dgUnit, 0.78, 0.20, 0.02, 0.06, -0.02, -0.30, matTeakDark);
    addRoundedBox(dgUnit, 0.78, 0.20, 0.02, 0.06, -0.02, 0.30, matTeakDark);
    addRoundedBox(dgUnit, 0.02, 0.20, 0.62, -0.32, -0.02, 0, matTeakDark);

    // Real modeled contents inside each drawer!
    if (idx === 0) {
      // Cutlery divider tray + metallic spoons/forks
      for (let d = -0.16; d <= 0.17; d += 0.16) {
        addRoundedBox(dgUnit, 0.68, 0.06, 0.015, 0.08, -0.09, d, matOak);
      }
      for (let k = 0; k < 5; k++) {
        addRoundedBox(dgUnit, 0.24, 0.012, 0.022, 0.18, -0.095, -0.22 + (k % 3) * 0.16, matBrass);
      }
    } else if (idx === 1) {
      // Stacked ceramic dinner plates & bowls
      for (let p = 0; p < 4; p++) {
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.115, 0.018, 20), matCeramic);
        plate.position.set(0.14, -0.105 + p * 0.024, -0.14);
        dgUnit.add(plate);
      }
      for (let b = 0; b < 3; b++) {
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.06, 0.055, 16), matCeramicAccent);
        bowl.position.set(0.14, -0.085 + b * 0.032, 0.15);
        dgUnit.add(bowl);
      }
    } else {
      // Mugs
      for (let m = 0; m < 4; m++) {
        const mug = new THREE.Mesh(
          new THREE.CylinderGeometry(0.045, 0.042, 0.095, 14),
          m % 2 === 0 ? matCeramic : matSage
        );
        mug.position.set(0.08 + (m % 2) * 0.16, -0.07, -0.12 + Math.floor(m / 2) * 0.18);
        dgUnit.add(mug);
      }
    }

    island.add(dgUnit);
    const startOpen = idx === 1; // Leave middle plates drawer partially open as visual showcase!
    const dItem = {
      open: startOpen,
      progress: startOpen ? 0.72 : 0.0,
      hitMeshes: [front],
      labelOpen: drawerLabels[idx][0],
      labelClose: drawerLabels[idx][1],
      update(dt) {
        const target = this.open ? 1 : 0;
        this.progress += (target - this.progress) * Math.min(1, dt * 6.0);
        dgUnit.position.x = this.progress * 0.44;
      },
    };
    front.userData.interactable = dItem;
    interactables.push(dItem);
  });
  scene.add(island);

  // 2 woven barstools at the North end of the island (keeps all 3 interactive drawers completely unobstructed!)
  for (const bx of [-4.95, -4.25]) {
    const stool = new THREE.Group();
    addRoundedBox(stool, 0.36, 0.045, 0.36, bx, 0.65, 0.78, matOak);
    for (const [dx, dz] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) {
      addRoundedBox(stool, 0.032, 0.63, 0.032, bx + dx, 0.315, 0.78 + dz, matBronze);
    }
    scene.add(stool);
  }

  // ── 5. PRIMARY BEDROOM ────────────────────────────────────────────────────
  const bed = new THREE.Group();
  // Headboard against East wall (x = 6.6)
  addRoundedBox(bed, 0.12, 1.05, 2.25, 6.72, 0.56, -2.65, matOak);
  // Platform frame
  addRoundedBox(bed, 2.2, 0.24, 2.02, 5.62, 0.14, -2.65, matOak);
  // Mattress & duvet
  addRoundedBox(bed, 2.08, 0.26, 1.88, 5.6, 0.38, -2.65, matBoucle);
  addRoundedBox(bed, 1.48, 0.09, 1.92, 5.28, 0.51, -2.65, matSage);
  // Pillows & terracotta bolster
  addRoundedBox(bed, 0.42, 0.16, 0.72, 6.32, 0.58, -3.12, matBoucle);
  addRoundedBox(bed, 0.42, 0.16, 0.72, 6.32, 0.58, -2.18, matBoucle);
  addRoundedBox(bed, 0.22, 0.16, 0.62, 6.08, 0.57, -2.65, matTerracotta);
  // Nightstands + warm globe lamps
  for (const nz of [-3.98, -1.32]) {
    addRoundedBox(bed, 0.46, 0.42, 0.46, 6.52, 0.21, nz, matOak);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), matLampGlow);
    globe.position.set(6.52, 0.56, nz);
    bed.add(globe);
  }
  scene.add(bed);

  // Interactive Wardrobe (East wall of bedroom)
  const ward = new THREE.Group();
  ward.position.set(6.56, 0, 0.1);
  addRoundedBox(ward, 0.62, 2.35, 1.72, 0, 1.175, 0, matOak);
  const wDoorP = new THREE.Group();
  wDoorP.position.set(-0.32, 1.175, -0.84);
  const wDoorM = addRoundedBox(wDoorP, 0.04, 2.28, 0.84, 0, 0, 0.42, matCeramic);
  addRoundedBox(wDoorP, 0.025, 0.36, 0.025, -0.04, 0.0, 0.72, matBrass);
  ward.add(wDoorP);
  scene.add(ward);
  const wardItem = {
    open: false,
    progress: 0,
    hitMeshes: [wDoorM],
    labelOpen: 'Open wardrobe',
    labelClose: 'Close wardrobe',
    update(dt) {
      const target = this.open ? 1 : 0;
      this.progress += (target - this.progress) * Math.min(1, dt * 5.0);
      wDoorP.rotation.y = -this.progress * 1.45;
    },
  };
  wDoorM.userData.interactable = wardItem;
  interactables.push(wardItem);

  // ── 6. EN-SUITE BATH BY THE WINDOW ────────────────────────────────────────
  // Sculpted freestanding soaking tub by the South garden window
  const tub = new THREE.Group();
  const tubOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.58, 28), matCeramic);
  tubOuter.scale.set(1.9, 1.0, 1.0);
  tubOuter.position.set(5.65, 0.29, 4.28);
  tubOuter.castShadow = true;
  tub.add(tubOuter);
  const tubWater = new THREE.Mesh(
    new THREE.CircleGeometry(0.35, 24),
    new THREE.MeshStandardMaterial({ color: '#8ec7cf', roughness: 0.08, metalness: 0.1 })
  );
  tubWater.rotation.x = -Math.PI * 0.5;
  tubWater.scale.set(1.85, 0.92, 1);
  tubWater.position.set(5.65, 0.56, 4.28);
  tub.add(tubWater);
  // Floor-standing brass spout
  const tPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.85, 10), matBrass);
  tPipe.position.set(4.78, 0.425, 4.28);
  tub.add(tPipe);
  scene.add(tub);

  // Floating marble vanity + round brass mirror
  const van = new THREE.Group();
  addRoundedBox(van, 0.52, 0.36, 1.35, 3.6, 0.68, 3.05, matOak);
  addRoundedBox(van, 0.56, 0.06, 1.39, 3.6, 0.89, 3.05, matMarble);
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.18, 0.12, 20), matCeramic);
  basin.position.set(3.64, 0.98, 3.05);
  van.add(basin);
  const mirRim = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.022, 12, 32), matBrass);
  mirRim.rotation.y = Math.PI * 0.5;
  mirRim.position.set(3.32, 1.62, 3.05);
  van.add(mirRim);
  const mirGlass = new THREE.Mesh(
    new THREE.CircleGeometry(0.37, 32),
    new THREE.MeshStandardMaterial({ color: '#d7e2e4', roughness: 0.04, metalness: 0.95 })
  );
  mirGlass.rotation.y = Math.PI * 0.5;
  mirGlass.position.set(3.325, 1.62, 3.05);
  van.add(mirGlass);
  // Small spa ceramic pot + eucalyptus sprig on vanity
  const vPot = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.11, 12), matCeramicAccent);
  vPot.position.set(3.64, 0.975, 2.55);
  van.add(vPot);
  const vLeaf = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), new THREE.MeshStandardMaterial({ color: '#55794d', roughness: 0.85 }));
  vLeaf.position.set(3.64, 1.1, 2.55);
  van.add(vLeaf);
  // Brass towel bar & folded linen towel next to soaking tub
  addRoundedBox(van, 0.04, 0.04, 0.72, 6.84, 1.05, 4.18, matBrass);
  addRoundedBox(van, 0.05, 0.58, 0.42, 6.80, 0.78, 4.18, matTerracotta);
  // Frosted privacy film on bath South window
  const frost = new THREE.Mesh(
    new THREE.BoxGeometry(1.62, 1.42, 0.03),
    new THREE.MeshPhysicalMaterial({ color: '#e9eef0', transparent: true, opacity: 0.76, roughness: 0.65 })
  );
  frost.position.set(5.2, 1.9, 4.96);
  van.add(frost);
  scene.add(van);

  return { interactables, emissiveFixtures };
}
