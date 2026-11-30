import { test, expect, seedSession } from '../support/fixtures';
import { DEFAULT_PASSWORD } from '../support/env';

test.describe('Patient records (DB updates)', () => {
  test('PAT-01 add a patient with required fields', async ({ authedPage: page, patientsPage, user, db }) => {
    await patientsPage.goto();
    await patientsPage.addPatient({ first_name: 'Ravi', last_name: 'Kumar', date_of_birth: '1948-07-15', gender: 'Male' });
    await expect(page.getByText(/Created patient P\d{3,}/).first()).toBeVisible();
    await expect(patientsPage.dialog).toBeHidden();

    const rows = await db.patientsOfDoctor(user.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ first_name: 'Ravi', last_name: 'Kumar', gender: 'Male', doctor_id: user.id, is_active: true });
    expect(rows[0].patient_id).toMatch(/^P\d{3,}$/);
    expect(new Date(rows[0].date_of_birth).toISOString().slice(0, 10)).toBe('1948-07-15');

    const row = patientsPage.row(rows[0].patient_id);
    await expect(row.getByTestId('patient-name')).toHaveText('Ravi Kumar');
    await expect(row.getByTestId('patient-dob')).toHaveText('1948-07-15');
  });

  test('PAT-02 add a patient with every field', async ({ authedPage: _p, patientsPage, user, db }) => {
    const input = {
      first_name: 'Meera', last_name: 'Iyer', date_of_birth: '1955-12-01', gender: 'Female' as const,
      phone: '+91 98450 12345', email: 'meera.iyer@example.com', education_level: 'Graduate',
      medical_history: 'Hypertension since 2010', notes: 'Prefers morning appointments',
    };
    await patientsPage.goto();
    await patientsPage.addPatient(input);
    await expect(patientsPage.dialog).toBeHidden();
    const [row] = await db.patientsOfDoctor(user.id);
    expect(row).toMatchObject({
      first_name: input.first_name, last_name: input.last_name, gender: input.gender, phone: input.phone,
      email: input.email, education_level: input.education_level, medical_history: input.medical_history, notes: input.notes,
    });
  });

  test('PAT-03 edit a patient updates the DB', async ({ authedPage: _p, patientsPage, api, user, db }) => {
    const p = await api.createPatient(user.token, { first_name: 'Old', last_name: 'Name', email: 'old@example.com' });
    const before = await db.patientByCode(p.patient_id);
    await patientsPage.goto();
    await patientsPage.editPatient(p.patient_id, { last_name: 'Changed', email: 'new@example.com' });
    await expect(patientsPage.dialog).toBeHidden();
    await expect(patientsPage.row(p.patient_id).getByTestId('patient-name')).toHaveText('Old Changed');
    await expect(patientsPage.row(p.patient_id).getByTestId('patient-email')).toHaveText('new@example.com');

    const after = await db.patientByCode(p.patient_id);
    expect(after.last_name).toBe('Changed');
    expect(after.email).toBe('new@example.com');
    expect(new Date(after.updated_at).getTime()).toBeGreaterThan(new Date(before.updated_at).getTime());
  });

  test('PAT-04 cancelling an edit changes nothing', async ({ authedPage: _p, patientsPage, api, user, db }) => {
    const p = await api.createPatient(user.token, { first_name: 'Keep', last_name: 'Me' });
    await patientsPage.goto();
    await patientsPage.row(p.patient_id).getByTestId('edit-patient').click();
    await patientsPage.fillForm({ last_name: 'Discarded' });
    await patientsPage.cancel.click();
    await expect(patientsPage.row(p.patient_id).getByTestId('patient-name')).toHaveText('Keep Me');
    expect((await db.patientByCode(p.patient_id)).last_name).toBe('Me');
  });

  test('PAT-05 clearing an optional field stores NULL', async ({ authedPage: _p, patientsPage, api, user, db }) => {
    const p = await api.createPatient(user.token, { email: 'clear.me@example.com' });
    await patientsPage.goto();
    await patientsPage.editPatient(p.patient_id, { email: '' });
    await expect(patientsPage.dialog).toBeHidden();
    expect((await db.patientByCode(p.patient_id)).email).toBeNull();
  });

  test('PAT-06 patients persist across logout and login', async ({ authedPage: page, patientsPage, dashboard, loginPage, user }) => {
    await patientsPage.goto();
    await patientsPage.addPatient({ first_name: 'Persist', last_name: 'Ent', date_of_birth: '1950-01-01', gender: 'Other' });
    await expect(patientsPage.dialog).toBeHidden();
    await dashboard.goto();
    await dashboard.logout();
    await loginPage.login(user.username, DEFAULT_PASSWORD);
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.waitForTimeout(1600); // let the login page's delayed redirect fire (see BUG-07)
    await patientsPage.goto();
    await expect(patientsPage.rowByName('Persist Ent')).toHaveCount(1);
  });

  test('PAT-07 a doctor cannot see another doctor\'s patients', async ({ page, api, patientsPage }) => {
    const docA = await api.register();
    const docB = await api.register();
    await api.createPatient(docA.token, { first_name: 'Only', last_name: 'ForA' });
    await seedSession(page, docB);
    await patientsPage.goto();
    await expect(patientsPage.empty).toBeVisible();
    await expect(page.getByText('Only ForA')).toHaveCount(0);
  });

  test('PAT-08 empty state for a new doctor', async ({ authedPage: _p, patientsPage }) => {
    await patientsPage.goto();
    await expect(patientsPage.empty).toBeVisible();
    await expect(patientsPage.table).toHaveCount(0);
  });

  test('PAT-09 HTML in a name is rendered as text, not executed', async ({ authedPage: page, patientsPage, user, db }) => {
    let dialogFired = false;
    page.on('dialog', async (d) => { dialogFired = true; await d.dismiss(); });
    const payload = '<img src=x onerror=alert(1)>';
    await patientsPage.goto();
    await patientsPage.addPatient({ first_name: payload, last_name: 'Xss', date_of_birth: '1970-01-01', gender: 'Male' });
    await expect(patientsPage.dialog).toBeHidden();
    await expect(patientsPage.rowByName(`${payload} Xss`)).toHaveCount(1);
    expect(dialogFired).toBe(false);
    expect((await db.patientsOfDoctor(user.id))[0].first_name).toBe(payload);
  });
});
