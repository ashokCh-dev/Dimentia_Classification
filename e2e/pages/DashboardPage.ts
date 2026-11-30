import { Page, Locator } from '@playwright/test';

export class DashboardPage {
  readonly welcome: Locator;
  readonly patientsLink: Locator;
  readonly userMenu: Locator;

  constructor(private page: Page) {
    this.welcome = page.getByTestId('welcome-heading');
    this.patientsLink = page.getByTestId('nav-patients');
    this.userMenu = page.getByTestId('user-menu');
  }

  async goto() {
    await this.page.goto('/dashboard');
  }

  async logout() {
    await this.userMenu.click();
    await this.page.getByTestId('logout').click();
  }

  /** Clicks the "Start" button on the assessment card with the given title. */
  async startAssessment(title: string) {
    const card = this.page
      .locator('div', { has: this.page.getByText(title, { exact: true }) })
      .filter({ has: this.page.getByRole('button') })
      .last();
    await card.getByRole('button').last().click();
  }
}
