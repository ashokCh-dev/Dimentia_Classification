import { test, expect, seedSession } from '../support/fixtures';
import { newUserData, SAMPLE_DESCRIPTION } from '../support/api';
import { PatientsPage } from '../pages/PatientsPage';

test.describe('End-to-end critical workflows', () => {
  test('E2E-01 clinician lifecycle: register → patient → edit → assess → history → re-login', async ({
    page, registerPage, loginPage, dashboard, patientsPage, cookieTheft, db,
  }) => {
    const u = newUserData({ full_name: 'Kavya Shetty' });

    await test.step('register', async () => {
      await registerPage.goto();
      await registerPage.register({ ...u });
      await expect(page).toHaveURL(/\/dashboard$/);
      await page.waitForTimeout(1600); // BUG-07: delayed redirect after register
    });

    await test.step('logout and login again', async () => {
      await dashboard.logout();
      await expect(page).toHaveURL(/\/login$/);
      await loginPage.login(u.username, u.password);
      await expect(dashboard.welcome).toContainText('Kavya');
      await page.waitForTimeout(1600); // BUG-07
    });

    const userRow = await db.userByUsername(u.username);
    let patientId = '';

    await test.step('add a patient', async () => {
      await dashboard.patientsLink.click();
      await patientsPage.addPatient({ first_name: 'Lakshmi', last_name: 'Nair', date_of_birth: '1944-02-20', gender: 'Female' });
      await expect(patientsPage.dialog).toBeHidden();
      const rows = await db.patientsOfDoctor(userRow.id);
      expect(rows).toHaveLength(1);
      patientId = rows[0].patient_id;
    });

    await test.step('edit the patient', async () => {
      await patientsPage.editPatient(patientId, { phone: '080-2345-6789', notes: 'Referred by GP' });
      await expect(patientsPage.dialog).toBeHidden();
      expect(await db.patientByCode(patientId)).toMatchObject({ phone: '080-2345-6789', notes: 'Referred by GP' });
    });

    await test.step('run the Cookie Theft assessment', async () => {
      await patientsPage.assess(patientId);
      await cookieTheft.describeAndSubmit(SAMPLE_DESCRIPTION);
      await expect(cookieTheft.riskLevel).toBeVisible();
    });

    await test.step('history shows the analysis', async () => {
      await patientsPage.goto();
      await patientsPage.openHistory(patientId);
      await expect(page.getByTestId('history-list').locator('li')).toHaveCount(1);
      await page.keyboard.press('Escape');
    });

    await test.step('data survives a new session', async () => {
      await dashboard.goto();
      await dashboard.logout();
      await loginPage.login(u.username, u.password);
      await expect(page).toHaveURL(/\/dashboard$/);
      await page.waitForTimeout(1600); // BUG-07
      await patientsPage.goto();
      await expect(patientsPage.row(patientId).getByTestId('patient-name')).toHaveText('Lakshmi Nair');
      const patient = await db.patientByCode(patientId);
      expect(await db.analysesOfPatient(patient.id)).toHaveLength(1);
    });
  });

  test('E2E-02 two clinicians working at the same time stay isolated', async ({ browser, api, db }) => {
    const [a, b] = [await api.register(), await api.register()];
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();
    const pa = new PatientsPage(pageA);
    const pb = new PatientsPage(pageB);
    await seedSession(pageA, a);
    await seedSession(pageB, b);
    await Promise.all([pa.goto(), pb.goto()]);
    await pa.addPatient({ first_name: 'Alpha', last_name: 'One', date_of_birth: '1951-01-01', gender: 'Male' });
    await pb.addPatient({ first_name: 'Beta', last_name: 'Two', date_of_birth: '1952-02-02', gender: 'Female' });
    await expect(pa.rowByName('Alpha One')).toHaveCount(1);
    await expect(pb.rowByName('Beta Two')).toHaveCount(1);
    await pa.goto();
    await pb.goto();
    await expect(pa.rows).toHaveCount(1);
    await expect(pb.rows).toHaveCount(1);
    expect((await db.patientsOfDoctor(a.id)).map((r) => r.first_name)).toEqual(['Alpha']);
    expect((await db.patientsOfDoctor(b.id)).map((r) => r.first_name)).toEqual(['Beta']);
    await ctxA.close();
    await ctxB.close();
  });
});
