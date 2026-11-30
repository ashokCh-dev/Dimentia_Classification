import { test as base, expect, Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { randomUUID } from 'crypto';

export const COVERAGE = process.env.COVERAGE === 'true';
const COVERAGE_DIR = join(__dirname, '..', '.nyc_output');

export function saveCoverage(cov: unknown) {
  if (!cov) return;
  mkdirSync(COVERAGE_DIR, { recursive: true });
  writeFileSync(join(COVERAGE_DIR, `${randomUUID()}.json`), JSON.stringify(cov));
}
import { Api, TestUser } from './api';
import { Db } from './db';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import { DashboardPage } from '../pages/DashboardPage';
import { PatientsPage } from '../pages/PatientsPage';
import { CookieTheftPage } from '../pages/CookieTheftPage';

/** Puts a valid session into localStorage, which is how the SPA keeps its login state. */
export async function seedSession(page: Page, user: TestUser) {
  await page.goto('/login');
  await page.evaluate(
    ([token, me]) => {
      localStorage.setItem('authToken', token);
      localStorage.setItem('userData', me);
    },
    [user.token, JSON.stringify(user.me)],
  );
}

type Fixtures = {
  api: Api;
  user: TestUser;
  authedPage: Page;
  loginPage: LoginPage;
  registerPage: RegisterPage;
  dashboard: DashboardPage;
  patientsPage: PatientsPage;
  cookieTheft: CookieTheftPage;
};

type WorkerFixtures = { db: Db };

export const test = base.extend<Fixtures & { coverageCollector: void }, WorkerFixtures>({
  /** When COVERAGE=true, collects Istanbul counters from every page, including before full reloads. */
  coverageCollector: [
    async ({ context }, use) => {
      if (!COVERAGE) return use();
      await context.exposeBinding('__pwSaveCoverage', (_src, cov) => saveCoverage(cov));
      await context.addInitScript(() => {
        window.addEventListener('beforeunload', () => {
          const w = window as any;
          if (w.__coverage__) w.__pwSaveCoverage(w.__coverage__);
        });
      });
      await use();
      for (const p of context.pages()) {
        const cov = await p.evaluate(() => (window as any).__coverage__).catch(() => null);
        saveCoverage(cov);
      }
    },
    { auto: true },
  ],
  db: [
    async ({}, use) => {
      const db = new Db();
      await use(db);
      await db.close();
    },
    { scope: 'worker' },
  ],
  api: async ({ request }, use) => use(new Api(request)),
  user: async ({ api }, use) => use(await api.register()),
  authedPage: async ({ page, user }, use) => {
    await seedSession(page, user);
    await use(page);
  },
  loginPage: async ({ page }, use) => use(new LoginPage(page)),
  registerPage: async ({ page }, use) => use(new RegisterPage(page)),
  dashboard: async ({ page }, use) => use(new DashboardPage(page)),
  patientsPage: async ({ page }, use) => use(new PatientsPage(page)),
  cookieTheft: async ({ page }, use) => use(new CookieTheftPage(page)),
});

export { expect };
