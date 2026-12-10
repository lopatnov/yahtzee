/**
 * Procedural Canvas textures for the Yahtzee table.
 *
 * Nothing here loads from disk: wood grain, emerald velvet, the six dice
 * faces (+ bump / emissive maps) and a small warm environment map are all
 * painted into <canvas> elements at runtime.
 *
 * All exported helpers are cheap to call repeatedly — results are cached.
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

function rgba(hex, alpha) {
  const c = new THREE.Color(hex);
  return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${alpha})`;
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

/** Sprinkles fine monochrome noise over a canvas (cheap "material tooth"). */
function addNoise(ctx, size, amount, mono = true) {
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * amount;
    if (mono) {
      d[i] += n;
      d[i + 1] += n;
      d[i + 2] += n;
    } else {
      d[i] += (Math.random() - 0.5) * amount;
      d[i + 1] += (Math.random() - 0.5) * amount;
      d[i + 2] += (Math.random() - 0.5) * amount;
    }
  }
  ctx.putImageData(img, 0, 0);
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

/* ------------------------------------------------------------------ */
/* wood                                                               */
/* ------------------------------------------------------------------ */

/**
 * Dark lacquered walnut / mahogany.
 * Returns { map, roughnessMap } where the roughness map keeps the lacquer
 * glossy (dark values) with slightly rougher grain lines.
 */
export function createWoodTextures({
  size = 1024,
  base = '#3a1a0e',
  light = '#7a3d1c',
  dark = '#1b0b06',
  repeat = [3, 1.4],
} = {}) {
  const colorCanvas = makeCanvas(size);
  const roughCanvas = makeCanvas(size);
  const c = ctx2d(colorCanvas);
  const r = ctx2d(roughCanvas);

  // base + broad warmth
  const grad = c.createLinearGradient(0, 0, size, size * 0.35);
  grad.addColorStop(0, base);
  grad.addColorStop(0.45, light);
  grad.addColorStop(1, base);
  c.fillStyle = grad;
  c.fillRect(0, 0, size, size);

  r.fillStyle = '#2e2e2e'; // ~0.18 roughness: heavily lacquered
  r.fillRect(0, 0, size, size);

  // long wavy grain lines
  const lines = 340;
  for (let i = 0; i < lines; i++) {
    const y0 = Math.random() * size;
    const amp = rand(3, 26);
    const freq = rand(0.6, 2.4);
    const phase = Math.random() * Math.PI * 2;
    const isDark = Math.random() > 0.42;
    const alpha = isDark ? rand(0.05, 0.2) : rand(0.03, 0.12);
    const width = rand(0.6, 3.4);
    c.strokeStyle = isDark ? rgba(dark, alpha) : rgba(light, alpha * 0.9);
    c.lineWidth = width;
    c.beginPath();
    for (let x = 0; x <= size; x += 8) {
      const t = x / size;
      const y = y0 + Math.sin(t * Math.PI * 2 * freq + phase) * amp + Math.sin(t * 13.3 + phase) * 2.4;
      if (x === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();

    r.strokeStyle = isDark ? 'rgba(70,70,70,0.34)' : 'rgba(20,20,20,0.22)';
    r.lineWidth = width * 1.2;
    r.beginPath();
    for (let x = 0; x <= size; x += 8) {
      const t = x / size;
      const y = y0 + Math.sin(t * Math.PI * 2 * freq + phase) * amp + Math.sin(t * 13.3 + phase) * 2.4;
      if (x === 0) r.moveTo(x, y);
      else r.lineTo(x, y);
    }
    r.stroke();
  }

  // figure: a few concentric "cathedral" arcs
  for (let k = 0; k < 4; k++) {
    const cx = Math.random() * size;
    const cy = Math.random() * size;
    const rings = 6 + Math.floor(Math.random() * 6);
    for (let i = 0; i < rings; i++) {
      c.strokeStyle = rgba(i % 2 ? dark : light, rand(0.05, 0.12));
      c.lineWidth = rand(2, 6);
      c.beginPath();
      c.ellipse(cx, cy, 26 + i * rand(12, 22), 10 + i * rand(5, 12), rand(-0.4, 0.4), 0, Math.PI * 2);
      c.stroke();
    }
  }

  // knots
  for (let k = 0; k < 5; k++) {
    const cx = Math.random() * size;
    const cy = Math.random() * size;
    const rad = rand(5, 16);
    const kg = c.createRadialGradient(cx, cy, 0, cx, cy, rad);
    kg.addColorStop(0, rgba(dark, 0.85));
    kg.addColorStop(0.55, rgba(dark, 0.35));
    kg.addColorStop(1, rgba(dark, 0));
    c.fillStyle = kg;
    c.beginPath();
    c.arc(cx, cy, rad, 0, Math.PI * 2);
    c.fill();
  }

  addNoise(c, size, 16);
  addNoise(r, size, 26);

  return {
    map: toTexture(colorCanvas, { repeat }),
    roughnessMap: toTexture(roughCanvas, { srgb: false, repeat }),
  };
}

/* ------------------------------------------------------------------ */
/* felt                                                               */
/* ------------------------------------------------------------------ */

/**
 * Deep emerald velvet. Micro-fibre noise in colour + bump, roughness map
 * that stays near 0.9 so the cloth never looks plastic.
 */
export function createFeltTextures({ size = 512, repeat = [10, 8] } = {}) {
  const colorCanvas = makeCanvas(size);
  const bumpCanvas = makeCanvas(size);
  const roughCanvas = makeCanvas(size);
  const c = ctx2d(colorCanvas);
  const b = ctx2d(bumpCanvas);
  const r = ctx2d(roughCanvas);

  // emerald body with a soft centre lift
  const grad = c.createRadialGradient(size * 0.5, size * 0.45, size * 0.05, size * 0.5, size * 0.5, size * 0.72);
  grad.addColorStop(0, '#12503c');
  grad.addColorStop(0.55, '#0c3a2c');
  grad.addColorStop(1, '#07261d');
  c.fillStyle = grad;
  c.fillRect(0, 0, size, size);

  b.fillStyle = '#808080';
  b.fillRect(0, 0, size, size);
  r.fillStyle = '#e6e6e6'; // ~0.9 roughness
  r.fillRect(0, 0, size, size);

  // woven grid + fibres
  for (let i = 0; i < size; i += 3) {
    c.strokeStyle = rgba('#1d7a5c', 0.05);
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(i, 0);
    c.lineTo(i, size);
    c.stroke();
    c.strokeStyle = rgba('#05201a', 0.05);
    c.beginPath();
    c.moveTo(0, i);
    c.lineTo(size, i);
    c.stroke();
  }

  const fibres = 5200;
  for (let i = 0; i < fibres; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = rand(1.5, 6);
    const ang = rand(-0.9, 0.9);
    const bright = Math.random() > 0.55;
    c.strokeStyle = bright ? rgba('#2f9a74', rand(0.05, 0.16)) : rgba('#031710', rand(0.05, 0.18));
    c.lineWidth = rand(0.5, 1.4);
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    c.stroke();

    b.strokeStyle = bright ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.14)';
    b.lineWidth = 1;
    b.beginPath();
    b.moveTo(x, y);
    b.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    b.stroke();
  }

  addNoise(c, size, 12, false);
  addNoise(b, size, 18);
  addNoise(r, size, 20);

  return {
    map: toTexture(colorCanvas, { repeat }),
    bumpMap: toTexture(bumpCanvas, { srgb: false, repeat }),
    roughnessMap: toTexture(roughCanvas, { srgb: false, repeat }),
  };
}

/* ------------------------------------------------------------------ */
/* dice faces                                                         */
/* ------------------------------------------------------------------ */

const PIP_GRID = [0.27, 0.5, 0.73];

// pip layout per value, [column, row] on a 3x3 grid, row 0 = top
const PIP_LAYOUT = {
  1: [[1, 1]],
  2: [[0, 0], [2, 2]],
  3: [[0, 0], [1, 1], [2, 2]],
  4: [[0, 0], [2, 0], [0, 2], [2, 2]],
  5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
  6: [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2]],
};

/** The four dice sets, index 0..3 (also exported for the UI). */
export const DICE_SET_SPECS = [
  {
    id: 'ivory',
    name: 'Слоновая кость',
    face: '#f2e6cb',
    faceEdge: '#cdb488',
    pip: '#c8a02c',
    pipRim: '#8d6a14',
    pipGlow: '#ffd977',
    glowStrength: 0.16,
    material: {
      color: 0xffffff,
      roughness: 0.44,
      metalness: 0.02,
      clearcoat: 0.28,
      clearcoatRoughness: 0.52,
      envMapIntensity: 0.32,
      sheen: 0.2,
      sheenColor: 0xfff0d0,
    },
  },
  {
    id: 'amber',
    name: 'Янтарь',
    face: '#c9752a',
    faceEdge: '#7a3f10',
    pip: '#fff4dd',
    pipRim: '#e8c9a0',
    pipGlow: '#ffe9c0',
    glowStrength: 0.42,
    material: {
      color: 0xffffff,
      roughness: 0.24,
      metalness: 0.0,
      transmission: 0.42,
      thickness: 1.0,
      ior: 1.48,
      attenuationColor: 0xffa63d,
      attenuationDistance: 1.5,
      clearcoat: 0.5,
      clearcoatRoughness: 0.26,
      envMapIntensity: 0.55,
      transparent: true,
    },
  },
  {
    id: 'obsidian',
    name: 'Обсидиан',
    face: '#111318',
    faceEdge: '#05060a',
    pip: '#2ce3cb',
    pipRim: '#0d6f66',
    pipGlow: '#5afff0',
    glowStrength: 0.38,
    material: {
      color: 0xffffff,
      roughness: 0.3,
      metalness: 0.28,
      clearcoat: 0.45,
      clearcoatRoughness: 0.3,
      envMapIntensity: 0.5,
    },
  },
  {
    id: 'jade',
    name: 'Нефрит',
    face: '#1d5a44',
    faceEdge: '#0a2b21',
    pip: '#dbe3e6',
    pipRim: '#8e9ba0',
    pipGlow: '#eaf3f6',
    glowStrength: 0.24,
    material: {
      color: 0xffffff,
      roughness: 0.3,
      metalness: 0.05,
      transmission: 0.16,
      thickness: 0.7,
      ior: 1.52,
      clearcoat: 0.4,
      clearcoatRoughness: 0.34,
      envMapIntensity: 0.4,
    },
  },
];

const diceCache = new Map();

function paintFace(ctx, spec, value, size) {
  // base colour with a soft bevel-like vignette
  const g = ctx.createRadialGradient(size * 0.42, size * 0.36, size * 0.06, size * 0.5, size * 0.5, size * 0.78);
  g.addColorStop(0, spec.face);
  g.addColorStop(0.7, spec.face);
  g.addColorStop(1, spec.faceEdge);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // speckle / marble tooth
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = rgba(i % 2 ? '#ffffff' : '#000000', rand(0.01, 0.05));
    ctx.beginPath();
    ctx.arc(Math.random() * size, Math.random() * size, rand(0.6, 3.2), 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintPips(ctx, spec, value, size) {
  const radius = size * 0.088;
  const cells = PIP_LAYOUT[value] || PIP_LAYOUT[1];
  for (const [col, row] of cells) {
    const x = PIP_GRID[col] * size;
    const y = PIP_GRID[row] * size;

    // recess shading: soft dark halo above the pip, light rim below
    ctx.save();
    const halo = ctx.createRadialGradient(x, y - radius * 0.35, radius * 0.2, x, y, radius * 1.75);
    halo.addColorStop(0, rgba('#000000', 0.4));
    halo.addColorStop(0.62, rgba('#000000', 0.16));
    halo.addColorStop(1, rgba('#000000', 0));
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y, radius * 1.8, 0, Math.PI * 2);
    ctx.fill();

    // the pip itself: lit from bottom (it sits in a hole)
    const pipGrad = ctx.createRadialGradient(x - radius * 0.25, y + radius * 0.3, radius * 0.12, x, y, radius);
    pipGrad.addColorStop(0, spec.pip);
    pipGrad.addColorStop(0.72, spec.pip);
    pipGrad.addColorStop(1, spec.pipRim);
    ctx.fillStyle = pipGrad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();

    // inner highlight along the lower edge -> "deep" hole reading
    ctx.strokeStyle = rgba('#ffffff', 0.32);
    ctx.lineWidth = Math.max(1, size * 0.006);
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.78, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();

    // upper inner shadow
    ctx.strokeStyle = rgba('#000000', 0.42);
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.82, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    ctx.restore();
  }
}

function paintBump(ctx, value, size) {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  const radius = size * 0.088;
  const cells = PIP_LAYOUT[value] || PIP_LAYOUT[1];
  for (const [col, row] of cells) {
    const x = PIP_GRID[col] * size;
    const y = PIP_GRID[row] * size;
    const g = ctx.createRadialGradient(x, y, radius * 0.2, x, y, radius * 1.12);
    g.addColorStop(0, '#000000');
    g.addColorStop(0.72, '#0a0a0a');
    g.addColorStop(1, '#ffffff');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, radius * 1.12, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintEmissive(ctx, spec, value, size) {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);
  const radius = size * 0.088;
  const cells = PIP_LAYOUT[value] || PIP_LAYOUT[1];
  for (const [col, row] of cells) {
    const x = PIP_GRID[col] * size;
    const y = PIP_GRID[row] * size;
    const g = ctx.createRadialGradient(x, y, radius * 0.15, x, y, radius * 1.5);
    g.addColorStop(0, spec.pipGlow);
    g.addColorStop(0.55, rgba(spec.pipGlow, 0.85));
    g.addColorStop(1, rgba(spec.pipGlow, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, radius * 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Six face texture sets for one dice set, in the material order of
 * BoxGeometry/RoundedBoxGeometry: +X, -X, +Y, -Y, +Z, -Z.
 * Values are laid out so opposite faces sum to seven.
 */
export function createDiceTextures(setIndex = 0, { size = 512 } = {}) {
  const index = typeof setIndex === 'string'
    ? Math.max(0, DICE_SET_SPECS.findIndex((s) => s.id === setIndex))
    : Math.max(0, Math.min(DICE_SET_SPECS.length - 1, setIndex | 0));
  const spec = DICE_SET_SPECS[index];
  const key = `${spec.id}:${size}`;
  if (diceCache.has(key)) return diceCache.get(key);

  // material slot -> pip value (opposite faces sum to 7)
  const faceValues = [3, 4, 1, 6, 2, 5];
  const faces = faceValues.map((value) => {
    const colorCanvas = makeCanvas(size);
    const bumpCanvas = makeCanvas(size);
    const emissiveCanvas = makeCanvas(size);
    const c = ctx2d(colorCanvas);
    const b = ctx2d(bumpCanvas);
    const e = ctx2d(emissiveCanvas);

    paintFace(c, spec, value, size);
    paintPips(c, spec, value, size);
    paintBump(b, value, size);
    paintEmissive(e, spec, value, size);

    return {
      value,
      map: toTexture(colorCanvas, { repeat: [1, 1], anisotropy: 8 }),
      bumpMap: toTexture(bumpCanvas, { srgb: false, repeat: [1, 1], anisotropy: 8 }),
      emissiveMap: toTexture(emissiveCanvas, { repeat: [1, 1], anisotropy: 8 }),
    };
  });

  const result = { spec, index, faces };
  diceCache.set(key, result);
  return result;
}

/** Soft radial gold sprite used for the highlight halo under a die. */
export function createHaloTexture(size = 128) {
  const canvas = makeCanvas(size);
  const c = ctx2d(canvas);
  const g = c.createRadialGradient(size / 2, size / 2, size * 0.05, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,214,140,0.95)');
  g.addColorStop(0.35, 'rgba(255,190,90,0.42)');
  g.addColorStop(0.7, 'rgba(255,160,60,0.14)');
  g.addColorStop(1, 'rgba(255,150,50,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Warm club interior used as scene.environment so the physical / transmissive
 * dice have something to reflect. Returns a PMREM-processed texture.
 */
export function createEnvironment(renderer) {
  const canvas = makeCanvas(512, 256);
  const c = ctx2d(canvas);
  const g = c.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#3a2a1c');
  g.addColorStop(0.32, '#241a18');
  g.addColorStop(0.62, '#0e0d16');
  g.addColorStop(1, '#030407');
  c.fillStyle = g;
  c.fillRect(0, 0, 512, 256);

  // warm pendant lamp glow above the table
  const lamp = c.createRadialGradient(256, 26, 4, 256, 26, 150);
  lamp.addColorStop(0, 'rgba(255,224,170,1)');
  lamp.addColorStop(0.25, 'rgba(255,196,120,0.55)');
  lamp.addColorStop(1, 'rgba(255,180,100,0)');
  c.fillStyle = lamp;
  c.fillRect(0, 0, 512, 256);

  // cool room bounce at the horizon
  const cool = c.createRadialGradient(60, 150, 10, 60, 150, 190);
  cool.addColorStop(0, 'rgba(110,130,255,0.35)');
  cool.addColorStop(1, 'rgba(90,110,255,0)');
  c.fillStyle = cool;
  c.fillRect(0, 0, 512, 256);

  const source = new THREE.CanvasTexture(canvas);
  source.mapping = THREE.EquirectangularReflectionMapping;
  source.colorSpace = THREE.SRGBColorSpace;

  let texture = source;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const rt = pmrem.fromEquirectangular(source);
    texture = rt.texture;
    pmrem.dispose();
    source.dispose();
  } catch {
    // PMREM unavailable (very old driver) — the raw equirect map still works.
    texture = source;
  }
  return texture;
}

/** Frees every cached dice texture (used by DiceTable#dispose). */
export function disposeTextureCache() {
  for (const entry of diceCache.values()) {
    for (const face of entry.faces) {
      face.map.dispose();
      face.bumpMap.dispose();
      face.emissiveMap.dispose();
    }
  }
  diceCache.clear();
}
