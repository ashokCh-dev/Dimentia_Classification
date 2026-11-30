import { Page, Locator } from '@playwright/test';

export interface RegisterForm {
  username: string;
  email: string;
  full_name: string;
  password: string;
  confirmPassword?: string;
  role?: 'Doctor/Clinician' | 'Researcher' | 'Administrator';
}

export class RegisterPage {
  readonly submit: Locator;
  readonly alert: Locator;

  constructor(private page: Page) {
    this.submit = page.locator('button[type=submit]');
    this.alert = page.getByRole('alert');
  }

  async goto() {
    await this.page.goto('/register');
  }

  async fill(form: RegisterForm) {
    await this.page.locator('#username').fill(form.username);
    await this.page.locator('#email').fill(form.email);
    await this.page.locator('#full_name').fill(form.full_name);
    await this.page.locator('#password').fill(form.password);
    await this.page.locator('#confirmPassword').fill(form.confirmPassword ?? form.password);
    if (form.role) {
      await this.page.getByRole('combobox').click();
      await this.page.getByRole('option', { name: form.role }).click();
    }
  }

  async register(form: RegisterForm) {
    await this.fill(form);
    await this.submit.click();
  }

  fieldError(text: string | RegExp) {
    return this.page.getByText(text);
  }
}
