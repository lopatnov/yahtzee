import { expect, test } from '@playwright/test';

/**
 * Full-cycle tests. `?fast=1` speeds the 3D table up (timeScale 4) and shortens
 * the bot pauses, so a whole 13-round game finishes in a reasonable time.
 */

async function waitForGameReady(page) {
  await page.waitForFunction(
    () =>
      window.__yahtzee?.game?.phase === 'playing' &&
      window.__yahtzee.game.players.length > 0,
    null,
    { timeout: 60_000 },
  );
}

test('failed first render restores setup and allows retry', async ({ page }) => {
  await page.addInitScript(() => {
    const requestFrame = window.requestAnimationFrame.bind(window);
    let failFirstRender = true;
    window.__forcedFirstRenderFailure = false;

    window.requestAnimationFrame = (callback) => {
      if (!failFirstRender || !callback.toString().includes('composer.render')) {
        return requestFrame(callback);
      }

      return requestFrame((now) => {
        failFirstRender = false;
        window.__forcedFirstRenderFailure = true;
        window.__loadingDuringFirstRender = document
          .getElementById('stage')
          .classList.contains('is-loading');
        window.__gamePhaseDuringFirstRender = window.__yahtzee.game.phase;
        window.__yahtzee.table.composer.render = () => {
          throw new Error('forced first-render failure');
        };
        callback(now);
      });
    };
  });

  await page.goto('/?fast=1');
  await page.locator('.count-btn[data-count="1"]').click();
  await page.locator('.slot[data-slot="0"] .mode-btn[data-mode="human"]').click();
  await page.locator('#start-btn').click();

  await expect
    .poll(() => page.evaluate(() => window.__forcedFirstRenderFailure))
    .toBe(true);
  expect(
    await page.evaluate(() => window.__loadingDuringFirstRender),
  ).toBe(true);
  expect(
    await page.evaluate(() => window.__gamePhaseDuringFirstRender),
  ).toBe('setup');
  await expect
    .poll(() => page.evaluate(() => window.__yahtzee.table))
    .toBeNull();
  await expect(page.locator('#setup')).not.toHaveClass(/hidden/);

  await page.locator('#start-btn').click();
  await waitForGameReady(page);
});

test('bot plays a whole 13-round game and the final screen announces a winner', async ({
  page,
}) => {
  test.setTimeout(180_000);

  // Keep this full-game test focused on game progression; dice physics have
  // dedicated coverage in the cup and settling specs.
  await page.addInitScript(() => {
    let app;
    Object.defineProperty(window, '__yahtzee', {
      configurable: true,
      get: () => app,
      set: (value) => {
        app = value;
        let table = value.table;
        Object.defineProperty(value, 'table', {
          configurable: true,
          get: () => table,
          set: (next) => {
            table = next;
            if (next) {
              let dice = Array.from({ length: 5 }, () => 1 + Math.floor(Math.random() * 6));
              next.roll = async () => {
                dice = dice.map((value, index) =>
                  next.held[index] ? value : 1 + Math.floor(Math.random() * 6),
                );
                return dice.slice();
              };
            }
          },
        });
      },
    });
  });

  await page.goto('/?fast=1');

  await page.locator('.count-btn[data-count="1"]').click();
  await page.locator('.slot[data-slot="0"] .mode-btn[data-mode="bot"]').click();
  await expect(page.locator('.slot[data-slot="0"]')).toHaveClass(/is-bot/);

  await page.locator('#start-btn').click();

  await page.waitForFunction(() => window.__yahtzee?.game?.phase === 'playing', null, {
    timeout: 60_000,
  });

  await page.waitForFunction(() => window.__yahtzee?.game?.phase === 'finished', null, {
    timeout: 120_000,
    polling: 500,
  });

  const state = await page.evaluate(() => ({
    phase: window.__yahtzee.game.phase,
    round: window.__yahtzee.game.round,
    players: window.__yahtzee.game.players.map((player) => ({
      name: player.name,
      filled: Object.values(player.card).filter((value) => value !== null).length,
    })),
  }));

  expect(state.phase).toBe('finished');
  expect(state.round).toBe(13);
  expect(state.players).toHaveLength(1);
  expect(state.players[0].filled).toBe(13);

  await expect(page.locator('#final')).toBeVisible();
  await expect(page.locator('#final-winner')).not.toBeEmpty();
  await expect(page.locator('#new-game-btn')).toBeVisible();

  const winner = (await page.locator('#final-winner').textContent())?.trim() || '';
  expect(winner.length).toBeGreaterThan(0);
  expect(state.players.map((player) => player.name)).toContain(winner);
});

test('human rolls, sees potential scores and records one', async ({ page }) => {
  test.setTimeout(180_000);

  await page.goto('/?fast=1');

  await page.locator('.count-btn[data-count="1"]').click();
  await page.locator('.slot[data-slot="0"] .mode-btn[data-mode="human"]').click();
  await page.locator('#start-btn').click();

  await waitForGameReady(page);
  const rollBtn = page.locator('#roll-btn');
  await expect(rollBtn).toBeVisible();
  await expect(rollBtn).toBeEnabled();
  await rollBtn.click();
  await expect(rollBtn).toBeDisabled();

  const potentialCells = page.locator('td.potential');
  await expect(potentialCells.first()).toBeVisible({ timeout: 90_000 });
  expect(await potentialCells.count()).toBeGreaterThanOrEqual(13);

  await page.waitForFunction(() => window.__yahtzee?.table?.isRolling === false, null, {
    timeout: 90_000,
  });

  const cell = potentialCells.first();
  const cat = await cell.getAttribute('data-cat');
  const player = await cell.getAttribute('data-player');
  expect(cat).toBeTruthy();
  expect(player).toBe('0');

  await cell.click();

  const recorded = page.locator(`td[data-player="0"][data-cat="${cat}"]`);
  await expect(recorded).not.toHaveClass(/potential/, { timeout: 20_000 });
  await expect(recorded).toHaveClass(/recorded/);
  await expect(recorded).toHaveText(/^\d+$/);

  await expect
    .poll(() => page.evaluate(() => window.__yahtzee.game.round), { timeout: 15_000 })
    .toBe(2);
  await expect
    .poll(() => page.evaluate(() => window.__yahtzee.game.rollsLeft), { timeout: 15_000 })
    .toBe(3);

  // Every combination can be explained without leaving the table.
  await page.locator('#help-btn').click();
  await expect(page.locator('#help-panel')).toBeVisible();
  await expect(page.locator('#help-panel .help-item')).toHaveCount(13);
  await expect(page.locator('#help-panel .die-face').first()).toBeVisible();
  await page.locator('#help-close').click();
  await expect(page.locator('#help-panel')).toBeHidden();

  // The "?" on a row opens the panel straight on that combination.
  await page.locator('tr[data-cat="fullHouse"] button.cat-info').click();
  await expect(page.locator('#help-panel')).toBeVisible();
  await expect(page.locator('#help-cat-fullHouse')).toBeInViewport();
});

test('roll button is disabled when all dice are held', async ({ page }) => {
  test.setTimeout(120_000);

  await page.goto('/?fast=1');

  await page.locator('.count-btn[data-count="1"]').click();
  await page.locator('.slot[data-slot="0"] .mode-btn[data-mode="human"]').click();
  await page.locator('#start-btn').click();

  await waitForGameReady(page);
  const rollBtn = page.locator('#roll-btn');
  await expect(rollBtn).toBeVisible();
  await expect(rollBtn).toBeEnabled();
  await rollBtn.click();
  await page.waitForFunction(
    () => window.__yahtzee.game.rollsLeft === 2 && !window.__yahtzee.table.isRolling,
    null,
    { timeout: 90_000 },
  );

  await page.evaluate(() => {
    for (let i = 0; i < 5; i += 1) window.__yahtzee.table.setHeld(i, true);
    window.__yahtzee.game.render();
  });

  await expect(rollBtn).toBeDisabled();
  await page.evaluate(() => window.__yahtzee.game.humanRoll());
  expect(await page.evaluate(() => window.__yahtzee.game.rollsLeft)).toBe(2);
});
