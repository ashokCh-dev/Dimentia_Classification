import { createHmac } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';

const b64url = (input: Buffer | string) =>
  Buffer.from(input).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

/** Builds an HS256 JWT exactly like python-jose does on the server. */
export function signHS256(payload: Record<string, unknown>, secret: string): string {
  const head = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify(payload));
  const sig = b64url(createHmac('sha256', secret).update(`${head}.${body}`).digest());
  return `${head}.${body}.${sig}`;
}

/** Unsigned token using the "none" algorithm (classic JWT bypass attempt). */
export function unsignedToken(payload: Record<string, unknown>): string {
  return `${b64url(JSON.stringify({ alg: 'none', typ: 'JWT' }))}.${b64url(JSON.stringify(payload))}.`;
}

/** Reads SECRET_KEY from the backend .env that is committed to the public repository. */
export function committedSecret(): string {
  const env = readFileSync(join(__dirname, '..', '..', 'backend', '.env'), 'utf8');
  const m = env.match(/^SECRET_KEY=(.*)$/m);
  if (!m) throw new Error('SECRET_KEY not found in backend/.env');
  return m[1].trim();
}

export const nowSeconds = () => Math.floor(Date.now() / 1000);
