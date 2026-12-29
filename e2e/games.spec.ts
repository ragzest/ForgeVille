import { expect, test, type Page } from '@playwright/test';

/** Starts the player next to a spot, by rewriting the spawn point as the module is served. */
async function spawnAt(page: Page, x: number, z: number, yaw = 0) {
  await page.route('**/src/world/layout.ts*', async (route) => {
    const res = await route.fetch();
    const body = (await res.text()).replace(/export const PLAYER_SPAWN = \{[^}]*\}/, `export const PLAYER_SPAWN = { x: ${String(x)}, z: ${String(z)}, yaw: ${String(yaw)}, pitch: -0.3 }`);
    await route.fulfill({ response: res, body });
  });
}

test('paper toss: walk up to the bin, play, throw, and leave', async ({ page }) => {
  await spawnAt(page, 4.6, 2.45);
  await page.goto('/?seed=3');
  await expect(page.locator('[data-shell-status="ready"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.interact-hint')).toContainText('Paper toss', { timeout: 20_000 });

  await page.keyboard.press('KeyE');
  const dialog = page.getByRole('dialog', { name: 'Paper toss' });
  await dialog.getByRole('button', { name: 'Play' }).click();
  // The game's code loads on first play; a busy dev server can take a while to serve it.
  await expect(page.getByTestId('game-score')).toHaveText('0', { timeout: 30_000 });

  // Flick up from the bottom of the view.
  const box = await page.getByTestId('game-canvas').boundingBox();
  if (!box) throw new Error('no game canvas');
  const x = box.x + box.width / 2;
  const y = box.y + box.height * 0.85;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - 160, { steps: 4 });
  await page.mouse.up();
  await expect(dialog).toContainText('9/10', { timeout: 30_000 });

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('darts: step up to the oche, throw a round, and see it scored', async ({ page }) => {
  await spawnAt(page, 9.2, -1.4, -Math.PI / 2);
  await page.goto('/?seed=3');
  await expect(page.locator('[data-shell-status="ready"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.interact-hint')).toContainText('Darts', { timeout: 20_000 });

  await page.keyboard.press('KeyE');
  const dialog = page.getByRole('dialog', { name: 'Darts' });
  await dialog.getByRole('button', { name: 'Play' }).click();
  await expect(page.getByTestId('game-score')).toHaveText('0', { timeout: 30_000 });
  const box = await page.getByTestId('game-canvas').boundingBox();
  if (!box) throw new Error('no game canvas');
  for (let i = 0; i < 3; i++) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(600);
    await page.mouse.up();
    await expect(dialog.getByText(/^Darts \d/)).toHaveText(`Darts ${String(i === 2 ? 3 : 2 - i)}`, { timeout: 10_000 });
  }
  await expect(dialog.locator('.game-message')).toContainText('Round 1');
});

test('table tennis: serve and play a point against a colleague', async ({ page }) => {
  await spawnAt(page, -8.9, -4.7);
  await page.goto('/?seed=3');
  await expect(page.locator('[data-shell-status="ready"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.interact-hint')).toContainText('Table tennis', { timeout: 20_000 });

  await page.keyboard.press('KeyE');
  const dialog = page.getByRole('dialog', { name: 'Table tennis' });
  await dialog.getByRole('button', { name: 'Play' }).click();
  await expect(dialog).toContainText('Your serve', { timeout: 30_000 });
  await page.keyboard.press('Space');
  // Someone wins the point within a few seconds, even if nobody plays well.
  await expect(dialog.locator('.game-message')).toContainText(/point/, { timeout: 20_000 });
});
