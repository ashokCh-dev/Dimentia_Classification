import { Page, Locator } from '@playwright/test';

export class CookieTheftPage {
  readonly begin: Locator;
  readonly description: Locator;
  readonly submit: Locator;
  readonly riskLevel: Locator;
  readonly error: Locator;
  readonly patientBadge: Locator;

  constructor(private page: Page) {
    this.begin = page.getByTestId('begin-assessment');
    this.description = page.getByTestId('typed-description');
    this.submit = page.getByTestId('submit-analysis');
    this.riskLevel = page.getByTestId('result-risk-level');
    this.error = page.getByTestId('analysis-error');
    this.patientBadge = page.getByTestId('assessment-patient');
  }

  async goto(patientId?: string) {
    await this.page.goto(patientId ? `/assessment/cookie-theft?patient=${patientId}` : '/assessment/cookie-theft');
  }

  async describeAndSubmit(text: string) {
    await this.begin.click();
    await this.description.fill(text);
    await this.submit.click();
  }
}
