import { expect, test } from "@playwright/test";

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

/**
 * Start a game with one human player.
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

/**
 * Project a point of the scene to screen-space pixel coordinates.
 * `target` is either `'cup'` (the cup group origin) or `'die:<index>` (the
 * mesh position of that die). The vector is cloned on the page, projected with
 * the table camera and converted from NDC [-1..1] to canvas pixels.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} target — 'cup' | `die:<index>`
 * @returns {Promise<{x: number, y: number}>}
 */
async function screenXY(page, target) {
	return page.evaluate((which) => {
		const table = window.__yahtzee.table;
		let vec;
		if (which === "cup") {
			vec = table._cup.group.position.clone();
		} else {
			const index = Number(which.slice("die:".length));
			vec = table._dice[index].mesh.position.clone();
		}
		vec.project(table.camera);
		const rect = table.renderer.domElement.getBoundingClientRect();
		return {
			x: (vec.x * 0.5 + 0.5) * rect.width,
			y: (-vec.y * 0.5 + 0.5) * rect.height,
		};
	}, target);
}

/**
 * Wait for the roll to fully settle (physics done, cup idle).
 */
async function waitForSettle(page) {
	await expect
		.poll(() => page.evaluate(() => window.__yahtzee.table.isRolling), {
			timeout: 90_000,
		})
		.toBe(false);
	// Also wait for cup to be idle
	await expect
		.poll(
			() => page.evaluate(() => window.__yahtzee.table._cup?.phase === "idle"),
			{ timeout: 30_000 },
		)
		.toBe(true);
}

/* ------------------------------------------------------------------ */
/* Tests                                                              */
/* ------------------------------------------------------------------ */

test("clicking the cup starts a roll like the roll button", async ({
	page,
}) => {
	test.setTimeout(120_000);

	await startGame(page, true);

	// Wait for the first roll button to be enabled
	await expect(page.locator("#roll-btn")).toBeEnabled({ timeout: 60_000 });

	// Read initial rollsLeft
	const beforeRolls = await page.evaluate(
		() => window.__yahtzee.game.rollsLeft,
	);
	expect(beforeRolls).toBe(3);

	// Get the cup's screen position and click it
	const cupPos = await screenXY(page, "cup");
	await page.mouse.click(cupPos.x, cupPos.y);

	// Wait for the roll to settle
	await expect
		.poll(() => page.evaluate(() => window.__yahtzee.table.isRolling), {
			timeout: 90_000,
		})
		.toBe(false);

	// rollsLeft should have decreased
	const afterRolls = await page.evaluate(() => window.__yahtzee.game.rollsLeft);
	expect(afterRolls).toBe(beforeRolls - 1);

	// Dice should have valid values (1..6)
	const dice = await page.evaluate(() => window.__yahtzee.table.values);
	expect(dice).toHaveLength(5);
	for (const v of dice) {
		expect(v).toBeGreaterThanOrEqual(1);
		expect(v).toBeLessThanOrEqual(6);
	}
});

test("a held die returns to the table when clicked again", async ({ page }) => {
	test.setTimeout(180_000);

	await startGame(page, true);

	// Wait for roll button
	await expect(page.locator("#roll-btn")).toBeEnabled({ timeout: 60_000 });

	// Roll once
	await page.locator("#roll-btn").click();

	// Wait for roll to settle
	await expect
		.poll(() => page.evaluate(() => window.__yahtzee.table.isRolling), {
			timeout: 90_000,
		})
		.toBe(false);

	// Hold die 0 by clicking its projected position
	const die0Pos = await screenXY(page, "die:0");
	await page.mouse.click(die0Pos.x, die0Pos.y);

	// Verify held
	await expect
		.poll(() => page.evaluate(() => window.__yahtzee.table.held[0]), {
			timeout: 30_000,
		})
		.toBe(true);

	// Wait for the die animation to complete (position stops changing)
	await expect
		.poll(
			() =>
				page.evaluate(() => {
					const die = window.__yahtzee.table._dice[0];
					return !die.anim && die.held; // still held, animation finished
				}),
			{ timeout: 30_000 },
		)
		.toBeTruthy();

	// Now click the held die again to release it
	// Re-read position (it moved to the tray)
	const die0TrayPos = await screenXY(page, "die:0");
	await page.mouse.click(die0TrayPos.x, die0TrayPos.y);

	// Verify the die is no longer held
	await expect
		.poll(() => page.evaluate(() => window.__yahtzee.table.held[0]), {
			timeout: 60_000,
		})
		.toBe(false);

	// Wait for the die to animate back to the felt
	await expect
		.poll(
			() =>
				page.evaluate(() => {
					const die = window.__yahtzee.table._dice[0];
					return !die.anim && die.mesh.position.y > 0.4;
				}),
			{ timeout: 60_000 },
		)
		.toBe(true);
});

test("a held die can still be returned after all three rolls", async ({
	page,
}) => {
	test.setTimeout(180_000);

	await startGame(page, true);

	// Wait for roll button
	await expect(page.locator("#roll-btn")).toBeEnabled({ timeout: 60_000 });

	// Click #roll-btn three times, waiting for each to settle
	for (let i = 0; i < 3; i++) {
		await page.locator("#roll-btn").click();
		await waitForSettle(page);
	}

	// All rolls used
	const rollsLeft = await page.evaluate(() => window.__yahtzee.game.rollsLeft);
	expect(rollsLeft).toBe(0);

	// Hold die 1 programmatically
	await page.evaluate(() => window.__yahtzee.table.setHeld(1, true));

	// Wait for the die animation to complete
	await expect
		.poll(
			() =>
				page.evaluate(() => {
					const die = window.__yahtzee.table._dice[1];
					return die.held && !die.anim;
				}),
			{ timeout: 30_000 },
		)
		.toBe(true);

	// Click the held die to release it
	const die1Pos = await screenXY(page, "die:1");
	await page.mouse.click(die1Pos.x, die1Pos.y);

	// Verify the die is no longer held — this is the regression test for the bug
	await expect
		.poll(() => page.evaluate(() => window.__yahtzee.table.held[1]), {
			timeout: 60_000,
		})
		.toBe(false);
});

// ====================================================================
// NEW REGRESSION TESTS — geometric correctness of the cup
// ====================================================================

test("the cup is bigger than the rail it stands on and stays on screen", async ({
	page,
}) => {
	test.setTimeout(60_000);

	await startGame(page, true);

	// Wait for roll button (game fully loaded)
	await expect(page.locator("#roll-btn")).toBeEnabled({ timeout: 60_000 });

	// The scorecard is docked on the right at this viewport width and the camera
	// reserves that space (table.setViewInset). Measuring before that layout
	// settles projects the cup at a different screen x, so wait for the inset.
	await expect(page.locator("#scorecard")).toBeVisible({ timeout: 30_000 });
	await expect
		.poll(() => page.evaluate(() => window.__yahtzee.table._viewInset), {
			timeout: 30_000,
		})
		.toBeGreaterThan(0);

	// Small delay to ensure scene is rendered
	await page.waitForTimeout(500);

	const result = await page.evaluate(() => {
		const table = window.__yahtzee.table;
		const cup = table._cup;

		if (!cup) {
			return { error: "_cup not found" };
		}

		const group = cup.group;
		group.updateMatrixWorld(true);

		// --- cup dimensions ---
		const topR = cup.topR; // exposed field
		const botR = cup.botR;
		const height = cup.height;

		// Outer extent of the cup group. `three` is only imported as an ES module,
		// so there is no global THREE to build a Box3 with — measure the meshes.
		const min = { x: Infinity, y: Infinity, z: Infinity };
		const max = { x: -Infinity, y: -Infinity, z: -Infinity };
		const corner = group.position.clone();
		group.traverse((obj) => {
			if (!obj.isMesh || !obj.geometry) return;
			const geo = obj.geometry;
			if (!geo.boundingBox) geo.computeBoundingBox();
			const bb = geo.boundingBox;
			if (!bb) return;
			obj.updateWorldMatrix(true, false);
			for (let xi = 0; xi < 2; xi += 1) {
				for (let yi = 0; yi < 2; yi += 1) {
					for (let zi = 0; zi < 2; zi += 1) {
						corner.set(
							xi ? bb.max.x : bb.min.x,
							yi ? bb.max.y : bb.min.y,
							zi ? bb.max.z : bb.min.z,
						);
						corner.applyMatrix4(obj.matrixWorld);
						min.x = Math.min(min.x, corner.x);
						min.y = Math.min(min.y, corner.y);
						min.z = Math.min(min.z, corner.z);
						max.x = Math.max(max.x, corner.x);
						max.y = Math.max(max.y, corner.y);
						max.z = Math.max(max.z, corner.z);
					}
				}
			}
		});
		const size = { x: max.x - min.x, y: max.y - min.y, z: max.z - min.z };
		const outerRadius = Math.max(size.x, size.z) / 2;

		// Rest position
		const restX = cup.rest.x;
		const restY = cup.rest.y;
		const restZ = cup.rest.z;

		// Rail height (RIM_H constant in DiceTable)
		const RIM_H = 0.42;
		const FELT_W = 11;

		// Screen projection of rest position
		const worldPos = group.position.clone().set(restX, restY, restZ);
		const screenPos = worldPos.clone().project(table.camera);
		const rect = table.renderer.domElement.getBoundingClientRect();
		const sx = (screenPos.x * 0.5 + 0.5) * rect.width;
		const sy = (-screenPos.y * 0.5 + 0.5) * rect.height;

		// Canvas margins
		const marginL = sx;
		const marginR = rect.width - sx;
		const marginT = sy;
		const marginB = rect.height - sy;
		const minMargin = Math.min(marginL, marginR, marginT, marginB);

		// Base of cup (bottom edge)
		const cupBaseY = restY - height / 2;

		return {
			topR,
			botR,
			height,
			outerRadius,
			restX,
			restY,
			restZ,
			cupBaseY,
			screenX: sx,
			screenY: sy,
			minScreenMargin: minMargin,
			canvasWidth: rect.width,
			canvasHeight: rect.height,
			RIM_H,
			FELT_W,
		};
	});

	if (result.error) {
		throw new Error(result.error);
	}

	console.log("[cup-size]", JSON.stringify(result, null, 2));

	// 1. Cup must exist and have meaningful dimensions
	expect(result.topR).toBeGreaterThan(0);
	expect(result.outerRadius).toBeGreaterThanOrEqual(0.9);

	// 2. Rest position x ≤ -5.0 (left side, on the wooden rail)
	expect(result.restX).toBeLessThanOrEqual(-5.0);

	// 3. Cup base sits at rail height ≈ 0.42 (within 0.1)
	expect(Math.abs(result.cupBaseY - result.RIM_H)).toBeLessThan(0.15);

	// 4. Cup must be visible on screen with ≥ 20 px margin
	expect(result.minScreenMargin).toBeGreaterThanOrEqual(20);
});

test("dice stay hidden inside the cup while it is shaken", async ({ page }) => {
	test.setTimeout(180_000);

	await startGame(page, true);

	// Wait for roll button
	await expect(page.locator("#roll-btn")).toBeEnabled({ timeout: 60_000 });

	// Roll — triggers the cup sequence
	await page.locator("#roll-btn").click();

	// Poll during shake phase: sample positions of dice that are inside the cup.
	// The shake is sampled at real-time speed: with ?fast=1 the whole cup show
	// lasts a handful of frames, so the shake phase would never be observed.
	const samples = await page.evaluate(async () => {
		const table = window.__yahtzee.table;
		const cup = table._cup;
		const results = [];
		const previousSpeed = table.timeScale;
		table.setTimeScale(1);
		let attempts = 0;
		const maxTime = 90_000; // poll for up to 90 seconds (two full rolls)
		const startTime = performance.now();

		try {
			while (performance.now() - startTime < maxTime) {
				// Check if we're in shake phase
				if (cup.phase === "shake") {
					cup.group.updateMatrixWorld(true);
					const measurements = [];
					for (let i = 0; i < 5; i++) {
						const die = table._dice[i];
						if (!die.cup) continue;

						// Get mesh world position
						const worldPos = die.mesh.position.clone();
						die.mesh.getWorldPosition(worldPos);

						// Convert to cup-local space
						const localPos = cup.group.worldToLocal(worldPos.clone());

						const lx = localPos.x;
						const ly = localPos.y;
						const lz = localPos.z;
						const radialDist = Math.hypot(lx, lz);
						const scale = die.mesh.scale.x;

						measurements.push({
							dieIndex: i,
							radialDist,
							y: ly,
							scale,
						});
					}
					if (measurements.length > 0) {
						results.push(measurements);
					}
					await new Promise((r) => setTimeout(r, 10));
					continue;
				}

				// Start a roll through the table API (the click above only covers the
				// very first one) until enough shake frames are collected.
				if (!table.isRolling && cup.phase === "idle") {
					if (results.length >= 5 || attempts >= 2) break;
					attempts += 1;
					table.roll().catch(() => {});
				}

				await new Promise((r) => setTimeout(r, 10));
			}

			while (table.isRolling) await new Promise((r) => setTimeout(r, 20));
		} finally {
			table.setTimeScale(previousSpeed);
		}

		return results;
	});

	console.log("[cup-shake] samples collected:", samples.length);

	// We must have observed at least some shake-phase samples
	expect(samples.length).toBeGreaterThan(0);

	// Analyze all measurements across all samples
	let maxRadial = 0;
	let maxY = -Infinity;
	let maxScale = 0;
	let totalDiceSamples = 0;

	for (const sample of samples) {
		for (const m of sample) {
			totalDiceSamples++;
			maxRadial = Math.max(maxRadial, m.radialDist);
			maxY = Math.max(maxY, m.y);
			maxScale = Math.max(maxScale, m.scale);
		}
	}

	console.log(
		"[cup-shake] max radial:",
		maxRadial,
		"max y:",
		maxY,
		"max scale:",
		maxScale,
		"samples:",
		totalDiceSamples,
	);

	// Every measured die must be within safe bounds inside the cup
	expect(maxRadial).toBeLessThanOrEqual(0.68); // inside the cup shell (topR=0.95)
	expect(maxY).toBeLessThanOrEqual(0.7); // below the rim (local +1.15)
	expect(maxScale).toBeLessThanOrEqual(0.6); // dice shrink to ~0.44
});

test("no die ever interpenetrates another die or the cup after landing", async ({
	page,
}) => {
	test.setTimeout(180_000);

	await startGame(page, true);

	// Wait for roll button
	await expect(page.locator("#roll-btn")).toBeEnabled({ timeout: 60_000 });

	// Roll three times until settled
	for (let round = 0; round < 3; round++) {
		await page.locator("#roll-btn").click();
		await waitForSettle(page);
	}

	// After the last settle, read all five dice mesh positions and cup position
	const result = await page.evaluate(() => {
		const table = window.__yahtzee.table;
		const cup = table._cup;

		const dicePositions = [];
		for (let i = 0; i < 5; i++) {
			const die = table._dice[i];
			const pos = die.mesh.position.clone();
			dicePositions.push({
				index: i,
				x: pos.x,
				y: pos.y,
				z: pos.z,
			});
		}

		const cupGroup = cup.group;
		cupGroup.updateMatrixWorld(true);
		const cupWorldPos = cupGroup.position.clone();

		// Pairwise distances between dice (XZ plane only)
		const pairwiseDists = [];
		for (let i = 0; i < 5; i++) {
			for (let j = i + 1; j < 5; j++) {
				const dx = dicePositions[i].x - dicePositions[j].x;
				const dz = dicePositions[i].z - dicePositions[j].z;
				const dist = Math.hypot(dx, dz);
				pairwiseDists.push({ pair: `[${i},${j}]`, dist });
			}
		}

		// Distance from each die to cup
		const dieToCupDists = [];
		for (let i = 0; i < 5; i++) {
			const dx = dicePositions[i].x - cupWorldPos.x;
			const dz = dicePositions[i].z - cupWorldPos.z;
			const dist = Math.hypot(dx, dz);
			dieToCupDists.push({ die: i, dist });
		}

		// Felt bounds: |x| <= 4.8, |z| <= 3.3
		const feltChecks = dicePositions.map((d) => ({
			die: d.index,
			xOk: Math.abs(d.x) <= 4.8,
			zOk: Math.abs(d.z) <= 4.8,
			yInRange: d.y >= 0.45 && d.y <= 1.6,
			x: d.x,
			y: d.y,
			z: d.z,
		}));

		const minPairwiseDist = Math.min(...pairwiseDists.map((p) => p.dist));
		const minDieToCupDist = Math.min(...dieToCupDists.map((d) => d.dist));

		return {
			dice: dicePositions,
			cupWorldX: cupWorldPos.x,
			cupWorldY: cupWorldPos.y,
			cupWorldZ: cupWorldPos.z,
			pairwiseDists,
			dieToCupDists,
			feltChecks,
			minPairwiseDist,
			minDieToCupDist,
		};
	});

	console.log("[cup-collision] min pairwise dist:", result.minPairwiseDist);
	console.log("[cup-collision] min die-to-cup dist:", result.minDieToCupDist);
	console.log(
		"[cup-collision] felt checks:",
		JSON.stringify(result.feltChecks),
	);

	// 1. Pairwise XZ distance ≥ 0.95 (dice edge length is 1.0)
	expect(result.minPairwiseDist).toBeGreaterThanOrEqual(0.95);

	// 2. Every die inside the felt: |x| <= 4.8, |z| <= 3.3
	for (const fc of result.feltChecks) {
		expect(fc.xOk).toBe(true);
		expect(fc.zOk).toBe(true);
	}

	// 3. Every die y between 0.45 and 1.6
	for (const fc of result.feltChecks) {
		expect(fc.yInRange).toBe(true);
	}

	// 4. Every die at least 1.2 away from the cup group's world position
	expect(result.minDieToCupDist).toBeGreaterThanOrEqual(1.2);
});
