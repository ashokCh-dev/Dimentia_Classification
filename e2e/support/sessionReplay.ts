import { APIRequestContext } from '@playwright/test';
import { readFileSync } from 'fs';
import { join } from 'path';
import { API_URL } from './env';
import { uniqueName } from './api';

/** One recorded request/response pair from user-sessions/*.json (made by user-sessions/record.mjs). */
export interface Step {
  method: string;
  path: string;
  auth: boolean;
  contentType: string | null;
  body: string | null;
  status: number | string;
  response: unknown;
}
export interface Session { name: string; description: string; steps: Step[] }
export interface Result { step: Step; status: number; json: any }

export function loadSession(name: string): Session {
  return JSON.parse(readFileSync(join(__dirname, '..', 'user-sessions', `${name}.json`), 'utf8'));
}

const ID_KEYS = ['patient_id', 'analysis_id', 'assessment_id', 'username', 'email'];

/**
 * Replays recorded requests against the live server. Values that differ between the recording and
 * this run (user names, patient IDs, login tokens) are mapped automatically: the first time a recorded
 * value appears in a response, it is paired with the new value, and later requests use the new value.
 */
export class Replayer {
  private map = new Map<string, string>();
  token: string | null = null;
  readonly run = uniqueName('r');

  constructor(private request: APIRequestContext) {}

  /** Replace recorded values by the values of this run (whole words only). */
  sub(text: string): string {
    const keys = [...this.map.keys()].sort((a, b) => b.length - a.length);
    for (const k of keys) {
      const esc = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      text = text.replace(new RegExp(`(?<![A-Za-z0-9_])${esc}(?![A-Za-z0-9_])`, 'g'), this.map.get(k)!);
    }
    return text;
  }

  mapped(recorded: string): string { return this.map.get(recorded) ?? recorded; }

  /** New, unique user names and emails for this run (so a session can be replayed many times). */
  private prepareRegistration(step: Step) {
    if (step.path !== '/auth/register' || !step.body) return;
    const body = JSON.parse(step.body);
    if (!this.map.has(body.username)) {
      const fresh = `${body.username}_${this.run}`.slice(0, 50);
      this.map.set(body.username, fresh);
      this.map.set(body.email, `${fresh}@example.com`);
    }
  }

  /** Pair up IDs that appear in the recorded and the replayed response. */
  private learn(recorded: any, replayed: any) {
    if (!recorded || !replayed || typeof recorded !== 'object' || typeof replayed !== 'object') return;
    if (Array.isArray(recorded) && Array.isArray(replayed)) {
      recorded.forEach((r, i) => this.learn(r, replayed[i]));
      return;
    }
    for (const key of ID_KEYS) {
      const a = recorded[key];
      const b = replayed[key];
      if (typeof a === 'string' && typeof b === 'string' && a !== b && !this.map.has(a)) this.map.set(a, b);
    }
  }

  async send(step: Step, opts: { token?: string | null; dropAuth?: boolean; body?: string | null } = {}): Promise<Result> {
    this.prepareRegistration(step);
    const headers: Record<string, string> = {};
    if (step.contentType) headers['content-type'] = step.contentType;
    const token = opts.token !== undefined ? opts.token : this.token;
    if (step.auth && !opts.dropAuth && token) headers['authorization'] = `Bearer ${token}`;
    const body = opts.body !== undefined ? opts.body : step.body;
    const res = await this.request.fetch(`${API_URL}${this.sub(step.path)}`, {
      method: step.method,
      headers,
      data: body === null ? undefined : this.sub(body),
    });
    let json: any = null;
    try { json = await res.json(); } catch { /* not JSON */ }
    if (step.path === '/auth/token' && res.status() === 200 && json?.access_token) this.token = json.access_token;
    if (res.status() < 300) this.learn(step.response, json);
    return { step, status: res.status(), json };
  }

  async replay(session: Session, opts: Parameters<Replayer['send']>[1] = {}): Promise<Result[]> {
    const out: Result[] = [];
    for (const step of session.steps) out.push(await this.send(step, opts));
    return out;
  }
}

/** Lists the steps whose replayed status differs from the recorded one. */
export function mismatches(results: Result[]): string[] {
  return results
    .filter((r) => r.status !== r.step.status)
    .map((r) => `${r.step.method} ${r.step.path}: recorded ${r.step.status}, replayed ${r.status}`);
}
