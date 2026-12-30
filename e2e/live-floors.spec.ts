import { expect, test, type Page } from '@playwright/test';

const toolbar = (page: Page) => page.getByRole('navigation', { name: 'Office navigation' });

const PROJECTS = [
  { id: 'prj_forge', name: 'ForgeVille', description: '', repo: { owner: 'octo', name: 'forge' }, floor: 1, createdAt: '2026-12-29T09:00:00.000Z' },
  { id: 'prj_site', name: 'Website', description: '', repo: null, floor: 2, createdAt: '2026-12-29T09:05:00.000Z' },
];

const user = { login: 'octo', html_url: 'https://github.com/octo' };
const PULLS = [
  {
    number: 7,
    title: 'Add the lift lobby',
    state: 'open',
    draft: false,
    merged_at: null,
    html_url: 'https://github.com/octo/forge/pull/7',
    user,
    assignees: [],
    requested_reviewers: [],
    labels: [],
    body: '',
    head: { ref: 'lifts' },
    updated_at: '2026-12-29T10:00:00Z',
    created_at: '2026-12-29T09:00:00Z',
  },
];

test('a live building has one floor per project, and live desks open their GitHub tablet', async ({ page }) => {
  await page.addInitScript((p) => {
    localStorage.setItem('forgeville.projects.v1', p);
  }, JSON.stringify(PROJECTS));
  await page.route('https://api.github.com/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: route.request().url().includes('/pulls') ? JSON.stringify(PULLS) : '[]',
    }),
  );
  await page.goto('/');
  await expect(page.locator('[data-shell-status="ready"]')).toBeVisible({ timeout: 30_000 });

  // G, two project floors, and the rooftop: no simulated floors 3 and 4.
  const floors = toolbar(page).getByRole('group', { name: 'Floor' }).getByRole('button');
  await expect(floors).toHaveCount(4);
  await expect(toolbar(page).getByRole('button', { name: 'Floor 2 · Greenhouse' })).toBeVisible();
  await expect(toolbar(page).getByRole('button', { name: 'Floor 3 · Night Studio' })).toHaveCount(0);

  // Floor 1 is the ForgeVille project, with octo's desk from the open pull request.
  await expect(page.locator('.floor-chip')).toContainText('ForgeVille');
  await toolbar(page).getByRole('button', { name: '2D view' }).click();
  await page.getByRole('button', { name: "Open octo's desk" }).click();
  const panel = page.getByRole('dialog', { name: "octo's desk" });
  await expect(panel).toContainText('Add the lift lobby');
  await expect(panel).toContainText('From GitHub');
});

test('a paired local helper puts a real Claude Code session at a desk on its repo floor (LS-03)', async ({ page }) => {
  const now = new Date().toISOString();
  const feed = {
    version: 1,
    generatedAt: now,
    sessions: [
      {
        meta: { id: 'sess-1', cli: 'claude', cwd: '~/code/forge', branch: 'lifts', model: 'claude-opus-5-5', repo: 'octo/forge', cliVersion: '2.3.1' },
        lastActivityAt: now,
        steps: [
          { at: now, kind: 'prompt', text: 'Make the lift doors close slower' },
          { at: now, kind: 'edit', text: 'src/world/lifts.ts' },
          { at: now, kind: 'command', text: 'npm test' },
        ],
      },
    ],
  };
  await page.addInitScript((p) => {
    localStorage.setItem('forgeville.projects.v1', p);
    localStorage.setItem('forgeville.bridge.v1', JSON.stringify({ code: 'test-code', port: 4317 }));
  }, JSON.stringify(PROJECTS));
  await page.route('https://api.github.com/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: route.request().url().includes('/pulls') ? JSON.stringify(PULLS) : '[]',
    }),
  );
  await page.route('http://127.0.0.1:4317/**', (route) =>
    route.request().headers().authorization === 'Bearer test-code'
      ? route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(feed) })
      : route.fulfill({ status: 401, headers: { 'access-control-allow-origin': '*' }, body: '{}' }),
  );
  await page.goto('/');
  await expect(page.locator('[data-shell-status="ready"]')).toBeVisible({ timeout: 30_000 });

  await toolbar(page).getByRole('button', { name: '2D view' }).click();
  await page.getByRole('button', { name: "Open Claude Code · lifts's desk" }).click();
  const panel = page.getByRole('dialog', { name: "Claude Code · lifts's desk" });
  await expect(panel).toContainText('Running npm test');
  await expect(panel).toContainText('Add the lift lobby'); // its branch's pull request
  await expect(panel.getByRole('list', { name: 'Latest steps of this session' })).toContainText('Update(src/world/lifts.ts)');
  await expect(panel).toContainText('Live from your computer, read-only');
});
