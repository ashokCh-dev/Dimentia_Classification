import { test, expect } from '../support/fixtures';
import { SAMPLE_DESCRIPTION } from '../support/api';

test.describe('Cookie Theft assessment workflow', () => {
  test('ASM-01 analysis is saved to the selected patient', async ({ authedPage: page, patientsPage, cookieTheft, api, user, db }) => {
    const p = await api.createPatient(user.token, { first_name: 'Assess', last_name: 'Me' });
    await patientsPage.goto();
    await patientsPage.assess(p.patient_id);
    await expect(page).toHaveURL(new RegExp(`/assessment/cookie-theft\\?patient=${p.patient_id}$`));
    await expect(cookieTheft.patientBadge).toHaveText(`Patient ${p.patient_id}`);
    await cookieTheft.describeAndSubmit(SAMPLE_DESCRIPTION);
    await expect(cookieTheft.riskLevel).toHaveText(/^(Low|Medium|High)$/);

    const rows = await db.analysesOfPatient(p.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].original_text).toBe(SAMPLE_DESCRIPTION);
    expect(rows[0].risk_level).toBe(await cookieTheft.riskLevel.innerText());
    expect(rows[0].word_count).toBeGreaterThan(20);
  });

  test('ASM-02 saved analysis appears in the patient history', async ({ authedPage: page, patientsPage, cookieTheft, api, user, db }) => {
    const p = await api.createPatient(user.token);
    await cookieTheft.goto(p.patient_id);
    await cookieTheft.describeAndSubmit(SAMPLE_DESCRIPTION);
    await expect(cookieTheft.riskLevel).toBeVisible();
    const [saved] = await db.analysesOfPatient(p.id);

    await patientsPage.goto();
    await patientsPage.openHistory(p.patient_id);
    const item = page.getByTestId(`history-item-${saved.analysis_id}`);
    await expect(item).toBeVisible();
    await expect(item.getByTestId('history-risk')).toHaveText(saved.risk_level);
  });

  test('ASM-03 demo mode (no patient) shows a result but writes nothing', async ({ authedPage: _p, cookieTheft, db }) => {
    const before = await db.countAnalyses();
    await cookieTheft.goto();
    await expect(cookieTheft.patientBadge).toHaveCount(0);
    await cookieTheft.describeAndSubmit(SAMPLE_DESCRIPTION);
    await expect(cookieTheft.riskLevel).toBeVisible();
    expect(await db.countAnalyses()).toBe(before);
  });

  test('ASM-04 description shorter than the server minimum is rejected cleanly', async ({ authedPage: _p, cookieTheft, api, user, db }) => {
    const p = await api.createPatient(user.token);
    await cookieTheft.goto(p.patient_id);
    await cookieTheft.describeAndSubmit('short');
    await expect(cookieTheft.error).toBeVisible();
    await expect(cookieTheft.riskLevel).toHaveCount(0);
    expect(await db.analysesOfPatient(p.id)).toHaveLength(0);
  });

  const cards: Array<[string, RegExp, RegExp]> = [
    ['Complete Assessment Battery', /\/assessment\/comprehensive$/, /Begin Assessment/],
    ['Memory Recall Test', /\/assessment\/memory$/, /Show Word List/],
    ['Cookie Theft Picture', /\/assessment\/cookie-theft$/, /Start Recording/],
    ['Verbal Fluency Test', /\/assessment\/verbal-fluency$/, /Start First Test/],
    ['Trail Making Test', /\/assessment\/trail-making$/, /Start Part A/],
    ['Stroop Color Test', /\/assessment\/stroop-color$/, /Start Practice/],
  ];
  for (const [title, url, nextButton] of cards) {
    test(`ASM-05 dashboard card "${title}" opens and starts`, async ({ authedPage: page, dashboard }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await dashboard.goto();
      await dashboard.startAssessment(title);
      await expect(page).toHaveURL(url);
      await page.getByRole('button', { name: /^(Begin|Start)/ }).first().click();
      await expect(page.getByRole('button', { name: nextButton })).toBeVisible();
      expect(errors).toEqual([]);
    });
  }

  test('ASM-06 Start Over clears the typed description', async ({ authedPage: page, cookieTheft }) => {
    await cookieTheft.goto();
    await cookieTheft.begin.click();
    await cookieTheft.description.fill('Some description text here');
    await page.getByRole('button', { name: 'Start Over' }).click();
    await expect(cookieTheft.begin).toBeVisible();
    await cookieTheft.begin.click();
    await expect(cookieTheft.description).toHaveValue('');
  });
});
