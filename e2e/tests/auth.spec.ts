import { test, expect } from '../support/fixtures';
import { newUserData, uniqueName } from '../support/api';
import { API_URL } from '../support/env';

test.describe('Authentication', () => {
  test('AUTH-01 register with valid data creates a hashed user row', async ({ page, registerPage, dashboard, db }) => {
    const u = newUserData({ full_name: 'Asha Rao' });
    await registerPage.goto();
    await registerPage.register({ ...u });
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(dashboard.welcome).toContainText('Asha');

    const row = await db.userByUsername(u.username);
    expect(row).toBeTruthy();
    expect(row.email).toBe(u.email);
    expect(row.role).toBe('doctor');
    expect(row.hashed_password).not.toBe(u.password);
    expect(row.hashed_password).toMatch(/^\$2[aby]\$/); // bcrypt
  });

  test('AUTH-02 duplicate username is rejected', async ({ page, api, registerPage, db }) => {
    const existing = await api.register();
    await registerPage.goto();
    await registerPage.register({ ...newUserData(), username: existing.username });
    await expect(registerPage.alert).toContainText(/already exists/i);
    await expect(page).toHaveURL(/\/register$/);
    expect(await db.countUsers({ username: existing.username })).toBe(1);
  });

  test('AUTH-03 duplicate email is rejected', async ({ page, api, registerPage, db }) => {
    const existing = await api.register();
    const fresh = newUserData();
    await registerPage.goto();
    await registerPage.register({ ...fresh, email: existing.email });
    await expect(registerPage.alert).toContainText(/already exists/i);
    await expect(page).toHaveURL(/\/register$/);
    expect(await db.userByUsername(fresh.username)).toBeUndefined();
  });

  test('AUTH-04 login with valid credentials stores a working token', async ({ page, api, loginPage, request }) => {
    const user = await api.register();
    await loginPage.goto();
    await loginPage.login(user.username, user.password);
    await expect(page).toHaveURL(/\/dashboard$/);
    const token = await page.evaluate(() => localStorage.getItem('authToken'));
    expect(token).toBeTruthy();
    const me = await request.get(`${API_URL}/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
    expect(me.status()).toBe(200);
    expect((await me.json()).username).toBe(user.username);
  });

  test('AUTH-05 wrong password shows an error and stores no token', async ({ page, api, loginPage }) => {
    const user = await api.register();
    await loginPage.goto();
    await loginPage.login(user.username, 'WrongPass9');
    await expect(loginPage.alert).toContainText('Invalid username or password');
    await page.waitForTimeout(1500); // message must not disappear (e.g. via a full page reload)
    await expect(loginPage.alert).toContainText('Invalid username or password');
    await expect(page).toHaveURL(/\/login$/);
    await expect.poll(() => page.evaluate(() => localStorage.getItem('authToken')).catch(() => 'pending')).toBeNull();
  });

  test('AUTH-06 unknown user gets the same generic error', async ({ page, loginPage }) => {
    await loginPage.goto();
    await loginPage.login(uniqueName('ghost'), 'Whatever123');
    await expect(loginPage.alert).toContainText('Invalid username or password');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('AUTH-07 logout clears the session and protects routes again', async ({ authedPage: page, dashboard }) => {
    await dashboard.goto();
    await expect(dashboard.welcome).toBeVisible();
    await dashboard.logout();
    await expect(page).toHaveURL(/\/login$/);
    expect(await page.evaluate(() => [localStorage.getItem('authToken'), localStorage.getItem('userData')])).toEqual([null, null]);
    await page.goto('/patients');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('AUTH-08 session survives a page reload', async ({ authedPage: page, patientsPage }) => {
    await patientsPage.goto();
    await page.reload();
    await expect(page).toHaveURL(/\/patients$/);
    await expect(patientsPage.addButton).toBeVisible();
  });

  test('AUTH-09 after login the user returns to the page they requested', async ({ page, api, loginPage }) => {
    const user = await api.register();
    await page.goto('/patients');
    await expect(page).toHaveURL(/\/login$/);
    await loginPage.login(user.username, user.password);
    await page.waitForTimeout(2000);
    await expect(page).toHaveURL(/\/patients$/);
  });

  test('AUTH-10 navigating right after login is not overridden by a stale redirect', async ({ page, api, loginPage, dashboard }) => {
    const user = await api.register();
    await loginPage.goto();
    await loginPage.login(user.username, user.password);
    await expect(page).toHaveURL(/\/dashboard$/);
    await dashboard.patientsLink.click();
    await expect(page).toHaveURL(/\/patients$/);
    await page.waitForTimeout(2500);
    await expect(page).toHaveURL(/\/patients$/);
  });
});
