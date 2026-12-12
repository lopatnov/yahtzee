/**
 * Minimal 2D canvas confetti — used on the final screen.
 * No dependencies, cleans up after itself.
 */

const COLORS = ['#e8c37a', '#f6e7bd', '#b8892f', '#8f2f2f', '#2f6b58', '#f7f1e1', '#c9a0dc'];

let canvas = null;
let ctx = null;
let frame = 0;
let particles = [];
let stopAt = 0;
let resizeHandler = null;

function resize() {
  if (!canvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

/** @param {boolean} fromTop */
function spawn(fromTop = false) {
  const width = window.innerWidth || 1280;
  const height = window.innerHeight || 800;
  return {
    x: Math.random() * width,
    y: fromTop ? -20 - Math.random() * height * 0.5 : -20,
    vx: (Math.random() - 0.5) * 2.6,
    vy: 1.6 + Math.random() * 3.4,
    size: 4 + Math.random() * 7,
    angle: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 0.24,
    color: COLORS[Math.trunc(Math.random() * COLORS.length)],
    life: 1,
    wobble: Math.random() * Math.PI * 2,
  };
}

function tick(now) {
  if (!ctx || !canvas) return;
  const width = window.innerWidth || 1280;
  const height = window.innerHeight || 800;

  ctx.clearRect(0, 0, width, height);

  const fading = now > stopAt;
  for (const p of particles) {
    p.wobble += 0.06;
    p.vx += Math.sin(p.wobble) * 0.03;
    p.vy = Math.min(p.vy + 0.045, 6);
    p.x += p.vx;
    p.y += p.vy;
    p.angle += p.spin;
    if (fading) p.life -= 0.018;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    ctx.restore();
  }

  particles = particles.filter(
    (p) => p.life > 0 && p.y < height + 40 && p.x > -60 && p.x < width + 60,
  );

  if (particles.length === 0) {
    stopConfetti();
    return;
  }

  frame = requestAnimationFrame(tick);
}

/**
 * Start (or restart) the confetti overlay.
 * @param {HTMLCanvasElement|string|null} target
 * @param {{duration?: number, count?: number}} options
 */
export function launchConfetti(target, { duration = 8000, count = 170 } = {}) {
  const element = typeof target === 'string' ? document.querySelector(target) : target;
  if (!element || typeof element.getContext !== 'function') return;

  stopConfetti();

  canvas = /** @type {HTMLCanvasElement} */ (element);
  ctx = canvas.getContext('2d');
  if (!ctx) return;

  resize();
  resizeHandler = () => resize();
  window.addEventListener('resize', resizeHandler);

  particles = Array.from({ length: count }, () => spawn(true));
  stopAt = performance.now() + duration;
  canvas.classList.add('active');
  frame = requestAnimationFrame(tick);
}

/** Stop the animation and clear the canvas. */
export function stopConfetti() {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  if (resizeHandler) window.removeEventListener('resize', resizeHandler);
  resizeHandler = null;
  if (ctx && canvas) ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  if (canvas) canvas.classList.remove('active');
  particles = [];
}

export default { launchConfetti, stopConfetti };
