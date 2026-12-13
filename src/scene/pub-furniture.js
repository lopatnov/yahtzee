/**
 * pub-furniture.js — the "stuff" of the vintage pub that lives around the dice
 * table: a ticking wall clock, framed paintings, a dartboard, a shelf with brass
 * tankards and plates, potted plants, leather booths, round tables, chairs, bar
 * stools, rugs and curtains.
 *
 * Everything is procedural: the pictures, the clock face, the dartboard, the rug
 * and the curtain folds are painted into <canvas> elements at build time, and the
 * furniture is made of cheap primitives (repeated items such as chairs and stools
 * use InstancedMesh).
 *
 * Contract: buildPubFurniture({ group, floorY, backZ, halfW, depth, add })
 *   -> { update(dt, elapsed), dispose() }
 *
 * Layout rules honoured here:
 *  - the dice table occupies |x| <= 7.5, -5.5 <= z <= 5: nothing taller than
 *    1.2 units is placed inside it, and nothing at all sits between the camera
 *    (high +z) and the table;
 *  - the clock hands are the only animated thing;
 *  - every geometry / material / texture created here is tracked and freed by
 *    dispose().
 */

import * as THREE from "three";

const TAU = Math.PI * 2;
const rand = (min, max) => min + Math.random() * (max - min);

/* ------------------------------------------------------------------ */
/* canvas helpers                                                     */
/* ------------------------------------------------------------------ */

function makeCanvas(w, h = w) {
	const canvas = document.createElement("canvas");
	canvas.width = w;
	canvas.height = h;
	return canvas;
}

function c2d(canvas) {
	const ctx = canvas.getContext("2d");
	ctx.imageSmoothingEnabled = true;
	return ctx;
}

/** Craquelure, vignette and a dusting of age over any painted canvas. */
function ageCanvas(c, w, h, strength = 1) {
	for (let i = 0; i < 150 * strength; i += 1) {
		c.strokeStyle = `rgba(0,0,0,${rand(0.03, 0.1)})`;
		c.lineWidth = rand(0.4, 1.1);
		let x = rand(0, w);
		let y = rand(0, h);
		c.beginPath();
		c.moveTo(x, y);
		for (let s = 0; s < 3; s += 1) {
			x += rand(-26, 26);
			y += rand(-26, 26);
			c.lineTo(x, y);
		}
		c.stroke();
	}
	const v = c.createRadialGradient(
		w / 2,
		h / 2,
		Math.min(w, h) * 0.25,
		w / 2,
		h / 2,
		Math.max(w, h) * 0.72,
	);
	v.addColorStop(0, "rgba(0,0,0,0)");
	v.addColorStop(1, "rgba(0,0,0,0.5)");
	c.fillStyle = v;
	c.fillRect(0, 0, w, h);
	for (let i = 0; i < 700 * strength; i += 1) {
		c.fillStyle = `rgba(${Math.trunc(rand(180, 255))},${Math.trunc(rand(170, 230))},${Math.trunc(rand(140, 200))},${rand(0.01, 0.05)})`;
		c.fillRect(rand(0, w), rand(0, h), 1, 1);
	}
}

/* ------------------------------------------------------------------ */
/* procedural textures                                                */
/* ------------------------------------------------------------------ */

/** Oiled mahogany: long grain, colour variation and a few knots. */
function paintWood(size = 512) {
	const cv = makeCanvas(size);
	const c = c2d(cv);
	c.fillStyle = "#3c2418";
	c.fillRect(0, 0, size, size);

	for (let i = 0; i < 70; i += 1) {
		c.fillStyle = `rgba(${Math.trunc(rand(70, 132))},${Math.trunc(rand(40, 78))},${Math.trunc(rand(18, 42))},${rand(0.03, 0.09)})`;
		c.fillRect(0, rand(0, size), size, rand(2, 20));
	}

	for (let i = 0; i < 440; i += 1) {
		const y = rand(0, size);
		const a = rand(0.03, 0.15);
		c.strokeStyle =
			Math.random() < 0.55 ? `rgba(152,100,60,${a})` : `rgba(12,6,4,${a})`;
		c.lineWidth = rand(0.5, 2.4);
		c.beginPath();
		for (let x = 0; x <= size; x += 12) {
			const yy = y + Math.sin(x * 0.011 + i * 0.7) * rand(0.4, 2.8);
			if (x === 0) c.moveTo(x, yy);
			else c.lineTo(x, yy);
		}
		c.stroke();
	}

	for (let k = 0; k < 3; k += 1) {
		const kx = rand(0, size);
		const ky = rand(0, size);
		for (let r = 2; r < 30; r += 2.5) {
			c.strokeStyle = `rgba(18,9,5,${rand(0.04, 0.16)})`;
			c.lineWidth = 1.3;
			c.beginPath();
			c.ellipse(kx, ky, r * 1.7, r, 0, 0, TAU);
			c.stroke();
		}
	}
	return cv;
}

/** Worn reddish leather for the booths, chair pads and stool seats. */
function paintLeather(size = 256) {
	const cv = makeCanvas(size);
	const c = c2d(cv);
	const g = c.createLinearGradient(0, 0, size, size);
	g.addColorStop(0, "#5c2d26");
	g.addColorStop(0.5, "#4a231d");
	g.addColorStop(1, "#341614");
	c.fillStyle = g;
	c.fillRect(0, 0, size, size);

	for (let i = 0; i < 2400; i += 1) {
		const a = rand(0.02, 0.09);
		c.fillStyle =
			Math.random() < 0.5 ? `rgba(255,192,152,${a})` : `rgba(0,0,0,${a})`;
		c.beginPath();
		c.arc(rand(0, size), rand(0, size), rand(0.6, 2.6), 0, TAU);
		c.fill();
	}

	for (let i = 0; i < 44; i += 1) {
		c.strokeStyle = `rgba(20,8,6,${rand(0.05, 0.14)})`;
		c.lineWidth = rand(0.5, 1.6);
		let x = rand(0, size);
		let y = rand(0, size);
		c.beginPath();
		c.moveTo(x, y);
		for (let s = 0; s < 5; s += 1) {
			x += rand(-22, 22);
			y += rand(-22, 22);
			c.lineTo(x, y);
		}
		c.stroke();
	}
	return cv;
}

/** Velvet with vertical folds — the geometry carries the waves, canvas the sheen. */
function paintCurtain(w = 128, h = 256) {
	const cv = makeCanvas(w, h);
	const c = c2d(cv);
	c.fillStyle = "#6a2f2a";
	c.fillRect(0, 0, w, h);

	for (let x = 0; x < w; x += 1) {
		const shade = 0.5 + Math.sin((x / w) * Math.PI * 5.2) * 0.5;
		c.fillStyle = `rgba(${Math.trunc(96 * shade + 22)},${Math.trunc(46 * shade + 10)},${Math.trunc(40 * shade + 8)},0.95)`;
		c.fillRect(x, 0, 1, h);
	}

	for (let y = 14; y < h; y += 28) {
		for (let x = 8; x < w; x += 24) {
			c.fillStyle = "rgba(196,148,88,0.09)";
			c.beginPath();
			c.ellipse(x + (y % 56 ? 12 : 0), y, 4, 6, 0, 0, TAU);
			c.fill();
		}
	}

	const g = c.createLinearGradient(0, 0, 0, h);
	g.addColorStop(0, "rgba(0,0,0,0.4)");
	g.addColorStop(0.14, "rgba(0,0,0,0.04)");
	g.addColorStop(0.88, "rgba(0,0,0,0.08)");
	g.addColorStop(1, "rgba(0,0,0,0.5)");
	c.fillStyle = g;
	c.fillRect(0, 0, w, h);
	return cv;
}

/** Faded oriental rug: deep red field, cream border, a worn medallion. */
function paintRug(w = 256, h = 460) {
	const cv = makeCanvas(w, h);
	const c = c2d(cv);
	c.fillStyle = "#5b241d";
	c.fillRect(0, 0, w, h);

	// field figure — staggered diamonds
	c.strokeStyle = "rgba(196,158,104,0.35)";
	c.lineWidth = 2;
	for (let y = 30; y < h - 30; y += 54) {
		for (let x = 22; x < w - 22; x += 46) {
			const ox = y % 108 ? 23 : 0;
			c.beginPath();
			c.moveTo(x + ox, y - 16);
			c.lineTo(x + ox + 14, y);
			c.lineTo(x + ox, y + 16);
			c.lineTo(x + ox - 14, y);
			c.closePath();
			c.stroke();
			c.fillStyle = "rgba(38,64,48,0.35)";
			c.fill();
		}
	}

	// borders
	c.strokeStyle = "#c7a875";
	c.lineWidth = 6;
	c.strokeRect(10, 10, w - 20, h - 20);
	c.lineWidth = 2;
	c.strokeRect(22, 22, w - 44, h - 44);
	c.fillStyle = "rgba(199,168,117,0.18)";
	c.fillRect(22, 22, w - 44, 18);
	c.fillRect(22, h - 40, w - 44, 18);

	// central medallion
	c.save();
	c.translate(w / 2, h / 2);
	c.strokeStyle = "rgba(199,168,117,0.55)";
	c.lineWidth = 3;
	for (let i = 0; i < 3; i += 1) {
		c.beginPath();
		c.ellipse(0, 0, 62 - i * 14, 92 - i * 20, 0, 0, TAU);
		c.stroke();
	}
	c.fillStyle = "rgba(38,64,48,0.4)";
	c.beginPath();
	c.ellipse(0, 0, 26, 40, 0, 0, TAU);
	c.fill();
	c.restore();

	// wear, dust and a couple of stains
	for (let i = 0; i < 2600; i += 1) {
		c.fillStyle =
			Math.random() < 0.5
				? `rgba(0,0,0,${rand(0.02, 0.08)})`
				: `rgba(255,225,190,${rand(0.01, 0.04)})`;
		c.fillRect(rand(0, w), rand(0, h), 1, 1);
	}
	for (let i = 0; i < 5; i += 1) {
		const sx = rand(20, w - 20);
		const sy = rand(20, h - 20);
		const r = rand(12, 34);
		const stain = c.createRadialGradient(sx, sy, 1, sx, sy, r);
		stain.addColorStop(0, "rgba(20,10,6,0.22)");
		stain.addColorStop(1, "rgba(20,10,6,0)");
		c.fillStyle = stain;
		c.fillRect(sx - r, sy - r, r * 2, r * 2);
	}
	const edge = c.createLinearGradient(0, 0, 0, h);
	edge.addColorStop(0, "rgba(0,0,0,0.28)");
	edge.addColorStop(0.1, "rgba(0,0,0,0)");
	edge.addColorStop(0.9, "rgba(0,0,0,0)");
	edge.addColorStop(1, "rgba(0,0,0,0.32)");
	c.fillStyle = edge;
	c.fillRect(0, 0, w, h);
	return cv;
}

/** Aged regulator clock dial: roman numerals, minute track, maker's name. */
function paintClockFace(size = 512) {
	const cv = makeCanvas(size);
	const c = c2d(cv);
	const R = size / 2;

	const face = c.createRadialGradient(R, R * 0.86, R * 0.08, R, R, R);
	face.addColorStop(0, "#f2e4c6");
	face.addColorStop(0.72, "#ddcaa5");
	face.addColorStop(1, "#b9a37d");
	c.fillStyle = face;
	c.beginPath();
	c.arc(R, R, R, 0, TAU);
	c.fill();

	// minute track
	for (let i = 0; i < 60; i += 1) {
		const a = (i / 60) * TAU - Math.PI / 2;
		const long = i % 5 === 0;
		const r0 = R * (long ? 0.82 : 0.875);
		const r1 = R * 0.93;
		c.strokeStyle = long ? "rgba(44,32,22,0.9)" : "rgba(60,46,32,0.5)";
		c.lineWidth = long ? 5 : 2;
		c.beginPath();
		c.moveTo(R + Math.cos(a) * r0, R + Math.sin(a) * r0);
		c.lineTo(R + Math.cos(a) * r1, R + Math.sin(a) * r1);
		c.stroke();
	}

	c.strokeStyle = "rgba(80,58,36,0.42)";
	c.lineWidth = 3;
	c.beginPath();
	c.arc(R, R, R * 0.79, 0, TAU);
	c.stroke();
	c.beginPath();
	c.arc(R, R, R * 0.43, 0, TAU);
	c.stroke();

	const numerals = [
		"XII",
		"I",
		"II",
		"III",
		"IV",
		"V",
		"VI",
		"VII",
		"VIII",
		"IX",
		"X",
		"XI",
	];
	c.fillStyle = "rgba(38,26,18,0.92)";
	c.font = `600 ${Math.round(size * 0.086)}px "Georgia", "Times New Roman", serif`;
	c.textAlign = "center";
	c.textBaseline = "middle";
	for (let i = 0; i < 12; i += 1) {
		const a = (i / 12) * TAU - Math.PI / 2;
		c.fillText(
			numerals[i],
			R + Math.cos(a) * R * 0.63,
			R + Math.sin(a) * R * 0.635,
		);
	}

	c.fillStyle = "rgba(70,48,30,0.78)";
	c.font = `600 ${Math.round(size * 0.05)}px "Georgia", "Times New Roman", serif`;
	c.fillText("THE GOLDEN PIP", R, R + R * 0.28);
	c.font = `400 ${Math.round(size * 0.032)}px "Georgia", "Times New Roman", serif`;
	c.fillText("clockmakers · 1897", R, R + R * 0.4);

	// tea stains and ageing
	for (let i = 0; i < 900; i += 1) {
		c.fillStyle = `rgba(90,62,30,${rand(0.01, 0.05)})`;
		c.fillRect(rand(0, size), rand(0, size), rand(1, 3), rand(1, 3));
	}
	for (let i = 0; i < 3; i += 1) {
		const sx = rand(0, size);
		const sy = rand(0, size);
		const r = rand(20, 70);
		const stain = c.createRadialGradient(sx, sy, 1, sx, sy, r);
		stain.addColorStop(0, "rgba(110,76,40,0.18)");
		stain.addColorStop(1, "rgba(110,76,40,0)");
		c.fillStyle = stain;
		c.fillRect(sx - r, sy - r, r * 2, r * 2);
	}
	return cv;
}

/** A real bristle dartboard: 20 sectors, doubles / trebles, wired spider. */
function paintDartboard(size = 512) {
	const cv = makeCanvas(size);
	const c = c2d(cv);
	const R = size / 2;
	const numbers = [
		20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5,
	];
	const seg = TAU / 20;

	c.fillStyle = "#100e0d";
	c.fillRect(0, 0, size, size);
	c.beginPath();
	c.arc(R, R, R, 0, TAU);
	c.fill();

	const ring = (r0, r1, fill, i) => {
		const a0 = -Math.PI / 2 + i * seg - seg / 2;
		const a1 = a0 + seg;
		c.beginPath();
		c.arc(R, R, r1, a0, a1);
		c.arc(R, R, r0, a1, a0, true);
		c.closePath();
		c.fillStyle = fill;
		c.fill();
	};

	for (let i = 0; i < 20; i += 1) {
		const even = i % 2 === 0;
		ring(R * 0.53, R * 0.76, even ? "#181413" : "#e3d6bb", i);
		ring(R * 0.44, R * 0.53, even ? "#a5261f" : "#1e5b34", i);
		ring(R * 0.14, R * 0.44, even ? "#e3d6bb" : "#181413", i);
		ring(R * 0.76, R * 0.85, even ? "#a5261f" : "#1e5b34", i);
	}

	c.fillStyle = "#1e5b34";
	c.beginPath();
	c.arc(R, R, R * 0.14, 0, TAU);
	c.fill();
	c.fillStyle = "#a5261f";
	c.beginPath();
	c.arc(R, R, R * 0.065, 0, TAU);
	c.fill();

	// steel spider
	c.strokeStyle = "rgba(205,205,212,0.6)";
	c.lineWidth = 1.6;
	for (let i = 0; i < 20; i += 1) {
		const a = -Math.PI / 2 + i * seg - seg / 2;
		c.beginPath();
		c.moveTo(R + Math.cos(a) * R * 0.14, R + Math.sin(a) * R * 0.14);
		c.lineTo(R + Math.cos(a) * R * 0.85, R + Math.sin(a) * R * 0.85);
		c.stroke();
	}
	for (const r of [0.14, 0.44, 0.53, 0.76, 0.85]) {
		c.beginPath();
		c.arc(R, R, R * r, 0, TAU);
		c.stroke();
	}

	// numbers on the black ring
	c.fillStyle = "#dccfb4";
	c.font = `600 ${Math.round(size * 0.048)}px "Georgia", "Times New Roman", serif`;
	c.textAlign = "center";
	c.textBaseline = "middle";
	for (let i = 0; i < 20; i += 1) {
		const a = -Math.PI / 2 + i * seg;
		c.fillText(
			String(numbers[i]),
			R + Math.cos(a) * R * 0.925,
			R + Math.sin(a) * R * 0.925,
		);
	}

	// sisal texture
	for (let i = 0; i < 6000; i += 1) {
		const a = rand(0, TAU);
		const rr = Math.sqrt(Math.random()) * R * 0.85;
		c.fillStyle = `rgba(0,0,0,${rand(0.02, 0.08)})`;
		c.fillRect(R + Math.cos(a) * rr, R + Math.sin(a) * rr, 1, 1);
	}
	return cv;
}

/* ------------------------------------------------------------------ */
/* the paintings                                                      */
/* ------------------------------------------------------------------ */

function paintLandscape(c, w, h) {
	const sky = c.createLinearGradient(0, 0, 0, h * 0.68);
	sky.addColorStop(0, "#141c2e");
	sky.addColorStop(0.5, "#33415a");
	sky.addColorStop(0.82, "#8a6a45");
	sky.addColorStop(1, "#c99b5d");
	c.fillStyle = sky;
	c.fillRect(0, 0, w, h);

	const mx = w * 0.68;
	const my = h * 0.2;
	const halo = c.createRadialGradient(mx, my, 2, mx, my, h * 0.5);
	halo.addColorStop(0, "rgba(255,238,200,0.85)");
	halo.addColorStop(0.3, "rgba(240,206,150,0.22)");
	halo.addColorStop(1, "rgba(200,170,120,0)");
	c.fillStyle = halo;
	c.fillRect(0, 0, w, h * 0.72);
	c.fillStyle = "#fdf3d6";
	c.beginPath();
	c.arc(mx, my, h * 0.05, 0, TAU);
	c.fill();

	const ridge = (base, amp, col, phase) => {
		c.fillStyle = col;
		c.beginPath();
		c.moveTo(0, h);
		c.lineTo(0, base);
		for (let x = 0; x <= w; x += 8) {
			const y =
				base -
				Math.sin(x * 0.011 + phase) * amp -
				Math.sin(x * 0.031 + phase * 1.7) * amp * 0.45;
			c.lineTo(x, y);
		}
		c.lineTo(w, h);
		c.closePath();
		c.fill();
	};
	ridge(h * 0.58, h * 0.17, "#2b3346", 0);
	ridge(h * 0.65, h * 0.12, "#222836", 1.9);
	ridge(h * 0.7, h * 0.07, "#171b24", 3.4);

	c.fillStyle = "#131a22";
	c.fillRect(0, h * 0.7, w, h * 0.3);
	for (let i = 0; i < 30; i += 1) {
		c.fillStyle = `rgba(238,206,152,${rand(0.05, 0.2)})`;
		const yy = h * 0.705 + i * 3.1;
		c.fillRect(mx - rand(4, h * 0.18), yy, rand(10, h * 0.32), 1.5);
	}

	// dark foreground bank
	c.fillStyle = "#0b0f14";
	c.beginPath();
	c.moveTo(0, h);
	c.lineTo(0, h * 0.86);
	for (let x = 0; x <= w * 0.4; x += 12)
		c.lineTo(x, h * 0.86 + Math.sin(x * 0.05) * 6 - x * 0.06);
	c.lineTo(w * 0.4, h);
	c.closePath();
	c.fill();
}

function paintSeascape(c, w, h) {
	const sky = c.createLinearGradient(0, 0, 0, h * 0.62);
	sky.addColorStop(0, "#151a26");
	sky.addColorStop(0.45, "#3a4152");
	sky.addColorStop(0.8, "#6d6152");
	sky.addColorStop(1, "#8a7458");
	c.fillStyle = sky;
	c.fillRect(0, 0, w, h);

	// torn clouds
	for (let i = 0; i < 26; i += 1) {
		c.fillStyle = `rgba(${Math.trunc(rand(28, 62))},${Math.trunc(rand(28, 58))},${Math.trunc(rand(34, 62))},${rand(0.25, 0.6)})`;
		c.beginPath();
		c.ellipse(
			rand(0, w),
			rand(h * 0.05, h * 0.5),
			rand(w * 0.1, w * 0.34),
			rand(h * 0.03, h * 0.09),
			rand(-0.2, 0.2),
			0,
			TAU,
		);
		c.fill();
	}
	// moon through cloud
	const mx = w * 0.3;
	const my = h * 0.22;
	const halo = c.createRadialGradient(mx, my, 2, mx, my, h * 0.4);
	halo.addColorStop(0, "rgba(246,232,196,0.7)");
	halo.addColorStop(1, "rgba(246,232,196,0)");
	c.fillStyle = halo;
	c.fillRect(0, 0, w, h * 0.6);
	c.fillStyle = "rgba(246,238,208,0.9)";
	c.beginPath();
	c.arc(mx, my, h * 0.045, 0, TAU);
	c.fill();

	// sea
	const sea = c.createLinearGradient(0, h * 0.6, 0, h);
	sea.addColorStop(0, "#27303c");
	sea.addColorStop(0.5, "#1b2530");
	sea.addColorStop(1, "#101820");
	c.fillStyle = sea;
	c.fillRect(0, h * 0.6, w, h * 0.4);

	for (let i = 0; i < 150; i += 1) {
		const y = h * 0.61 + Math.random() ** 1.6 * h * 0.39;
		const len = rand(w * 0.03, w * 0.2) * (0.4 + (y / h) * 1.6);
		c.fillStyle =
			Math.random() < 0.35
				? `rgba(200,220,235,${rand(0.05, 0.2)})`
				: `rgba(8,14,20,${rand(0.1, 0.35)})`;
		c.fillRect(rand(0, w) - len / 2, y, len, rand(1, 2.6));
	}

	// ship
	const sx = w * 0.63;
	const sy = h * 0.64;
	c.fillStyle = "#0d1116";
	c.beginPath();
	c.moveTo(sx - w * 0.11, sy);
	c.quadraticCurveTo(sx, sy + h * 0.09, sx + w * 0.11, sy);
	c.closePath();
	c.fill();
	c.strokeStyle = "#0d1116";
	c.lineWidth = 2.4;
	for (const [ox, hh] of [
		[-0.05, 0.26],
		[0, 0.32],
		[0.05, 0.24],
	]) {
		c.beginPath();
		c.moveTo(sx + w * ox, sy);
		c.lineTo(sx + w * ox, sy - h * hh);
		c.stroke();
		c.fillStyle = "rgba(218,206,182,0.82)";
		c.beginPath();
		c.moveTo(sx + w * ox + 2, sy - h * hh + 6);
		c.lineTo(sx + w * ox + w * 0.055, sy - h * (hh - 0.06));
		c.lineTo(sx + w * ox + 2, sy - h * (hh - 0.12));
		c.closePath();
		c.fill();
	}
}

function paintStillLife(c, w, h) {
	const bg = c.createLinearGradient(0, 0, 0, h);
	bg.addColorStop(0, "#160f0b");
	bg.addColorStop(0.6, "#241610");
	bg.addColorStop(1, "#0e0906");
	c.fillStyle = bg;
	c.fillRect(0, 0, w, h);

	const glow = c.createRadialGradient(
		w * 0.4,
		h * 0.36,
		10,
		w * 0.45,
		h * 0.45,
		w * 0.6,
	);
	glow.addColorStop(0, "rgba(214,150,74,0.55)");
	glow.addColorStop(0.5, "rgba(120,68,30,0.22)");
	glow.addColorStop(1, "rgba(40,22,12,0)");
	c.fillStyle = glow;
	c.fillRect(0, 0, w, h);

	// table
	c.fillStyle = "#2b1b11";
	c.fillRect(0, h * 0.7, w, h * 0.3);
	c.fillStyle = "rgba(214,160,96,0.16)";
	c.fillRect(0, h * 0.7, w, 3);

	// jug
	c.fillStyle = "#6b4a30";
	c.beginPath();
	c.ellipse(w * 0.36, h * 0.56, w * 0.1, h * 0.16, 0, 0, TAU);
	c.fill();
	c.fillStyle = "#7d5a3c";
	c.beginPath();
	c.ellipse(w * 0.36, h * 0.42, w * 0.045, h * 0.05, 0, 0, TAU);
	c.fill();
	c.strokeStyle = "#6b4a30";
	c.lineWidth = 6;
	c.beginPath();
	c.arc(w * 0.47, h * 0.55, w * 0.055, -1.1, 1.1);
	c.stroke();
	// highlight
	c.fillStyle = "rgba(255,224,170,0.35)";
	c.beginPath();
	c.ellipse(w * 0.32, h * 0.52, w * 0.016, h * 0.08, -0.2, 0, TAU);
	c.fill();

	// bottle
	c.fillStyle = "#2c3b2a";
	c.fillRect(w * 0.55, h * 0.44, w * 0.055, h * 0.26);
	c.fillRect(w * 0.567, h * 0.34, w * 0.022, h * 0.11);
	c.fillStyle = "rgba(190,220,160,0.25)";
	c.fillRect(w * 0.558, h * 0.46, w * 0.012, h * 0.22);

	// grapes + plate
	c.fillStyle = "#4a4a48";
	c.beginPath();
	c.ellipse(w * 0.7, h * 0.71, w * 0.14, h * 0.035, 0, 0, TAU);
	c.fill();
	for (let i = 0; i < 22; i += 1) {
		c.fillStyle = `rgba(${Math.trunc(rand(52, 86))},${Math.trunc(rand(24, 40))},${Math.trunc(rand(46, 70))},0.95)`;
		c.beginPath();
		c.arc(
			w * 0.7 + rand(-0.06, 0.06) * w,
			h * 0.66 + rand(-0.03, 0.03) * h,
			w * 0.011,
			0,
			TAU,
		);
		c.fill();
	}

	// candle
	c.fillStyle = "#c9bda2";
	c.fillRect(w * 0.86, h * 0.52, w * 0.022, h * 0.18);
	c.fillStyle = "rgba(255,206,120,0.9)";
	c.beginPath();
	c.ellipse(w * 0.871, h * 0.5, w * 0.009, h * 0.022, 0, 0, TAU);
	c.fill();
}

function paintDogsDice(c, w, h) {
	const bg = c.createLinearGradient(0, 0, 0, h);
	bg.addColorStop(0, "#2a1c14");
	bg.addColorStop(1, "#100b07");
	c.fillStyle = bg;
	c.fillRect(0, 0, w, h);

	const glow = c.createRadialGradient(
		w * 0.5,
		h * 0.06,
		6,
		w * 0.5,
		h * 0.55,
		h * 1.05,
	);
	glow.addColorStop(0, "rgba(255,198,120,0.55)");
	glow.addColorStop(1, "rgba(80,40,10,0)");
	c.fillStyle = glow;
	c.fillRect(0, 0, w, h);

	// the baize table seen from above
	c.fillStyle = "#1f4c31";
	c.beginPath();
	c.ellipse(w * 0.5, h * 0.63, w * 0.45, h * 0.29, 0, 0, TAU);
	c.fill();
	c.strokeStyle = "#3a2a1c";
	c.lineWidth = 9;
	c.stroke();
	c.strokeStyle = "rgba(226,208,166,0.35)";
	c.lineWidth = 1.5;
	c.beginPath();
	c.ellipse(w * 0.5, h * 0.63, w * 0.4, h * 0.25, 0, 0, TAU);
	c.stroke();

	const dog = (cx, cy, flip) => {
		c.save();
		c.translate(cx, cy);
		c.scale(flip, 1);
		c.fillStyle = "#57381f";
		c.beginPath();
		c.ellipse(0, h * 0.02, w * 0.11, h * 0.1, 0, 0, TAU);
		c.fill();
		c.fillStyle = "#6d4830";
		c.beginPath();
		c.ellipse(w * 0.075, -h * 0.1, w * 0.06, h * 0.07, 0.2, 0, TAU);
		c.fill();
		c.fillStyle = "#3a2415";
		c.beginPath();
		c.ellipse(w * 0.03, -h * 0.16, w * 0.025, h * 0.05, -0.3, 0, TAU);
		c.fill();
		c.fillStyle = "#93684a";
		c.beginPath();
		c.ellipse(w * 0.125, -h * 0.07, w * 0.035, h * 0.03, 0.1, 0, TAU);
		c.fill();
		c.fillStyle = "#120b07";
		c.beginPath();
		c.ellipse(w * 0.15, -h * 0.075, w * 0.012, h * 0.013, 0, 0, TAU);
		c.fill();
		c.beginPath();
		c.ellipse(w * 0.085, -h * 0.125, w * 0.008, h * 0.012, 0, 0, TAU);
		c.fill();
		c.restore();
	};
	dog(w * 0.26, h * 0.62, 1);
	dog(w * 0.74, h * 0.62, -1);

	// dice on the baize
	const die = (dx, dy, rot, pips) => {
		c.save();
		c.translate(dx, dy);
		c.rotate(rot);
		c.fillStyle = "#efe6d2";
		c.fillRect(-w * 0.026, -w * 0.026, w * 0.052, w * 0.052);
		c.fillStyle = "#1a1512";
		for (const [px, py] of pips) {
			c.beginPath();
			c.arc(px * w * 0.014, py * w * 0.014, w * 0.005, 0, TAU);
			c.fill();
		}
		c.restore();
	};
	die(w * 0.44, h * 0.6, 0.3, [
		[-1, -1],
		[0, 0],
		[1, 1],
	]);
	die(w * 0.55, h * 0.66, -0.5, [
		[-1, -1],
		[1, -1],
		[-1, 1],
		[1, 1],
	]);
	die(w * 0.6, h * 0.54, 0.9, [
		[-1, -1],
		[1, 0],
	]);
}

function paintPortrait(c, w, h) {
	const bg = c.createRadialGradient(
		w * 0.5,
		h * 0.42,
		8,
		w * 0.5,
		h * 0.5,
		h * 0.8,
	);
	bg.addColorStop(0, "#3a2a1c");
	bg.addColorStop(0.55, "#221812");
	bg.addColorStop(1, "#0c0806");
	c.fillStyle = bg;
	c.fillRect(0, 0, w, h);

	// shoulders
	c.fillStyle = "#17110d";
	c.beginPath();
	c.moveTo(w * 0.5, h * 0.62);
	c.quadraticCurveTo(w * 0.16, h * 0.76, w * 0.12, h);
	c.lineTo(w * 0.88, h);
	c.quadraticCurveTo(w * 0.84, h * 0.76, w * 0.5, h * 0.62);
	c.closePath();
	c.fill();

	// collar
	c.fillStyle = "#c9bca2";
	c.beginPath();
	c.moveTo(w * 0.5, h * 0.64);
	c.lineTo(w * 0.4, h * 0.78);
	c.lineTo(w * 0.5, h * 0.84);
	c.lineTo(w * 0.6, h * 0.78);
	c.closePath();
	c.fill();

	// head
	c.fillStyle = "#7a5539";
	c.beginPath();
	c.ellipse(w * 0.5, h * 0.44, w * 0.15, h * 0.19, 0, 0, TAU);
	c.fill();

	// beard
	c.fillStyle = "#2b1c13";
	c.beginPath();
	c.ellipse(w * 0.5, h * 0.55, w * 0.13, h * 0.11, 0, 0, Math.PI);
	c.fill();
	c.beginPath();
	c.ellipse(w * 0.5, h * 0.33, w * 0.15, h * 0.08, 0, Math.PI, TAU);
	c.fill();

	// rim light
	c.strokeStyle = "rgba(255,204,140,0.5)";
	c.lineWidth = 4;
	c.beginPath();
	c.ellipse(w * 0.5, h * 0.44, w * 0.15, h * 0.19, 0, -1.5, 1.2);
	c.stroke();

	c.fillStyle = "#140d09";
	c.beginPath();
	c.ellipse(w * 0.44, h * 0.41, w * 0.017, h * 0.012, 0, 0, TAU);
	c.fill();
	c.beginPath();
	c.ellipse(w * 0.56, h * 0.41, w * 0.017, h * 0.012, 0, 0, TAU);
	c.fill();
}

function paintArt(kind, w = 384, h = 288) {
	const cv = makeCanvas(w, h);
	const c = c2d(cv);
	switch (kind) {
		case "seascape":
			paintSeascape(c, w, h);
			break;
		case "stilllife":
			paintStillLife(c, w, h);
			break;
		case "dogs":
			paintDogsDice(c, w, h);
			break;
		case "portrait":
			paintPortrait(c, w, h);
			break;
		default:
			paintLandscape(c, w, h);
			break;
	}
	ageCanvas(c, w, h, 1);
	// a faint sheen so the varnish catches the room light
	const sheen = c.createLinearGradient(0, 0, w, h);
	sheen.addColorStop(0, "rgba(255,220,170,0.06)");
	sheen.addColorStop(0.45, "rgba(255,220,170,0)");
	sheen.addColorStop(1, "rgba(255,220,170,0.04)");
	c.fillStyle = sheen;
	c.fillRect(0, 0, w, h);
	return cv;
}

/* ------------------------------------------------------------------ */
/* misc helpers                                                       */
/* ------------------------------------------------------------------ */

/** A curtain panel whose z is rippled, so it hangs in folds. */
function makeCurtainGeometry(w, h, segX = 18, segY = 6) {
	const geo = new THREE.PlaneGeometry(w, h, segX, segY);
	const pos = geo.attributes.position;
	for (let i = 0; i < pos.count; i += 1) {
		const x = pos.getX(i);
		const u = (x + w / 2) / w;
		pos.setZ(
			i,
			Math.sin(u * Math.PI * 5.5) * 0.055 + Math.sin(u * Math.PI * 11) * 0.014,
		);
	}
	pos.needsUpdate = true;
	geo.computeVertexNormals();
	return geo;
}

/* ------------------------------------------------------------------ */
/* main builder                                                       */
/* ------------------------------------------------------------------ */

/**
 * Build the pub furniture around the dice table.
 *
 * @param {{
 *   group: THREE.Object3D,
 *   floorY?: number,
 *   backZ?: number,
 *   halfW?: number,
 *   depth?: number,
 *   add?: (obj: THREE.Object3D) => THREE.Object3D,
 * }} options
 * @returns {{ update: (dt: number, elapsed: number) => void, dispose: () => void }}
 */
export function buildPubFurniture({
	group,
	floorY = -1.8,
	backZ = -9.5,
	halfW = 10,
	depth = 19,
	add,
} = {}) {
	const roomDepth =
		Number.isFinite(depth) && depth > 0 ? depth : Math.max(8, -backZ * 2);
	const nookZ = Math.max(backZ + 1.9, -roomDepth * 0.4);

	const root = new THREE.Group();
	root.name = "pub-furniture";
	const attachRoot = () => {
		if (typeof add === "function") add(root);
		else if (group && typeof group.add === "function") group.add(root);
	};
	attachRoot();

	const put = (obj) => {
		root.add(obj);
		return obj;
	};

	const geometries = [];
	const materials = [];
	const textures = [];

	const G = (geometry) => {
		geometries.push(geometry);
		return geometry;
	};
	const M = (material) => {
		materials.push(material);
		return material;
	};
	const T = (canvas, { repeat = [1, 1], anisotropy = 4, srgb = true } = {}) => {
		const tex = new THREE.CanvasTexture(canvas);
		tex.wrapS = THREE.RepeatWrapping;
		tex.wrapT = THREE.RepeatWrapping;
		tex.repeat.set(repeat[0], repeat[1]);
		tex.anisotropy = anisotropy;
		tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
		tex.needsUpdate = true;
		textures.push(tex);
		return tex;
	};

	/* ---------------- textures & materials ---------------- */

	const woodTex = T(paintWood(512), { anisotropy: 8 });
	const leatherTex = T(paintLeather(256), { repeat: [2, 2] });
	const curtainTex = T(paintCurtain(128, 256));
	const rugTex = T(paintRug(256, 460), { anisotropy: 8 });
	const clockTex = T(paintClockFace(512), { anisotropy: 8 });
	const dartTex = T(paintDartboard(512), { anisotropy: 8 });

	const woodMat = M(
		new THREE.MeshStandardMaterial({
			map: woodTex,
			color: 0xc79c78,
			roughness: 0.62,
			metalness: 0.06,
			envMapIntensity: 0.35,
		}),
	);
	const woodDarkMat = M(
		new THREE.MeshStandardMaterial({
			map: woodTex,
			color: 0x8b6349,
			roughness: 0.55,
			metalness: 0.08,
			envMapIntensity: 0.4,
		}),
	);
	// brass without self-emission and with a wide, soft lobe: narrow hot
	// speculars on small round parts (tankards, stool stems, rails) are what
	// made the background sparkle frame to frame.
	const brassMat = M(
		new THREE.MeshStandardMaterial({
			color: 0xc9a44e,
			metalness: 0.9,
			roughness: 0.54,
			envMapIntensity: 0.5,
		}),
	);
	const steelMat = M(
		new THREE.MeshStandardMaterial({
			color: 0x9aa0a6,
			metalness: 0.85,
			roughness: 0.52,
			envMapIntensity: 0.5,
		}),
	);
	const leatherMat = M(
		new THREE.MeshStandardMaterial({
			map: leatherTex,
			color: 0x9a6353,
			roughness: 0.78,
			metalness: 0.04,
			envMapIntensity: 0.28,
		}),
	);
	const leatherDarkMat = M(
		new THREE.MeshStandardMaterial({
			map: leatherTex,
			color: 0x5f3429,
			roughness: 0.84,
			metalness: 0.03,
			envMapIntensity: 0.22,
		}),
	);
	const rugMat = M(
		new THREE.MeshStandardMaterial({
			map: rugTex,
			color: 0xd9c4ac,
			roughness: 0.98,
			metalness: 0,
			envMapIntensity: 0.12,
		}),
	);
	const clayMat = M(
		new THREE.MeshStandardMaterial({
			color: 0x8b5a44,
			roughness: 0.9,
			metalness: 0.02,
			envMapIntensity: 0.2,
		}),
	);
	const soilMat = M(
		new THREE.MeshStandardMaterial({
			color: 0x2a1c14,
			roughness: 1,
			metalness: 0,
		}),
	);
	const leafMat = M(
		new THREE.MeshStandardMaterial({
			color: 0x3d5c35,
			roughness: 0.82,
			metalness: 0.02,
			envMapIntensity: 0.2,
		}),
	);
	const ceramicMat = M(
		new THREE.MeshStandardMaterial({
			color: 0xd9cfbc,
			roughness: 0.55,
			metalness: 0.03,
			envMapIntensity: 0.35,
		}),
	);
	const frameMat = M(
		new THREE.MeshStandardMaterial({
			map: woodTex,
			color: 0xb0805a,
			roughness: 0.62,
			metalness: 0.08,
			envMapIntensity: 0.35,
		}),
	);
	const curtainMat = M(
		new THREE.MeshStandardMaterial({
			map: curtainTex,
			color: 0xd0a08c,
			roughness: 0.95,
			metalness: 0,
			side: THREE.DoubleSide,
			envMapIntensity: 0.1,
		}),
	);
	const clockFaceMat = M(
		new THREE.MeshStandardMaterial({
			map: clockTex,
			emissive: 0xffe3bb,
			emissiveMap: clockTex,
			emissiveIntensity: 0.22,
			roughness: 0.7,
			metalness: 0.02,
			envMapIntensity: 0.2,
		}),
	);
	const dartFaceMat = M(
		new THREE.MeshStandardMaterial({
			map: dartTex,
			emissive: 0xffffff,
			emissiveMap: dartTex,
			emissiveIntensity: 0.12,
			roughness: 0.88,
			metalness: 0.02,
			envMapIntensity: 0.15,
		}),
	);
	const handMat = M(
		new THREE.MeshStandardMaterial({
			color: 0x18140f,
			metalness: 0.4,
			roughness: 0.62,
			envMapIntensity: 0.25,
		}),
	);
	const redHandMat = M(
		new THREE.MeshStandardMaterial({
			color: 0xa32b1f,
			metalness: 0.25,
			roughness: 0.62,
			emissive: 0x2a0503,
			emissiveIntensity: 0.25,
			envMapIntensity: 0.25,
		}),
	);
	// the clock crystal: dull cast glass, not a mirror
	const glassMat = M(
		new THREE.MeshStandardMaterial({
			color: 0xdfeaf2,
			transparent: true,
			opacity: 0.1,
			roughness: 0.4,
			metalness: 0.1,
			envMapIntensity: 0.4,
		}),
	);
	const dartBackMat = M(
		new THREE.MeshStandardMaterial({
			color: 0x2a1a12,
			roughness: 0.9,
			metalness: 0.04,
		}),
	);

	/* ---------------- wall clock ---------------- */

	const clock = put(new THREE.Group());
	clock.position.set(-4.5, floorY + 5.2, backZ + 0.14);

	const clockCase = new THREE.Mesh(
		G(new THREE.CylinderGeometry(0.56, 0.56, 0.12, 30)),
		woodDarkMat,
	);
	clockCase.rotation.x = Math.PI / 2;
	clock.add(clockCase);

	const clockFace = new THREE.Mesh(
		G(new THREE.CircleGeometry(0.47, 44)),
		clockFaceMat,
	);
	clockFace.position.z = 0.062;
	clock.add(clockFace);

	const bezel = new THREE.Mesh(
		G(new THREE.TorusGeometry(0.5, 0.042, 6, 30)),
		brassMat,
	);
	bezel.position.z = 0.07;
	clock.add(bezel);

	const makeHand = (length, width, thick, material, z) => {
		const pivot = new THREE.Group();
		pivot.position.z = z;
		const geo = G(new THREE.BoxGeometry(width, length, thick));
		geo.translate(0, length / 2 - 0.028, 0);
		pivot.add(new THREE.Mesh(geo, material));
		clock.add(pivot);
		return pivot;
	};

	const hourHand = makeHand(0.27, 0.05, 0.022, handMat, 0.078);
	const minuteHand = makeHand(0.38, 0.036, 0.02, handMat, 0.092);
	const secondHand = makeHand(0.44, 0.015, 0.013, redHandMat, 0.104);

	// counterweight tail on the second hand
	const tailGeo = G(new THREE.BoxGeometry(0.03, 0.09, 0.013));
	tailGeo.translate(0, -0.045, 0);
	secondHand.add(new THREE.Mesh(tailGeo, redHandMat));

	const handCap = new THREE.Mesh(
		G(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 12)),
		brassMat,
	);
	handCap.rotation.x = Math.PI / 2;
	handCap.position.z = 0.112;
	clock.add(handCap);

	const clockGlass = new THREE.Mesh(
		G(new THREE.CircleGeometry(0.46, 36)),
		glassMat,
	);
	clockGlass.position.z = 0.122;
	clock.add(clockGlass);

	/* ---------------- framed paintings ---------------- */

	const makePainting = ({ kind, w, hgt, frame = 0.1 }) => {
		const grp = new THREE.Group();
		const artTex = T(
			paintArt(kind, 384, Math.max(96, Math.round((384 * hgt) / w))),
			{ anisotropy: 8 },
		);
		const artMat = M(
			new THREE.MeshStandardMaterial({
				map: artTex,
				emissive: 0xffffff,
				emissiveMap: artTex,
				emissiveIntensity: 0.1,
				roughness: 0.72,
				metalness: 0.02,
				envMapIntensity: 0.25,
			}),
		);
		const art = new THREE.Mesh(G(new THREE.PlaneGeometry(w, hgt)), artMat);
		art.position.z = 0.032;
		grp.add(art);

		const bars = [
			[w + frame * 2, frame, 0, hgt / 2 + frame / 2],
			[w + frame * 2, frame, 0, -hgt / 2 - frame / 2],
			[frame, hgt, -w / 2 - frame / 2, 0],
			[frame, hgt, w / 2 + frame / 2, 0],
		];
		for (const [bw, bh, bx, by] of bars) {
			const bar = new THREE.Mesh(
				G(new THREE.BoxGeometry(bw, bh, 0.085)),
				frameMat,
			);
			bar.position.set(bx, by, 0);
			grp.add(bar);
		}

		const fillet = 0.018;
		const fils = [
			[w + fillet * 2, fillet, 0, hgt / 2],
			[w + fillet * 2, fillet, 0, -hgt / 2],
			[fillet, hgt, -w / 2, 0],
			[fillet, hgt, w / 2, 0],
		];
		for (const [fw, fh, fx, fy] of fils) {
			const bar = new THREE.Mesh(
				G(new THREE.BoxGeometry(fw, fh, 0.06)),
				brassMat,
			);
			bar.position.set(fx, fy, 0.006);
			grp.add(bar);
		}
		return grp;
	};

	const paintings = [
		{
			kind: "landscape",
			w: 1.75,
			hgt: 1.15,
			pos: [-7.0, floorY + 4.4, backZ + 0.14],
			yaw: 0,
		},
		{
			kind: "stilllife",
			w: 1.1,
			hgt: 1.42,
			pos: [-1.35, floorY + 4.6, backZ + 0.14],
			yaw: 0,
		},
		{
			kind: "seascape",
			w: 1.6,
			hgt: 1.08,
			pos: [7.9, floorY + 4.55, backZ + 0.14],
			yaw: 0,
		},
		{
			kind: "dogs",
			w: 1.5,
			hgt: 1.06,
			pos: [halfW - 0.14, floorY + 4.05, -1.2],
			yaw: -Math.PI / 2,
		},
		{
			kind: "portrait",
			w: 1.0,
			hgt: 1.3,
			pos: [-halfW + 0.14, floorY + 4.05, 2.7],
			yaw: Math.PI / 2,
		},
	];

	for (const spec of paintings) {
		const grp = makePainting(spec);
		grp.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
		grp.rotation.y = spec.yaw;
		put(grp);
	}

	/* ---------------- dartboard ---------------- */

	const dartboard = put(new THREE.Group());
	dartboard.position.set(halfW - 0.25, floorY + 4.2, -3.0);
	dartboard.rotation.y = -Math.PI / 2;

	const boardBack = new THREE.Mesh(
		G(new THREE.BoxGeometry(0.8, 0.8, 0.05)),
		dartBackMat,
	);
	boardBack.position.z = -0.03;
	dartboard.add(boardBack);

	const boardBody = new THREE.Mesh(
		G(new THREE.CylinderGeometry(0.3, 0.3, 0.055, 32)),
		woodDarkMat,
	);
	boardBody.rotation.x = Math.PI / 2;
	boardBody.position.z = 0.012;
	dartboard.add(boardBody);

	const boardFace = new THREE.Mesh(
		G(new THREE.CircleGeometry(0.295, 44)),
		dartFaceMat,
	);
	boardFace.position.z = 0.042;
	dartboard.add(boardFace);

	const spiderRing = new THREE.Mesh(
		G(new THREE.TorusGeometry(0.253, 0.006, 4, 44)),
		steelMat,
	);
	spiderRing.position.z = 0.046;
	dartboard.add(spiderRing);

	// one dart left in the treble twenty
	const dart = new THREE.Group();
	dart.position.set(0.075, 0.155, 0.04);
	dart.rotation.set(-0.18, 0.1, 0);
	const tip = new THREE.Mesh(
		G(new THREE.CylinderGeometry(0.005, 0.005, 0.05, 6)),
		steelMat,
	);
	tip.rotation.x = Math.PI / 2;
	tip.position.z = 0.02;
	dart.add(tip);
	const barrel = new THREE.Mesh(
		G(new THREE.CylinderGeometry(0.014, 0.012, 0.1, 8)),
		brassMat,
	);
	barrel.rotation.x = Math.PI / 2;
	barrel.position.z = 0.09;
	dart.add(barrel);
	const flightA = new THREE.Mesh(
		G(new THREE.PlaneGeometry(0.075, 0.1)),
		redHandMat,
	);
	flightA.position.z = 0.175;
	flightA.rotation.y = Math.PI / 2;
	dart.add(flightA);
	const flightB = new THREE.Mesh(
		G(new THREE.PlaneGeometry(0.075, 0.1)),
		redHandMat,
	);
	flightB.position.z = 0.175;
	dart.add(flightB);
	dartboard.add(dart);

	/* ---------------- shelf with tankards & plates ---------------- */

	const shelfX = 7.4;
	const shelfLen = 2.6;
	const shelfLow = floorY + 2.85;
	const shelfHigh = floorY + 3.55;

	for (const yy of [shelfLow, shelfHigh]) {
		const board = new THREE.Mesh(
			G(new THREE.BoxGeometry(shelfLen, 0.06, 0.34)),
			woodDarkMat,
		);
		board.position.set(shelfX, yy, backZ + 0.19);
		put(board);
	}
	for (const bx of [shelfX - 1.05, shelfX + 1.05]) {
		for (const yy of [shelfLow - 0.13, shelfHigh - 0.13]) {
			const bracket = new THREE.Mesh(
				G(new THREE.BoxGeometry(0.06, 0.22, 0.26)),
				woodDarkMat,
			);
			bracket.position.set(bx, yy, backZ + 0.17);
			put(bracket);
		}
	}

	const tankardGeo = G(
		new THREE.CylinderGeometry(0.075, 0.06, 0.22, 12, 1, true),
	);
	const tankardHandleGeo = G(
		new THREE.TorusGeometry(0.055, 0.011, 4, 10, Math.PI * 1.25),
	);
	for (let i = 0; i < 5; i += 1) {
		const x = shelfX - 0.96 + i * 0.46;
		const body = new THREE.Mesh(tankardGeo, brassMat);
		body.position.set(x, shelfLow + 0.14, backZ + 0.21);
		put(body);
		const handle = new THREE.Mesh(tankardHandleGeo, brassMat);
		handle.position.set(x + 0.072, shelfLow + 0.14, backZ + 0.21);
		handle.rotation.y = Math.PI / 2;
		handle.rotation.z = -0.35;
		put(handle);
	}

	const plateGeo = G(new THREE.CylinderGeometry(0.16, 0.14, 0.022, 18));
	for (let s = 0; s < 2; s += 1) {
		const x = shelfX - 0.62 + s * 1.24;
		for (let i = 0; i < 5; i += 1) {
			const plate = new THREE.Mesh(plateGeo, ceramicMat);
			plate.position.set(x, shelfHigh + 0.045 + i * 0.026, backZ + 0.21);
			plate.rotation.y = rand(0, TAU);
			put(plate);
		}
	}

	/* ---------------- potted plants ---------------- */

	const leafGeo = G(new THREE.ConeGeometry(0.07, 0.62, 4));
	leafGeo.translate(0, 0.31, 0);

	const makePlant = (x, z, scale = 1) => {
		const grp = new THREE.Group();
		grp.position.set(x, floorY, z);
		grp.scale.setScalar(scale);

		const pot = new THREE.Mesh(
			G(new THREE.CylinderGeometry(0.26, 0.19, 0.36, 14)),
			clayMat,
		);
		pot.position.y = 0.18;
		grp.add(pot);

		const rim = new THREE.Mesh(
			G(new THREE.CylinderGeometry(0.285, 0.265, 0.05, 14)),
			clayMat,
		);
		rim.position.y = 0.355;
		grp.add(rim);

		const soil = new THREE.Mesh(G(new THREE.CircleGeometry(0.25, 14)), soilMat);
		soil.rotation.x = -Math.PI / 2;
		soil.position.y = 0.375;
		grp.add(soil);

		const count = 16;
		const leaves = new THREE.InstancedMesh(leafGeo, leafMat, count);
		leaves.instanceMatrix.setUsage(THREE.StaticDrawUsage);
		const dummy = new THREE.Object3D();
		for (let i = 0; i < count; i += 1) {
			const a = (i / count) * TAU + rand(-0.25, 0.25);
			const tilt = rand(0.18, 0.8);
			dummy.position.set(Math.cos(a) * 0.07, 0.37, Math.sin(a) * 0.07);
			dummy.rotation.set(Math.sin(a) * tilt, -a, -Math.cos(a) * tilt);
			dummy.scale.set(rand(0.8, 1.2), rand(0.75, 1.35), rand(0.8, 1.2));
			dummy.updateMatrix();
			leaves.setMatrixAt(i, dummy.matrix);
		}
		leaves.instanceMatrix.needsUpdate = true;
		grp.add(leaves);

		put(grp);
		return grp;
	};

	makePlant(-9.0, -2.75, 1.05);
	makePlant(9.25, -2.6, 0.92);

	/* ---------------- rugs ---------------- */

	const rugBooths = new THREE.Mesh(
		G(new THREE.PlaneGeometry(2.5, 4.7)),
		rugMat,
	);
	rugBooths.rotation.x = -Math.PI / 2;
	rugBooths.position.set(-8.45, floorY + 0.012, -7.05);
	put(rugBooths);

	const rugNook = new THREE.Mesh(G(new THREE.PlaneGeometry(2.4, 2.6)), rugMat);
	rugNook.rotation.x = -Math.PI / 2;
	rugNook.position.set(8.1, floorY + 0.012, nookZ);
	put(rugNook);

	/* ---------------- leather booths ---------------- */

	const buttonGeo = G(new THREE.IcosahedronGeometry(0.045, 0));
	const makeBooth = (zCenter, length) => {
		const grp = new THREE.Group();
		grp.position.set(-9.62, floorY, zCenter);

		const back = new THREE.Mesh(
			G(new THREE.BoxGeometry(0.16, 1.42, length)),
			leatherDarkMat,
		);
		back.position.set(0.02, 0.72, 0);
		grp.add(back);

		const topRail = new THREE.Mesh(
			G(new THREE.BoxGeometry(0.26, 0.09, length + 0.06)),
			woodDarkMat,
		);
		topRail.position.set(0.02, 1.47, 0);
		grp.add(topRail);

		const base = new THREE.Mesh(
			G(new THREE.BoxGeometry(0.78, 0.4, length)),
			woodDarkMat,
		);
		base.position.set(0.43, 0.2, 0);
		grp.add(base);

		const cushion = new THREE.Mesh(
			G(new THREE.BoxGeometry(0.74, 0.14, length - 0.06)),
			leatherMat,
		);
		cushion.position.set(0.45, 0.47, 0);
		grp.add(cushion);

		for (const side of [-1, 1]) {
			const arm = new THREE.Mesh(
				G(new THREE.BoxGeometry(0.74, 0.46, 0.12)),
				leatherDarkMat,
			);
			arm.position.set(0.45, 0.69, side * (length / 2 - 0.06));
			grp.add(arm);
		}

		// tufting buttons in a diamond grid on the backrest
		const cols = Math.max(3, Math.round(length / 0.42));
		const rows = 2;
		const buttons = new THREE.InstancedMesh(buttonGeo, leatherMat, cols * rows);
		buttons.instanceMatrix.setUsage(THREE.StaticDrawUsage);
		const dummy = new THREE.Object3D();
		let idx = 0;
		for (let r = 0; r < rows; r += 1) {
			for (let col = 0; col < cols; col += 1) {
				const z =
					-length / 2 +
					((col + 0.5) / cols) * length +
					(r % 2 ? length / (cols * 2) : 0) * 0.5;
				dummy.position.set(0.105, 0.56 + r * 0.42, z);
				dummy.rotation.set(0, 0, 0);
				dummy.scale.setScalar(1);
				dummy.updateMatrix();
				buttons.setMatrixAt(idx, dummy.matrix);
				idx += 1;
			}
		}
		buttons.instanceMatrix.needsUpdate = true;
		grp.add(buttons);

		put(grp);
		return grp;
	};

	makeBooth(-8.2, 2.0);
	makeBooth(-5.9, 2.0);

	/* ---------------- round tables ---------------- */

	const roundTable = (x, z, radius = 0.62, topY = 0.74) => {
		const grp = new THREE.Group();
		grp.position.set(x, floorY, z);

		const top = new THREE.Mesh(
			G(new THREE.CylinderGeometry(radius, radius, 0.07, 26)),
			woodMat,
		);
		top.position.y = topY;
		grp.add(top);

		const apron = new THREE.Mesh(
			G(new THREE.CylinderGeometry(radius - 0.05, radius - 0.08, 0.14, 22)),
			woodDarkMat,
		);
		apron.position.y = topY - 0.1;
		grp.add(apron);

		const stem = new THREE.Mesh(
			G(new THREE.CylinderGeometry(0.075, 0.1, topY - 0.16, 12)),
			woodDarkMat,
		);
		stem.position.y = (topY - 0.16) / 2;
		grp.add(stem);

		const foot = new THREE.Mesh(
			G(new THREE.CylinderGeometry(0.3, 0.36, 0.06, 18)),
			woodDarkMat,
		);
		foot.position.y = 0.03;
		grp.add(foot);

		const footRing = new THREE.Mesh(
			G(new THREE.TorusGeometry(0.3, 0.016, 4, 22)),
			brassMat,
		);
		footRing.rotation.x = Math.PI / 2;
		footRing.position.y = 0.06;
		grp.add(footRing);

		put(grp);
		return grp;
	};

	roundTable(-8.15, -8.2, 0.6);
	roundTable(-8.15, -5.9, 0.6);
	roundTable(8.1, nookZ, 0.68);

	/* ---------------- chairs (instanced parts) ---------------- */

	const chairLegGeo = G(new THREE.BoxGeometry(0.055, 0.46, 0.055));
	const chairPostGeo = G(new THREE.BoxGeometry(0.055, 0.54, 0.055));
	const chairParts = [
		{
			geo: G(new THREE.BoxGeometry(0.52, 0.09, 0.5)),
			mat: woodMat,
			pos: [0, 0.45, 0],
		},
		{
			geo: G(new THREE.BoxGeometry(0.46, 0.07, 0.44)),
			mat: leatherMat,
			pos: [0, 0.515, 0.01],
		},
		{ geo: chairPostGeo, mat: woodDarkMat, pos: [-0.21, 0.73, -0.21] },
		{ geo: chairPostGeo, mat: woodDarkMat, pos: [0.21, 0.73, -0.21] },
		{
			geo: G(new THREE.BoxGeometry(0.5, 0.1, 0.06)),
			mat: woodDarkMat,
			pos: [0, 0.98, -0.215],
		},
		{
			geo: G(new THREE.BoxGeometry(0.44, 0.055, 0.05)),
			mat: woodDarkMat,
			pos: [0, 0.76, -0.215],
		},
		{ geo: chairLegGeo, mat: woodDarkMat, pos: [-0.2, 0.21, -0.19] },
		{ geo: chairLegGeo, mat: woodDarkMat, pos: [0.2, 0.21, -0.19] },
		{ geo: chairLegGeo, mat: woodDarkMat, pos: [-0.2, 0.21, 0.19] },
		{ geo: chairLegGeo, mat: woodDarkMat, pos: [0.2, 0.21, 0.19] },
	];

	// [x, z, yaw] — around the back-right nook table and the two booth tables
	const chairPlaces = [
		[8.1, nookZ + 0.95, Math.PI],
		[8.1, nookZ - 0.95, 0],
		[9.02, nookZ, -Math.PI / 2],
		[7.16, nookZ, Math.PI / 2],
		[-7.4, -8.2, -Math.PI / 2],
		[-7.4, -5.9, -Math.PI / 2],
	];

	/* ---------------- bar stools (instanced parts) ---------------- */

	const stoolParts = [
		{
			geo: G(new THREE.CylinderGeometry(0.28, 0.26, 0.1, 16)),
			mat: leatherMat,
			pos: [0, 0.86, 0],
		},
		{
			geo: G(new THREE.CylinderGeometry(0.045, 0.07, 0.78, 10)),
			mat: brassMat,
			pos: [0, 0.43, 0],
		},
		{
			geo: G(new THREE.TorusGeometry(0.19, 0.017, 4, 16)),
			mat: brassMat,
			pos: [0, 0.22, 0],
			rot: [Math.PI / 2, 0, 0],
		},
		{
			geo: G(new THREE.CylinderGeometry(0.26, 0.3, 0.05, 16)),
			mat: woodDarkMat,
			pos: [0, 0.025, 0],
		},
		{
			geo: G(new THREE.BoxGeometry(0.04, 0.46, 0.04)),
			mat: woodDarkMat,
			pos: [-0.16, 1.14, -0.21],
		},
		{
			geo: G(new THREE.BoxGeometry(0.04, 0.46, 0.04)),
			mat: woodDarkMat,
			pos: [0.16, 1.14, -0.21],
		},
		{
			geo: G(new THREE.BoxGeometry(0.4, 0.09, 0.055)),
			mat: woodDarkMat,
			pos: [0, 1.36, -0.21],
		},
		{
			geo: G(new THREE.BoxGeometry(0.34, 0.06, 0.05)),
			mat: leatherMat,
			pos: [0, 1.14, -0.205],
		},
	];

	const stoolPlaces = [
		[-4.8, -6.15, Math.PI],
		[1.6, -6.15, Math.PI],
		[4.6, -6.15, Math.PI],
	];

	const buildPartSet = (parts, places) => {
		const yAxis = new THREE.Vector3(0, 1, 0);
		for (const part of parts) {
			const im = new THREE.InstancedMesh(part.geo, part.mat, places.length);
			im.instanceMatrix.setUsage(THREE.StaticDrawUsage);
			const local = new THREE.Matrix4().compose(
				new THREE.Vector3(part.pos[0], part.pos[1], part.pos[2]),
				new THREE.Quaternion().setFromEuler(
					new THREE.Euler(
						part.rot?.[0] || 0,
						part.rot?.[1] || 0,
						part.rot?.[2] || 0,
					),
				),
				new THREE.Vector3(1, 1, 1),
			);
			for (let i = 0; i < places.length; i += 1) {
				const p = places[i];
				const parent = new THREE.Matrix4().compose(
					new THREE.Vector3(p[0], floorY, p[1]),
					new THREE.Quaternion().setFromAxisAngle(yAxis, p[2] || 0),
					new THREE.Vector3(1, 1, 1),
				);
				im.setMatrixAt(i, parent.multiply(local));
			}
			im.instanceMatrix.needsUpdate = true;
			put(im);
		}
	};

	buildPartSet(chairParts, chairPlaces);
	buildPartSet(stoolParts, stoolPlaces);

	/* ---------------- curtains flanking the window ---------------- */

	const rod = new THREE.Mesh(
		G(new THREE.CylinderGeometry(0.032, 0.032, 6.0, 10)),
		brassMat,
	);
	rod.rotation.x = Math.PI / 2;
	rod.position.set(-halfW + 0.27, floorY + 4.18, -1.7);
	put(rod);

	for (const endZ of [-4.7, 1.3]) {
		const finial = new THREE.Mesh(
			G(new THREE.SphereGeometry(0.06, 8, 6)),
			brassMat,
		);
		finial.position.set(-halfW + 0.27, floorY + 4.18, endZ);
		put(finial);
	}

	const curtainWidth = 0.58;
	for (const zPos of [-4.45, 1.05]) {
		const curtain = new THREE.Mesh(
			G(makeCurtainGeometry(curtainWidth, 3.35)),
			curtainMat,
		);
		curtain.rotation.y = Math.PI / 2;
		curtain.position.set(-halfW + 0.3, floorY + 2.44, zPos);
		put(curtain);
	}

	/* ---------------- clock hands ---------------- */

	const updateClock = () => {
		const now = new Date();
		const seconds = now.getSeconds() + now.getMilliseconds() / 1000;
		const minutes = now.getMinutes() + seconds / 60;
		const hours = (now.getHours() % 12) + minutes / 60;
		secondHand.rotation.z = -(seconds / 60) * TAU;
		minuteHand.rotation.z = -(minutes / 60) * TAU;
		hourHand.rotation.z = -(hours / 12) * TAU;
	};
	updateClock();

	/* ---------------- public api ---------------- */

	const update = () => {
		// the clock is the only thing that moves in this scene
		updateClock();
	};

	const dispose = () => {
		const geoSet = new Set(geometries);
		const matSet = new Set(materials);
		const texSet = new Set(textures);

		for (const mat of matSet) {
			for (const key of Object.keys(mat)) {
				const value = mat[key];
				if (value?.isTexture) texSet.add(value);
			}
			mat.dispose();
		}
		for (const tex of texSet) tex.dispose();

		root.traverse((obj) => {
			if (obj.isInstancedMesh && typeof obj.dispose === "function")
				obj.dispose();
		});
		for (const geo of geoSet) geo.dispose();

		if (root.parent) root.parent.remove(root);
		root.clear();
	};

	return { update, dispose };
}

export default buildPubFurniture;
