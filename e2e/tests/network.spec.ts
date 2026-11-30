/**
 * Network-failure injection: connection refused (route.abort), server errors (route.fulfill 5xx),
 * offline mode (context.setOffline) and slow responses (delayed route.continue).
 */
import { test, expect } from '../support/fixtures';
import { newUserData, SAMPLE_DESCRIPTION } from '../support/api';

const API = 'http://localhost:8000';
const isMethod = (m: string) => (route: import('@playwright/test').Route) => route.request().method() === m;

test.describe('Network failures', () => {
  test('NET-01 login while the API is unreachable', async ({ page, api, loginPage }) => {
    const user = await api.register();
    await page.route(`${API}/auth/token`, (r) => r.abort('connectionrefused'));
    await loginPage.goto();
    await loginPage.login(user.username, user.password);
    await expect(loginPage.alert).toContainText('Unable to connect to server');
    await expect(page).toHaveURL(/\/login$/);
    expect(await page.evaluate(() => localStorage.getItem('authToken'))).toBeNull();
  });

  test('NET-02 registration while the API is unreachable', async ({ page, registerPage, db }) => {
    const u = newUserData();
    await page.route(`${API}/auth/register`, (r) => r.abort('connectionrefused'));
    await registerPage.goto();
    await registerPage.register({ ...u });
    await expect(registerPage.alert).toContainText('Unable to connect to server');
    expect(await db.userByUsername(u.username)).toBeUndefined();
  });

  test('NET-03 patient list fails to load, then recovers with Retry', async ({ authedPage: page, patientsPage, api, user }) => {
    await api.createPatient(user.token, { first_name: 'Shown', last_name: 'Later' });
    await page.route(`${API}/patients`, (r) => (isMethod('GET')(r) ? r.abort('connectionreset') : r.continue()));
    await page.goto('/patients');
    await expect(patientsPage.loadError).toContainText('Network error');
    await page.unroute(`${API}/patients`);
    await patientsPage.retry.click();
    await expect(patientsPage.rowByName('Shown Later')).toHaveCount(1);
    await expect(patientsPage.loadError).toBeHidden();
  });

  test('NET-04 save fails on network error; retry creates exactly one record', async ({ authedPage: page, patientsPage, user, db }) => {
    await patientsPage.goto();
    await page.route(`${API}/patients`, (r) => (isMethod('POST')(r) ? r.abort('connectionrefused') : r.continue()));
    await patientsPage.addPatient({ first_name: 'Net', last_name: 'Fail', date_of_birth: '1950-01-01', gender: 'Male' });
    await expect(patientsPage.submitError).toContainText('Network error');
    await expect(patientsPage.dialog).toBeVisible();
    expect(await db.patientsOfDoctor(user.id)).toHaveLength(0);

    await page.unroute(`${API}/patients`);
    await patientsPage.save.click();
    await expect(patientsPage.dialog).toBeHidden();
    expect(await db.patientsOfDoctor(user.id)).toHaveLength(1);
  });

  test('NET-05 server error (500) on save is reported', async ({ authedPage: page, patientsPage, user, db }) => {
    await patientsPage.goto();
    await page.route(`${API}/patients`, (r) =>
      isMethod('POST')(r) ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"detail":"Internal Server Error"}' }) : r.continue());
    await patientsPage.addPatient({ first_name: 'Five', last_name: 'Hundred', date_of_birth: '1950-01-01', gender: 'Male' });
    await expect(patientsPage.submitError).toContainText('Internal Server Error');
    await expect(patientsPage.dialog).toBeVisible();
    expect(await db.patientsOfDoctor(user.id)).toHaveLength(0);
  });

  test('NET-06 edit fails on network error; DB keeps old values', async ({ authedPage: page, patientsPage, api, user, db }) => {
    const p = await api.createPatient(user.token, { first_name: 'Stable', last_name: 'Value' });
    await patientsPage.goto();
    await page.route(`${API}/patients/${p.patient_id}`, (r) => r.abort('connectionreset'));
    await patientsPage.editPatient(p.patient_id, { last_name: 'Lost' });
    await expect(patientsPage.submitError).toContainText('Network error');
    expect((await db.patientByCode(p.patient_id)).last_name).toBe('Value');
  });

  test('NET-07 analysis (patient mode) fails cleanly on network error', async ({ authedPage: page, cookieTheft, api, user, db }) => {
    const p = await api.createPatient(user.token);
    await page.route(`${API}/nlp/analyze`, (r) => r.abort('connectionrefused'));
    await cookieTheft.goto(p.patient_id);
    await cookieTheft.describeAndSubmit(SAMPLE_DESCRIPTION);
    await expect(cookieTheft.error).toContainText('Network error');
    await expect(cookieTheft.riskLevel).toHaveCount(0);
    expect(await db.analysesOfPatient(p.id)).toHaveLength(0);
  });

  test('NET-08 analysis (demo mode) must not show fabricated results when offline', async ({ authedPage: page, cookieTheft }) => {
    await page.route(`${API}/nlp/demo`, (r) => r.abort('connectionrefused'));
    await cookieTheft.goto();
    await cookieTheft.describeAndSubmit(SAMPLE_DESCRIPTION);
    await page.waitForTimeout(1500);
    await expect(cookieTheft.riskLevel, 'a risk level was shown although the analysis server was unreachable').toHaveCount(0);
  });

  test('NET-09 offline browser: save fails, then succeeds back online', async ({ authedPage: page, context, patientsPage, user, db }) => {
    await patientsPage.goto();
    await patientsPage.addButton.click();
    await patientsPage.fillForm({ first_name: 'Off', last_name: 'Line', date_of_birth: '1950-01-01', gender: 'Female' });
    await context.setOffline(true);
    await patientsPage.save.click();
    await expect(patientsPage.submitError).toContainText('Network error');
    expect(await db.patientsOfDoctor(user.id)).toHaveLength(0);
    await context.setOffline(false);
    await patientsPage.save.click();
    await expect(patientsPage.dialog).toBeHidden();
    expect(await db.patientsOfDoctor(user.id)).toHaveLength(1);
  });

  test('NET-10 slow network: Save is disabled while pending, so only one record is created', async ({ authedPage: page, patientsPage, user, db }) => {
    await patientsPage.goto();
    await page.route(`${API}/patients`, async (r) => {
      if (isMethod('POST')(r)) await new Promise((res) => setTimeout(res, 3000));
      await r.continue();
    });
    await patientsPage.addButton.click();
    await patientsPage.fillForm({ first_name: 'Slow', last_name: 'Net', date_of_birth: '1950-01-01', gender: 'Male' });
    await patientsPage.save.click();
    await expect(patientsPage.save).toBeDisabled();
    await expect(patientsPage.save).toHaveText('Saving...');
    await patientsPage.save.click({ force: true }).catch(() => {}); // impatient second click
    await expect(patientsPage.dialog).toBeHidden({ timeout: 15_000 });
    expect(await db.patientsOfDoctor(user.id)).toHaveLength(1);
  });

  test('NET-11 temporary 503 from /auth/me on reload does not silently log the user out', async ({ authedPage: page, patientsPage }) => {
    await patientsPage.goto();
    await page.route(`${API}/auth/me`, (r) => r.fulfill({ status: 503, body: 'Service Unavailable' }));
    await page.reload();
    await page.waitForTimeout(1000);
    const token = await page.evaluate(() => localStorage.getItem('authToken'));
    expect(token, 'session was wiped because of a temporary server error').not.toBeNull();
  });
});
