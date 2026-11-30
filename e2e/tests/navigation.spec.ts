/**
 * Operational transitions (course slides: "Modelling component transitions"):
 * the user changes the flow of control with Back, Forward, Refresh or by editing the URL.
 */
import { test, expect } from '../support/fixtures';
import { SAMPLE_DESCRIPTION } from '../support/api';

test.describe('Operational transitions', () => {
  test('OPT-01 Back button after logout does not show protected data', async ({ authedPage: page, patientsPage, dashboard, api, user }) => {
    const p = await api.createPatient(user.token, { first_name: 'Private', last_name: 'Patient' });
    await patientsPage.goto();
    await expect(patientsPage.row(p.patient_id)).toBeVisible();
    await dashboard.goto();
    await dashboard.logout();
    await expect(page).toHaveURL(/\/login$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByText('Private Patient')).toHaveCount(0);
  });

  test('OPT-02 Refresh after adding a patient does not add it twice', async ({ authedPage: page, patientsPage, user, db }) => {
    await patientsPage.goto();
    await patientsPage.addPatient({ first_name: 'Once', last_name: 'Only', date_of_birth: '1950-01-01', gender: 'Male' });
    await expect(patientsPage.dialog).toBeHidden();
    await page.reload();
    await expect(patientsPage.rowByName('Once Only')).toHaveCount(1);
    expect(await db.patientsOfDoctor(user.id)).toHaveLength(1);
  });

  test('OPT-03 Back and Forward after saving do not resubmit the form', async ({ authedPage: page, patientsPage, dashboard, user, db }) => {
    await dashboard.goto();
    await dashboard.patientsLink.click();
    await patientsPage.addPatient({ first_name: 'Back', last_name: 'Forward', date_of_birth: '1950-01-01', gender: 'Female' });
    await expect(patientsPage.dialog).toBeHidden();
    await page.goBack();
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goForward();
    await expect(page).toHaveURL(/\/patients$/);
    await expect(patientsPage.rowByName('Back Forward')).toHaveCount(1);
    expect(await db.patientsOfDoctor(user.id)).toHaveLength(1);
  });

  test('OPT-04 an edited URL to a page that does not exist shows the 404 page', async ({ authedPage: page }) => {
    await page.goto('/patients-list-old');
    await expect(page.getByText('Oops! Page not found')).toBeVisible();
    await page.getByRole('link', { name: 'Return to Home' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test('OPT-05 an edited URL with another doctor\'s patient ID cannot save an analysis', async ({ authedPage: page, cookieTheft, api, db }) => {
    const other = await api.register();
    const theirs = await api.createPatient(other.token);
    await cookieTheft.goto(theirs.patient_id); // URL edited by hand
    await cookieTheft.describeAndSubmit(SAMPLE_DESCRIPTION);
    await expect(cookieTheft.error).toBeVisible();
    await expect(cookieTheft.riskLevel).toHaveCount(0);
    expect(await db.analysesOfPatient(theirs.id)).toHaveLength(0);
  });
});
