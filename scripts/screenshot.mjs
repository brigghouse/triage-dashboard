// Captures the README screenshots from the demo build (MSW-mocked API).
//   npm run build:demo && npx vite preview --mode demo --port 4173 &
//   node scripts/screenshot.mjs
import { chromium } from '@playwright/test';

const BASE = process.env.BASE_URL ?? 'http://localhost:4173';
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined });

async function session(colorScheme) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 760 },
    deviceScaleFactor: 2,
    colorScheme,
  });
  await page.goto(`${BASE}/login`);
  return page;
}

async function signIn(page, user) {
  await page.getByLabel('Username').fill(user);
  await page.getByLabel('Password').fill('demo-password-123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('table').waitFor();
}

for (const scheme of ['light', 'dark']) {
  const page = await session(scheme);
  await signIn(page, 'alice');
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `docs/screenshot-queue-${scheme}.png` });
  await page.close();
}

const page = await session('light');
await signIn(page, 'bob');
await page.getByRole('link', { name: /Mass file rename/ }).click();
await page.getByLabel('Status').selectOption('closed');
await page.getByRole('button', { name: 'Save changes' }).click();
await page.getByRole('alert').waitFor();
await page.screenshot({ path: 'docs/screenshot-detail-403.png' });

await browser.close();
console.log(
  'wrote docs/screenshot-queue-light.png, docs/screenshot-queue-dark.png, docs/screenshot-detail-403.png',
);
