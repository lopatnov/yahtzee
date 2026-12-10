/**
 * Procedural vintage pub interior that surrounds the dice table.
 *
 * Nothing is loaded from disk: the floor planks, wall panelling, wallpaper,
 * the night window and the still-life paintings are painted into <canvas>
 * elements, and the furniture is built from primitives with rounded bevels.
 *
 * Goals (from Agents.md):
 *  - never a black void: a warm, moody, readable pub behind the table;
 *  - warm/cold contrast: amber lamps inside, cold moonlight from the window;
 *  - a muted 5-colour palette so the emerald felt and the dice stay the
 *    brightest things on screen;
 *  - nothing ever crosses between the camera and the play area, and nothing
 *    flickers quickly ("мельтешит") — motion is barely perceptible;
 *  - cheap: no shadows from the background, few lights, low poly counts.
 */

import * as THREE from 'three';

/* ------------------------------------------------------------------ */
/* canvas helpers                                                     */
/* ------------------------------------------------------------------ */

function makeCanvas(w, h = w) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

function ctx2d(canvas) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  return ctx;
}

function toTexture(canvas, { srgb = true, repeat = [1, 1], anisotropy = 4 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = anisotropy;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const rand = (min, max) => min + Math.random() * (max - min);

/* ------------------------------------------------------------------ */
/* textures                                                           */
/* ------------------------------------------------------------------ */

/** Dark oiled oak planks for the pub floor. */
function createFloorTexture(size = 512) {
  const canvas = makeCanvas(size);
  const c = ctx2d(canvas);
  const plank = size / 5;
  for (let row = 0; row < 5; row += 1) {
    const y = row * plank;
    const tone = rand(-12, 12);
    const base = 58 + tone;
    c.fillStyle = `rgb(${base + 14},${base + 4},${base - 4})`;
    c.fillRect(0, y, size, plank);

    // grain
    for (let i = 0; i < 90; i += 1) {
      c.strokeStyle = `rgba(0,0,0,${rand(0.04, 0.16)})`;
      c.lineWidth = rand(0.6, 2.2);
      c.beginPath();
      const gy = y + rand(2, plank - 2);
      c.moveTo(0, gy);
      for (let x = 0; x <= size; x += 24) {
        c.lineTo(x, gy + Math.sin(x * 0.016 + row) * rand(0.6, 2.4));
      }
      c.stroke();
    }
    // plank seam
    c.fillStyle = 'rgba(0,0,0,0.55)';
    c.fillRect(0, y + plank - 2, size, 2.5);
    // nail heads
    for (const nx of [plank * 0.15, size - plank * 0.15]) {
      c.fillStyle = 'rgba(20,14,10,0.5)';
      c.beginPath();
      c.arc(nx + rand(-4, 4), y + plank * 0.5, 1.8, 0, Math.PI * 2);
      c.fill();
    }
  }
  return toTexture(canvas, { repeat: [4, 4], anisotropy: 8 });
}

/** Deep burgundy/olive wallpaper with a faint damask grid. */
function createWallpaperTexture(size = 512) {
  const canvas = makeCanvas(size);
  const c = ctx2d(canvas);
  const g = c.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, '#452a22');
  g.addColorStop(0.55, '#513026');
  g.addColorStop(1, '#3a231c');
  c.fillStyle = g;
  c.fillRect(0, 0, size, size);

  // damask-ish medallions
  const step = size / 4;
  for (let i = 0; i < 4; i += 1) {
    for (let j = 0; j < 4; j += 1) {
      const x = step * i + step / 2 + (j % 2 ? step / 2 : 0);
      const y = step * j + step / 2;
      c.save();
      c.translate(x, y);
      c.strokeStyle = 'rgba(196,148,88,0.10)';
      c.lineWidth = 2;
      for (let k = 0; k < 4; k += 1) {
        c.beginPath();
        c.ellipse(0, 0, 18 - k * 3.4, 34 - k * 6, (k * Math.PI) / 4, 0, Math.PI * 2);
        c.stroke();
      }
      c.restore();
    }
  }
  // age the paper
  for (let i = 0; i < 2600; i += 1) {
    c.fillStyle = `rgba(0,0,0,${rand(0.015, 0.05)})`;
    c.fillRect(rand(0, size), rand(0, size), 1, 1);
  }
  return toTexture(canvas, { repeat: [3, 2], anisotropy: 4 });
}

/** Oiled mahogany panelling for the wainscot and the bar. */
function createPanelTexture(size = 512) {
  const canvas = makeCanvas(size);
  const c = ctx2d(canvas);
  c.fillStyle = '#5a2e1e';
  c.fillRect(0, 0, size, size);
  for (let i = 0; i < 220; i += 1) {
    c.strokeStyle = `rgba(${rand(60, 120) | 0},${rand(30, 60) | 0},${rand(10, 30) | 0},${rand(0.05, 0.18)})`;
    c.lineWidth = rand(0.6, 2.6);
    c.beginPath();
    const y = rand(0, size);
    c.moveTo(0, y);
    for (let x = 0; x <= size; x += 32) c.lineTo(x, y + Math.sin(x * 0.01) * rand(1, 3));
    c.stroke();
  }
  // two raised panels
  for (const [px, pw] of [
    [size * 0.06, size * 0.38],
    [size * 0.56, size * 0.38],
  ]) {
    c.strokeStyle = 'rgba(0,0,0,0.45)';
    c.lineWidth = 5;
    c.strokeRect(px, size * 0.14, pw, size * 0.72);
    c.strokeStyle = 'rgba(214,164,104,0.12)';
    c.lineWidth = 2;
    c.strokeRect(px + 7, size * 0.14 + 7, pw - 14, size * 0.72 - 14);
  }
  return toTexture(canvas, { repeat: [2, 1], anisotropy: 8 });
}

/** Night street seen through the window: cold blue, moon, rooftops. */
function createNightTexture(w = 512, h = 384) {
  const canvas = makeCanvas(w, h);
  const c = ctx2d(canvas);
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#0b1430');
  g.addColorStop(0.45, '#132047');
  g.addColorStop(0.78, '#1b2a52');
  g.addColorStop(1, '#0d1226');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);

  // stars
  for (let i = 0; i < 140; i += 1) {
    c.fillStyle = `rgba(220,232,255,${rand(0.15, 0.7)})`;
    const r = rand(0.4, 1.3);
    c.beginPath();
    c.arc(rand(0, w), rand(0, h * 0.6), r, 0, Math.PI * 2);
    c.fill();
  }

  // moon + halo
  const mx = w * 0.72;
  const my = h * 0.22;
  const halo = c.createRadialGradient(mx, my, 4, mx, my, 120);
  halo.addColorStop(0, 'rgba(214,226,255,0.85)');
  halo.addColorStop(0.25, 'rgba(170,190,255,0.28)');
  halo.addColorStop(1, 'rgba(140,170,255,0)');
  c.fillStyle = halo;
  c.fillRect(mx - 130, my - 130, 260, 260);
  c.fillStyle = '#e8eeff';
  c.beginPath();
  c.arc(mx, my, 17, 0, Math.PI * 2);
  c.fill();

  // rooftops
  c.fillStyle = '#0a0e1c';
  for (let x = 0; x < w; ) {
    const bw = rand(38, 84);
    const bh = rand(50, 150);
    c.fillRect(x, h - bh, bw, bh);
    // a few lit windows
    for (let wy = h - bh + 12; wy < h - 10; wy += 22) {
      for (let wx = x + 8; wx < x + bw - 10; wx += 18) {
        if (Math.random() < 0.35) {
          c.fillStyle = `rgba(255,196,110,${rand(0.25, 0.8)})`;
          c.fillRect(wx, wy, 7, 11);
          c.fillStyle = '#0a0e1c';
        }
      }
    }
    x += bw + rand(2, 10);
  }
  return toTexture(canvas, { anisotropy: 8 });
}

/** Small dark still-life used inside the picture frames. */
function createPaintingTexture(seed = 1, size = 256) {
  const canvas = makeCanvas(size, size * 0.78);
  const c = ctx2d(canvas);
  const h = canvas.height;
  c.fillStyle = '#14100c';
  c.fillRect(0, 0, size, h);
  const glow = c.createRadialGradient(size * 0.42, h * 0.42, 8, size * 0.5, h * 0.5, size * 0.5);
  glow.addColorStop(0, `rgba(190,132,64,${0.5 + seed * 0.06})`);
  glow.addColorStop(1, 'rgba(60,32,16,0)');
  c.fillStyle = glow;
  c.fillRect(0, 0, size, h);
  // a jug and a couple of shapes
  c.fillStyle = 'rgba(38,24,16,0.9)';
  c.beginPath();
  c.ellipse(size * 0.42, h * 0.68, size * 0.13, h * 0.24, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = 'rgba(148,96,44,0.55)';
  c.beginPath();
  c.ellipse(size * 0.64, h * 0.74, size * 0.1, h * 0.13, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = 'rgba(226,178,108,0.25)';
  c.lineWidth = 2;
  c.strokeRect(size * 0.04, h * 0.06, size * 0.92, h * 0.88);
  return toTexture(canvas, { anisotropy: 4 });
}

/** Warm vertical gradient used as the scene background behind the room. */
function createBackdropTexture(w = 1024, h = 512) {
  const canvas = makeCanvas(w, h);
  const c = ctx2d(canvas);
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#120c09');
  g.addColorStop(0.42, '#241610');
  g.addColorStop(0.72, '#1b120d');
  g.addColorStop(1, '#0b0806');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);

  // warm glow where the back bar sits
  const warm = c.createRadialGradient(w * 0.5, h * 0.58, 20, w * 0.5, h * 0.58, w * 0.55);
  warm.addColorStop(0, 'rgba(196,126,58,0.5)');
  warm.addColorStop(0.45, 'rgba(120,66,30,0.22)');
  warm.addColorStop(1, 'rgba(40,22,12,0)');
  c.fillStyle = warm;
  c.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* ------------------------------------------------------------------ */
/* main builder                                                       */
/* ------------------------------------------------------------------ */

/**
 * Build the pub around the table and attach it to `scene`.
 *
 * @param {{scene: THREE.Scene, renderer?: THREE.WebGLRenderer, floorY?: number,
 *          room?: {width?: number, depth?: number, height?: number}}} options
 * @returns {{group: THREE.Group, lights: THREE.Light[], update: (dt:number, elapsed:number)=>void,
 *            dispose: ()=>void}}
 */
export function buildPub({ scene, floorY = -1.8, room = {} } = {}) {
  if (!scene) throw new Error('buildPub needs a scene');

  const width = room.width ?? 20;
  const depth = room.depth ?? 19;
  const height = room.height ?? 8.6;

  const halfW = width / 2;
  const backZ = -depth / 2;
  const wallTop = floorY + height;

  const group = new THREE.Group();
  group.name = 'pub';
  scene.add(group);

  /* --- atmosphere --------------------------------------------------- */

  const backdrop = createBackdropTexture();
  scene.background = backdrop;
  scene.backgroundIntensity = 1;
  scene.fog = new THREE.FogExp2(0x1a1109, 0.019);

  /* --- textures & materials ---------------------------------------- */

  const floorTex = createFloorTexture();
  const wallTex = createWallpaperTexture();
  const panelTex = createPanelTexture();
  const nightTex = createNightTexture();

  const materials = {
    floor: new THREE.MeshStandardMaterial({
      map: floorTex,
      color: 0xe8d6bc,
      roughness: 0.82,
      metalness: 0.05,
      envMapIntensity: 0.25,
    }),
    wall: new THREE.MeshStandardMaterial({
      map: wallTex,
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0,
      envMapIntensity: 0.18,
    }),
    panel: new THREE.MeshStandardMaterial({
      map: panelTex,
      color: 0xdcbfa4,
      roughness: 0.42,
      metalness: 0.08,
      envMapIntensity: 0.4,
    }),
    darkWood: new THREE.MeshStandardMaterial({
      map: panelTex,
      color: 0xa8886a,
      roughness: 0.5,
      metalness: 0.06,
      envMapIntensity: 0.35,
    }),
    brass: new THREE.MeshStandardMaterial({
      color: 0xb08a3c,
      metalness: 0.95,
      roughness: 0.32,
      emissive: 0x2a1a06,
      emissiveIntensity: 0.5,
      envMapIntensity: 0.9,
    }),
    leather: new THREE.MeshStandardMaterial({
      color: 0x35211b,
      roughness: 0.72,
      metalness: 0.04,
      envMapIntensity: 0.3,
    }),
    shade: new THREE.MeshStandardMaterial({
      color: 0xffcf94,
      emissive: 0xffb060,
      emissiveIntensity: 1.35,
      roughness: 0.6,
      metalness: 0,
      toneMapped: true,
    }),
    glass: new THREE.MeshStandardMaterial({
      color: 0x9fd0e0,
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.32,
      envMapIntensity: 1,
    }),
    night: new THREE.MeshStandardMaterial({
      map: nightTex,
      emissive: 0xffffff,
      emissiveMap: nightTex,
      emissiveIntensity: 0.55,
      roughness: 1,
      metalness: 0,
      toneMapped: false,
    }),
    mirror: new THREE.MeshStandardMaterial({
      color: 0x2a2118,
      metalness: 0.9,
      roughness: 0.22,
      envMapIntensity: 1.1,
    }),
    bottleGlass: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.1,
      transparent: true,
      opacity: 0.9,
      envMapIntensity: 0.7,
      emissive: 0x140a04,
      emissiveIntensity: 0.6,
    }),
  };

  const add = (mesh) => {
    group.add(mesh);
    return mesh;
  };

  /* --- room shell --------------------------------------------------- */

  const floor = add(
    new THREE.Mesh(new THREE.PlaneGeometry(width, depth), materials.floor),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, floorY, 0);
  floor.receiveShadow = false;

  // back wall: wallpaper above, panelling below
  const backWall = add(
    new THREE.Mesh(new THREE.PlaneGeometry(width, height), materials.wall),
  );
  backWall.position.set(0, floorY + height / 2, backZ);
  backWall.receiveShadow = false;

  const backPanel = add(
    new THREE.Mesh(new THREE.BoxGeometry(width, 1.5, 0.16), materials.panel),
  );
  backPanel.position.set(0, floorY + 0.75, backZ + 0.1);

  // dado rail
  const rail = add(new THREE.Mesh(new THREE.BoxGeometry(width, 0.09, 0.2), materials.darkWood));
  rail.position.set(0, floorY + 1.5, backZ + 0.14);

  // side walls (inner faces)
  for (const side of [-1, 1]) {
    const wall = add(
      new THREE.Mesh(new THREE.PlaneGeometry(depth, height), materials.wall),
    );
    wall.rotation.y = side * -Math.PI / 2;
    wall.position.set(side * halfW, floorY + height / 2, 0);
    wall.receiveShadow = false;

    const panel = add(
      new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.5, depth), materials.panel),
    );
    panel.position.set(side * (halfW - 0.1), floorY + 0.75, 0);
  }

  /* --- bar counter with shelves ------------------------------------- */

  const barZ = backZ + 1.7;
  const barCounter = add(
    new THREE.Mesh(new THREE.BoxGeometry(12, 0.9, 1.5), materials.darkWood),
  );
  barCounter.position.set(0, floorY + 0.45, barZ);
  barCounter.castShadow = false;

  const barTop = add(
    new THREE.Mesh(new THREE.BoxGeometry(12.3, 0.14, 1.8), materials.panel),
  );
  barTop.position.set(0, floorY + 0.95, barZ);

  const footRail = add(
    new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 11.6, 10), materials.brass),
  );
  footRail.rotation.z = Math.PI / 2;
  footRail.position.set(0, floorY + 0.22, barZ + 1.05);

  // back shelf unit
  const shelfBack = add(
    new THREE.Mesh(new THREE.BoxGeometry(11.6, 3.2, 0.14), materials.panel),
  );
  shelfBack.position.set(0, floorY + 2.4, backZ + 0.2);

  const mirror = add(
    new THREE.Mesh(new THREE.PlaneGeometry(10.8, 2.4), materials.mirror),
  );
  mirror.position.set(0, floorY + 2.7, backZ + 0.28);

  const shelfHeights = [floorY + 1.35, floorY + 2.05, floorY + 2.75];
  for (const y of shelfHeights) {
    const shelf = add(
      new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.07, 0.5), materials.darkWood),
    );
    shelf.position.set(0, y, backZ + 0.48);
  }

  // bottles: instanced bodies + necks, per-instance colour
  const bottleCount = 42;
  const bodyGeo = new THREE.CylinderGeometry(0.072, 0.086, 0.42, 8, 1, false);
  const neckGeo = new THREE.CylinderGeometry(0.031, 0.05, 0.2, 6, 1, false);
  const bodies = new THREE.InstancedMesh(bodyGeo, materials.bottleGlass, bottleCount);
  const necks = new THREE.InstancedMesh(neckGeo, materials.bottleGlass, bottleCount);
  bodies.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  necks.instanceMatrix.setUsage(THREE.StaticDrawUsage);

  const palette = [
    new THREE.Color('#5c8f42'), // green glass
    new THREE.Color('#8a4b18'), // amber
    new THREE.Color('#4a2a14'), // dark rum
    new THREE.Color('#7a2f24'), // red vermouth
    new THREE.Color('#3b4a5a'), // clear/blue
  ];

  const dummy = new THREE.Object3D();
  let placed = 0;
  for (const shelfY of shelfHeights) {
    for (let i = 0; i < Math.ceil(bottleCount / shelfHeights.length); i += 1) {
      if (placed >= bottleCount) break;
      const x = -5.1 + i * 0.86 + rand(-0.06, 0.06);
      const z = backZ + 0.52 + rand(-0.03, 0.03);
      const s = rand(0.85, 1.18);
      dummy.position.set(x, shelfY + 0.25 * s, z);
      dummy.rotation.set(0, rand(0, Math.PI), 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      bodies.setMatrixAt(placed, dummy.matrix);

      dummy.position.set(x, shelfY + 0.53 * s, z);
      dummy.updateMatrix();
      necks.setMatrixAt(placed, dummy.matrix);

      const color = palette[Math.floor(Math.random() * palette.length)];
      bodies.setColorAt(placed, color);
      necks.setColorAt(placed, color);
      placed += 1;
    }
  }
  bodies.count = placed;
  necks.count = placed;
  bodies.instanceColor.needsUpdate = true;
  necks.instanceColor.needsUpdate = true;
  add(bodies);
  add(necks);

  // hanging glasses over the bar
  const glassGeo = new THREE.CylinderGeometry(0.055, 0.04, 0.16, 8, 1, true);
  const glasses = new THREE.InstancedMesh(glassGeo, materials.glass, 14);
  for (let i = 0; i < 14; i += 1) {
    dummy.position.set(-3.6 + (i % 7) * 1.05, floorY + 3.35 - Math.floor(i / 7) * 0.34, backZ + 0.75);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    glasses.setMatrixAt(i, dummy.matrix);
  }
  add(glasses);

  // beer taps on the counter
  for (const x of [-2.4, -1.5, 1.4, 2.3]) {
    const tap = add(
      new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.34, 8), materials.brass),
    );
    tap.position.set(x, floorY + 1.18, barZ + 0.5);
    const handle = add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.05), materials.leather));
    handle.position.set(x, floorY + 1.42, barZ + 0.5);
  }

  /* --- window with the night street --------------------------------- */

  const windowW = 4.4;
  const windowH = 3.1;
  const windowY = floorY + 2.4;
  const windowZ = -1.6;

  const nightPlane = add(
    new THREE.Mesh(new THREE.PlaneGeometry(windowW, windowH), materials.night),
  );
  nightPlane.rotation.y = Math.PI / 2;
  nightPlane.position.set(-halfW + 0.12, windowY, windowZ);

  const frameMat = materials.darkWood;
  const frameParts = [
    [0.14, windowH + 0.3, 0.22, -halfW + 0.2, windowY, windowZ - windowW / 2 - 0.1],
    [0.14, windowH + 0.3, 0.22, -halfW + 0.2, windowY, windowZ + windowW / 2 + 0.1],
    [0.14, 0.22, windowW + 0.44, -halfW + 0.2, windowY - windowH / 2 - 0.1, windowZ],
    [0.14, 0.22, windowW + 0.44, -halfW + 0.2, windowY + windowH / 2 + 0.1, windowZ],
    [0.1, windowH, 0.09, -halfW + 0.24, windowY, windowZ],
    [0.1, 0.09, windowW, -halfW + 0.24, windowY, windowZ],
  ];
  for (const [sx, sy, sz, px, py, pz] of frameParts) {
    const part = add(new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), frameMat));
    part.position.set(px, py, pz);
  }

  /* --- furniture ---------------------------------------------------- */

  // banquette along the back wall, left of the bar
  const banquette = add(
    new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.5, 0.9), materials.leather),
  );
  banquette.position.set(-3.4, floorY + 0.25, backZ + 2.9);
  const banquetteBack = add(
    new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.9, 0.22), materials.leather),
  );
  banquetteBack.position.set(-3.4, floorY + 0.85, backZ + 2.5);

  // a small round table in front of it
  const sideTable = add(
    new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.09, 20), materials.panel),
  );
  sideTable.position.set(-3.4, floorY + 0.72, backZ + 4.1);
  const sideLeg = add(
    new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.64, 10), materials.darkWood),
  );
  sideLeg.position.set(-3.4, floorY + 0.36, backZ + 4.1);

  // bar stools
  for (const x of [-2.2, 0.4, 3.0]) {
    const seat = add(
      new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 14), materials.leather),
    );
    seat.position.set(x, floorY + 0.95, barZ + 1.7);
    const stem = add(
      new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.9, 8), materials.brass),
    );
    stem.position.set(x, floorY + 0.45, barZ + 1.7);
  }

  // framed pictures on the free stretch of the back wall
  const paintingA = add(
    new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.15), new THREE.MeshStandardMaterial({
      map: createPaintingTexture(1),
      roughness: 0.85,
      metalness: 0,
      emissive: 0x2a1a0c,
      emissiveIntensity: 0.25,
    })),
  );
  paintingA.position.set(0.6, floorY + 4.35, backZ + 0.12);

  const frameA = add(
    new THREE.Mesh(new THREE.BoxGeometry(1.68, 1.33, 0.09), materials.brass),
  );
  frameA.position.set(0.6, floorY + 4.35, backZ + 0.06);

  const paintingB = add(
    new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.86), new THREE.MeshStandardMaterial({
      map: createPaintingTexture(3),
      roughness: 0.85,
      metalness: 0,
      emissive: 0x2a1a0c,
      emissiveIntensity: 0.22,
    })),
  );
  paintingB.position.set(3.5, floorY + 4.2, backZ + 0.12);
  const frameB = add(
    new THREE.Mesh(new THREE.BoxGeometry(1.26, 1.02, 0.09), materials.brass),
  );
  frameB.position.set(3.5, floorY + 4.2, backZ + 0.06);

  /* --- lamps -------------------------------------------------------- */

  const lights = [];

  // soft room fill so the panelling and furniture read instead of going black
  const ambient = new THREE.AmbientLight(0xffd2a4, 0.34);
  group.add(ambient);

  /** Wall sconce: brass bracket, warm shade, low PointLight. */
  const makeSconce = (x, y, z, rotationY = 0) => {
    const bracket = add(
      new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.4, 0.1), materials.brass),
    );
    bracket.position.set(x, y - 0.12, z);
    bracket.rotation.y = rotationY;

    const shade = add(
      new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), materials.shade),
    );
    shade.position.set(x, y, z);
    shade.rotation.x = Math.PI;
    shade.rotation.y = rotationY;

    const light = new THREE.PointLight(0xffb877, 55, 16, 2);
    light.position.set(x, y + 0.12, z + 0.18);
    group.add(light);
    lights.push(light);
    return light;
  };

  const sconceL = makeSconce(6.6, floorY + 3.9, backZ + 0.32);
  const sconceR = makeSconce(-6.6, floorY + 3.9, backZ + 0.32);

  // back-bar glow: warm pool behind the bottles
  const barGlow = new THREE.PointLight(0xff9a4a, 90, 18, 2);
  barGlow.position.set(0, floorY + 2.5, backZ + 1.1);
  group.add(barGlow);
  lights.push(barGlow);

  // cold moonlight through the window
  const moonLight = new THREE.PointLight(0x7fa0ff, 45, 22, 2);
  moonLight.position.set(-halfW + 1.4, windowY, windowZ);
  group.add(moonLight);
  lights.push(moonLight);

  // small warm lift under the bar counter so the wood does not go black
  const underBar = new THREE.PointLight(0xffa76a, 26, 10, 2);
  underBar.position.set(0, floorY + 0.5, barZ + 0.9);
  group.add(underBar);
  lights.push(underBar);

  const bases = lights.map((light) => light.intensity);

  /* --- animation ---------------------------------------------------- */

  let phase = rand(0, Math.PI * 2);

  const update = (dt, elapsed) => {
    phase += dt * 0.06;
    // barely perceptible candle-like breathing: ±3 %
    const flicker = 1 + Math.sin(elapsed * 0.7 + phase) * 0.022 + Math.sin(elapsed * 1.63 + phase * 1.7) * 0.014;
    for (let i = 0; i < lights.length; i += 1) {
      lights[i].intensity = bases[i] * flicker;
    }
    // the bottle glass catches the light very slowly
    materials.bottleGlass.emissiveIntensity = 0.55 + Math.sin(elapsed * 0.23) * 0.1;
    // the night outside glows a touch stronger now and then
    materials.night.emissiveIntensity = 0.5 + Math.sin(elapsed * 0.11 + 1.4) * 0.06;
  };

  const dispose = () => {
    scene.remove(group);
    group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
    });
    for (const mat of Object.values(materials)) mat.dispose?.();
    floorTex.dispose();
    wallTex.dispose();
    panelTex.dispose();
    nightTex.dispose();
    backdrop.dispose();
  };

  return { group, lights, update, dispose };
}

export default buildPub;
