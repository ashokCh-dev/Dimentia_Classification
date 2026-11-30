import { test, expect } from '../support/fixtures';
import { newUserData } from '../support/api';

/** Records requests to an API path so we can assert that client-side validation blocked submission. */
function trackRequests(page: import('@playwright/test').Page, path: string) {
  const hits: string[] = [];
  page.on('request', (r) => { if (r.url().includes(path) && r.method() !== 'OPTIONS') hits.push(r.method()); });
  return hits;
}

test.describe('Client-side form validation – Register/Login', () => {
  test('VAL-01 register with all fields empty shows required errors and sends nothing', async ({ page, registerPage }) => {
    const hits = trackRequests(page, '/auth/register');
    await registerPage.goto();
    await registerPage.submit.click();
    for (const msg of ['Username is required', 'Email is required', 'Full name is required', 'Password is required', 'Please confirm your password']) {
      await expect(registerPage.fieldError(msg)).toBeVisible();
    }
    expect(hits).toHaveLength(0);
  });

  test('VAL-02 username length boundary (2 rejected, 3 accepted)', async ({ page, registerPage }) => {
    await registerPage.goto();
    await registerPage.fill({ ...newUserData(), username: 'ab' });
    await registerPage.submit.click();
    await expect(registerPage.fieldError('Username must be at least 3 characters long')).toBeVisible();

    // 3 chars is valid; keep the confirmation mismatched so nothing is actually submitted.
    await page.locator('#username').fill('abc');
    await page.locator('#confirmPassword').fill('Mismatch99');
    await registerPage.submit.click();
    await expect(registerPage.fieldError('Passwords do not match')).toBeVisible();
    await expect(registerPage.fieldError('Username must be at least 3 characters long')).toBeHidden();
  });

  test('VAL-03 username with illegal characters', async ({ registerPage }) => {
    await registerPage.goto();
    await registerPage.fill({ ...newUserData(), username: 'bad user!' });
    await registerPage.submit.click();
    await expect(registerPage.fieldError(/letters, numbers, and underscores/)).toBeVisible();
  });

  test('VAL-04 invalid email format', async ({ registerPage }) => {
    await registerPage.goto();
    await registerPage.fill({ ...newUserData(), email: 'foo@bar' });
    await registerPage.submit.click();
    await expect(registerPage.fieldError('Please enter a valid email address')).toBeVisible();
  });

  test('VAL-05 password length boundary (7 rejected, 8 accepted)', async ({ page, registerPage }) => {
    await registerPage.goto();
    await registerPage.fill({ ...newUserData(), password: 'Abcde12' });
    await registerPage.submit.click();
    await expect(registerPage.fieldError('Password must be at least 8 characters long')).toBeVisible();
    await page.locator('#password').fill('Abcdef12');
    await page.locator('#confirmPassword').fill('Abcdef12');
    await registerPage.submit.click();
    await expect(registerPage.fieldError('Password must be at least 8 characters long')).toBeHidden();
  });

  test('VAL-06 password without uppercase is rejected', async ({ registerPage }) => {
    await registerPage.goto();
    await registerPage.fill({ ...newUserData(), password: 'password1' });
    await registerPage.submit.click();
    await expect(registerPage.fieldError(/one uppercase letter, one lowercase letter, and one number/)).toBeVisible();
  });

  test('VAL-07 password confirmation mismatch', async ({ registerPage }) => {
    await registerPage.goto();
    await registerPage.fill({ ...newUserData(), confirmPassword: 'Different99' });
    await registerPage.submit.click();
    await expect(registerPage.fieldError('Passwords do not match')).toBeVisible();
  });

  test('VAL-08 login with empty fields sends nothing', async ({ page, loginPage }) => {
    const hits = trackRequests(page, '/auth/token');
    await loginPage.goto();
    await loginPage.submit.click();
    await expect(loginPage.fieldError('Username is required')).toBeVisible();
    await expect(loginPage.fieldError('Password is required')).toBeVisible();
    expect(hits).toHaveLength(0);
  });

  test('VAL-13 a field error clears when the user types', async ({ registerPage, page }) => {
    await registerPage.goto();
    await registerPage.submit.click();
    await expect(registerPage.fieldError('Username is required')).toBeVisible();
    await page.locator('#username').fill('abc');
    await expect(registerPage.fieldError('Username is required')).toBeHidden();
  });
});

test.describe('Client-side form validation – Patient form', () => {
  test('VAL-09 required patient fields', async ({ authedPage: page, patientsPage }) => {
    const hits = trackRequests(page, '/patients');
    await patientsPage.goto();
    hits.length = 0; // ignore the initial GET
    await patientsPage.addButton.click();
    await patientsPage.save.click();
    for (const f of ['first_name', 'last_name', 'date_of_birth', 'gender']) {
      await expect(patientsPage.fieldError(f)).toBeVisible();
    }
    expect(hits.filter((m) => m === 'POST')).toHaveLength(0);
  });

  test('VAL-10 date of birth in the future', async ({ authedPage: _p, patientsPage }) => {
    const tomorrow = new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10);
    await patientsPage.goto();
    await patientsPage.addPatient({ first_name: 'Fut', last_name: 'Ure', date_of_birth: tomorrow, gender: 'Male' });
    await expect(patientsPage.fieldError('date_of_birth')).toHaveText('Date of birth cannot be in the future');
    await expect(patientsPage.dialog).toBeVisible();
  });

  test('VAL-11 invalid email and phone', async ({ authedPage: _p, patientsPage }) => {
    await patientsPage.goto();
    await patientsPage.addPatient({ first_name: 'A', last_name: 'B', date_of_birth: '1960-01-01', gender: 'Other', email: 'x@y', phone: 'abc' });
    await expect(patientsPage.fieldError('email')).toBeVisible();
    await expect(patientsPage.fieldError('phone')).toBeVisible();
  });

  test('VAL-12 name input is limited to 50 characters', async ({ authedPage: page, patientsPage }) => {
    await patientsPage.goto();
    await patientsPage.addButton.click();
    await page.locator('#first_name').fill('x'.repeat(60));
    await expect(page.locator('#first_name')).toHaveValue('x'.repeat(50));
  });
});
