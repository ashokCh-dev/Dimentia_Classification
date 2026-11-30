/**
 * Bypass testing: every client-side check (JS validator, dropdown, hidden field, UI-only scoping)
 * is circumvented, and we check that the SERVER still enforces the rule and the DB is unchanged.
 * Technique 1: fill the UI form with valid data, then rewrite the outgoing request with page.route().
 * Technique 2: reuse the browser's session token to send crafted requests directly.
 */
import { test, expect } from '../support/fixtures';
import type { Page, Route } from '@playwright/test';
import { newUserData, SAMPLE_DESCRIPTION } from '../support/api';
import { API_URL } from '../support/env';

/** Rewrites the JSON body of the next matching request. */
async function tamperJson(page: Page, urlGlob: string, method: string, patch: Record<string, unknown>) {
  await page.route(urlGlob, async (route: Route) => {
    const req = route.request();
    if (req.method() !== method) return route.continue();
    const body = { ...req.postDataJSON(), ...patch };
    await route.continue({ postData: JSON.stringify(body), headers: { ...req.headers(), 'content-type': 'application/json' } });
  });
}

test.describe('Bypass testing – registration', () => {
  const cases: Array<[string, string, Record<string, unknown>]> = [
    ['BYP-01', 'password shorter than 8 chars', { password: 'Ab1' }],
    ['BYP-02', 'password without complexity', { password: 'password' }],
    ['BYP-03', 'username with HTML characters', { username: '<b>evil</b>' }],
    ['BYP-04', 'malformed email', { email: 'not-an-email' }],
    ['BYP-05', 'role outside the dropdown', { role: 'superuser' }],
  ];
  for (const [id, title, patch] of cases) {
    test(`${id} server rejects ${title}`, async ({ page, registerPage, db }) => {
      const u = newUserData();
      await tamperJson(page, '**/auth/register', 'POST', patch);
      await registerPage.goto();
      await registerPage.fill({ ...u }); // valid data – all client-side checks pass
      const [resp] = await Promise.all([
        page.waitForResponse((r) => r.url().endsWith('/auth/register') && r.request().method() === 'POST'),
        registerPage.submit.click(),
      ]);
      expect(resp.status(), `server accepted tampered payload ${JSON.stringify(patch)}`).toBe(422);
      await expect(registerPage.alert).toContainText('Please check your input');
      const username = (patch.username as string) ?? u.username;
      expect(await db.userByUsername(username)).toBeUndefined();
    });
  }

  test('BYP-06 self-registration must not grant the admin role', async ({ page, registerPage, db }) => {
    const u = newUserData();
    await registerPage.goto();
    await registerPage.register({ ...u, role: 'Administrator' }); // option is offered by the public form
    await page.waitForTimeout(1000);
    const row = await db.userByUsername(u.username);
    expect(row?.role ?? 'not created', 'anonymous visitor became an administrator').not.toBe('admin');
  });
});

test.describe('Bypass testing – patient form', () => {
  const valid = { first_name: 'Valid', last_name: 'Patient', date_of_birth: '1950-01-01', gender: 'Male' as const };
  const cases: Array<[string, string, Record<string, unknown>]> = [
    ['BYP-07', 'blank (whitespace) first name', { first_name: '   ' }],
    ['BYP-08', 'date of birth in the future', { date_of_birth: '2099-01-01T00:00:00' }],
    ['BYP-09', 'gender outside the dropdown', { gender: 'Unknown' }],
    ['BYP-10', 'non-numeric phone number', { phone: 'call me maybe' }],
    ['BYP-11', 'first name longer than 50 chars', { first_name: 'x'.repeat(51) }],
  ];
  for (const [id, title, patch] of cases) {
    test(`${id} server rejects ${title}`, async ({ authedPage: page, patientsPage, user, db }) => {
      await patientsPage.goto();
      await tamperJson(page, '**/patients', 'POST', patch);
      await patientsPage.addButton.click();
      await patientsPage.fillForm(valid);
      const [resp] = await Promise.all([
        page.waitForResponse((r) => r.url().endsWith('/patients') && r.request().method() === 'POST'),
        patientsPage.save.click(),
      ]);
      expect(resp.status(), `server accepted tampered payload ${JSON.stringify(patch)}`).toBe(422);
      await expect(patientsPage.submitError).toBeVisible();
      expect(await db.patientsOfDoctor(user.id)).toHaveLength(0);
    });
  }

  test('BYP-12 injected doctor_id is ignored; owner comes from the token', async ({ authedPage: page, patientsPage, api, user, db }) => {
    const victim = await api.register();
    await patientsPage.goto();
    await tamperJson(page, '**/patients', 'POST', { doctor_id: victim.id });
    await patientsPage.addPatient(valid);
    await expect(patientsPage.dialog).toBeHidden();
    expect(await db.patientsOfDoctor(victim.id)).toHaveLength(0);
    expect(await db.patientsOfDoctor(user.id)).toHaveLength(1);
  });
});

test.describe('Bypass testing – UI-only scoping (direct requests with the browser session)', () => {
  const tokenFrom = (page: Page) => page.evaluate(() => localStorage.getItem('authToken'));

  test('BYP-13 cannot edit another doctor\'s patient by ID', async ({ authedPage: page, api, db }) => {
    const other = await api.register();
    const theirs = await api.createPatient(other.token, { first_name: 'Theirs', last_name: 'Patient' });
    const token = await tokenFrom(page);
    const res = await page.request.put(`${API_URL}/patients/${theirs.patient_id}`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { first_name: 'Hijacked', last_name: 'Patient', date_of_birth: '1950-01-01T00:00:00', gender: 'Male' },
    });
    expect(res.status()).toBe(404);
    expect((await db.patientByCode(theirs.patient_id)).first_name).toBe('Theirs');
  });

  test('BYP-14 cannot attach an analysis to another doctor\'s patient', async ({ authedPage: page, api, db }) => {
    const other = await api.register();
    const theirs = await api.createPatient(other.token);
    const token = await tokenFrom(page);
    const res = await page.request.post(`${API_URL}/nlp/analyze`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { text: SAMPLE_DESCRIPTION, patient_id: theirs.patient_id },
    });
    expect(res.status()).toBe(404);
    expect(await db.analysesOfPatient(theirs.id)).toHaveLength(0);
  });

  test('BYP-15 analysis for a nonexistent patient returns 404, not a server error', async ({ authedPage: page }) => {
    const token = await tokenFrom(page);
    const res = await page.request.post(`${API_URL}/nlp/analyze`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { text: SAMPLE_DESCRIPTION, patient_id: 'P99999' },
    });
    expect(res.status()).toBe(404);
  });

  test('BYP-16 SQL-injection style username is handled safely', async ({ page, loginPage }) => {
    const [resp] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith('/auth/token')),
      (async () => { await loginPage.goto(); await loginPage.login("' OR '1'='1' --", 'anything123'); })(),
    ]);
    expect(resp.status()).toBe(401);
    // A 401 triggers a full reload of /login (see BUG-06); let it settle before reading storage.
    await page.waitForLoadState('load');
    await expect.poll(() => page.evaluate(() => localStorage.getItem('authToken')).catch(() => 'pending')).toBeNull();
  });
});

/**
 * Security violation rules from the course slides ("Example security violation rules"):
 * each value is injected into the patient form after the client-side checks have passed.
 * A valid server response is either a clear rejection (422) or storing the value exactly as sent.
 * A 500 error is a "fault and failure".
 */
test.describe('Bypass testing – security characters (course rule list)', () => {
  const valid = { first_name: 'Valid', last_name: 'Patient', date_of_birth: '1950-01-01', gender: 'Male' as const };
  const cases: Array<[string, string, string]> = [
    ['BYP-17', 'empty string', ''],
    ['BYP-18', 'quotes, comma and ampersand', `O'Brien, "Jr" & Sons`],
    ['BYP-19', 'directory path and leading slash', '../../etc/passwd'],
    ['BYP-20', 'newline control character', 'line1\nline2'],
    ['BYP-21', 'NUL control character', 'a\u0000b'],
    ['BYP-22', 'high-bit characters (254, 255)', 'þÿ'],
  ];
  for (const [id, title, value] of cases) {
    test(`${id} server handles ${title} without an error`, async ({ authedPage: page, patientsPage, user, db }) => {
      await patientsPage.goto();
      await tamperJson(page, '**/patients', 'POST', { first_name: value });
      await patientsPage.addButton.click();
      await patientsPage.fillForm(valid);
      const isCreate = (url: string, method: string) => url.endsWith('/patients') && method === 'POST';
      // A crashed request (500 without CORS headers) is reported by the browser as a failed request.
      const outcome = Promise.race([
        page.waitForResponse((r) => isCreate(r.url(), r.request().method())).then((r) => r.status()),
        page.waitForEvent('requestfailed', (r) => isCreate(r.url(), r.method())).then(() => 'server crashed (browser saw a network error)'),
      ]);
      await patientsPage.save.click();
      const status = await outcome;
      expect([201, 422], `server answered ${status} for ${JSON.stringify(value)}`).toContain(status);
      const rows = await db.patientsOfDoctor(user.id);
      if (status === 201) {
        expect(rows).toHaveLength(1);
        expect(rows[0].first_name, 'value was changed when stored').toBe(value);
      } else {
        await expect(patientsPage.submitError).toBeVisible();
        expect(rows).toHaveLength(0);
      }
    });
  }

  test('BYP-23 changing the transfer mode (GET or DELETE instead of POST/PUT) is refused', async ({ authedPage: page, api, user, db }) => {
    const p = await api.createPatient(user.token, { first_name: 'Keep', last_name: 'Me' });
    const token = await page.evaluate(() => localStorage.getItem('authToken'));
    const auth = { Authorization: `Bearer ${token}` };
    expect((await page.request.get(`${API_URL}/auth/register`)).status()).toBe(405);
    expect((await page.request.delete(`${API_URL}/patients/${p.patient_id}`, { headers: auth })).status()).toBe(405);
    expect((await page.request.post(`${API_URL}/patients/${p.patient_id}`, { headers: auth, data: {} })).status()).toBe(405);
    expect((await db.patientByCode(p.patient_id)).first_name).toBe('Keep');
  });
});
