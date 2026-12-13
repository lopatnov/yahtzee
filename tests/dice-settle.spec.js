import { expect, test } from "@playwright/test";

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

/**
 * Start a game with one human player (same boot path as cup.spec.js).
 * @param {import('@playwright/test').Page} page
 * @param {boolean} [fast] — pass true to speed up physics & bot turns
 */
async function startGame(page, fast = true) {
	await page.goto(fast ? "/?fast=1" : "/");

	await page.locator('.count-btn[data-count="1"]').click();
	await page
		.locator('.slot[data-slot="0"] .mode-btn[data-mode="human"]')
		.click();
	await page.locator("#start-btn").click();

	// Wait until the game phase transitions to 'playing'
	await expect
		.poll(() => page.evaluate(() => window.__yahtzee?.game?.phase), {
			timeout: 90_000,
		})
		.toBe("playing");
}

/** Snapshot of the two state flags a settled table must have. */
function idleState(page) {
	return page.evaluate(() => ({
		rolling: Boolean(window.__yahtzee?.table?.isRolling),
		phase: window.__yahtzee?.table?._cup?.phase ?? null,
	}));
}

/** Wait until the roll resolved AND the cup finished its return trip. */
async function waitForIdle(page) {
	await expect
		.poll(() => idleState(page), { timeout: 90_000 })
		.toEqual({ rolling: false, phase: "idle" });
}

/**
 * Trigger one full roll through the table API and return the five values.
 * The roll is started from the page (so rAF keeps running) and the driver
 * waits for both the roll promise and the cup to come back to rest.
 * @returns {Promise<number[]>}
 */
async function rollOnce(page) {
	await page.evaluate(() => {
		window.__lastRoll = { done: false, values: null };
		window.__yahtzee.table.roll().then((values) => {
			window.__lastRoll = { done: true, values: Array.from(values) };
		});
	});

	await expect
		.poll(() => page.evaluate(() => window.__lastRoll?.done === true), {
			timeout: 90_000,
		})
		.toBe(true);
	await waitForIdle(page);

	return page.evaluate(() => window.__lastRoll.values);
}

/**
 * Read position, world quaternion and face-up value of every die, plus the
 * cup rest position. Pure three.js objects cloned on the page side so the
 * spec never depends on a global `THREE`.
 */
function readGeometry(page) {
	return page.evaluate(() => {
		const table = window.__yahtzee.table;
		const cup = table._cup;
		cup.group.updateMatrixWorld(true);

		// rotate a 3-vector by a quaternion (v' = v + 2*q.xyz x (q.xyz x v + w*v))
		const rotate = (q, v) => {
			const tx = 2 * (q.y * v[2] - q.z * v[1]);
			const ty = 2 * (q.z * v[0] - q.x * v[2]);
			const tz = 2 * (q.x * v[1] - q.y * v[0]);
			return [
				v[0] + q.w * tx + (q.y * tz - q.z * ty),
				v[1] + q.w * ty + (q.z * tx - q.x * tz),
				v[2] + q.w * tz + (q.x * ty - q.y * tx),
			];
		};
		const NORMALS = [
			[1, 0, 0],
			[-1, 0, 0],
			[0, 1, 0],
			[0, -1, 0],
			[0, 0, 1],
			[0, 0, -1],
		];

		const values = table.values;
		const held = table.held;
		const dice = [];
		for (let i = 0; i < table._dice.length; i += 1) {
			const die = table._dice[i];
			const worldPos = die.mesh.position.clone();
			die.mesh.getWorldPosition(worldPos);
			const worldQuat = die.mesh.quaternion.clone();
			die.mesh.getWorldQuaternion(worldQuat);

			// best |dot| between a rotated face normal and world up
			let upDot = 0;
			for (const n of NORMALS) {
				const r = rotate(worldQuat, n);
				const abs = Math.abs(r[1]);
				if (abs > upDot) upDot = abs;
			}

			// Orientation axes of the cube, so the pair test can use a real
			// 3D separating-axis check instead of an axis-aligned proxy: a flat
			// die may be yawed to any angle, so two neighbouring dice can sit
			// closer than 1.0 on both world axes without touching.
			const axes = [
				[1, 0, 0],
				[0, 1, 0],
				[0, 0, 1],
			].map((n) => rotate(worldQuat, n));
			// yaw of the die in the XZ plane (0 when it is axis-aligned)
			const yawDeg = (Math.atan2(axes[0][2], axes[0][0]) * 180) / Math.PI;

			dice.push({
				index: i,
				held: Boolean(held[i]),
				value: values[i],
				x: worldPos.x,
				y: worldPos.y,
				z: worldPos.z,
				upDot,
				yawDeg,
				axes,
			});
		}

		return {
			dice,
			cupRest: { x: cup.rest.x, y: cup.rest.y, z: cup.rest.z },
		};
	});
}

/* ------------------------------------------------------------------ */
/* Pinned contract                                                    */
/* ------------------------------------------------------------------ */

const DIE_SIZE = 1;
const FLAT_Y = DIE_SIZE / 2; // 0.5
const FLAT_Y_TOL = 0.03;
const FELT_X = 4.88; // felt is 11 wide → ≥ 0.62 margin
const FELT_Z = 3.38; // felt is 8 deep  → ≥ 0.62 margin
const MIN_PAIR_SEPARATION = 0.98;
const MIN_CUP_CLEARANCE = 1.3;
const AXIS_DOT = 0.999;
const CUP_LOCAL_MAX_Y = 0.7;
const CUP_LOCAL_MAX_RADIAL = 0.68;
const CUP_REST_Z = 2.0;
const CUP_REST_Z_TOL = 0.05;
const CUP_REST_MAX_X = -5.5;
/** Allowed solver penetration between two resting cubes (world units). */
const MAX_PENETRATION = 0.02;

/* ------------------------------------------------------------------ */
/* Geometry helpers (plain arrays, run in node on the page snapshot)  */
/* ------------------------------------------------------------------ */

const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const cross3 = (a, b) => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0],
];

/**
 * Penetration depth of two unit cubes, by 3D separating-axis test.
 * Returns 0 when they are apart (or just touching) and the depth of the
 * shallowest overlap otherwise.
 * @param {{x:number,y:number,z:number,axes:number[][]}} a
 * @param {{x:number,y:number,z:number,axes:number[][]}} b
 */
function penetrationDepth(a, b) {
	const t = [b.x - a.x, b.y - a.y, b.z - a.z];
	const candidates = [...a.axes, ...b.axes];
	for (const u of a.axes) {
		for (const v of b.axes) candidates.push(cross3(u, v));
	}

	let depth = Number.POSITIVE_INFINITY;
	for (const c of candidates) {
		const len = Math.hypot(c[0], c[1], c[2]);
		if (len < 1e-6) continue; // parallel faces: axis already covered
		const axis = [c[0] / len, c[1] / len, c[2] / len];
		const radius = (box) =>
			0.5 *
			(Math.abs(dot3(axis, box.axes[0])) +
				Math.abs(dot3(axis, box.axes[1])) +
				Math.abs(dot3(axis, box.axes[2])));
		const overlap = radius(a) + radius(b) - Math.abs(dot3(t, axis));
		if (overlap <= 0) return 0; // separating axis found
		if (overlap < depth) depth = overlap;
	}
	return depth;
}

test("the table exposes the cup and five dice", async ({ page }) => {
	test.setTimeout(120_000);

	await startGame(page, true);

	const handles = await page.evaluate(() => {
		const table = window.__yahtzee.table;
		return {
			hasTable: Boolean(table),
			hasCupGroup: Boolean(table?._cup?.group),
			hasCupRest: Boolean(table?._cup?.rest),
			diceCount: table?._dice?.length ?? 0,
			valuesCount: table?.values?.length ?? 0,
			heldCount: table?.held?.length ?? 0,
		};
	});

	console.log("[handles]", JSON.stringify(handles));

	expect(handles.hasTable).toBe(true);
	expect(handles.hasCupGroup).toBe(true);
	expect(handles.hasCupRest).toBe(true);
	expect(handles.diceCount).toBe(5);
	expect(handles.valuesCount).toBe(5);
	expect(handles.heldCount).toBe(5);
});

test("six rolls give random values, never a fixed 1-2-3-4-5 sequence", async ({
	page,
}) => {
	test.setTimeout(480_000);

	await startGame(page, true);

	const rolls = [];
	for (let r = 0; r < 6; r += 1) {
		const values = await rollOnce(page);
		rolls.push(values);
	}

	console.log("[rolls]", JSON.stringify(rolls));

	// (1) every value is an integer in 1..6
	const violations = [];
	for (let r = 0; r < rolls.length; r += 1) {
		expect(rolls[r]).toHaveLength(5);
		for (const v of rolls[r]) {
			const ok = Number.isInteger(v) && v >= 1 && v <= 6;
			if (!ok)
				violations.push(`roll ${r}: value ${v} is not an integer in 1..6`);
		}
	}
	expect(violations, violations.join("\n")).toEqual([]);

	// (2) not every roll shows the same five values
	const signatures = rolls.map((values) => values.join(","));
	const distinctValueSets = new Set(signatures);
	expect(distinctValueSets.size).toBeGreaterThanOrEqual(3);

	// (3) not all rolls are identical
	expect(rolls.every((values) => values.join(",") === signatures[0])).toBe(
		false,
	);

	// (4) specifically not the ordered 1,2,3,4,5 the broken build produced
	expect(signatures.every((s) => s === "1,2,3,4,5")).toBe(false);

	// (5) across all six rolls more than one face shows up at all
	const allValues = new Set(rolls.flat());
	expect(allValues.size).toBeGreaterThan(1);
});

test("every loose die settles flat, on the felt, clear of dice and cup", async ({
	page,
}) => {
	test.setTimeout(240_000);

	await startGame(page, true);

	// two rolls so the assertion is not a one-off lucky landing
	for (let r = 0; r < 2; r += 1) await rollOnce(page);

	const geometry = await readGeometry(page);
	const loose = geometry.dice.filter((d) => !d.held);

	console.log(
		"[settled]",
		JSON.stringify({ loose, cupRest: geometry.cupRest }),
	);

	expect(loose.length).toBeGreaterThan(0);

	const violations = [];
	for (const d of loose) {
		const where = `die ${d.index} (value ${d.value}) at (${d.x.toFixed(2)}, ${d.y.toFixed(2)}, ${d.z.toFixed(2)})`;

		if (!(d.upDot >= AXIS_DOT)) {
			violations.push(
				`${where}: stands on an edge, best |up dot| = ${d.upDot.toFixed(4)} < ${AXIS_DOT}`,
			);
		}
		if (Math.abs(d.y - FLAT_Y) > FLAT_Y_TOL) {
			violations.push(
				`${where}: not flat on the felt, y = ${d.y.toFixed(3)} (want ${FLAT_Y} ± ${FLAT_Y_TOL})`,
			);
		}
		if (Math.abs(d.x) > FELT_X || Math.abs(d.z) > FELT_Z) {
			violations.push(
				`${where}: outside the felt (|x| ≤ ${FELT_X}, |z| ≤ ${FELT_Z})`,
			);
		}
		const cupDist = Math.hypot(
			d.x - geometry.cupRest.x,
			d.z - geometry.cupRest.z,
		);
		if (cupDist < MIN_CUP_CLEARANCE) {
			violations.push(
				`${where}: ${cupDist.toFixed(3)} from the cup rest position (want ≥ ${MIN_CUP_CLEARANCE})`,
			);
		}
	}

	for (let a = 0; a < loose.length; a += 1) {
		for (let b = a + 1; b < loose.length; b += 1) {
			const dx = Math.abs(loose[a].x - loose[b].x);
			const dz = Math.abs(loose[a].z - loose[b].z);
			const depth = penetrationDepth(loose[a], loose[b]);
			if (depth > MAX_PENETRATION) {
				violations.push(
					`dice ${loose[a].index}/${loose[b].index} interpenetrate: penetration ${depth.toFixed(3)} > ${MAX_PENETRATION} (|dx| = ${dx.toFixed(3)}, |dz| = ${dz.toFixed(3)}, axis rule wants one of them ≥ ${MIN_PAIR_SEPARATION})`,
				);
			}
		}
	}

	expect(violations, violations.join("\n")).toEqual([]);
});

test("unholding restores the die's prior position without overlapping another die", async ({
	page,
}) => {
	test.setTimeout(180_000);

	await startGame(page, true);
	await rollOnce(page);
	await page.evaluate(() => {
		const table = window.__yahtzee.table;
		const positions = [
			[0, 0.5, -2.5],
			[-3, 0.5, 0],
			[0, 0.5, 0],
			[3, 0.5, 0],
			[0, 0.5, 2.5],
		];

		for (const [index, [x, y, z]] of positions.entries()) {
			const die = table._dice[index];
			die.body.position.set(x, y, z);
			die.body.velocity.setZero();
			die.body.angularVelocity.setZero();
			die.body.aabbNeedsUpdate = true;
			die.body.sleep();
			table._syncMesh(die);
		}
	});

	const waitForAnimation = async () => {
		await expect
			.poll(() => page.evaluate(() => Boolean(window.__yahtzee.table._dice[0].anim)), {
				timeout: 10_000,
			})
			.toBe(false);
	};
	const original = await page.evaluate(() => {
		const table = window.__yahtzee.table;
		const die = table._dice[0];
		return {
			x: die.mesh.position.x,
			y: die.mesh.position.y,
			z: die.mesh.position.z,
		};
	});

	await page.evaluate(() => window.__yahtzee.table.setHeld(0, true));
	await waitForAnimation();
	await page.evaluate(() => window.__yahtzee.table.setHeld(0, false));
	await waitForAnimation();
	const firstReturn = await page.evaluate(() => {
		const die = window.__yahtzee.table._dice[0];
		return {
			x: die.mesh.position.x,
			y: die.mesh.position.y,
			z: die.mesh.position.z,
		};
	});

	await page.evaluate(() => window.__yahtzee.table.setHeld(0, true));
	await waitForAnimation();
	await page.evaluate(() => {
		const table = window.__yahtzee.table;
		const die = table._dice[0];
		const blocker = table._dice[1];
		const blockedPosition = die.heldPosition;
		blocker.body.position.set(blockedPosition.x, 0.5, blockedPosition.z);
		blocker.body.velocity.setZero();
		blocker.body.angularVelocity.setZero();
		blocker.body.sleep();
		table._syncMesh(blocker);
		table.setHeld(0, false);
	});
	await waitForAnimation();

	const result = await page.evaluate(() => {
		const table = window.__yahtzee.table;
		return {
			held: table.held[0],
			inWorld: table._dice[0].inWorld,
		};
	});

	expect(firstReturn.x).toBeCloseTo(original.x, 5);
	expect(firstReturn.y).toBeCloseTo(original.y, 4);
	expect(firstReturn.z).toBeCloseTo(original.z, 5);
	expect(result.held).toBe(false);
	expect(result.inWorld).toBe(true);

	const geometry = await readGeometry(page);
	const returned = geometry.dice[0];
	const blocker = geometry.dice[1];
	expect(
		Math.hypot(returned.x - original.x, returned.z - original.z),
	).toBeGreaterThan(0.1);
	expect(penetrationDepth(returned, blocker)).toBe(0);
});

test("dice stay inside the cup shell below the rim while the cup is shaken", async ({
	page,
}) => {
	test.setTimeout(240_000);

	await startGame(page, true);

	// Sample at real-time speed: in ?fast=1 the shake lasts a few frames only.
	const samples = await page.evaluate(async () => {
		const table = window.__yahtzee.table;
		const cup = table._cup;
		const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

		const previous = table.timeScale;
		table.setTimeScale(1);

		const collected = [];
		const deadline = performance.now() + 90_000;
		let attempts = 0;

		try {
			while (performance.now() < deadline) {
				if (cup.phase === "shake") {
					cup.group.updateMatrixWorld(true);
					const measured = [];
					for (const dieIndex of cup.dice) {
						const die = table._dice[dieIndex];
						if (!die?.cup) continue;
						const worldPos = die.mesh.position.clone();
						die.mesh.getWorldPosition(worldPos);
						const local = cup.group.worldToLocal(worldPos.clone());
						measured.push({
							die: dieIndex,
							y: local.y,
							radial: Math.hypot(local.x, local.z),
						});
					}
					if (measured.length > 0) collected.push(measured);
					// 40 polls at 10 ms is far more than the contract needs (10);
					// stop early instead of waiting for the whole roll to settle.
					if (collected.length >= 40) break;
					await sleep(10);
					continue;
				}

				if (!table.isRolling && cup.phase === "idle") {
					if (collected.length >= 12 || attempts >= 2) break;
					attempts += 1;
					table.roll().catch(() => {});
				}

				await sleep(10);
			}
		} finally {
			table.setTimeScale(previous);
		}

		return {
			samples: collected.length,
			attempts,
			measurements: collected.flat(),
		};
	});

	console.log(
		"[cup-shake]",
		JSON.stringify({ samples: samples.samples, attempts: samples.attempts }),
	);

	expect(samples.samples).toBeGreaterThanOrEqual(10);
	expect(samples.measurements.length).toBeGreaterThan(0);

	const violations = [];
	for (const m of samples.measurements) {
		if (m.y > CUP_LOCAL_MAX_Y) {
			violations.push(
				`die ${m.die}: local y = ${m.y.toFixed(3)} above the cup mouth limit ${CUP_LOCAL_MAX_Y}`,
			);
		}
		if (m.radial > CUP_LOCAL_MAX_RADIAL) {
			violations.push(
				`die ${m.die}: radial = ${m.radial.toFixed(3)} outside the cup shell (limit ${CUP_LOCAL_MAX_RADIAL})`,
			);
		}
	}
	expect(violations, violations.join("\n")).toEqual([]);
});

test("the cup rests on the left rim at z = 2.0, not on the near rim", async ({
	page,
}) => {
	test.setTimeout(120_000);

	await startGame(page, true);

	await expect
		.poll(() => idleState(page), { timeout: 60_000 })
		.toEqual({ rolling: false, phase: "idle" });

	const cupInfo = await page.evaluate(() => {
		const cup = window.__yahtzee.table._cup;
		cup.group.updateMatrixWorld(true);
		const world = cup.group.position.clone();
		cup.group.getWorldPosition(world);
		return {
			phase: cup.phase,
			rest: { x: cup.rest.x, y: cup.rest.y, z: cup.rest.z },
			world: { x: world.x, y: world.y, z: world.z },
		};
	});

	console.log("[cup-rest]", JSON.stringify(cupInfo));

	expect(cupInfo.phase).toBe("idle");

	// rest target
	expect(Math.abs(cupInfo.rest.z - CUP_REST_Z)).toBeLessThanOrEqual(
		CUP_REST_Z_TOL,
	);
	expect(cupInfo.rest.x).toBeLessThanOrEqual(CUP_REST_MAX_X);
	expect(cupInfo.rest.z).toBeLessThan(3.5);

	// the group actually stands there
	expect(Math.abs(cupInfo.world.z - CUP_REST_Z)).toBeLessThanOrEqual(
		CUP_REST_Z_TOL,
	);
	expect(cupInfo.world.x).toBeLessThanOrEqual(CUP_REST_MAX_X);
	expect(cupInfo.world.z).toBeLessThan(3.5);
});
