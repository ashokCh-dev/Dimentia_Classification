/**
 * Session tampering (unauthorized access): the SPA keeps its session in localStorage (authToken, userData) and an axios
 * default header. These tests delete, corrupt, forge, expire and replay that data.
 */
import { test, expect, seedSession } from '../support/fixtures';
import type { Page } from '@playwright/test';
import { API_URL } from '../support/env';
import { signHS256, unsignedToken, committedSecret, nowSeconds } from '../support/jwt';

async function setStorage(page: Page, token: string, userData: unknown) {
  await page.goto('/login');
  await page.evaluate(([t, u]) => { localStorage.setItem('authToken', t); localStorage.setItem('userData', u); }, [token, JSON.stringify(userData)]);
}

const protectedRoutes = [
  '/dashboard', '/patients', '/assessment/memory', '/assessment/cookie-theft', '/assessment/verbal-fluency',
  '/assessment/trail-making', '/assessment/stroop-color', '/assessment/comprehensive',
];

test.describe('Session tampering (unauthorized access)', () => {
  for (const route of protectedRoutes) {
    test(`SES-01 no session → ${route} redirects to login`, async ({ page }) => {
      await page.goto(route);
      await expect(page).toHaveURL(/\/login$/);
    });
  }

  test('SES-02 garbage token is rejected and storage is cleared', async ({ page, user }) => {
    await setStorage(page, 'not.a.jwt', user.me);
    await page.goto('/patients');
    await expect(page).toHaveURL(/\/login$/);
    // The app reloads /login after the 401 (BUG-06); retry until the page is stable.
    await expect.poll(() => page.evaluate(() => localStorage.getItem('authToken')).catch(() => 'pending')).toBeNull();
  });

  test('SES-03 unsigned alg=none token for another user is rejected', async ({ page, api, user }) => {
    const victim = await api.register();
    const forged = unsignedToken({ sub: victim.username, exp: nowSeconds() + 3600 });
    await setStorage(page, forged, user.me);
    await page.goto('/patients');
    await expect(page).toHaveURL(/\/login$/);
    const res = await page.request.get(`${API_URL}/auth/me`, { headers: { Authorization: `Bearer ${forged}` } });
    expect(res.status()).toBe(401);
  });

  test('SES-04 token signed with the wrong secret is rejected', async ({ page, user }) => {
    const forged = signHS256({ sub: user.username, exp: nowSeconds() + 3600 }, 'guessed-secret');
    await setStorage(page, forged, user.me);
    await page.goto('/patients');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('SES-05 expired token is rejected', async ({ page, user }) => {
    const expired = signHS256({ sub: user.username, exp: nowSeconds() - 60 }, committedSecret());
    await setStorage(page, expired, user.me);
    await page.goto('/patients');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('SES-06 the secret published in the repo must not allow account takeover', async ({ page, api }) => {
    const victim = await api.register();
    await api.createPatient(victim.token, { first_name: 'Secret', last_name: 'Record' });
    // Attacker has no password, only the SECRET_KEY committed in backend/.env
    const forged = signHS256({ sub: victim.username, exp: nowSeconds() + 3600 }, committedSecret());
    await setStorage(page, forged, { username: victim.username, full_name: 'x', role: 'doctor' });
    await page.goto('/patients');
    await page.waitForTimeout(1000);
    await expect(page.getByText('Secret Record'), 'forged token exposed the victim\'s patient records').toHaveCount(0);
  });

  test('SES-07 tampered userData is overridden by the server profile', async ({ page, dashboard, user }) => {
    await setStorage(page, user.token, { ...user.me, full_name: 'Hacker Person', role: 'admin' });
    await dashboard.goto();
    await expect(dashboard.welcome).toContainText('Test');
    await expect(dashboard.welcome).not.toContainText('Hacker');
    await dashboard.userMenu.click();
    await expect(page.getByRole('menu')).toContainText('doctor');
  });

  test('SES-08 logout in one tab ends the session in other tabs', async ({ context, user, patientsPage, db }) => {
    const tabA = await context.newPage();
    const tabB = patientsPage; // bound to the fixture page
    await seedSession(tabA, user);
    await tabA.goto('/dashboard');
    await tabB.goto();
    // Log out in tab A
    await tabA.getByTestId('user-menu').click();
    await tabA.getByTestId('logout').click();
    await expect(tabA).toHaveURL(/\/login$/);
    // Tab B still has the old token in memory; saving must not succeed
    await tabB.addPatient({ first_name: 'After', last_name: 'Logout', date_of_birth: '1950-01-01', gender: 'Male' });
    await tabA.waitForTimeout(1500);
    expect(await db.patientsOfDoctor(user.id), 'record created after the user logged out').toHaveLength(0);
  });

  test('SES-09 token is rejected after logout (server-side revocation)', async ({ authedPage: page, dashboard, user }) => {
    await dashboard.goto();
    await dashboard.logout();
    await expect(page).toHaveURL(/\/login$/);
    const res = await page.request.get(`${API_URL}/patients`, { headers: { Authorization: `Bearer ${user.token}` } });
    expect(res.status(), 'old token still works after logout').toBe(401);
  });

  test('SES-10 swapping in another user\'s token switches identity and data', async ({ page, api, patientsPage, dashboard, user }) => {
    const other = await api.register({ full_name: 'Other Doctor' });
    await api.createPatient(other.token, { first_name: 'Belongs', last_name: 'ToOther' });
    await seedSession(page, user);
    await page.evaluate(([t, u]) => { localStorage.setItem('authToken', t); localStorage.setItem('userData', u); }, [other.token, JSON.stringify(other.me)]);
    await dashboard.goto();
    await expect(dashboard.welcome).toContainText('Other');
    await patientsPage.goto();
    await expect(patientsPage.rowByName('Belongs ToOther')).toHaveCount(1);
  });
});
