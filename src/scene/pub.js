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
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildPubFurniture } from './pub-furniture.js';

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

/** Grayscale copy of a canvas, used as a cheap bump map. */
function luminanceCanvas(src) {
  const w = src.width;
  const h = src.height;
  const dst = makeCanvas(w, h);
  const sc = src.getContext('2d');
  const dc = dst.getContext('2d');
  const srcData = sc.getImageData(0, 0, w, h);
  const out = dc.createImageData(w, h);
  const d = srcData.data;
  const o = out.data;
  for (let i = 0; i < d.length; i += 4) {
    const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    o[i] = l;
    o[i + 1] = l;
    o[i + 2] = l;
    o[i + 3] = 255;
  }
  dc.putImageData(out, 0, 0);
  return dst;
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

/**
 * Oiled mahogany, grain running vertically — the base for the bar carcass,
 * the raised panels, the back board and the wainscot.
 */
function createMahoganyCanvas(size = 512) {
  const canvas = makeCanvas(size);
  const c = ctx2d(canvas);
  const g = c.createLinearGradient(0, 0, size, 0);
  g.addColorStop(0, '#4d2718');
  g.addColorStop(0.32, '#6a3a24');
  g.addColorStop(0.62, '#542b1b');
  g.addColorStop(1, '#432116');
  c.fillStyle = g;
  c.fillRect(0, 0, size, size);

  // long vertical grain
  for (let i = 0; i < 300; i += 1) {
    const x = rand(0, size);
    const dark = Math.random() < 0.66;
    c.strokeStyle = dark
      ? `rgba(28,12,7,${rand(0.05, 0.24)})`
      : `rgba(198,134,78,${rand(0.03, 0.12)})`;
    c.lineWidth = rand(0.6, 3.0);
    c.beginPath();
    c.moveTo(x, 0);
    for (let y = 0; y <= size; y += 16) {
      c.lineTo(x + Math.sin(y * 0.013 + x * 0.03) * rand(1.0, 4.0), y);
    }
    c.stroke();
  }

  // a few flat-sawn "cathedrals"
  for (let k = 0; k < 4; k += 1) {
    const cx = rand(0, size);
    const cy = rand(0, size);
    for (let r = 8; r < 74; r += 7) {
      c.strokeStyle = `rgba(22,9,5,${rand(0.025, 0.08)})`;
      c.lineWidth = 1.5;
      c.beginPath();
      c.ellipse(cx, cy, r * 0.52, r, 0, 0, Math.PI * 2);
      c.stroke();
    }
  }

  // age
  for (let i = 0; i < 1400; i += 1) {
    c.fillStyle = `rgba(0,0,0,${rand(0.01, 0.04)})`;
    c.fillRect(rand(0, size), rand(0, size), 1, 1);
  }
  return canvas;
}

/** Polished mahogany for the counter tops, grain running horizontally. */
function createBarTopCanvas(w = 1024, h = 256) {
  const canvas = makeCanvas(w, h);
  const c = ctx2d(canvas);
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#2f1a11');
  g.addColorStop(0.22, '#5a3220');
  g.addColorStop(0.55, '#4a2819');
  g.addColorStop(1, '#2a1610');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);

  for (let i = 0; i < 240; i += 1) {
    const y = rand(0, h);
    const dark = Math.random() < 0.6;
    c.strokeStyle = dark
      ? `rgba(20,8,4,${rand(0.05, 0.2)})`
      : `rgba(214,152,92,${rand(0.03, 0.1)})`;
    c.lineWidth = rand(0.6, 2.6);
    c.beginPath();
    c.moveTo(0, y);
    for (let x = 0; x <= w; x += 28) {
      c.lineTo(x, y + Math.sin(x * 0.006 + y * 0.05) * rand(0.8, 3.0));
    }
    c.stroke();
  }

  // old glass rings: the counter has been used for a century
  for (let i = 0; i < 14; i += 1) {
    const cx = rand(0, w);
    const cy = rand(0, h);
    const r = rand(14, 30);
    c.strokeStyle = `rgba(12,6,3,${rand(0.05, 0.12)})`;
    c.lineWidth = rand(1.2, 2.6);
    c.beginPath();
    c.ellipse(cx, cy, r, r * 0.42, rand(-0.4, 0.4), 0, Math.PI * 2);
    c.stroke();
  }

  // soft sheen band down the middle of the slab
  const sheen = c.createLinearGradient(0, h * 0.2, 0, h * 0.8);
  sheen.addColorStop(0, 'rgba(255,214,160,0)');
  sheen.addColorStop(0.5, 'rgba(255,214,160,0.09)');
  sheen.addColorStop(1, 'rgba(255,214,160,0)');
  c.fillStyle = sheen;
  c.fillRect(0, 0, w, h);
  return canvas;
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
  const nightTex = createNightTexture();

  // mahogany: one painted canvas, used at three scales (panel, board, carcass)
  const mahoganyCanvas = createMahoganyCanvas();
  const mahoganyBumpCanvas = luminanceCanvas(mahoganyCanvas);
  const panelTex = toTexture(mahoganyCanvas, { repeat: [1, 1], anisotropy: 8 });
  const panelBump = toTexture(mahoganyBumpCanvas, { srgb: false, repeat: [1, 1], anisotropy: 8 });
  const boardTex = toTexture(mahoganyCanvas, { repeat: [4, 1.3], anisotropy: 8 });
  const boardBump = toTexture(mahoganyBumpCanvas, { srgb: false, repeat: [4, 1.3], anisotropy: 8 });

  // waxed counter slabs
  const barWoodCanvas = createBarTopCanvas();
  const barWoodBumpCanvas = luminanceCanvas(barWoodCanvas);
  const barTopTex = toTexture(barWoodCanvas, { repeat: [1, 1], anisotropy: 8 });
  const barTopBump = toTexture(barWoodBumpCanvas, { srgb: false, repeat: [1, 1], anisotropy: 8 });

  const paintingTexA = createPaintingTexture(1);
  const paintingTexB = createPaintingTexture(3);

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
    // framed still-lifes on the back wall (the canvases are painted above)
    paintingA: new THREE.MeshStandardMaterial({
      map: paintingTexA,
      roughness: 0.86,
      metalness: 0,
      envMapIntensity: 0.12,
    }),
    paintingB: new THREE.MeshStandardMaterial({
      map: paintingTexB,
      roughness: 0.86,
      metalness: 0,
      envMapIntensity: 0.12,
    }),
    // wainscot / carcass: oiled mahogany with a fine bump
    // Roughness stays high and envMapIntensity low on purpose: a tight
    // specular lobe on this much small geometry turns into per-pixel
    // sparkle as soon as the camera or a light moves at all.
    panel: new THREE.MeshStandardMaterial({
      map: panelTex,
      bumpMap: panelBump,
      bumpScale: 0.02,
      color: 0xcaa387,
      roughness: 0.56,
      metalness: 0.05,
      envMapIntensity: 0.3,
    }),
    // the raised fields of the bar front catch a little more light
    panelRaised: new THREE.MeshStandardMaterial({
      map: panelTex,
      bumpMap: panelBump,
      bumpScale: 0.02,
      color: 0xe3c0a3,
      roughness: 0.5,
      metalness: 0.06,
      envMapIntensity: 0.4,
    }),
    // the big back board, tiled so the grain stays believable
    board: new THREE.MeshStandardMaterial({
      map: boardTex,
      bumpMap: boardBump,
      bumpScale: 0.018,
      color: 0xb48c72,
      roughness: 0.62,
      metalness: 0.04,
      envMapIntensity: 0.26,
    }),
    darkWood: new THREE.MeshStandardMaterial({
      map: panelTex,
      color: 0x8a6a50,
      roughness: 0.66,
      metalness: 0.04,
      envMapIntensity: 0.24,
    }),
    // waxed counter top: slightly polished, still worn
    barTop: new THREE.MeshPhysicalMaterial({
      map: barTopTex,
      bumpMap: barTopBump,
      bumpScale: 0.012,
      color: 0xd8b596,
      roughness: 0.38,
      metalness: 0.04,
      clearcoat: 0.4,
      clearcoatRoughness: 0.58,
      envMapIntensity: 0.45,
    }),
    // Brass is a working metal in a dim pub, not a mirror: a broad, soft
    // highlight instead of a hot pinpoint, and no self-emission at all. The
    // old emissive + 0.32 roughness made the rails and taps glitter.
    brass: new THREE.MeshStandardMaterial({
      color: 0xb08a3c,
      metalness: 0.9,
      roughness: 0.55,
      envMapIntensity: 0.45,
    }),
    leather: new THREE.MeshStandardMaterial({
      color: 0x35211b,
      roughness: 0.78,
      metalness: 0.03,
      envMapIntensity: 0.22,
    }),
    // The lamp shades glow, they do not burn: kept well under the bloom
    // threshold so the lamps read as warm light sources, never as flares.
    shade: new THREE.MeshStandardMaterial({
      color: 0xffcf94,
      emissive: 0xff9a48,
      emissiveIntensity: 0.5,
      roughness: 0.74,
      metalness: 0,
      side: THREE.DoubleSide,
      toneMapped: true,
      envMapIntensity: 0.12,
    }),
    // the little bar lamp: a green-amber glass shade, emissive only
    greenShade: new THREE.MeshStandardMaterial({
      color: 0x4c6236,
      emissive: 0xcfc06a,
      emissiveIntensity: 0.38,
      roughness: 0.66,
      metalness: 0.03,
      side: THREE.DoubleSide,
      toneMapped: true,
      envMapIntensity: 0.12,
    }),
    // glass: roughened and less environment-driven so single pixels never
    // catch a sharp reflection that reads as a twinkle
    glass: new THREE.MeshStandardMaterial({
      color: 0xcfe3ea,
      roughness: 0.36,
      metalness: 0.04,
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
      depthWrite: false,
      envMapIntensity: 0.4,
    }),
    amberGlass: new THREE.MeshStandardMaterial({
      color: 0xb4762c,
      roughness: 0.42,
      metalness: 0.04,
      transparent: true,
      opacity: 0.62,
      envMapIntensity: 0.38,
    }),
    ceramic: new THREE.MeshStandardMaterial({
      color: 0xd9cdb4,
      roughness: 0.52,
      metalness: 0.02,
      envMapIntensity: 0.4,
    }),
    beer: new THREE.MeshStandardMaterial({
      color: 0xd08a2a,
      roughness: 0.44,
      metalness: 0.04,
      emissive: 0x3a1c04,
      emissiveIntensity: 0.2,
      transparent: true,
      opacity: 0.85,
    }),
    // the night street: a constant, modest glow (no breathing any more)
    night: new THREE.MeshStandardMaterial({
      map: nightTex,
      emissive: 0xffffff,
      emissiveMap: nightTex,
      emissiveIntensity: 0.42,
      roughness: 1,
      metalness: 0,
      toneMapped: false,
    }),
    mirror: new THREE.MeshStandardMaterial({
      color: 0x362b20,
      metalness: 0.9,
      roughness: 0.42,
      envMapIntensity: 0.55,
    }),
    bottleGlass: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.46,
      metalness: 0.06,
      transparent: true,
      opacity: 0.92,
      envMapIntensity: 0.4,
      emissive: 0x0d0803,
      emissiveIntensity: 0.2,
    }),
  };

  const add = (mesh) => {
    group.add(mesh);
    return mesh;
  };

  /** Build an InstancedMesh from a list of {p:[x,y,z], r?:[x,y,z], s?:[x,y,z]}. */
  const instanced = (geometry, material, transforms) => {
    const im = new THREE.InstancedMesh(geometry, material, transforms.length);
    im.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    const d = new THREE.Object3D();
    for (let i = 0; i < transforms.length; i += 1) {
      const t = transforms[i];
      d.position.set(t.p[0], t.p[1], t.p[2]);
      d.rotation.set(t.r?.[0] ?? 0, t.r?.[1] ?? 0, t.r?.[2] ?? 0);
      d.scale.set(t.s?.[0] ?? 1, t.s?.[1] ?? 1, t.s?.[2] ?? 1);
      d.updateMatrix();
      im.setMatrixAt(i, d.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
    add(im);
    return im;
  };

  const matrixAt = (x, y, z, yaw = 0, s = 1) =>
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)),
      new THREE.Vector3(s, s, s),
    );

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

  // skirting board along the back wall
  const skirt = add(new THREE.Mesh(new THREE.BoxGeometry(width, 0.2, 0.06), materials.darkWood));
  skirt.position.set(0, floorY + 0.1, backZ + 0.05);

  // side walls (inner faces)
  const buildSideWalls = () => {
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

      const sideRail = add(
        new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.09, depth), materials.darkWood),
      );
      sideRail.position.set(side * (halfW - 0.14), floorY + 1.5, 0);

      const sideSkirt = add(
        new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, depth), materials.darkWood),
      );
      sideSkirt.position.set(side * (halfW - 0.05), floorY + 0.12, 0);
    }
  };
  buildSideWalls();

  /* --- bar counter -------------------------------------------------- */

  const barZ = backZ + 1.7;
  const barLen = 12;
  const barHalf = barLen / 2;
  const counterTopY = floorY + 1.0;

  // carcass
  const counter = add(
    new THREE.Mesh(new RoundedBoxGeometry(barLen, 0.92, 1.5, 2, 0.03), materials.panel),
  );
  counter.position.set(0, floorY + 0.46, barZ);

  // dark toe kick so the carcass does not look like it floats
  const toeKick = add(
    new THREE.Mesh(new THREE.BoxGeometry(barLen - 0.04, 0.12, 0.08), materials.leather),
  );
  toeKick.position.set(0, floorY + 0.06, barZ + 0.76);

  // raised panels on the front, with recessed stiles between them
  const panelCount = 6;
  const fieldSpan = barLen - 0.5;
  const pitch = fieldSpan / panelCount;
  const fieldW = pitch - 0.26;
  const fields = [];
  const stiles = [];
  for (let i = 0; i < panelCount; i += 1) {
    fields.push({ p: [-barHalf + 0.25 + pitch * (i + 0.5), floorY + 0.47, barZ + 0.775] });
  }
  for (let i = 0; i <= panelCount; i += 1) {
    stiles.push({
      p: [-barHalf + 0.25 + pitch * i, floorY + 0.47, barZ + 0.755],
      s: [0.1, 0.86, 0.06],
    });
  }
  stiles.push(
    { p: [0, floorY + 0.09, barZ + 0.755], s: [fieldSpan, 0.16, 0.06] },
    { p: [0, floorY + 0.85, barZ + 0.755], s: [fieldSpan, 0.14, 0.06] },
  );

  instanced(new RoundedBoxGeometry(fieldW, 0.58, 0.05, 2, 0.018), materials.panelRaised, fields);
  instanced(new THREE.BoxGeometry(1, 1, 1), materials.darkWood, stiles);

  // waxed top slab whose rounded lip overhangs the front
  const barTop = add(
    new THREE.Mesh(new RoundedBoxGeometry(barLen + 0.5, 0.15, 2.0, 2, 0.045), materials.barTop),
  );
  barTop.position.set(0, counterTopY - 0.075, barZ + 0.14);

  const lip = add(
    new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, barLen + 0.44, 14), materials.barTop),
  );
  lip.rotation.z = Math.PI / 2;
  lip.position.set(0, counterTopY - 0.075, barZ + 1.135);

  // brass rail just under the lip, on five brackets
  const underRailY = floorY + 0.8;
  const underRail = add(
    new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, barLen - 0.7, 10), materials.brass),
  );
  underRail.rotation.z = Math.PI / 2;
  underRail.position.set(0, underRailY, barZ + 1.04);
  const railBrackets = [];
  for (let i = -2; i <= 2; i += 1) {
    railBrackets.push({ p: [i * 2.4, underRailY, barZ + 0.88] });
  }
  instanced(new THREE.BoxGeometry(0.035, 0.035, 0.34), materials.brass, railBrackets);

  // brass foot rail near the floor
  const footRail = add(
    new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, barLen - 1.0, 10), materials.brass),
  );
  footRail.rotation.z = Math.PI / 2;
  footRail.position.set(0, floorY + 0.2, barZ + 0.92);
  const footBrackets = [];
  for (let i = -2; i <= 2; i += 1) {
    footBrackets.push({ p: [i * 2.3, floorY + 0.2, barZ + 0.82] });
  }
  instanced(new THREE.BoxGeometry(0.03, 0.03, 0.3), materials.brass, footBrackets);

  // end cheeks, so the counter does not end in a raw edge
  for (const side of [-1, 1]) {
    const cheek = add(
      new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.94, 1.62, 2, 0.025), materials.panelRaised),
    );
    cheek.position.set(side * (barHalf + 0.04), floorY + 0.47, barZ + 0.06);
  }

  /* --- back bar ----------------------------------------------------- */

  const backCounterZ = backZ + 0.46;
  const backSurfaceY = floorY + 0.95;

  // the service counter behind the bar
  const backCounter = add(
    new THREE.Mesh(new RoundedBoxGeometry(11.9, 0.9, 0.72, 2, 0.02), materials.panel),
  );
  backCounter.position.set(0, floorY + 0.45, backCounterZ);

  const backCounterTop = add(
    new THREE.Mesh(new RoundedBoxGeometry(12.2, 0.08, 0.86, 2, 0.03), materials.barTop),
  );
  backCounterTop.position.set(0, backSurfaceY - 0.04, backCounterZ + 0.02);

  // drawer fronts and brass cup pulls on the service side
  const drawers = [];
  const drawerPulls = [];
  for (let i = 0; i < 6; i += 1) {
    drawers.push({ p: [-4.96 + i * 1.983, floorY + 0.52, backCounterZ + 0.37] });
    drawerPulls.push({ p: [-4.96 + i * 1.983, floorY + 0.52, backCounterZ + 0.4] });
  }
  instanced(new RoundedBoxGeometry(1.78, 0.58, 0.04, 2, 0.014), materials.darkWood, drawers);
  instanced(new THREE.TorusGeometry(0.075, 0.012, 4, 12, Math.PI), materials.brass, drawerPulls);

  // tall panelled board behind the shelves
  const boardH = 3.9;
  const backBoard = add(
    new THREE.Mesh(new THREE.BoxGeometry(12.2, boardH, 0.16), materials.board),
  );
  backBoard.position.set(0, floorY + 0.3 + boardH / 2, backZ + 0.18);

  const boardTrim = add(
    new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.14, 0.28), materials.darkWood),
  );
  boardTrim.position.set(0, floorY + 0.3 + boardH, backZ + 0.24);

  // the mirror the bottles are reflected in
  const mirror = add(
    new THREE.Mesh(new THREE.PlaneGeometry(10.9, 2.4), materials.mirror),
  );
  mirror.position.set(0, floorY + 2.3, backZ + 0.27);

  const mirrorFrameParts = [
    { p: [0, floorY + 1.08, backZ + 0.3], s: [11.06, 0.07, 0.07] },
    { p: [0, floorY + 3.52, backZ + 0.3], s: [11.06, 0.07, 0.07] },
    { p: [-5.49, floorY + 2.3, backZ + 0.3], s: [0.07, 2.51, 0.07] },
    { p: [5.49, floorY + 2.3, backZ + 0.3], s: [0.07, 2.51, 0.07] },
  ];
  instanced(new THREE.BoxGeometry(1, 1, 1), materials.brass, mirrorFrameParts);

  // three shelves with brass nosing
  const shelfYs = [floorY + 1.62, floorY + 2.24, floorY + 2.86];
  const shelfSlabs = [];
  const shelfEdges = [];
  for (const y of shelfYs) {
    shelfSlabs.push({ p: [0, y, backZ + 0.5] });
    shelfEdges.push({ p: [0, y + 0.035, backZ + 0.765], s: [11.4, 0.02, 0.02] });
  }
  instanced(new THREE.BoxGeometry(11.4, 0.07, 0.52), materials.darkWood, shelfSlabs);
  instanced(new THREE.BoxGeometry(1, 1, 1), materials.brass, shelfEdges);

  // bottles: instanced bodies + necks, per-instance glass colour
  const palette = [
    new THREE.Color('#5c8f42'), // green glass
    new THREE.Color('#8a4b18'), // amber
    new THREE.Color('#4a2a14'), // dark rum
    new THREE.Color('#7a2f24'), // red vermouth
    new THREE.Color('#3b4a5a'), // clear/blue
  ];

  /**
   * Fill the shelves with bottles.
   * rows: [{ y, count, pitch, tall }] — a "tall" row gets slim wine bottles.
   */
  const placeBottles = (rows) => {
    const spiritBodies = { m: [], c: [] };
    const spiritNecks = { m: [], c: [] };
    const tallBodies = { m: [], c: [] };
    const tallNecks = { m: [], c: [] };

    const placeBottleRow = (row) => {
      const startX = -((row.count - 1) * row.pitch) / 2;
      const type = row.tall
        ? { scale: [0.94, 1.12], bodyH: 0.54, neckH: 0.26, bodies: tallBodies, necks: tallNecks }
        : { scale: [0.82, 1.26], bodyH: 0.4, neckH: 0.19, bodies: spiritBodies, necks: spiritNecks };
      for (let i = 0; i < row.count; i += 1) {
        const s = rand(type.scale[0], type.scale[1]);
        const x = startX + i * row.pitch + rand(-0.05, 0.05);
        const z = backZ + 0.52 + rand(-0.025, 0.025);
        const yaw = rand(0, Math.PI * 2);
        const colour = palette[Math.trunc(Math.random() * palette.length)];
        const bodyY = row.y + 0.035 + (type.bodyH * s) / 2;
        const neckY = row.y + 0.035 + type.bodyH * s + (type.neckH * s) / 2;
        type.bodies.m.push(matrixAt(x, bodyY, z, yaw, s));
        type.bodies.c.push(colour);
        type.necks.m.push(matrixAt(x, neckY, z, yaw, s));
        type.necks.c.push(colour);
      }
    }
    for (const row of rows) placeBottleRow(row);

    const pour = (geometry, group2) => {
      const im = new THREE.InstancedMesh(geometry, materials.bottleGlass, group2.m.length);
      im.instanceMatrix.setUsage(THREE.StaticDrawUsage);
      for (let i = 0; i < group2.m.length; i += 1) {
        im.setMatrixAt(i, group2.m[i]);
        im.setColorAt(i, group2.c[i]);
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      add(im);
    };

    pour(new THREE.CylinderGeometry(0.075, 0.09, 0.4, 9), spiritBodies);
    pour(new THREE.CylinderGeometry(0.028, 0.052, 0.19, 7), spiritNecks);
    pour(new THREE.CylinderGeometry(0.055, 0.065, 0.54, 9), tallBodies);
    pour(new THREE.CylinderGeometry(0.024, 0.04, 0.26, 7), tallNecks);
  };

  placeBottles([
    { y: shelfYs[0], count: 13, pitch: 0.83, tall: false },
    { y: shelfYs[1], count: 12, pitch: 0.88, tall: false },
    { y: shelfYs[2], count: 10, pitch: 1.02, tall: true },
  ]);

  /* glass jars with brass lids and pickled contents */
  const jarXs = [-5.0, -4.25, -3.5, -2.75];
  instanced(
    new THREE.CylinderGeometry(0.115, 0.108, 0.3, 12, 1, true),
    materials.glass,
    jarXs.map((x) => ({ p: [x, backSurfaceY + 0.15, backCounterZ + 0.06] })),
  );
  instanced(
    new THREE.CylinderGeometry(0.098, 0.09, 0.2, 10),
    materials.amberGlass,
    jarXs.map((x, i) => ({ p: [x, backSurfaceY + 0.11, backCounterZ + 0.06], r: [0, i, 0] })),
  );
  instanced(
    new THREE.CylinderGeometry(0.122, 0.118, 0.035, 12),
    materials.brass,
    jarXs.map((x) => ({ p: [x, backSurfaceY + 0.318, backCounterZ + 0.06] })),
  );

  /* three decanters, slightly different heights */
  const decanterXs = [-2.05, -1.45, -0.85];
  instanced(
    new THREE.SphereGeometry(0.105, 12, 10),
    materials.amberGlass,
    decanterXs.map((x, i) => ({
      p: [x, backSurfaceY + 0.14, backCounterZ + 0.04],
      s: [1, 1.05 + i * 0.06, 1],
    })),
  );
  instanced(
    new THREE.CylinderGeometry(0.032, 0.045, 0.14, 9),
    materials.amberGlass,
    decanterXs.map((x, i) => ({ p: [x, backSurfaceY + 0.3 + i * 0.01, backCounterZ + 0.04] })),
  );
  instanced(
    new THREE.SphereGeometry(0.046, 10, 8),
    materials.glass,
    decanterXs.map((x, i) => ({ p: [x, backSurfaceY + 0.39 + i * 0.01, backCounterZ + 0.04] })),
  );

  /* a small bar lamp with a warm green-amber shade (emissive, no extra light) */
  const lampX = 0.55;
  const lampBase = add(
    new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.035, 12), materials.brass),
  );
  lampBase.position.set(lampX, backSurfaceY + 0.017, backCounterZ + 0.05);
  const lampStem = add(
    new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.26, 8), materials.brass),
  );
  lampStem.position.set(lampX, backSurfaceY + 0.16, backCounterZ + 0.05);
  const lampShade = add(
    new THREE.Mesh(
      new THREE.CylinderGeometry(0.155, 0.195, 0.2, 14, 1, true),
      materials.greenShade,
    ),
  );
  lampShade.position.set(lampX, backSurfaceY + 0.38, backCounterZ + 0.05);
  const lampCap = add(
    new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), materials.greenShade),
  );
  lampCap.position.set(lampX, backSurfaceY + 0.48, backCounterZ + 0.05);

  /* plates stacked on a brass rail */
  const plateX = 2.35;
  const plateRail = add(
    new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.86, 8), materials.brass),
  );
  plateRail.position.set(plateX, backSurfaceY + 0.49, backCounterZ + 0.06);
  const plateStack = [];
  for (let i = 0; i < 8; i += 1) {
    plateStack.push({ p: [plateX, backSurfaceY + 0.03 + i * 0.032, backCounterZ + 0.06] });
  }
  instanced(new THREE.CylinderGeometry(0.165, 0.15, 0.024, 16), materials.ceramic, plateStack);

  /* a few tumblers drying on the service counter */
  instanced(
    new THREE.CylinderGeometry(0.052, 0.044, 0.12, 10, 1, true),
    materials.glass,
    [3.3, 3.55, 3.8].map((x) => ({ p: [x, backSurfaceY + 0.065, backCounterZ + 0.12] })),
  );

  /* wine rack above the shelves: bottles lying on their side */
  const rackY0 = floorY + 3.32;
  const rackY1 = floorY + 3.9;
  instanced(new THREE.BoxGeometry(1, 1, 1), materials.darkWood, [
    { p: [3.2, rackY0, backZ + 0.44], s: [5.4, 0.07, 0.5] },
    { p: [3.2, rackY1, backZ + 0.44], s: [5.4, 0.07, 0.5] },
    { p: [0.9, (rackY0 + rackY1) / 2, backZ + 0.44], s: [0.08, 0.6, 0.5] },
    { p: [5.5, (rackY0 + rackY1) / 2, backZ + 0.44], s: [0.08, 0.6, 0.5] },
  ]);

  const rackBottles = [];
  const rackNecks = [];
  for (let row = 0; row < 2; row += 1) {
    for (let i = 0; i < 6; i += 1) {
      const x = 1.3 + i * 0.76;
      const y = rackY0 + 0.17 + row * 0.22;
      rackBottles.push({ p: [x, y, backZ + 0.5], r: [Math.PI / 2, 0, 0] });
      rackNecks.push({ p: [x, y, backZ + 0.82], r: [Math.PI / 2, 0, 0] });
    }
  }
  instanced(new THREE.CylinderGeometry(0.055, 0.055, 0.46, 9), materials.bottleGlass, rackBottles);
  instanced(new THREE.CylinderGeometry(0.026, 0.042, 0.14, 7), materials.bottleGlass, rackNecks);

  /* stemware hanging from a brass rail on the left of the back bar */
  const glassRailY = floorY + 3.94;
  const glassRail = add(
    new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 5.5, 8), materials.brass),
  );
  glassRail.rotation.z = Math.PI / 2;
  glassRail.position.set(-3.1, glassRailY, backZ + 0.64);

  const glassXs = [];
  for (let i = 0; i < 12; i += 1) glassXs.push(-5.6 + i * 0.45);
  // inverted bowls, stems and feet
  instanced(
    new THREE.CylinderGeometry(0.028, 0.078, 0.13, 10, 1, true),
    materials.glass,
    glassXs.map((x) => ({ p: [x, glassRailY - 0.195, backZ + 0.64] })),
  );
  instanced(
    new THREE.CylinderGeometry(0.009, 0.009, 0.11, 6),
    materials.glass,
    glassXs.map((x) => ({ p: [x, glassRailY - 0.075, backZ + 0.64] })),
  );
  instanced(
    new THREE.CylinderGeometry(0.048, 0.048, 0.012, 10),
    materials.glass,
    glassXs.map((x) => ({ p: [x, glassRailY - 0.014, backZ + 0.64] })),
  );

  /* --- beer taps on the counter ------------------------------------- */

  const tapXs = [-3.0, -2.15, 2.0, 2.85];
  for (const gx of [-2.575, 2.425]) {
    const manifold = add(
      new THREE.Mesh(new RoundedBoxGeometry(1.02, 0.07, 0.16, 2, 0.02), materials.brass),
    );
    manifold.position.set(gx, counterTopY + 0.035, barZ + 0.34);

    const tray = add(
      new THREE.Mesh(new RoundedBoxGeometry(1.15, 0.025, 0.42, 2, 0.012), materials.darkWood),
    );
    tray.position.set(gx, counterTopY + 0.012, barZ + 0.62);
  }

  instanced(
    new THREE.CylinderGeometry(0.042, 0.055, 0.24, 10),
    materials.brass,
    tapXs.map((x) => ({ p: [x, counterTopY + 0.21, barZ + 0.34] })),
  );
  instanced(
    new THREE.CylinderGeometry(0.024, 0.024, 0.11, 8),
    materials.brass,
    tapXs.map((x) => ({ p: [x, counterTopY + 0.31, barZ + 0.42], r: [1.15, 0, 0] })),
  );
  instanced(
    new THREE.CylinderGeometry(0.019, 0.019, 0.15, 8),
    materials.brass,
    tapXs.map((x) => ({ p: [x, counterTopY + 0.45, barZ + 0.31], r: [-0.32, 0, 0] })),
  );
  instanced(
    new THREE.SphereGeometry(0.036, 10, 8),
    materials.leather,
    tapXs.map((x) => ({ p: [x, counterTopY + 0.52, barZ + 0.28] })),
  );

  /* three pints waiting on the counter */
  const pintXs = [-1.1, 1.0, 1.35];
  instanced(
    new THREE.CylinderGeometry(0.056, 0.046, 0.19, 10, 1, true),
    materials.glass,
    pintXs.map((x) => ({ p: [x, counterTopY + 0.095, barZ + 0.55] })),
  );
  instanced(
    new THREE.CylinderGeometry(0.05, 0.043, 0.13, 10),
    materials.beer,
    pintXs.map((x) => ({ p: [x, counterTopY + 0.068, barZ + 0.55] })),
  );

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

  /* --- framed pictures above the back bar --------------------------- */

  const paintingA = add(new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.15), materials.paintingA));
  paintingA.position.set(-2.2, floorY + 5.15, backZ + 0.12);

  const frameA = add(
    new THREE.Mesh(new THREE.BoxGeometry(1.68, 1.33, 0.09), materials.brass),
  );
  frameA.position.set(-2.2, floorY + 5.15, backZ + 0.06);

  const paintingB = add(new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.86), materials.paintingB));
  paintingB.position.set(2.6, floorY + 5.1, backZ + 0.12);
  const frameB = add(
    new THREE.Mesh(new THREE.BoxGeometry(1.26, 1.02, 0.09), materials.brass),
  );
  frameB.position.set(2.6, floorY + 5.1, backZ + 0.06);

  /* --- loose furniture (clock, paintings, booths, chairs, rugs...) --- */

  const furniture = buildPubFurniture({ group, floorY, backZ, halfW, depth, add });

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

  makeSconce(6.9, floorY + 3.9, backZ + 0.32);
  makeSconce(-6.9, floorY + 3.9, backZ + 0.32);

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

  // the only added light: the little lamp on the back counter
  const lampLight = new THREE.PointLight(0xffbe78, 14, 5.5, 2);
  lampLight.position.set(lampX, backSurfaceY + 0.42, backCounterZ + 0.2);
  group.add(lampLight);
  lights.push(lampLight);

  // Note: the light intensities created above are final. There is no per-frame
  // modulation of lights or emissive values anywhere in this room.

  /* --- animation ---------------------------------------------------- */

  /*
   * Lighting is deliberately STEADY. There used to be a slow "candle
   * breathing" sine on every light plus sine-driven emissiveIntensity on the
   * bottle glass, the night window and the lamp shades. With the bloom pass
   * running, any pixel hovering around the threshold pops in and out of the
   * glow from frame to frame, which reads exactly like flickering sparkles —
   * the one thing the player asked not to see. Intensities and emissive
   * values are now set once at build time and never touched again; the wall
   * clock is the only thing that still moves.
   */
  const update = (dt, elapsed) => {
    furniture?.update?.(dt, elapsed);
  };

  const dispose = () => {
    furniture?.dispose?.();
    scene.remove(group);
    group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
    });
    for (const mat of Object.values(materials)) mat.dispose?.();
    floorTex.dispose();
    wallTex.dispose();
    nightTex.dispose();
    panelTex.dispose();
    panelBump.dispose();
    boardTex.dispose();
    boardBump.dispose();
    barTopTex.dispose();
    barTopBump.dispose();
    paintingTexA.dispose();
    paintingTexB.dispose();
    backdrop.dispose();
  };

  return { group, lights, update, dispose };
}

export default buildPub;
