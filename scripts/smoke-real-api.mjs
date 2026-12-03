// Manual smoke test against a running deployment backed by the real API
// (not MSW). Needs an admin and an analyst account and at least one incident
// owned by the admin.
//
//   BASE_URL=http://localhost:8080 ANALYST=bob ANALYST_PASSWORD=... \
//   ADMIN=alice ADMIN_PASSWORD=... node scripts/smoke-real-api.mjs
import { chromium } from '@playwright/test';

const env = (name) => {
  const value = process.env[name];
  if (!value) throw new Error(`set ${name}`);
  return value;
};
const BASE = process.env.BASE_URL ?? 'http://localhost:8080';

const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined });
const errors = [];
const page = await browser.newPage();
page.on(
  'console',
  (m) => m.type() === 'error' && !/status of 40[13]/.test(m.text()) && errors.push(m.text()),
);
page.on('pageerror', (e) => errors.push(e.message));

async function signIn(user, password) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel('Username').fill(user);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'Incident queue' }).waitFor();
}

const step = (name) => console.log(`ok   ${name}`);

await signIn(env('ANALYST'), env('ANALYST_PASSWORD'));
step('analyst signs in through the /api proxy');

const adminRow = page
  .getByRole('row')
  .filter({ hasText: env('ADMIN') })
  .first();
await adminRow.getByRole('link').click();
await page.getByLabel('Status').selectOption('closed');
await page.getByRole('button', { name: 'Save changes' }).click();
await page.getByRole('alert').filter({ hasText: 'Only its owner' }).waitFor();
step('PATCH on an incident the analyst does not own shows the 403 message');

await page.goto(`${BASE}/login`); // full reload: in-memory session is gone
await page.getByRole('heading', { name: 'Sign in to Triage' }).waitFor();
step('reload ends the session (token in memory only)');

await signIn(env('ANALYST'), env('ANALYST_PASSWORD'));
await page.getByRole('link', { name: 'New incident' }).first().click();
await page.getByLabel('Title').fill('Smoke test incident');
await page.getByLabel('Severity').selectOption('low');
await page.getByLabel('Description').fill('Created by scripts/smoke-real-api.mjs');
await page.getByRole('button', { name: 'Create incident' }).click();
await page.getByRole('heading', { name: 'Smoke test incident' }).waitFor();
step('analyst creates an incident');

await page.getByRole('button', { name: 'Sign out' }).click();
await signIn(env('ADMIN'), env('ADMIN_PASSWORD'));
await page.getByRole('link', { name: 'Audit log' }).click();
await page.getByRole('cell', { name: 'incident.create' }).first().waitFor();
step('admin sees the audit log');

await browser.close();
if (errors.length) {
  console.error('console errors:', errors);
  process.exit(1);
}
step('no console errors (CSP violations would appear here)');
