// Records user sessions: every request the browser sends to the backend, with the server's reply.
// These recordings are the "user-session data" used by tests/user-session-replay.spec.ts.
//
//   node user-sessions/record.mjs            records the three scripted sessions below
//   node user-sessions/record.mjs --manual   opens a browser; use the app yourself, close the window to save
import { chromium } from '@playwright/test';
import { writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = process.env.BASE_URL ?? 'http://localhost:5173';
const API = process.env.API_URL ?? 'http://localhost:8000';
const PASSWORD = 'Passw0rd!';
const DESCRIPTION =
  'The boy is standing on a stool that is tipping over while he takes cookies from the jar. ' +
  'His sister is reaching up for a cookie. The mother is drying dishes and the sink is overflowing onto the floor.';

async function record(name, description, run, { headed = false } = {}) {
  const browser = await chromium.launch({ headless: !headed });
  const page = await browser.newPage();
  const steps = [];
  const pending = new Map();
  page.on('request', (req) => {
    if (!req.url().startsWith(API) || req.method() === 'OPTIONS') return;
    const u = new URL(req.url());
    const step = {
      method: req.method(),
      path: u.pathname + u.search,
      auth: !!req.headers()['authorization'],
      contentType: req.headers()['content-type'] ?? null,
      body: req.postData() ?? null,
      status: null,
      response: null,
    };
    steps.push(step);
    pending.set(req, step);
  });
  page.on('requestfinished', async (req) => {
    const step = pending.get(req);
    if (!step) return;
    const res = await req.response();
    step.status = res?.status() ?? null;
    try {
      const json = await res.json();
      if (json && typeof json === 'object' && 'access_token' in json) json.access_token = '<redacted>';
      step.response = json;
    } catch { step.response = null; }
  });
  page.on('requestfailed', (req) => { const step = pending.get(req); if (step) step.status = 'failed'; });

  await run(page);
  await page.waitForTimeout(500);
  await browser.close();
  const file = join(HERE, `${name}.json`);
  writeFileSync(file, JSON.stringify({ name, description, recordedAt: new Date().toISOString(), steps }, null, 2));
  console.log(`recorded ${steps.length} requests -> ${file}`);
}

const ui = {
  async register(page, username) {
    await page.goto(`${APP}/register`);
    await page.locator('#username').fill(username);
    await page.locator('#email').fill(`${username}@example.com`);
    await page.locator('#full_name').fill('Session Recorder');
    await page.locator('#password').fill(PASSWORD);
    await page.locator('#confirmPassword').fill(PASSWORD);
    await page.locator('button[type=submit]').click();
    await page.waitForURL(/dashboard/);
    await page.waitForTimeout(1700); // let the app's delayed redirect finish
  },
  async login(page, username, password = PASSWORD) {
    await page.goto(`${APP}/login`);
    await page.locator('#username').fill(username);
    await page.locator('#password').fill(password);
    await page.locator('button[type=submit]').click();
  },
  async logout(page) {
    await page.goto(`${APP}/dashboard`);
    await page.getByTestId('user-menu').click();
    await page.getByTestId('logout').click();
    await page.waitForURL(/login/);
  },
  async addPatient(page, first, last) {
    await page.goto(`${APP}/patients`);
    await page.getByTestId('add-patient-button').click();
    await page.locator('#first_name').fill(first);
    await page.locator('#last_name').fill(last);
    await page.locator('#date_of_birth').fill('1948-05-12');
    await page.locator('#gender').selectOption('Female');
    await page.getByTestId('save-patient').click();
    await page.getByTestId('patient-dialog').waitFor({ state: 'hidden' });
  },
  async firstRow(page) { return page.locator('[data-testid^="patient-row-"]').first(); },
};

if (process.argv.includes('--manual')) {
  await record('manual-session', 'Session recorded by hand', async (page) => {
    await page.goto(APP);
    await page.waitForEvent('close', { timeout: 0 });
  }, { headed: true });
  process.exit(0);
}

const user1 = `rec${Date.now().toString(36)}`;
const user2 = `rec${(Date.now() + 1).toString(36)}b`;

await record('session-1-new-clinician', 'A new doctor registers, adds and edits a patient, runs Cookie Theft and checks the history', async (page) => {
  await ui.register(page, user1);
  await ui.addPatient(page, 'Lakshmi', 'Rao');
  const row = await ui.firstRow(page);
  await row.getByTestId('edit-patient').click();
  await page.locator('#last_name').fill('Rao-Menon');
  await page.getByTestId('save-patient').click();
  await page.getByTestId('patient-dialog').waitFor({ state: 'hidden' });
  await row.getByTestId('assess-patient').click();
  await page.getByTestId('begin-assessment').click();
  await page.getByTestId('typed-description').fill(DESCRIPTION);
  await page.getByTestId('submit-analysis').click();
  await page.getByTestId('result-risk-level').waitFor();
  await page.goto(`${APP}/patients`);
  await (await ui.firstRow(page)).getByTestId('view-history').click();
  await page.getByTestId('history-list').waitFor();
  await ui.logout(page);
});

await record('session-2-returning-clinician', 'The same doctor logs in again, updates the patient\'s phone number and checks the history', async (page) => {
  await ui.login(page, user1);
  await page.waitForURL(/dashboard/);
  await page.waitForTimeout(1700);
  await page.goto(`${APP}/patients`);
  const row = await ui.firstRow(page);
  await row.getByTestId('edit-patient').click();
  await page.locator('#phone').fill('080-2345-6789');
  await page.getByTestId('save-patient').click();
  await page.getByTestId('patient-dialog').waitFor({ state: 'hidden' });
  await row.getByTestId('view-history').click();
  await page.getByTestId('history-list').waitFor();
  await ui.logout(page);
});

await record('session-3-second-clinician', 'A second doctor registers, mistypes the password once, adds a patient and tries the demo analysis', async (page) => {
  await ui.register(page, user2);
  await ui.logout(page);
  await ui.login(page, user2, 'WrongPass9');
  await page.waitForTimeout(1500);
  await ui.login(page, user2);
  await page.waitForURL(/dashboard/);
  await page.waitForTimeout(1700);
  await ui.addPatient(page, 'Ravi', 'Kumar');
  await page.goto(`${APP}/assessment/cookie-theft`);
  await page.getByTestId('begin-assessment').click();
  await page.getByTestId('typed-description').fill(DESCRIPTION);
  await page.getByTestId('submit-analysis').click();
  await page.getByTestId('result-risk-level').waitFor();
  await ui.logout(page);
});
