/**
 * DiceTable — the 3D stage: vintage club table, five physics dice, procedural
 * audio hooks and the whole "game feel" layer (hover, held tray, glow,
 * celebration pulse).
 *
 * Public API (fixed contract, used by src/main.js):
 *
 *   const table = new DiceTable(container, { timeScale?: number, diceSet?: number });
 *   table.roll()                    -> Promise<number[]>   // values 1..6 per die
 *   table.toggleHeld(i) / setHeld(i, bool) / isHeld(i) / table.held -> boolean[]
 *   table.resetHeld()               -> Promise<void>
 *   table.onDieClick(cb)            // cb(index) — the game decides what to do
 *   table.onCupClick(cb)            // cb() — clicking the cup starts a roll
 *   table.setInteractive(false)
 *   table.highlightDice([0,2])
 *   table.setDiceSet(0..3)
 *   table.celebrate()
 *   table.setTimeScale(1..4)
 *   table.setViewInset(rightPx)     // slide the view left of an overlay panel
 *   table.firstRender               -> Promise<void>
 *   table.values                    -> number[5]
 *   table.isRolling                 -> boolean
 *   table.dispose()
 *   DiceTable.DICE_SETS             -> [{id, name}] x4
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer';
import { RenderPass } from 'three/addons/postprocessing/RenderPass';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass';
import { OutputPass } from 'three/addons/postprocessing/OutputPass';
import * as CANNON from 'cannon-es';

import { audio } from './audio.js';
import { buildPub } from './pub.js';
import {
  createWoodTextures,
  createFeltTextures,
  createDiceTextures,
  createHaloTexture,
  createEnvironment,
  disposeTextureCache,
  DICE_SET_SPECS,
} from './textures.js';

/* ------------------------------------------------------------------ */
/* constants                                                          */
/* ------------------------------------------------------------------ */

const DIE = 1;
const HALF = DIE / 2;

const FELT_W = 11;
const FELT_D = 8;
const RIM = 1.3;
const RIM_H = 0.42;
const WALL_H = 1.15;
const TRAY_Z = FELT_D / 2 + RIM / 2; // 4.65 — wooden tray on the near frame
const TRAY_TOP = RIM_H + 0.2;
const TRAY_DIE_Y = TRAY_TOP + HALF;
const SLOT_GAP = 1.33;
const REST_Z = -0.35;
const REST_GAP = 1.3;

// ---- dice cup ------------------------------------------------------
// Substantial leather shaker — clearly bigger than the wooden rail (RIM=1.3,
// RIM_H=0.42): diameter ≈ 1.9, height ≈ 2.3 (5.5× rail height).
// Stands on the LEFT wooden frame, pulled along the rim toward the near edge
// (z = 2.0, still well clear of the front rim at z ≈ 4.65).
const CUP_TOP_R = 0.95;
const CUP_BOT_R = 0.8;
const CUP_H = 2.3;
const CUP_DIE_SCALE = 0.34; // dice shrink while inside the cup
// Rest position: on the left wooden frame.
const CUP_REST_Z = 2.0; // near-edge end of the LEFT rim (front rim is at z ≈ 4.65)
const CUP_REST = new THREE.Vector3(-(FELT_W / 2 + RIM * 0.55), RIM_H + CUP_H / 2, CUP_REST_Z);
// Pick-up point: lift cup up and slightly toward centre before shaking
const CUP_PICK = new THREE.Vector3(-(FELT_W / 2 + RIM * 0.2), CUP_H / 2 + 1.2, CUP_REST_Z);
// Shake spot: lifted higher for visibility
const CUP_SHAKE = new THREE.Vector3(-(FELT_W / 2 + RIM * 0.15), CUP_H / 2 + 1.8, CUP_REST_Z);
// Pour point: above the felt centre-left, well away from the cup rest
const CUP_POUR = new THREE.Vector3(-1.8, 2.8, 0.4);
const CUP_POUR_TILT = -2.5; // mouth faces down onto the felt
const CUP_PHASE_TIME = { gather: 0.7, shake: 0.95, carry: 0.3, pour: 0.55, back: 0.45 };
const CUP_TOTAL_TIME = 3.0;
const CUP_MIN_TOTAL = 0.35;

// material slot order of BoxGeometry / RoundedBoxGeometry: +X, -X, +Y, -Y, +Z, -Z
const FACE_VALUES = [3, 4, 1, 6, 2, 5];
const VALUE_TO_SLOT = { 1: 2, 2: 4, 3: 0, 4: 1, 5: 5, 6: 3 };
const LOCAL_NORMALS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

const UP = new THREE.Vector3(0, 1, 0);
const GOLD = new THREE.Color(0xffc056);
const WHITE = new THREE.Color(0xffffff);
const FIXED_STEP = 1 / 120;
// A settled die is readable only when one of its six face normals is (nearly)
// exactly parallel to world up. Below this the die is leaning on another die or
// the rim — standing on an edge, with no value on top.
const FLAT_DOT = 0.999;

const clamp = (v, min, max) => {
  if (v < min) return min;
  if (v > max) return max;
  return v;
};
const rand = (min, max) => min + Math.random() * (max - min);
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const _v3 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _q3 = new THREE.Quaternion();

/* ------------------------------------------------------------------ */
/* class                                                              */
/* ------------------------------------------------------------------ */

export class DiceTable {
  /** The four dice materials offered to players. */
  static DICE_SETS = DICE_SET_SPECS.map((s) => ({ id: s.id, name: s.name }));

  constructor(container, opts = {}) {
    if (!container) throw new Error('DiceTable needs a container element');

    this.container = container;
    this.opts = opts;
    this.timeScale = clamp(Number(opts.timeScale) || 1, 0.2, 8);
    this.diceSetIndex = clamp(Number(opts.diceSet) || 0, 0, DICE_SET_SPECS.length - 1);
    this._rolling = false;

    this._held = [false, false, false, false, false];
    this._dice = [];
    this._anims = [];
    this._fixes = [];
    this._halos = [];
    this._materials = new Map();
    this._highlight = new Set();
    this._hover = -1;
    this._interactive = true;
    this._onDieClick = null;
    this._onCupClick = null;
    this._cupHovered = false;
    this._rollPromise = null;
    this._rollResolve = null;
    this._rollTime = 0;
    this._stillTime = 0;
    this._fixStarted = false;
    this._acc = 0;
    this._elapsed = 0;
    this._last = 0;
    this._celebrateT = 0;
    this._disposed = false;
    this._resolveFirstRender = null;
    this._rejectFirstRender = null;
    this.firstRender = new Promise((resolve, reject) => {
      this._resolveFirstRender = resolve;
      this._rejectFirstRender = reject;
    });
    this._pointerInside = false;
    this._viewInset = 0;
    this._pointerDown = { x: 0, y: 0, t: 0 };
    this._pointer = new THREE.Vector2(-10, -10);
    this._raycaster = new THREE.Raycaster();

    this._buildRenderer();
    this._buildScene();
    this._buildPub();
    this._buildPhysics();
    this._buildTable();
    this._buildDice();
    this._buildCup();
    this._bindEvents();

    this._last = performance.now();
    this._raf = requestAnimationFrame(this._frame);
  }

  /* ---------------------------------------------------------------- */
  /* setup                                                             */
  /* ---------------------------------------------------------------- */

  _buildRenderer() {
    const width = Math.max(1, this.container.clientWidth || 960);
    const height = Math.max(1, this.container.clientHeight || 640);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    // three r186 removed PCFSoftShadowMap; PCF + a wide shadow radius is the
    // soft look we want (and it does not warn in the console).
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    canvas.style.outline = 'none';
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x05060a);
    this.scene.fog = new THREE.FogExp2(0x05060a, 0.018);

    // 44 was tuned for a cup resting at z = 0.3; the cup now stands further
    // along the left rim toward the near edge (z = 2.0), which pushes it closer
    // to the camera and therefore further left on screen — widen the framing a
    // touch so the whole shaker stays inside the canvas.
    this._baseFov = 46;
    this.camera = new THREE.PerspectiveCamera(this._baseFov, width / height, 0.6, 120);
    this._camTarget = new THREE.Vector3(0, 0.3, 0.85);
    const dist = 16.5;
    const elevation = THREE.MathUtils.degToRad(58);
    this.camera.position.set(
      0,
      this._camTarget.y + Math.sin(elevation) * dist,
      this._camTarget.z + Math.cos(elevation) * dist,
    );
    this.camera.lookAt(this._camTarget);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.copy(this._camTarget);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.enablePan = false;
    this.controls.rotateSpeed = 0.45;
    this.controls.zoomSpeed = 0.6;
    this.controls.minDistance = 11;
    this.controls.maxDistance = 25;
    this.controls.minPolarAngle = 0.32;
    this.controls.maxPolarAngle = 1.14;
    this.controls.minAzimuthAngle = -0.42;
    this.controls.maxAzimuthAngle = 0.42;
    this.controls.update();

    const size = new THREE.Vector2(width, height);
    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.composer.setSize(width, height);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);
    // Bloom is kept for the table only. The pub behind it is full of small,
    // glossy details (brass rails, bottle glass, lamp shades) and at the old
    // 1.05 threshold every one of them crossed into the glow: the background
    // twinkled. A high threshold means only genuinely hot pixels bloom, so the
    // room stays steady, while the celebrate() pulse below still lifts the
    // strength for a beat and the dice pips keep their own emissive trim.
    this.bloom = new UnrealBloomPass(size, 0.13, 0.45, 1.45);
    this._bloomBase = 0.13;
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  _buildScene() {
    try {
      this.scene.environment = createEnvironment(this.renderer);
      this.scene.environmentIntensity = 0.5;
    } catch (err) {
      /* environment is a nice-to-have */
    }

    // cool blue-violet room ambience
    this.hemi = new THREE.HemisphereLight(0x8fa0ff, 0x1a0f22, 0.95);
    this.hemi.position.set(0, 12, 0);
    this.scene.add(this.hemi);

    this.fill = new THREE.DirectionalLight(0x7486ff, 0.55);
    this.fill.position.set(-8, 7, -7);
    this.scene.add(this.fill);

    // warm pendant lamp above the table
    this.spot = new THREE.SpotLight(0xffdfa8, 175, 40, 0.66, 0.55, 2);
    this._spotBase = 175;
    this.spot.position.set(0, 9.2, 1.2);
    this.spot.castShadow = true;
    this.spot.shadow.mapSize.set(2048, 2048);
    this.spot.shadow.camera.near = 1;
    this.spot.shadow.camera.far = 26;
    this.spot.shadow.bias = -0.0007;
    this.spot.shadow.normalBias = 0.022;
    this.spot.shadow.radius = 4;
    this.spot.target.position.set(0, 0, 0.5);
    this.scene.add(this.spot);
    this.scene.add(this.spot.target);

    // small warm lift on the near edge so the tray reads
    this.frontFill = new THREE.PointLight(0xffc38a, 24, 18, 2);
    this.frontFill.position.set(0, 4.6, 7.4);
    this.scene.add(this.frontFill);

    // no dust motes: a busy, glittering background was explicitly unwanted.
    this._buildPubBackdrop();
  }

  /**
   * Warm vintage pub around the table (see scene/pub.js). It owns the scene
   * background and fog, so the room never reads as a black void.
   */
  _buildPub() {
    try {
      this.pub = buildPub({ scene: this.scene, renderer: this.renderer, floorY: -1.8 });
    } catch (error) {
      console.warn('[yahtzee] pub interior unavailable', error);
      this.pub = null;
    }
  }

  _buildPubBackdrop() {
    if (this.pub) return;
    // Fallback when buildPub is missing: still no black void.
    const geo = new THREE.SphereGeometry(60, 24, 16);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x241610,
      side: THREE.BackSide,
      fog: false,
    });
    this.scene.add(new THREE.Mesh(geo, mat));
    this.scene.fog = new THREE.FogExp2(0x1a1109, 0.02);
  }

  _buildDust() {
    // Kept as a no-op: the floating motes read as visual noise on top of the
    // pub background. The atmospheric layer is now the room itself.
  }

  _buildPhysics() {
    this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, -32, 0), allowSleep: true });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.solver.iterations = 20;
    this.world.solver.tolerance = 0.001;
    this.world.defaultContactMaterial.friction = 0.32;
    this.world.defaultContactMaterial.restitution = 0.22;

    this.feltMat = new CANNON.Material('felt');
    this.diceMat = new CANNON.Material('dice');
    this.wallMat = new CANNON.Material('wall');

    this.world.addContactMaterial(
      new CANNON.ContactMaterial(this.diceMat, this.feltMat, { friction: 0.34, restitution: 0.28 }),
    );
    this.world.addContactMaterial(
      new CANNON.ContactMaterial(this.diceMat, this.diceMat, { friction: 0.22, restitution: 0.34 }),
    );
    this.world.addContactMaterial(
      new CANNON.ContactMaterial(this.diceMat, this.wallMat, { friction: 0.12, restitution: 0.42 }),
    );

    // table surface
    const floor = new CANNON.Body({
      mass: 0,
      shape: new CANNON.Box(new CANNON.Vec3(FELT_W / 2, 0.1, FELT_D / 2)),
      material: this.feltMat,
      position: new CANNON.Vec3(0, -0.1, 0),
    });
    this.world.addBody(floor);

    // invisible rails around the felt
    const railH = WALL_H;
    const rails = [
      { p: [0, railH / 2, FELT_D / 2 + 0.1], h: [FELT_W / 2 + 0.2, railH / 2, 0.1] },
      { p: [0, railH / 2, -FELT_D / 2 - 0.1], h: [FELT_W / 2 + 0.2, railH / 2, 0.1] },
      { p: [FELT_W / 2 + 0.1, railH / 2, 0], h: [0.1, railH / 2, FELT_D / 2 + 0.2] },
      { p: [-FELT_W / 2 - 0.1, railH / 2, 0], h: [0.1, railH / 2, FELT_D / 2 + 0.2] },
    ];
    for (const rail of rails) {
      this.world.addBody(
        new CANNON.Body({
          mass: 0,
          shape: new CANNON.Box(new CANNON.Vec3(rail.h[0], rail.h[1], rail.h[2])),
          material: this.wallMat,
          position: new CANNON.Vec3(rail.p[0], rail.p[1], rail.p[2]),
        }),
      );
    }
  }

  _buildTable() {
    const wood = createWoodTextures();
    const felt = createFeltTextures();

    // Oiled matte timber: no clearcoat at all. Real wood is not lacquered
    // plastic — it scatters light instead of mirroring it, so the rails are a
    // plain dielectric MeshStandardMaterial with a broad, high roughness, almost
    // no metalness and a weak environment contribution. That also kills the
    // specular fireflies (blue/yellow dots) that a clearcoat over micro-normals
    // used to drag across the board.
    const woodMat = new THREE.MeshStandardMaterial({
      map: wood.map,
      roughnessMap: wood.roughnessMap,
      normalMap: wood.normalMap,
      normalScale: new THREE.Vector2(0.25, 0.25),
      roughness: 0.58,
      metalness: 0.0,
      envMapIntensity: 0.3,
    });
    const woodTrimMat = new THREE.MeshStandardMaterial({
      map: wood.map,
      roughnessMap: wood.roughnessMap,
      normalMap: wood.normalMap,
      normalScale: new THREE.Vector2(0.25, 0.25),
      color: 0x8a6a52,
      roughness: 0.5,
      metalness: 0.0,
      envMapIntensity: 0.3,
    });
    const feltMat = new THREE.MeshStandardMaterial({
      map: felt.map,
      bumpMap: felt.bumpMap,
      bumpScale: 0.03,
      roughnessMap: felt.roughnessMap,
      roughness: 0.92,
      metalness: 0,
      envMapIntensity: 0.22,
    });
    this._woodMat = woodMat;
    this._feltMat = feltMat;

    const outerW = FELT_W + RIM * 2;
    const outerD = FELT_D + RIM * 2;

    const base = new THREE.Mesh(new THREE.BoxGeometry(outerW, 0.7, outerD), woodMat);
    base.position.y = -0.35;
    base.receiveShadow = true;
    this.scene.add(base);

    // massive skirt under the top
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(outerW - 0.6, 1.1, outerD - 0.6), woodMat);
    skirt.position.y = -1.2;
    skirt.receiveShadow = true;
    this.scene.add(skirt);

    const rims = [
      { size: [outerW, RIM_H, RIM], pos: [0, RIM_H / 2, FELT_D / 2 + RIM / 2] },
      { size: [outerW, RIM_H, RIM], pos: [0, RIM_H / 2, -FELT_D / 2 - RIM / 2] },
      { size: [RIM, RIM_H, FELT_D], pos: [FELT_W / 2 + RIM / 2, RIM_H / 2, 0] },
      { size: [RIM, RIM_H, FELT_D], pos: [-FELT_W / 2 - RIM / 2, RIM_H / 2, 0] },
    ];
    // Every rail is a separate board: its own grain rotation / offset / repeat,
    // so the four rims never look stamped out of one strip. The long rims run
    // the grain along X, the side rims along Z (texture rotated a quarter turn).
    const rimGrain = [
      { repeat: [7.2, 1.05], rotation: 0, offset: [0.03, 0.12] },
      { repeat: [7.2, 1.05], rotation: 0, offset: [0.55, 0.63] },
      { repeat: [5.4, 0.95], rotation: Math.PI / 2, offset: [0.28, 0.05] },
      { repeat: [5.4, 0.95], rotation: Math.PI / 2, offset: [0.79, 0.47] },
    ];
    for (let i = 0; i < rims.length; i++) {
      const r = rims[i];
      const grain = rimGrain[i % rimGrain.length];
      const rimMat = woodMat.clone();
      const tune = (source) => {
        const tex = source.clone();
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.center.set(0.5, 0.5);
        tex.rotation = grain.rotation;
        tex.repeat.set(grain.repeat[0], grain.repeat[1]);
        tex.offset.set(grain.offset[0], grain.offset[1]);
        tex.anisotropy = source.anisotropy;
        tex.needsUpdate = true;
        return tex;
      };
      rimMat.map = tune(wood.map);
      rimMat.roughnessMap = tune(wood.roughnessMap);
      rimMat.normalMap = tune(wood.normalMap);
      // Restate the matte parameters on every cloned rail material so no copy
      // can drift back to the glossy look that caused the rim sparkle.
      rimMat.roughness = woodMat.roughness;
      rimMat.metalness = woodMat.metalness;
      rimMat.envMapIntensity = woodMat.envMapIntensity;
      rimMat.normalScale.set(0.25, 0.25);
      rimMat.needsUpdate = true;

      // Rounded, planed edge (same box size, so the physics rails, the cup rest
      // and the frame geometry stay exactly where they were).
      const geo = new RoundedBoxGeometry(r.size[0], r.size[1], r.size[2], 2, 0.055);
      const mesh = new THREE.Mesh(geo, rimMat);
      mesh.position.set(r.pos[0], r.pos[1], r.pos[2]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    }

    // inlaid brass line around the felt
    const brass = new THREE.MeshStandardMaterial({
      color: 0xc9a227,
      metalness: 1,
      roughness: 0.42,
      emissive: 0x3a2606,
      emissiveIntensity: 0.5,
      envMapIntensity: 0.8,
    });
    const lineGeo = new THREE.BoxGeometry(FELT_W + 0.08, 0.03, 0.05);
    for (const z of [FELT_D / 2 + 0.04, -FELT_D / 2 - 0.04]) {
      const line = new THREE.Mesh(lineGeo, brass);
      line.position.set(0, 0.016, z);
      this.scene.add(line);
    }
    const sideGeo = new THREE.BoxGeometry(0.05, 0.03, FELT_D + 0.08);
    for (const x of [FELT_W / 2 + 0.04, -FELT_W / 2 - 0.04]) {
      const line = new THREE.Mesh(sideGeo, brass);
      line.position.set(x, 0.016, 0);
      this.scene.add(line);
    }

    const feltMesh = new THREE.Mesh(new THREE.PlaneGeometry(FELT_W, FELT_D), feltMat);
    feltMesh.rotation.x = -Math.PI / 2;
    feltMesh.position.y = 0.002;
    feltMesh.receiveShadow = true;
    this.scene.add(feltMesh);

    // ---- held dice tray on the near edge -------------------------------
    const tray = new THREE.Mesh(new THREE.BoxGeometry(SLOT_GAP * 4 + 1.4, 0.2, 1.15), woodTrimMat);
    tray.position.set(0, RIM_H + 0.1, TRAY_Z);
    tray.castShadow = true;
    tray.receiveShadow = true;
    this.scene.add(tray);

    const recessMat = new THREE.MeshStandardMaterial({
      color: 0x07130f,
      roughness: 0.95,
      metalness: 0,
    });
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xd9b45a,
      metalness: 1,
      roughness: 0.42,
      emissive: 0xffa53c,
      emissiveIntensity: 0.35,
      envMapIntensity: 0.8,
    });
    this._trayRingMat = ringMat;
    this._ringBase = 0.35;

    for (let i = 0; i < 5; i++) {
      const x = this._slotX(i);
      const recess = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.05, 32), recessMat);
      recess.position.set(x, TRAY_TOP + 0.012, TRAY_Z);
      recess.receiveShadow = true;
      this.scene.add(recess);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.615, 0.016, 8, 48), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, TRAY_TOP + 0.03, TRAY_Z);
      this.scene.add(ring);
    }

    // A soft front light for the tray: low and in front of the held dice, so
    // it lifts the wood without blasting the dice faces (the pips must stay
    // readable).
    this.trayLight = new THREE.PointLight(0xffb066, 1.2, 6, 2);
    this._trayBase = 1.2;
    this.trayLight.position.set(0, TRAY_TOP + 0.42, TRAY_Z + 0.9);
    this.scene.add(this.trayLight);
  }

  _buildDice() {
    this._diceGroup = new THREE.Group();
    this.scene.add(this._diceGroup);

    const geometry = new RoundedBoxGeometry(DIE, DIE, DIE, 4, 0.16);
    this._dieGeometry = geometry;

    const haloTexture = createHaloTexture();

    for (let i = 0; i < 5; i++) {
      const mesh = new THREE.Mesh(geometry, this._materialsFor(this.diceSetIndex, i));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.dieIndex = i;
      mesh.position.set(this._restX(i), HALF, REST_Z);
      this._diceGroup.add(mesh);

      const halo = new THREE.Mesh(
        new THREE.PlaneGeometry(2.1, 2.1),
        new THREE.MeshBasicMaterial({
          map: haloTexture,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
        }),
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.set(0, 0.014, 0);
      halo.visible = false;
      halo.userData.dieIndex = i;
      this.scene.add(halo);
      this._halos.push(halo);

      const body = new CANNON.Body({
        mass: 1,
        shape: new CANNON.Box(new CANNON.Vec3(HALF, HALF, HALF)),
        material: this.diceMat,
        linearDamping: 0.11,
        angularDamping: 0.22,
        allowSleep: true,
      });
      body.sleepSpeedLimit = 0.18;
      body.sleepTimeLimit = 0.35;
      body.position.set(this._restX(i), HALF, REST_Z);
      const q = this._quatForValue(1 + (i % 6), rand(-0.14, 0.14));
      body.quaternion.set(q.x, q.y, q.z, q.w);
      body.addEventListener('collide', (event) => this._onCollide(i, event));
      this.world.addBody(body);

      this._dice.push({
        mesh,
        body,
        held: false,
        heldPosition: null,
        heldQuaternion: null,
        returnTarget: null,
        returnQuaternion: null,
        anim: null,
        index: i,
        cup: false,
        inWorld: true,
      });
    }

    // rest in a neat row, asleep, showing their faces
    for (const die of this._dice) {
      die.body.sleep();
      this._syncMesh(die);
    }
  }

  _materialsFor(setIndex, dieIndex) {
    const key = Math.trunc(setIndex);
    let perDie = this._materials.get(key);
    if (!perDie) {
      perDie = [];
      this._materials.set(key, perDie);
    }
    if (!perDie[dieIndex]) {
      const { spec, faces } = createDiceTextures(key);
      perDie[dieIndex] = faces.map((face, slot) => {
        const mat = new THREE.MeshPhysicalMaterial({ ...spec.material });
        mat.map = face.map;
        mat.bumpMap = face.bumpMap;
        mat.bumpScale = 0.055;
        mat.emissiveMap = face.emissiveMap;
        mat.emissive = new THREE.Color(0xffffff);
        mat.emissiveIntensity = spec.glowStrength;
        mat.name = `die-${spec.id}-${dieIndex}-face-${FACE_VALUES[slot]}`;
        mat.userData.baseEmissiveIntensity = spec.glowStrength;
        mat.userData.baseEmissive = mat.emissive.clone();
        mat.userData.faceValue = FACE_VALUES[slot];
        return mat;
      });
    }
    return perDie[dieIndex];
  }

  /* ---------------------------------------------------------------- */
  /* events                                                            */
  /* ---------------------------------------------------------------- */

  _bindEvents() {
    const canvas = this.renderer.domElement;

    this._onPointerMove = (event) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      this._pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      this._pointerInside = true;
      this._updateHover();
    };

    this._onPointerLeave = () => {
      this._pointerInside = false;
      this._pointer.set(-10, -10);
      this._setHover(-1);
      this._cupHovered = false;
      this._resetCupHighlight();
    };

    this._onPointerDown = (event) => {
      audio.unlock();
      this._pointerDown.x = event.clientX;
      this._pointerDown.y = event.clientY;
      this._pointerDown.t = performance.now();
      this._onPointerMove(event);
    };

    this._onPointerUp = (event) => {
      if (!this._interactive) return;
      const dx = event.clientX - this._pointerDown.x;
      const dy = event.clientY - this._pointerDown.y;
      if (dx * dx + dy * dy > 64) return;
      if (performance.now() - this._pointerDown.t > 650) return;

      // Check cup click first (before die picking)
      if (this._checkCupClick(event.clientX, event.clientY)) return;

      const index = this._pick(event.clientX, event.clientY);
      if (index >= 0) {
        audio.click();
        if (typeof this._onDieClick === 'function') this._onDieClick(index);
      }
    };

    canvas.addEventListener('pointermove', this._onPointerMove);
    canvas.addEventListener('pointerleave', this._onPointerLeave);
    canvas.addEventListener('pointerdown', this._onPointerDown);
    canvas.addEventListener('pointerup', this._onPointerUp);

    this._onWinResize = () => this.resize();
    window.addEventListener('resize', this._onWinResize);

    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(() => this.resize());
      this._resizeObserver.observe(this.container);
    }
  }

  /** Check if pointer hit the cup group. Returns true if cup was clicked. */
  _checkCupClick(clientX, clientY) {
    if (this._rolling || !this._cup || this._cup.released === false && this._cup.phase !== 'idle') return false;
    const canvas = this.renderer.domElement;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.camera.updateMatrixWorld();
    this._raycaster.setFromCamera(ndc, this.camera);
    const hits = this._raycaster.intersectObject(this._cup.group, true);
    if (hits.length > 0) {
      // Trigger cup click handler
      if (typeof this._onCupClick === 'function') this._onCupClick();
      return true;
    }
    return false;
  }

  _pick(clientX, clientY) {
    const canvas = this.renderer.domElement;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return -1;
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.camera.updateMatrixWorld();
    this._raycaster.setFromCamera(ndc, this.camera);
    const meshes = this._dice.filter((d) => !d.cup).map((d) => d.mesh);
    const hits = this._raycaster.intersectObjects(meshes, false);
    if (!hits.length) return -1;
    const idx = hits[0].object.userData.dieIndex;
    return typeof idx === 'number' ? idx : -1;
  }

  /* ---------------------------------------------------------------- */
  /* public API                                                        */
  /* ---------------------------------------------------------------- */

  /** True while the dice are tumbling. */
  get isRolling() {
    return this._rolling;
  }

  /** Current face-up value of every die (1..6). */
  get values() {
    return this._dice.map((die) => this._topValue(die.mesh.quaternion));
  }

  /** Which dice are parked in the tray. */
  get held() {
    return this._held.slice();
  }

  /** Throw the dice that are not held and resolve when the table settles. */
  roll() {
    if (this.isRolling) return this._rollPromise;
    const loose = [];
    for (let i = 0; i < 5; i++) if (!this._held[i]) loose.push(i);
    if (!loose.length) return Promise.resolve(this.values);

    audio.feltRustle();
    this._rolling = true;
    this._rollTime = 0;
    this._stillTime = 0;
    this._fixStarted = false;
    this._fixes = [];
    this._rollPromise = new Promise((resolve) => {
      this._rollResolve = resolve;
    });
    this._startCupSequence(loose);
    return this._rollPromise;
  }

  /** Register a callback for clicks on the cup itself. */
  onCupClick(cb) {
    this._onCupClick = typeof cb === 'function' ? cb : null;
  }

  /* ---------------------------------------------------------------- */
  /* dice cup (the shaker)                                             */
  /* ---------------------------------------------------------------- */

  _buildCup() {
    const leather = new THREE.MeshStandardMaterial({
      color: 0x3d261a,
      roughness: 0.72,
      metalness: 0.08,
      envMapIntensity: 0.32,
      side: THREE.DoubleSide,
    });
    const inner = new THREE.MeshStandardMaterial({
      color: 0x140b06,
      roughness: 0.96,
      side: THREE.BackSide,
    });
    const band = new THREE.MeshStandardMaterial({
      color: 0x6d2a20,
      roughness: 0.55,
      metalness: 0.15,
    });
    const brass = new THREE.MeshStandardMaterial({
      color: 0xb08a3c,
      metalness: 1,
      roughness: 0.34,
      envMapIntensity: 0.8,
    });

    const group = new THREE.Group();
    group.name = 'dice-cup';

    const height = CUP_H;
    const topR = CUP_TOP_R;
    const botR = CUP_BOT_R;

    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(topR, botR, height, 40, 1, true),
      leather,
    );
    shell.castShadow = true;
    shell.receiveShadow = true;
    group.add(shell);

    const lining = new THREE.Mesh(
      new THREE.CylinderGeometry(topR - 0.05, botR - 0.05, height - 0.06, 36, 1, true),
      inner,
    );
    group.add(lining);

    // closed bottom, so the dice inside are never visible from below
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(botR - 0.05, botR - 0.05, 0.05, 36),
      leather,
    );
    cap.position.y = -height / 2 + 0.07;
    group.add(cap);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(topR - 0.02, 0.05, 12, 48), brass);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = height / 2;
    group.add(rim);

    const foot = new THREE.Mesh(
      new THREE.CylinderGeometry(botR + 0.03, botR * 0.96, 0.1, 36),
      leather,
    );
    foot.position.y = -height / 2 + 0.03;
    group.add(foot);

    const bandMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(topR * 0.96, botR * 0.99, 0.22, 40, 1, true),
      band,
    );
    bandMesh.position.y = -0.28;
    group.add(bandMesh);

    group.position.copy(CUP_REST);
    group.rotation.set(0, 0.2, -0.05);
    this.scene.add(group);

    // Store original materials for hover highlight
    this._cupOriginalMaterials = {
      rimMat: rim.material,
      bandMat: bandMesh.material,
    };

    // Static physics collider for the cup rest position — prevents dice from
    // ever landing inside the cup volume. cannon-es bodies have no `active`
    // flag: the body simply stays in the world for good, which is exactly what
    // we want (resting dice can never end up inside the cup volume).
    const cupColShape = new CANNON.Cylinder(CUP_BOT_R - 0.05, CUP_TOP_R - 0.05, CUP_H * 0.6, 16);
    this._cupCollider = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC });
    this._cupCollider.addShape(cupColShape);
    this._cupCollider.collisionFilterGroup = 2; // separate group
    this._cupCollider.collisionFilterMask = 1; // only collide with dice (group 1)
    this._cupCollider.position.set(
      CUP_REST.x,
      RIM_H + CUP_H * 0.3,
      CUP_REST.z,
    );
    this.world.addBody(this._cupCollider);

    this._cup = {
      group,
      height,
      topR,
      botR,
      rest: CUP_REST.clone(),
      yaw: 0.2,
      restTilt: -0.05,
      phase: 'idle',
      t: 0,
      dur: CUP_PHASE_TIME.gather,
      k: 1,
      speed: 1,
      dice: [],
      from: [],
      slots: [],
      spin: [],
      shakeT: 0,
      rattle: 0,
      released: true,
      start: { p: CUP_REST.clone(), rx: 0, rz: -0.05 },
    };
    this._cupBusy = false;
  }

  /** Cup-local resting spot of die `k` of `count` inside the cup. */
  _cupSlot(k, count) {
    const angle = (k / Math.max(1, count)) * Math.PI * 2 + 0.5;
    // Packing ring: radial distance ≤ 0.36, i.e. well inside the inner lining
    // (topR-0.05 = 0.90, botR-0.05 = 0.75) even with the die half-diagonal.
    // Dice sit low: local y ∈ [-0.85, -0.55], rim is at +1.15 local → nothing
    // pokes out while the cup is shaken.
    const r = count > 1 ? 0.36 : 0;
    const y = -0.7;
    return new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
  }

  /**
   * Cup-local inner radius at height `y` (the lining frustum runs from
   * topR-0.05 = 0.90 at y = +1.15 down to botR-0.05 = 0.75 at y = -1.15).
   */
  _cupInnerRadius(y) {
    const topR = CUP_TOP_R - 0.05;
    const botR = CUP_BOT_R - 0.05;
    const t = clamp((y + CUP_H / 2) / CUP_H, 0, 1);
    return botR + (topR - botR) * t;
  }

  /** World point of a cup-local point (the cup matrix must be current). */
  _cupToWorld(local) {
    return this._cup.group.localToWorld(local.clone());
  }

  _startCupSequence(loose) {
    const cup = this._cup;
    this._cupBusy = true;
    this._rollTime = 0;
    this._stillTime = 0;
    this._fixStarted = false;
    if (!cup) {
      // no cup built (should not happen) — fall back to the direct throw
      for (const i of loose) this._launch(i);
      this._cupBusy = false;
      return;
    }

    const speed = Math.max(1, this.timeScale);
    cup.speed = speed;
    // the whole cup show is time scaled, with a floor so fast mode still reads
    cup.k = Math.max(1 / speed, CUP_MIN_TOTAL / CUP_TOTAL_TIME);

    cup.dice = loose.slice();
    cup.from = loose.map((i) => this._dice[i].mesh.position.clone());
    cup.slots = loose.map((_, k) => this._cupSlot(k, loose.length));
    cup.spin = loose.map(() => (Math.random() < 0.5 ? -1 : 1) * rand(0.9, 1.7));
    cup.shakeT = 0;
    cup.rattle = rand(0.05, 0.12);
    cup.released = false;
    cup.start = {
      p: cup.group.position.clone(),
      rx: cup.group.rotation.x,
      rz: cup.group.rotation.z,
    };

    for (const i of loose) {
      const die = this._dice[i];
      die.cup = true;
      die.anim = null;
      die.body.velocity.setZero();
      die.body.angularVelocity.setZero();
      die.body.force.setZero();
      die.body.torque.setZero();
      die.body.sleep();
      // out of the simulation entirely: only the cup animation moves it now
      this._detachBody(die);
      // Apply cup scale immediately when entering the cup
      die.mesh.scale.setScalar(CUP_DIE_SCALE);
    }
    // The static cup collider stays in the world the whole time (cannon-es has
    // no `.active` flag): resting dice can never end up inside the cup volume.
    this._enterCupPhase('gather');
    audio.diceHit(0.2);
  }

  _enterCupPhase(name) {
    const cup = this._cup;
    cup.phase = name;
    cup.t = 0;
    cup.dur = (CUP_PHASE_TIME[name] || 0.4) * cup.k;
    cup.start = {
      p: cup.group.position.clone(),
      rx: cup.group.rotation.x,
      rz: cup.group.rotation.z,
    };
  }

  /**
   * Pour the dice out of the mouth onto the felt. Spawn points are collision-free:
   * pairwise distance ≥ 1.15, all inside felt bounds, y ≈ 1.2, ≥ 1.4 from cup.
   * Every die gets a genuinely random orientation and a strong tumble, otherwise
   * the rest-row orientation from _buildDice would survive the whole roll.
   * The cup starts a smooth retreat as soon as the dice are released.
   */
  _releaseDice() {
    const cup = this._cup;
    if (!cup || cup.released) return;
    cup.released = true;

    const group = cup.group;
    group.updateMatrixWorld(true);
    const mouth = this._cupToWorld(new THREE.Vector3(0, cup.height / 2 - 0.25, 0));
    const count = cup.dice.length;

    // Collision-free spawn positions
    const baseY = 1.2; // dropped from well above the felt — plenty of energy
    const radius = 1.15; // ensures pairwise distance ≥ 1.15 for pentagon
    const phase0 = rand(0, Math.PI * 2);

    const spawns = [];
    for (let k = 0; k < count; k += 1) {
      const a = phase0 + (k / Math.max(1, count)) * Math.PI * 2;
      const p = new THREE.Vector3(
        mouth.x + Math.cos(a) * radius,
        baseY,
        mouth.z + Math.sin(a) * radius,
      );
      // Clamp inside felt with margin
      p.x = clamp(p.x, -FELT_W / 2 + 0.7, FELT_W / 2 - 0.7);
      p.z = clamp(p.z, -FELT_D / 2 + 0.7, FELT_D / 2 - 0.7);
      // Ensure ≥ 1.4 units from cup rest position
      const dx = p.x - cup.rest.x;
      const dz = p.z - cup.rest.z;
      const distFromCup = Math.hypot(dx, dz);
      if (distFromCup < 1.4) {
        const pushAngle = Math.atan2(dz, dx);
        p.x += Math.cos(pushAngle) * (1.4 - distFromCup + 0.2);
        p.z += Math.sin(pushAngle) * (1.4 - distFromCup + 0.2);
      }
      spawns.push(p);
    }

    // Rim-relative "towards the table centre" direction, plus the spawn angle of
    // each die, so every die is thrown inward but with its own random spread.
    const toCentre = Math.atan2(-mouth.z, -mouth.x);
    cup.dice.forEach((index, k) => {
      const die = this._dice[index];
      const body = die.body;
      const p = spawns[k];
      die.cup = false;
      die.mesh.scale.setScalar(1);

      // Genuinely random orientation: no face of the old rest row survives.
      const q = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(rand(0, Math.PI * 2), rand(0, Math.PI * 2), rand(0, Math.PI * 2)),
      );
      die.mesh.position.copy(p);
      die.mesh.quaternion.copy(q);
      die.mesh.updateMatrixWorld();

      body.position.set(p.x, p.y, p.z);
      body.quaternion.set(q.x, q.y, q.z, q.w);
      // Horizontal throw toward the felt centre, vertical drop, hard tumble.
      const throwAngle = toCentre + rand(-0.55, 0.55);
      const speed = rand(0.8, 2.6);
      body.velocity.set(
        Math.cos(throwAngle) * speed,
        rand(-3.5, -1.5),
        Math.sin(throwAngle) * speed,
      );
      body.angularVelocity.set(rand(-14, 14), rand(-14, 14), rand(-14, 14));
      body.force.setZero();
      body.torque.setZero();
      this._attachBody(die);
      body.wakeUp();
      body.sleepState = CANNON.Body.AWAKE;
      this._syncMesh(die);
    });

    audio.feltRustle();
    this._cupBusy = false;
    this._rollTime = 0;
    this._stillTime = 0;
    this._fixStarted = false;
    this._fixes = [];
  }

  /** Per-frame cup animation: lift → shake → carry → pour → back to rest. */
  _updateCup(dt) {
    const cup = this._cup;
    if (!cup) return;
    const group = cup.group;

    if (cup.phase === 'idle') {
      const dig = this._cupDig || 0;
      let rx = 0;
      let bob = 0;
      if (dig > 0) {
        this._cupDig = Math.max(0, dig - dt);
        rx = Math.sin(this._elapsed * 26) * 0.03 * dig;
        bob = Math.sin(this._elapsed * 30) * 0.02 * dig;
      }
      // Slow idle breathing sway
      group.position.set(
        cup.rest.x,
        cup.rest.y + Math.sin(this._elapsed * 0.85) * 0.004 + bob,
        cup.rest.z,
      );
      group.rotation.set(rx, cup.yaw, cup.restTilt);
      return;
    }

    const speed = Math.max(1, this.timeScale);
    let budget = Math.min(Math.max(dt, 0.001), 0.05) * speed;
    let guard = 0;
    while (budget > 0 && cup.phase !== 'idle' && guard < 12) {
      guard += 1;
      const dur = Math.max(0.05, cup.dur);
      const remain = Math.max(0, (1 - cup.t) * dur);
      const used = Math.min(budget, remain);
      cup.t = Math.min(1, cup.t + used / dur);
      budget -= used;
      this._applyCupPhase(cup, used);
      if (cup.t >= 1) this._nextCupPhase(cup);
      else break;
    }
  }

  _applyCupPhase(cup, used) {
    const group = cup.group;
    const t = cup.t;

    if (cup.phase === 'gather') {
      // cup lifts off its spot while the dice are drawn up into its mouth
      const e = easeInOut(clamp(t / 0.55, 0, 1));
      group.position.lerpVectors(cup.start.p, CUP_PICK, e);
      group.position.y += Math.sin(Math.PI * e) * 0.45;
      group.rotation.set(
        cup.start.rx * (1 - e),
        cup.yaw,
        THREE.MathUtils.lerp(cup.start.rz, 0, e),
      );
      group.updateMatrixWorld(true);

      const mouthY = group.position.y + cup.height / 2 + 0.5;
      const sA = easeInOut(clamp(t / 0.32, 0, 1));
      const sB = easeInOut(clamp((t - 0.32) / 0.36, 0, 1));
      const sC = easeInOut(clamp((t - 0.68) / 0.32, 0, 1));
      const scale = 1 + (CUP_DIE_SCALE - 1) * clamp(t / 0.25, 0, 1);

      for (let k = 0; k < cup.dice.length; k += 1) {
        const die = this._dice[cup.dice[k]];
        const from = cup.from[k];
        const slot = this._cupToWorld(cup.slots[k]);
        const liftY = Math.max(from.y, mouthY);
        const y0 = from.y + (liftY - from.y) * sA;
        die.mesh.position.set(
          from.x + (slot.x - from.x) * sB,
          y0 + (slot.y - y0) * sC,
          from.z + (slot.z - from.z) * sB,
        );
        die.mesh.scale.setScalar(scale);
        die.mesh.updateMatrixWorld();
      }
      return;
    }

    if (cup.phase === 'shake') {
      // Smooth shake: ~7 Hz primary, amplitudes reduced for less jerkiness
      cup.shakeT += used;
      const env = Math.sin(Math.PI * t);
      const st = cup.shakeT;

      // Combined frequency shake: ~7 Hz primary + ~7 Hz second harmonic
      const tiltZ = (Math.sin(st * 44.0) * 0.22 + Math.sin(st * 44.0) * 0.08) * env;
      const tiltX = (Math.sin(st * 44.0 + 1.1) * 0.22 + Math.sin(st * 44.0 + 0.7) * 0.08) * env;
      // Vertical jitter ±0.04
      const jittY = Math.sin(st * 44.0) * 0.04 * env;
      // Lateral jitter ±0.05
      const jittX = Math.sin(st * 44.0 + 0.5) * 0.05 * env;
      const jittZ = Math.cos(st * 44.0 + 1.3) * 0.05 * env;

      group.position.copy(CUP_SHAKE);
      group.position.x += jittX;
      group.position.y += jittY;
      group.position.z += jittZ;
      group.rotation.set(tiltX, cup.yaw, tiltZ);
      group.updateMatrixWorld(true);

      // Dice bouncing inside the cup
      this._placeDiceInSlots(cup, used, 0.12 * env, 2.5);

      // Throaty rattle: diceHit every ~0.09–0.16 s
      cup.rattle -= used;
      if (cup.rattle <= 0) {
        cup.rattle = rand(0.09, 0.16);
        audio.diceHit(rand(0.15, 0.35));
      }
      return;
    }

    if (cup.phase === 'carry') {
      const e = easeInOut(t);
      group.position.lerpVectors(CUP_SHAKE, CUP_POUR, e);
      group.position.y += Math.sin(Math.PI * e) * 0.12;
      group.rotation.set(0, cup.yaw, THREE.MathUtils.lerp(0, -0.35, e));
      group.updateMatrixWorld(true);
      this._placeDiceInSlots(cup, used, 0.02, 0.6);
      return;
    }

    if (cup.phase === 'pour') {
      const e = easeInOut(clamp(t / 0.85, 0, 1));
      group.position.copy(CUP_POUR);
      group.rotation.set(0, cup.yaw, THREE.MathUtils.lerp(-0.35, CUP_POUR_TILT, e));
      group.updateMatrixWorld(true);
      if (!cup.released) {
        this._placeDiceInSlots(cup, used, 0.04 * e, 0.5 * (1 - e));
        if (t >= 0.62) {
          this._releaseDice();
          this._enterCupPhase('back');
        }
      }
      return;
    }

    // 'back': return to its resting spot on the LEFT frame — fast retreat
    const e = easeInOut(t);
    group.position.lerpVectors(cup.start.p, cup.rest, e);
    group.position.y += Math.sin(Math.PI * e) * 0.5;
    group.rotation.set(
      cup.start.rx * (1 - e),
      cup.yaw,
      THREE.MathUtils.lerp(cup.start.rz, cup.restTilt, e),
    );
    group.updateMatrixWorld(true);
  }

  /** Hold the cup dice in their slot, with a small shake and a slow roll. */
  _placeDiceInSlots(cup, used, wobble, spinScale) {
    for (let k = 0; k < cup.dice.length; k += 1) {
      const die = this._dice[cup.dice[k]];
      const slot = cup.slots[k];
      // Shake around the slot, then hard-clamp into the cup volume so a die can
      // never poke through the leather: local y ≤ 0.7 (rim is at +1.15) and
      // (radial + 0.20) ≤ inner radius at that height.
      const x = slot.x + Math.sin(cup.shakeT * 7.3 + k * 2.1) * wobble;
      const y = clamp(slot.y + Math.cos(cup.shakeT * 6.1 + k * 1.7) * wobble * 0.6, -0.85, 0.7);
      const z = slot.z + Math.cos(cup.shakeT * 5.7 + k * 2.7) * wobble;
      const maxR = Math.max(0, this._cupInnerRadius(y) - 0.2);
      const radial = Math.hypot(x, z);
      const scale = radial > maxR && radial > 1e-6 ? maxR / radial : 1;
      const local = _v3.set(x * scale, y, z * scale);
      cup.group.localToWorld(local);
      die.mesh.position.copy(local);
      die.mesh.scale.setScalar(CUP_DIE_SCALE);
      if (spinScale) {
        _q1.setFromAxisAngle(UP, cup.spin[k] * used * spinScale);
        die.mesh.quaternion.premultiply(_q1);
      }
      die.mesh.updateMatrixWorld();
    }
  }

  _nextCupPhase(cup) {
    if (cup.phase === 'gather') {
      this._enterCupPhase('shake');
      cup.shakeT = 0;
      cup.rattle = rand(0.05, 0.12);
      return;
    }
    if (cup.phase === 'shake') {
      this._enterCupPhase('carry');
      return;
    }
    if (cup.phase === 'carry') {
      this._enterCupPhase('pour');
      return;
    }
    if (cup.phase === 'pour') {
      if (!cup.released) this._releaseDice();
      this._enterCupPhase('back');
      return;
    }
    // 'back' complete — return to idle (the static cup collider never leaves the world)
    cup.phase = 'idle';
    cup.t = 0;
    cup.group.position.copy(cup.rest);
    cup.group.rotation.set(0, cup.yaw, cup.restTilt);
    cup.group.updateMatrixWorld(true);
    this._cupDig = 0.9;
  }

  toggleHeld(i) {
    this.setHeld(i, !this._held[i]);
  }

  setHeld(i, value) {
    this._setHeld(i, value, null);
  }

  isHeld(i) {
    return !!this._held[i];
  }

  /** Return held dice to their previous table positions. */
  resetHeld() {
    const pending = [];
    for (let i = 0; i < 5; i++) {
      if (!this._held[i]) continue;
      pending.push(
        new Promise((resolve) => {
          this._setHeld(i, false, resolve);
        }),
      );
    }
    if (!pending.length) return Promise.resolve();
    return Promise.all(pending).then(() => undefined);
  }

  _findReturnPosition(index, preferred, quaternion) {
    const bounds = { x: FELT_W / 2 - 0.7, z: FELT_D / 2 - 0.7 };
    const axes = this._returnBoxAxes(quaternion);
    const occupied = this._collectReturnObstacles(index);

    if (this._canPlaceReturnDie(preferred.x, preferred.z, bounds, axes, occupied)) {
      return new THREE.Vector3(preferred.x, HALF, preferred.z);
    }

    return this._findNearbyReturnPosition(index, preferred, bounds, axes, occupied);
  }

  _collectReturnObstacles(index) {
    const occupied = [];
    for (let i = 0; i < this._dice.length; i++) {
      if (i === index) continue;
      const obstacle = this._getReturnObstacle(this._dice[i]);
      if (obstacle) occupied.push(obstacle);
    }
    return occupied;
  }

  _getReturnObstacle(die) {
    if (die.cup) return null;

    let position;
    let quaternion;
    if (die.held) {
      position = die.heldPosition;
      quaternion = die.heldQuaternion;
    } else if (die.returnTarget && die.returnQuaternion) {
      position = die.returnTarget;
      quaternion = die.returnQuaternion;
    } else if (die.inWorld !== false) {
      position = new THREE.Vector3(die.body.position.x, die.body.position.y, die.body.position.z);
      quaternion = new THREE.Quaternion(
        die.body.quaternion.x,
        die.body.quaternion.y,
        die.body.quaternion.z,
        die.body.quaternion.w,
      );
    }

    if (!position || !quaternion) return null;
    return { position, axes: this._returnBoxAxes(quaternion) };
  }

  _canPlaceReturnDie(x, z, bounds, axes, occupied) {
    if (Math.abs(x) > bounds.x || Math.abs(z) > bounds.z) return false;
    if (Math.hypot(x - CUP_REST.x, z - CUP_REST.z) < 1.35) return false;

    const position = new THREE.Vector3(x, HALF, z);
    return occupied.every(
      (other) => !this._returnBoxesOverlap(position, axes, other.position, other.axes),
    );
  }

  _findNearbyReturnPosition(index, preferred, bounds, axes, occupied) {
    const step = 0.2;
    const directions = 24;
    const maxRadius = Math.hypot(FELT_W, FELT_D);
    for (let radius = step; radius <= maxRadius; radius += step) {
      for (let i = 0; i < directions; i++) {
        const angle = (i / directions) * Math.PI * 2;
        const x = preferred.x + Math.cos(angle) * radius;
        const z = preferred.z + Math.sin(angle) * radius;
        if (this._canPlaceReturnDie(x, z, bounds, axes, occupied)) {
          return new THREE.Vector3(x, HALF, z);
        }
      }
    }

    throw new Error(`No collision-free return position for die ${index}`);
  }

  _returnBoxAxes(quaternion) {
    return [
      new THREE.Vector3(1, 0, 0).applyQuaternion(quaternion),
      new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion),
      new THREE.Vector3(0, 0, 1).applyQuaternion(quaternion),
    ];
  }

  _returnBoxesOverlap(positionA, axesA, positionB, axesB) {
    const deltaX = positionB.x - positionA.x;
    const deltaZ = positionB.z - positionA.z;
    for (let i = 0; i < 6; i++) {
      const axes = i < 3 ? axesA : axesB;
      const edge = axes[i % 3];
      const axisX = -edge.z;
      const axisZ = edge.x;
      const length = Math.hypot(axisX, axisZ);
      if (length < 1e-6) continue;

      const nx = axisX / length;
      const nz = axisZ / length;
      let radiusA = 0;
      let radiusB = 0;
      for (const item of axesA) {
        radiusA += 0.5 * Math.abs(nx * item.x + nz * item.z);
      }
      for (const item of axesB) {
        radiusB += 0.5 * Math.abs(nx * item.x + nz * item.z);
      }
      if (Math.abs(nx * deltaX + nz * deltaZ) >= radiusA + radiusB + 0.02) {
        return false;
      }
    }
    return true;
  }

  _returnDieToTable(die, target, quaternion, done) {
    die.returnTarget = target.clone();
    die.returnQuaternion = quaternion.clone();
    this._animateDie(die, target, quaternion, 0.42, 0.95, () => {
      this._placeDieOnTable(die);
      die.heldPosition = null;
      die.heldQuaternion = null;
      die.returnTarget = null;
      die.returnQuaternion = null;
      if (typeof done === 'function') done();
    });
  }

  _placeDieOnTable(die) {
    const body = die.body;
    body.position.set(die.mesh.position.x, HALF, die.mesh.position.z);
    body.quaternion.set(
      die.mesh.quaternion.x,
      die.mesh.quaternion.y,
      die.mesh.quaternion.z,
      die.mesh.quaternion.w,
    );
    body.velocity.setZero();
    body.angularVelocity.setZero();
    body.force.setZero();
    body.torque.setZero();
    this._attachBody(die);
    body.sleep();
  }

  /**
   * Park a die in tray slot i (or send it back to the table) along an arc.
   * Held dice leave the physics world so the others cannot knock them about.
   */
  _setHeld(i, value, done) {
    if (i < 0 || i > 4) {
      if (typeof done === 'function') done();
      return;
    }
    const wanted = !!value;
    if (this._held[i] === wanted) {
      if (typeof done === 'function') done();
      return;
    }
    const die = this._dice[i];
    // dice that are inside the shaker belong to the cup animation
    if (die.cup) {
      if (typeof done === 'function') done();
      return;
    }
    this._finishAnim(die);
    this._held[i] = wanted;
    die.held = wanted;

    if (wanted) {
      die.heldPosition = die.mesh.position.clone();
      die.heldQuaternion = die.mesh.quaternion.clone();
      const val = this._topValue(die.mesh.quaternion);
      const target = new THREE.Vector3(this._slotX(i), TRAY_DIE_Y, TRAY_Z);
      this._animateDie(die, target, this._quatForValue(val), 0.42, 0.95, done);
      this._detachBody(die);
      return;
    }

    const preferred = die.heldPosition ?? die.mesh.position;
    const quaternion = die.heldQuaternion ?? die.mesh.quaternion;
    const target = this._findReturnPosition(i, preferred, quaternion);
    this._returnDieToTable(die, target, quaternion, done);
  }

  /** Take a die out of the simulation (held dice, dice inside the cup). */
  _detachBody(die) {
    if (die.inWorld === false) return;
    this.world.removeBody(die.body);
    die.inWorld = false;
  }

  /** Put it back exactly where its mesh is. */
  _attachBody(die) {
    if (die.inWorld === true) return;
    this.world.addBody(die.body);
    die.inWorld = true;
  }

  /** cb(index) — DiceTable never toggles on its own. */
  onDieClick(cb) {
    this._onDieClick = typeof cb === 'function' ? cb : null;
  }

  setInteractive(enabled) {
    this._interactive = !!enabled;
    if (!this._interactive) this._setHover(-1);
    this._resetCupHighlight();
    this.renderer.domElement.style.cursor = '';
  }

  highlightDice(indices) {
    this._highlight = new Set(Array.isArray(indices) ? indices : []);
  }

  /** Swap the material of all five dice (0..3). */
  setDiceSet(index) {
    const next = clamp(Number(index) || 0, 0, DICE_SET_SPECS.length - 1);
    this.diceSetIndex = next;
    for (let i = 0; i < 5; i++) {
      this._dice[i].mesh.material = this._materialsFor(next, i);
    }
    this._applyGlow(true);
  }

  /** Short bloom / light pulse for combos. */
  celebrate() {
    this._celebrateT = 1.2;
  }

  setTimeScale(value) {
    this.timeScale = clamp(Number(value) || 1, 0.2, 8);
  }

  resize() {
    const width = Math.max(1, this.container.clientWidth || 1);
    const height = Math.max(1, this.container.clientHeight || 1);
    this.renderer.setSize(width, height);
    this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.composer.setSize(width, height);
    this._applyViewInset();
  }

  /**
   * Reserve `rightPx` of the canvas width for an overlay panel (the scorecard).
   * The camera frustum is shifted so the table's visual centre lands in the
   * free area left of the panel (a shift of rightPx / 2). Pass 0 to undo it.
   * Survives resize(); call it again whenever the reserved width changes.
   */
  setViewInset(rightPx) {
    const next = Math.max(0, Number(rightPx) || 0);
    if (next === this._viewInset) return;
    this._viewInset = next;
    this._applyViewInset();
  }

  /** Push this._viewInset into the camera projection (also used by resize). */
  _applyViewInset() {
    const width = Math.max(1, this.container.clientWidth || 1);
    const height = Math.max(1, this.container.clientHeight || 1);
    this.camera.aspect = width / height;

    // never eat more than half the viewport, keeps the frustum sane
    const inset = Math.min(this._viewInset || 0, width * 0.5);
    if (inset >= 1) {
      const shift = inset / 2;
      // full-size sub-rect, offset right: same aspect, no stretching, and
      // three keeps the offset inside projectionMatrixInverse so the raycaster
      // and the pointer maths stay correct.
      this.camera.setViewOffset(width, height, shift, 0, width, height);
    } else if (this.camera.view && this.camera.view.enabled) {
      this.camera.clearViewOffset();
    }
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    this._disposed = true;
    if (this._raf) cancelAnimationFrame(this._raf);
    const canvas = this.renderer?.domElement;
    if (canvas) {
      canvas.removeEventListener('pointermove', this._onPointerMove);
      canvas.removeEventListener('pointerleave', this._onPointerLeave);
      canvas.removeEventListener('pointerdown', this._onPointerDown);
      canvas.removeEventListener('pointerup', this._onPointerUp);
    }
    window.removeEventListener('resize', this._onWinResize);
    if (this._resizeObserver) this._resizeObserver.disconnect();
    this.controls?.dispose();
    this.composer?.dispose?.();
    this._dieGeometry?.dispose();
    for (const perDie of this._materials.values()) {
      for (const mats of perDie) {
        if (mats) for (const m of mats) m.dispose();
      }
    }
    this._materials.clear();
    disposeTextureCache();
    this._woodMat?.dispose();
    this._feltMat?.dispose();
    this._woodMat?.map?.dispose();
    this.renderer?.dispose();
    canvas?.remove();
  }

  /* ---------------------------------------------------------------- */
  /* geometry helpers                                                  */
  /* ---------------------------------------------------------------- */

  _slotX(i) {
    return (i - 2) * SLOT_GAP;
  }

  _restX(i) {
    return (i - 2) * REST_GAP;
  }

  /** Quaternion that shows `value` on top, rotated by `yaw` around Y. */
  _quatForValue(value, yaw = 0) {
    const slot = VALUE_TO_SLOT[value] ?? 2;
    const n = LOCAL_NORMALS[slot];
    _v3.set(n[0], n[1], n[2]);
    _q1.setFromUnitVectors(_v3, UP);
    if (yaw) {
      _q2.setFromAxisAngle(UP, yaw);
      _q1.premultiply(_q2);
    }
    return _q1.clone();
  }

  /** Face-up value for a mesh quaternion (dot of local face normals with +Y). */
  _topValue(quat) {
    let best = -Infinity;
    let value = 1;
    for (let slot = 0; slot < 6; slot++) {
      const n = LOCAL_NORMALS[slot];
      _v3.set(n[0], n[1], n[2]).applyQuaternion(quat);
      if (_v3.y > best) {
        best = _v3.y;
        value = FACE_VALUES[slot];
      }
    }
    return value;
  }

  /**
   * Best |dot| between a die's local face normals (rotated by `quat`) and world
   * up. 1 = a face is exactly on top (readable), ~0.7 or less = lying on an
   * edge/corner (unreadable).
   */
  _flatness(quat) {
    _q3.set(quat.x, quat.y, quat.z, quat.w);
    let best = 0;
    for (let slot = 0; slot < 6; slot++) {
      const n = LOCAL_NORMALS[slot];
      _v3.set(n[0], n[1], n[2]).applyQuaternion(_q3);
      const d = Math.abs(_v3.y);
      if (d > best) best = d;
    }
    return best;
  }

  /**
   * True when at least one loose die (not held, not in the cup, in the physics
   * world) is resting cocked — on an edge, leaning on a neighbour — so its
   * value cannot be read. Used as a guard before the roll is allowed to finish.
   */
  _hasCockedDie() {
    for (let i = 0; i < 5; i++) {
      if (this._held[i]) continue;
      const die = this._dice[i];
      if (die.cup || die.inWorld === false) continue;
      if (this._flatness(die.body.quaternion) < FLAT_DOT) return true;
    }
    return false;
  }

  /** Nearest axis-aligned orientation (used by the anti-stuck snap). */
  _stableQuaternion(quat) {
    const m = new THREE.Matrix4().makeRotationFromQuaternion(quat);
    const cols = [
      new THREE.Vector3().setFromMatrixColumn(m, 0),
      new THREE.Vector3().setFromMatrixColumn(m, 1),
      new THREE.Vector3().setFromMatrixColumn(m, 2),
    ];
    const used = [false, false, false];
    const targets = [null, null, null];

    let bestAbs = -1;
    let upIdx = 1;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(cols[i].y) > bestAbs) {
        bestAbs = Math.abs(cols[i].y);
        upIdx = i;
      }
    }
    const upSign = Math.sign(cols[upIdx].y) || 1;
    targets[upIdx] = new THREE.Vector3(0, upSign, 0);
    used[upIdx] = true;

    let xAbs = -1;
    let xIdx = -1;
    for (let i = 0; i < 3; i++) {
      if (used[i]) continue;
      if (Math.abs(cols[i].x) > xAbs) {
        xAbs = Math.abs(cols[i].x);
        xIdx = i;
      }
    }
    const xSign = Math.sign(cols[xIdx].x) || 1;
    targets[xIdx] = new THREE.Vector3(xSign, 0, 0);
    used[xIdx] = true;

    const third = [0, 1, 2].find((i) => !used[i]);
    const even = (xIdx - upIdx + 3) % 3 === 1;
    targets[third] = even
      ? new THREE.Vector3().crossVectors(targets[upIdx], targets[xIdx])
      : new THREE.Vector3().crossVectors(targets[xIdx], targets[upIdx]);

    const rm = new THREE.Matrix4();
    rm.set(
      targets[0].x, targets[1].x, targets[2].x, 0,
      targets[0].y, targets[1].y, targets[2].y, 0,
      targets[0].z, targets[1].z, targets[2].z, 0,
      0, 0, 0, 1,
    );
    return new THREE.Quaternion().setFromRotationMatrix(rm);
  }

  /* ---------------------------------------------------------------- */
  /* physics                                                           */
  /* ---------------------------------------------------------------- */

  _launch(i) {
    const die = this._dice[i];
    const body = die.body;
    const q = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(rand(0, Math.PI * 2), rand(0, Math.PI * 2), rand(0, Math.PI * 2)),
    );
    body.wakeUp();
    body.position.set(rand(-3.5, 3.5), rand(2.5, 3.7), rand(-1.2, 2.1));
    body.quaternion.set(q.x, q.y, q.z, q.w);
    body.velocity.set(rand(-3.6, 3.6), rand(-2.5, -6.5), rand(-3.6, 3.2));
    body.angularVelocity.set(rand(-15, 15), rand(-15, 15), rand(-15, 15));
    body.force.setZero();
    body.torque.setZero();
    body.sleepState = CANNON.Body.AWAKE;
  }

  _onCollide(index, event) {
    if (!this.isRolling) return;
    let impact = 0;
    try {
      impact = Math.abs(event.contact.getImpactVelocityAlongNormal());
    } catch (err) {
      impact = 0;
    }
    const intensity = clamp(impact / 9, 0, 1);
    if (intensity > 0.02) audio.diceHit(intensity);
  }

  _stepPhysics(dt) {
    const scaled = dt * this.timeScale;
    // In fast mode (?fast=1, used by the e2e tests) the software renderer caps
    // the frame rate, so let one frame advance more simulation time.
    const fast = this.timeScale > 1.5;
    const maxSteps = fast ? 48 : 12;
    const maxAccumulator = fast ? 0.44 : 0.25;
    this._acc = Math.min(this._acc + scaled, maxAccumulator);
    let steps = 0;
    while (this._acc >= FIXED_STEP && steps < maxSteps) {
      this.world.step(FIXED_STEP);
      this._acc -= FIXED_STEP;
      steps++;
    }
    const simDt = steps * FIXED_STEP;
    if (this.isRolling) this._updateRoll(simDt);
    if (this._fixes.length) this._stepFixes(simDt);
  }

  _updateRoll(simDt) {
    if (!this.isRolling) return;
    if (this._cupBusy) return; // dice are still in the shaker
    this._rollTime += simDt;

    this._containLooseDice();

    if (this._fixes.length) return; // waiting for the anti-stuck snap

    if (this._hasMovingLooseDice()) this._stillTime = 0;
    else this._stillTime += simDt;

    if (!this._fixStarted && this._rollTime > 3.5) {
      this._fixStarted = true;
      this._beginFixes();
      return;
    }
    if (this._stillTime > 0.26 && this._rollTime > 0.5) {
      // Every loose die must be readable before the roll may end: a die that
      // came to rest leaning on another die stands on its edge (y ≈ 0.55–0.7,
      // upDot as low as 0.74), so snap them all flat first and let the
      // _stepFixes completion call _finishRoll().
      if (this._hasCockedDie()) {
        this._beginFixes();
        return;
      }
      this._finishRoll();
      return;
    }
    if (this._rollTime > 6.5) {
      this._beginFixes();
    }
  }

  _containLooseDice() {
    // Hard containment guard: a loose die may never leave the field, and may
    // never sink through the felt.
    const boundX = FELT_W / 2 - 0.7;
    const boundZ = FELT_D / 2 - 0.7;
    for (let i = 0; i < 5; i++) {
      if (this._held[i]) continue;
      const die = this._dice[i];
      if (die.cup || die.inWorld === false) continue;
      const body = die.body;
      if (body.position.x > boundX || body.position.x < -boundX) {
        body.position.x = clamp(body.position.x, -boundX, boundX);
        body.velocity.x *= -0.35;
      }
      if (body.position.z > boundZ || body.position.z < -boundZ) {
        body.position.z = clamp(body.position.z, -boundZ, boundZ);
        body.velocity.z *= -0.35;
      }
      if (body.position.y < 0.4) {
        body.position.y = HALF;
        if (body.velocity.y < 0) body.velocity.y = 0;
      }
    }
  }

  _hasMovingLooseDice() {
    for (let i = 0; i < 5; i++) {
      if (this._held[i] || this._dice[i].cup) continue;
      const body = this._dice[i].body;
      if (body.velocity.lengthSquared() > 0.05 || body.angularVelocity.lengthSquared() > 0.22) {
        return true;
      }
    }
    return false;
  }

  /**
   * Anti-stuck pass: every loose die is laid FLAT on the felt, resolved out of
   * its neighbours in XZ (a die leaning on another ends up standing on its edge,
   * with an unreadable value), clamped inside the felt and out of the cup-rest
   * circle. The resolved positions become the start of the 0.32 s snap tween.
   */
  _beginFixes() {
    const ids = this._getFixIds();
    if (!ids.length) {
      this._finishRoll();
      return;
    }

    const px = ids.map((i) => this._dice[i].body.position.x);
    const pz = ids.map((i) => this._dice[i].body.position.z);
    this._resolveFixPositions(ids, px, pz);
    this._buildFixTweens(ids, px, pz);
  }

  _getFixIds() {
    const ids = [];
    for (let i = 0; i < 5; i++) {
      if (this._held[i]) continue;
      const die = this._dice[i];
      if (die.cup || die.inWorld === false) continue;
      ids.push(i);
    }
    return ids;
  }

  _resolveFixPositions(ids, px, pz) {
    for (let pass = 0; pass < 8; pass += 1) {
      let moved = false;
      for (let a = 0; a < ids.length; a += 1) {
        for (let b = a + 1; b < ids.length; b += 1) {
          const dx = px[b] - px[a];
          const dz = pz[b] - pz[a];
          const adx = Math.abs(dx);
          const adz = Math.abs(dz);
          if (adx >= 0.99 || adz >= 0.99) continue;
          const push = (1.0 - Math.min(adx, adz)) / 2 + 0.005;
          if (adx < adz) {
            const s = (dx < 0 ? -1 : 1) * push;
            px[a] -= s;
            px[b] += s;
          } else {
            const s = (dz < 0 ? -1 : 1) * push;
            pz[a] -= s;
            pz[b] += s;
          }
          moved = true;
        }
      }
      if (!moved) break;
    }

    const boundX = FELT_W / 2 - 0.7;
    const boundZ = FELT_D / 2 - 0.7;
    for (let k = 0; k < ids.length; k += 1) {
      px[k] = clamp(px[k], -boundX, boundX);
      pz[k] = clamp(pz[k], -boundZ, boundZ);
      const dx = px[k] - CUP_REST.x;
      const dz = pz[k] - CUP_REST.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.35) {
        const angle = dist > 1e-6 ? Math.atan2(dz, dx) : rand(0, Math.PI * 2);
        px[k] = clamp(CUP_REST.x + Math.cos(angle) * 1.35, -boundX, boundX);
        pz[k] = clamp(CUP_REST.z + Math.sin(angle) * 1.35, -boundZ, boundZ);
      }
    }
  }

  _buildFixTweens(ids, px, pz) {
    for (let k = 0; k < ids.length; k += 1) {
      const die = this._dice[ids[k]];
      const body = die.body;
      const target = this._stableQuaternion(die.mesh.quaternion);
      body.velocity.setZero();
      body.angularVelocity.setZero();
      body.position.x = px[k];
      body.position.z = pz[k];
      this._syncMesh(die);
      this._fixes.push({
        body,
        mesh: die.mesh,
        from: die.mesh.quaternion.clone(),
        to: target,
        fromY: body.position.y,
        toY: HALF,
        t: 0,
        dur: 0.32,
      });
    }
    if (!this._fixes.length) this._finishRoll();
  }

  _stepFixes(simDt) {
    for (let k = this._fixes.length - 1; k >= 0; k--) {
      const fix = this._fixes[k];
      fix.t = Math.min(1, fix.t + simDt / fix.dur);
      const e = easeInOut(fix.t);
      _q1.copy(fix.from).slerp(fix.to, e);
      fix.mesh.quaternion.copy(_q1);
      fix.body.quaternion.set(_q1.x, _q1.y, _q1.z, _q1.w);
      fix.body.position.y = fix.fromY + (fix.toY - fix.fromY) * e;
      fix.mesh.position.copy(fix.body.position);
      fix.body.velocity.setZero();
      fix.body.angularVelocity.setZero();
      if (fix.t >= 1) {
        fix.body.sleep();
        this._fixes.splice(k, 1);
      }
    }
    if (!this._fixes.length && this.isRolling) this._finishRoll();
  }

  _finishRoll() {
    if (!this.isRolling) return;
    this._syncAllMeshes();
    for (let i = 0; i < 5; i++) {
      if (this._held[i]) continue;
      const die = this._dice[i];
      if (die.cup) continue;
      const body = die.body;
      body.velocity.setZero();
      body.angularVelocity.setZero();
      body.sleep();
    }
    const resolve = this._rollResolve;
    const values = this.values;
    this._rolling = false;
    this._rollPromise = null;
    this._rollResolve = null;
    this._rollTime = 0;
    this._stillTime = 0;
    if (typeof resolve === 'function') resolve(values);
  }

  /* ---------------------------------------------------------------- */
  /* animation helpers                                                 */
  /* ---------------------------------------------------------------- */

  _animateDie(die, toPosition, toQuaternion, duration, arc, onDone) {
    this._finishAnim(die);
    const anim = {
      die,
      fromPos: die.mesh.position.clone(),
      toPos: toPosition.clone(),
      fromQuat: die.mesh.quaternion.clone(),
      toQuat: toQuaternion.clone(),
      t: 0,
      duration,
      arc,
      onDone,
    };
    die.anim = anim;
    this._anims.push(anim);
  }

  /** Immediately completes an in-flight arc animation for one die. */
  _finishAnim(die) {
    const anim = die.anim;
    if (!anim) return;
    die.mesh.position.copy(anim.toPos);
    die.mesh.quaternion.copy(anim.toQuat);
    die.anim = null;
    this._anims = this._anims.filter((a) => a !== anim);
    if (typeof anim.onDone === 'function') anim.onDone();
  }

  _updateAnims(dt) {
    if (!this._anims.length) return;
    for (let k = this._anims.length - 1; k >= 0; k--) {
      const a = this._anims[k];
      a.t = Math.min(1, a.t + dt / a.duration);
      const e = easeInOut(a.t);
      const mesh = a.die.mesh;
      mesh.position.lerpVectors(a.fromPos, a.toPos, e);
      mesh.position.y += Math.sin(Math.PI * a.t) * a.arc;
      mesh.quaternion.copy(a.fromQuat).slerp(a.toQuat, e);
      mesh.updateMatrixWorld();
      if (a.t >= 1) {
        this._anims.splice(k, 1);
        a.die.anim = null;
        if (typeof a.onDone === 'function') a.onDone();
      }
    }
  }

  _syncMesh(die) {
    die.mesh.position.set(die.body.position.x, die.body.position.y, die.body.position.z);
    die.mesh.quaternion.set(
      die.body.quaternion.x,
      die.body.quaternion.y,
      die.body.quaternion.z,
      die.body.quaternion.w,
    );
    die.mesh.updateMatrixWorld();
  }

  _syncAllMeshes() {
    for (const die of this._dice) {
      if (die.held || die.anim || die.cup) continue;
      this._syncMesh(die);
    }
  }

  /* ---------------------------------------------------------------- */
  /* per-frame                                                         */
  /* ---------------------------------------------------------------- */

  _frame = (now) => {
    if (this._disposed) return;
    try {
      this._raf = requestAnimationFrame(this._frame);

      const raw = (now - this._last) / 1000;
      this._last = now;
      const dt = clamp(Number.isFinite(raw) ? raw : 0.016, 0.001, 0.05);
      this._elapsed += dt;

      this._updateCameraIdle();
      this._stepPhysics(dt);
      this._updateAnims(dt);
      this._syncAllMeshes();
      this._updateDust(dt);
      if (this.pub && typeof this.pub.update === 'function') this.pub.update(dt, this._elapsed);
      this._updateCup(dt);
      this.controls.update();
      this.camera.updateMatrixWorld();
      this._updateHover();
      this._applyGlow();
      this._updateHalos();
      this._updateEffects(dt);

      this.composer.render();
      this._resolveFirstRender?.();
      this._resolveFirstRender = null;
      this._rejectFirstRender = null;
    } catch (error) {
      this._rejectFirstRender?.(error);
      this._resolveFirstRender = null;
      this._rejectFirstRender = null;
      throw error;
    }
  };

  /**
   * The camera holds perfectly still while the player thinks.
   *
   * It used to "breathe": a slow sine on the FOV plus a drifting orbit target.
   * The movement was tiny, but the background is full of small glossy details
   * (brass rails, bottle glass, lamp shades, framed pictures), and a few
   * tenths of a degree of pan is enough to slide every one of their speculars
   * across pixels — which is precisely what reads as flickering sparkles. A
   * still camera removes that whole class of shimmer at once, so the idle
   * motion is gone; rolling, the shaker and the user's own orbit are untouched.
   */
  _updateCameraIdle() {
    if (this.camera.fov !== this._baseFov) {
      this.camera.fov = this._baseFov;
      this.camera.updateProjectionMatrix();
    }
    if (this.controls) this.controls.target.copy(this._camTarget);
  }

  _updateDust(dt) {
    // no dust layer anymore
  }

  /** Update cup hover state (cursor + emissive highlight). */
  _updateHover() {
    const cupHovered = this._isCupHovered();

    if (cupHovered !== this._cupHovered) {
      this._cupHovered = cupHovered;
      if (cupHovered) {
        this._applyCupHighlight(true);
        this.renderer.domElement.style.cursor = 'pointer';
      } else {
        this._applyCupHighlight(false);
        // Don't change cursor here — dice hover will handle it
      }
    }

    this._updateDieHover(cupHovered);
  }

  _isCupHovered() {
    if (!this._interactive || !this._pointerInside || !this._cup || this._rolling) return false;
    const canvas = this.renderer.domElement;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;

    const px = ((this._pointer.x + 1) / 2) * rect.width;
    const py = ((1 - this._pointer.y) / 2) * rect.height;
    const ndc = new THREE.Vector2(
      ((px - rect.left) / rect.width) * 2 - 1,
      -((py - rect.top) / rect.height) * 2 + 1,
    );
    this.camera.updateMatrixWorld();
    this._raycaster.setFromCamera(ndc, this.camera);
    return this._raycaster.intersectObject(this._cup.group, true).length > 0;
  }

  _updateDieHover(cupHovered) {
    if (cupHovered) {
      this._clearDieHover();
      return;
    }
    if (!this._interactive || !this._pointerInside) {
      this._clearDieHover();
      return;
    }
    this._raycaster.setFromCamera(this._pointer, this.camera);
    const meshes = this._dice.filter((d) => !d.cup).map((d) => d.mesh);
    const hits = this._raycaster.intersectObjects(meshes, false);
    const index = hits.length ? hits[0].object.userData.dieIndex : -1;
    this._setHover(index);
  }

  _clearDieHover() {
    if (this._hover !== -1) this._setHover(-1);
  }

  _setHover(index) {
    const next = this._interactive ? index : -1;
    if (this._hover === next) return;
    this._hover = next;
    if (!this._cupHovered) {
      this.renderer.domElement.style.cursor = next >= 0 ? 'pointer' : '';
    }
  }

  /** Apply emissive highlight to cup rim/band on hover. */
  _applyCupHighlight(on) {
    if (!this._cup || !this._cupOriginalMaterials) return;
    const { rimMat, bandMat } = this._cupOriginalMaterials;
    if (on) {
      rimMat.emissive = new THREE.Color(0xffa53c);
      rimMat.emissiveIntensity = 0.5;
      bandMat.emissive = new THREE.Color(0xffa53c);
      bandMat.emissiveIntensity = 0.4;
    } else {
      rimMat.emissive = new THREE.Color(0x000000);
      rimMat.emissiveIntensity = 0;
      bandMat.emissive = new THREE.Color(0x000000);
      bandMat.emissiveIntensity = 0;
    }
  }

  _resetCupHighlight() {
    this._applyCupHighlight(false);
  }

  /**
   * Emissive trim for hover / combo highlight. Kept deliberately subtle: the
   * emissive map is the pips, so a large boost turns the face number into a
   * white blob. Held dice get no boost at all — their value must stay legible.
   */
  _applyGlow(force = false) {
    const key = `${this._hover}|${[...this._highlight].join(',')}`;
    this._glowKey = key;
    for (let i = 0; i < 5; i++) {
      const mats = this._dice[i]?.mesh.material;
      if (!Array.isArray(mats)) continue;
      const held = this._held[i];
      const highlighted = this._highlight.has(i);
      const hovered = this._hover === i;
      for (const mat of mats) {
        if (!mat) continue;
        const base = mat.userData.baseEmissiveIntensity ?? 0.3;
        if (held || (!highlighted && !hovered)) {
          mat.emissive.copy(mat.userData.baseEmissive || WHITE);
          mat.emissiveIntensity = base;
        } else if (highlighted) {
          mat.emissive.copy(GOLD);
          mat.emissiveIntensity = base + 0.3;
        } else if (hovered) {
          mat.emissive.copy(WHITE);
          mat.emissiveIntensity = base + 0.18;
        }
      }
    }
    if (force) this._glowKey = key;
  }

  _updateHalos() {
    for (let i = 0; i < this._halos.length; i++) {
      const halo = this._halos[i];
      const die = this._dice[i];
      if (!die) continue;
      const on = !die.held && !die.cup && (this._highlight.has(i) || this._hover === i);
      halo.visible = on;
      if (!on) continue;
      const pulse = 0.55 + Math.sin(this._elapsed * 6.5) * 0.18;
      halo.material.opacity = this._highlight.has(i) ? pulse : pulse * 0.55;
      halo.position.set(die.mesh.position.x, 0.014 + Math.max(0, die.mesh.position.y - 0.5) * 0.05, die.mesh.position.z);
      const scale = this._highlight.has(i) ? 1.08 : 0.9;
      halo.scale.setScalar(scale);
    }
  }

  _updateEffects(dt) {
    if (this._celebrateT > 0) {
      this._celebrateT = Math.max(0, this._celebrateT - dt);
      const k = this._celebrateT / 1.2;
      const pulse = Math.max(0, Math.sin((1 - k) * Math.PI * 3)) * k;
      // the pulse is a short lift, not a flash: the background must not join in
      this.bloom.strength = this._bloomBase + pulse * 0.25;
      this.spot.intensity = this._spotBase * (1 + pulse * 0.35);
      this.trayLight.intensity = this._trayBase * (1 + pulse * 0.4);
      if (this._trayRingMat) this._trayRingMat.emissiveIntensity = this._ringBase + pulse * 0.5;
      if (this._celebrateT === 0) {
        this.bloom.strength = this._bloomBase;
        this.spot.intensity = this._spotBase;
        this.trayLight.intensity = this._trayBase;
        if (this._trayRingMat) this._trayRingMat.emissiveIntensity = this._ringBase;
      }
    } else if (Math.abs(this.bloom.strength - this._bloomBase) > 0.001) {
      this.bloom.strength = this._bloomBase;
    }
  }
}

export default DiceTable;
