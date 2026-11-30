import { Page, Locator, expect } from '@playwright/test';
import type { PatientInput } from '../support/api';

export class PatientsPage {
  readonly addButton: Locator;
  readonly table: Locator;
  readonly rows: Locator;
  readonly empty: Locator;
  readonly loadError: Locator;
  readonly retry: Locator;
  readonly dialog: Locator;
  readonly save: Locator;
  readonly cancel: Locator;
  readonly submitError: Locator;
  readonly historyDialog: Locator;

  constructor(private page: Page) {
    this.addButton = page.getByTestId('add-patient-button');
    this.table = page.getByTestId('patients-table');
    this.rows = page.locator('[data-testid^="patient-row-"]');
    this.empty = page.getByTestId('patients-empty');
    this.loadError = page.getByTestId('patients-load-error');
    this.retry = page.getByTestId('retry-load-patients');
    this.dialog = page.getByTestId('patient-dialog');
    this.save = page.getByTestId('save-patient');
    this.cancel = page.getByTestId('cancel-patient');
    this.submitError = page.getByTestId('patient-submit-error');
    this.historyDialog = page.getByTestId('history-dialog');
  }

  async goto() {
    await this.page.goto('/patients');
    await expect(this.page.getByTestId('patients-loading')).toBeHidden();
  }

  row(patientId: string) {
    return this.page.getByTestId(`patient-row-${patientId}`);
  }

  rowByName(name: string) {
    return this.rows.filter({ has: this.page.getByTestId('patient-name').getByText(name, { exact: true }) });
  }

  fieldError(field: string) {
    return this.page.getByTestId(`error-${field}`);
  }

  async fillForm(p: Partial<PatientInput>) {
    const set = async (id: string, v: string | null | undefined) => {
      if (v !== undefined) await this.page.locator(`#${id}`).fill(v ?? '');
    };
    await set('first_name', p.first_name);
    await set('last_name', p.last_name);
    await set('date_of_birth', p.date_of_birth);
    if (p.gender !== undefined) await this.page.locator('#gender').selectOption(p.gender);
    await set('phone', p.phone);
    await set('email', p.email);
    await set('education_level', p.education_level);
    await set('medical_history', p.medical_history);
    await set('notes', p.notes);
  }

  async addPatient(p: Partial<PatientInput>) {
    await this.addButton.click();
    await this.fillForm(p);
    await this.save.click();
  }

  async editPatient(patientId: string, changes: Partial<PatientInput>) {
    await this.row(patientId).getByTestId('edit-patient').click();
    await this.fillForm(changes);
    await this.save.click();
  }

  async openHistory(patientId: string) {
    await this.row(patientId).getByTestId('view-history').click();
    await expect(this.historyDialog).toBeVisible();
  }

  async assess(patientId: string) {
    await this.row(patientId).getByTestId('assess-patient').click();
  }
}
