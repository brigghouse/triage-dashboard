import { expect, expectNoSeriousA11yViolations, PASSWORD, signIn, test } from './fixtures';

test.describe('sign in', () => {
  test('login page is accessible and rejects a wrong password', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Sign in to Triage' })).toBeVisible();
    await expectNoSeriousA11yViolations(page);

    await page.getByLabel('Username').fill('bob');
    await page.getByLabel('Password').fill('not-the-password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert')).toHaveText('Username or password is incorrect.');
    await expectNoSeriousA11yViolations(page);
  });

  test('analyst signs in and keyboard users can reach the queue', async ({ page }) => {
    await page.goto('/login');
    // Focus starts on the page heading, so the next Tab reaches the first field.
    await expect(page.getByRole('heading', { name: 'Sign in to Triage' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Username')).toBeFocused();
    await page.keyboard.type('bob');
    await page.keyboard.press('Tab');
    await page.keyboard.type(PASSWORD);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Incident queue' })).toBeFocused();
    await expectNoSeriousA11yViolations(page);
  });

  test('the token is not written to web storage or cookies', async ({ page, context }) => {
    await signIn(page, 'bob');
    const storage = await page.evaluate(() => ({
      local: localStorage.length,
      session: sessionStorage.length,
    }));
    expect(storage).toEqual({ local: 0, session: 0 });
    expect(await context.cookies()).toEqual([]);
    // A reload drops the in-memory session.
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Sign in to Triage' })).toBeVisible();
  });
});

test.describe('queue', () => {
  test('filters by status', async ({ page }) => {
    await signIn(page, 'bob');
    const rows = page.getByRole('table').getByRole('row');
    await expect(rows).toHaveCount(13);
    await page.getByLabel('Status').selectOption('contained');
    await expect(page).toHaveURL(/status=contained/);
    await expect(rows).toHaveCount(3);
    for (const cell of await page.getByRole('table').locator('tbody tr td:nth-child(4)').all()) {
      await expect(cell).toHaveText('Contained');
    }
    await expectNoSeriousA11yViolations(page);
  });
});

test.describe('incidents', () => {
  test('create form validates, then creates an incident', async ({ page }) => {
    await signIn(page, 'bob');
    await page.getByRole('link', { name: 'New incident' }).first().click();
    await expect(page.getByRole('heading', { name: 'New incident' })).toBeVisible();
    await page.getByLabel('Title').fill('ab');
    await page.getByLabel('MITRE ATT&CK technique').fill('T59');
    await page.getByRole('button', { name: 'Create incident' }).click();
    await expect(page.getByLabel('Title')).toBeFocused();
    await expect(page.getByText('Title needs at least 3 characters.')).toBeVisible();
    await expectNoSeriousA11yViolations(page);

    await page.getByLabel('Title').fill('Beaconing to known C2 from FIN-WS-019');
    await page.getByLabel('Severity').selectOption('high');
    await page.getByLabel('MITRE ATT&CK technique').fill('T1071.001');
    await page.getByLabel('Description').fill('HTTPS beacon every 60 s with 10% jitter.');
    await page.getByRole('button', { name: 'Create incident' }).click();
    await expect(page.getByRole('heading', { name: 'Beaconing to known C2 from FIN-WS-019' })).toBeVisible();
    await expect(page.getByText('T1071.001')).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test('analyst gets a clear 403 when changing an incident they do not own', async ({ page }) => {
    await signIn(page, 'bob');
    await page.getByRole('link', { name: /Mass file rename/ }).click();
    await expect(page.getByText('This incident belongs to alice.', { exact: false })).toBeVisible();
    await page.getByLabel('Status').selectOption('closed');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByRole('alert')).toHaveText(
      'You cannot change incident #9. Only its owner (alice) or an admin can update it.',
    );
    await expect(page.getByLabel('Status')).toHaveValue('open');
    await expectNoSeriousA11yViolations(page);
  });

  test('owner can change status', async ({ page }) => {
    await signIn(page, 'bob');
    await page.getByRole('link', { name: /Expired TLS certificate/ }).click();
    await page.getByLabel('Status').selectOption('closed');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Saved.')).toBeVisible();
  });
});

test.describe('admin', () => {
  test('audit log is visible to admins', async ({ page }) => {
    await signIn(page, 'alice');
    await page.getByRole('link', { name: 'Audit log' }).click();
    await expect(page.getByRole('heading', { name: 'Audit log' })).toBeVisible();
    await expect(page.getByRole('table').getByText('login.ok').first()).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test('audit log is hidden from analysts', async ({ page }) => {
    await signIn(page, 'bob');
    await expect(page.getByRole('link', { name: 'Audit log' })).toHaveCount(0);
    // Client-side navigation keeps the in-memory session.
    await page.evaluate(() => {
      window.history.pushState({}, '', '/audit');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await expect(page.getByRole('heading', { name: 'Admin only' })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });
});
