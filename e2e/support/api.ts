import { APIRequestContext, expect } from '@playwright/test';
import { API_URL, DEFAULT_PASSWORD } from './env';

export interface TestUser {
  id: number;
  username: string;
  email: string;
  full_name: string;
  role: string;
  password: string;
  token: string;
  me: Record<string, unknown>;
}

export interface PatientInput {
  first_name: string;
  last_name: string;
  date_of_birth: string; // YYYY-MM-DD
  gender: 'Male' | 'Female' | 'Other';
  phone?: string | null;
  email?: string | null;
  education_level?: string | null;
  medical_history?: string | null;
  notes?: string | null;
}

let counter = 0;
export function uniqueName(prefix = 'u'): string {
  counter += 1;
  return `${prefix}${Date.now().toString(36)}${counter}${Math.floor(Math.random() * 1e4)}`;
}

export function newUserData(overrides: Partial<{ username: string; email: string; full_name: string; password: string; role: string }> = {}) {
  const username = overrides.username ?? uniqueName();
  return {
    username,
    email: overrides.email ?? `${username}@example.com`,
    full_name: overrides.full_name ?? 'Test Clinician',
    password: overrides.password ?? DEFAULT_PASSWORD,
    role: overrides.role ?? 'doctor',
  };
}

export const SAMPLE_DESCRIPTION =
  'The boy is standing on a stool that is tipping over while he takes cookies from the jar. ' +
  'His sister is reaching up for a cookie. The mother is drying dishes and the sink is overflowing onto the floor.';

/** Calls the backend directly to set up test data quickly (not the thing under test). */
export class Api {
  constructor(private request: APIRequestContext) {}

  async register(overrides: Parameters<typeof newUserData>[0] = {}): Promise<TestUser> {
    const data = newUserData(overrides);
    const res = await this.request.post(`${API_URL}/auth/register`, { data });
    expect(res.status(), await res.text()).toBe(201);
    const token = await this.login(data.username, data.password);
    const me = await (await this.request.get(`${API_URL}/auth/me`, { headers: this.auth(token) })).json();
    return { ...data, id: me.id, token, me };
  }

  async login(username: string, password: string): Promise<string> {
    const res = await this.request.post(`${API_URL}/auth/token`, { form: { username, password } });
    expect(res.status(), await res.text()).toBe(200);
    return (await res.json()).access_token;
  }

  auth(token: string) {
    return { Authorization: `Bearer ${token}` };
  }

  async createPatient(token: string, p: Partial<PatientInput> = {}) {
    const body = {
      first_name: 'Jane',
      last_name: 'Doe',
      date_of_birth: '1950-03-04',
      gender: 'Female',
      ...p,
    };
    const res = await this.request.post(`${API_URL}/patients`, {
      headers: this.auth(token),
      data: { ...body, date_of_birth: `${body.date_of_birth}T00:00:00` },
    });
    expect(res.status(), await res.text()).toBe(201);
    return res.json();
  }
}
