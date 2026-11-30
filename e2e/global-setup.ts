import { request } from '@playwright/test';
import { API_URL, BASE_URL } from './support/env';
import { Db } from './support/db';

/** Entry criteria from the test plan: backend healthy with models loaded, frontend up, DB reachable. */
export default async function globalSetup() {
  const ctx = await request.newContext();
  const health = await ctx.get(`${API_URL}/health`).catch(() => null);
  if (!health || !health.ok()) throw new Error(`Backend not reachable at ${API_URL}/health`);
  const body = await health.json();
  if (body.services?.nlp_models !== 'loaded') throw new Error(`NLP models not loaded: ${JSON.stringify(body)}`);
  const fe = await ctx.get(BASE_URL).catch(() => null);
  if (!fe || !fe.ok()) throw new Error(`Frontend not reachable at ${BASE_URL}`);
  await ctx.dispose();
  const db = new Db();
  await db.one('SELECT 1');
  await db.close();
}
