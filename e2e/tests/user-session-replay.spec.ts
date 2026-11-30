/**
 * User-session based testing (course slides: inputs "generated from user-session data collected from
 * previous users of the software"). Real browser sessions were recorded with user-sessions/record.mjs.
 * Here they are replayed against the server unchanged, interleaved, and with changes (mutations).
 * Oracle: the replayed status codes must match the recorded ones, and the database must be correct.
 */
import { test, expect } from '../support/fixtures';
import { loadSession, Replayer, mismatches, Step } from '../support/sessionReplay';

const s1 = loadSession('session-1-new-clinician');
const s2 = loadSession('session-2-returning-clinician');
const s3 = loadSession('session-3-second-clinician');
const userOf = (r: Replayer, s = s1) => r.mapped(JSON.parse(s.steps.find((x) => x.path === '/auth/register')!.body!).username);

test.describe('User-session based testing', () => {
  test('USR-01 replaying session 1 gives the recorded responses and the same data', async ({ request, db }) => {
    const r = new Replayer(request);
    const results = await r.replay(s1);
    expect(mismatches(results)).toEqual([]);
    const user = await db.userByUsername(userOf(r));
    const patients = await db.patientsOfDoctor(user.id);
    expect(patients.map((p) => `${p.first_name} ${p.last_name}`)).toEqual(['Lakshmi Rao-Menon']);
    expect(await db.analysesOfPatient(patients[0].id)).toHaveLength(1);
  });

  test('USR-02 replaying sessions 1 and 2 in order (same doctor returns later)', async ({ request, db }) => {
    const r = new Replayer(request);
    const results = [...(await r.replay(s1)), ...(await r.replay(s2))];
    expect(mismatches(results)).toEqual([]);
    const user = await db.userByUsername(userOf(r));
    const [patient] = await db.patientsOfDoctor(user.id);
    expect(patient.phone).toBe('080-2345-6789');
  });

  test('USR-03 replaying session 3, including the failed login', async ({ request }) => {
    const r = new Replayer(request);
    const results = await r.replay(s3);
    expect(mismatches(results)).toEqual([]);
    expect(results.map((x) => x.status)).toContain(401);
  });

  test('USR-04 two sessions interleaved step by step stay independent', async ({ request, db }) => {
    const a = new Replayer(request);
    const b = new Replayer(request);
    const results = [];
    for (let i = 0; i < Math.max(s1.steps.length, s3.steps.length); i++) {
      if (s1.steps[i]) results.push(await a.send(s1.steps[i]));
      if (s3.steps[i]) results.push(await b.send(s3.steps[i]));
    }
    expect(mismatches(results)).toEqual([]);
    const pa = await db.patientsOfDoctor((await db.userByUsername(userOf(a)))!.id);
    const pb = await db.patientsOfDoctor((await db.userByUsername(userOf(b, s3)))!.id);
    expect(pa.map((p) => p.first_name)).toEqual(['Lakshmi']);
    expect(pb.map((p) => p.first_name)).toEqual(['Ravi']);
  });

  test('USR-05 mutation: session 2 replayed with another doctor\'s token cannot read or change the patient', async ({ request, db }) => {
    const owner = new Replayer(request);
    await owner.replay(s1);
    const intruder = new Replayer(request);
    await intruder.replay(s3);
    const patientSteps = s2.steps.filter((x) => /P\d+/.test(x.path));
    for (const step of patientSteps) {
      const res = await owner.send(step, { token: intruder.token }); // owner's IDs, intruder's token
      expect(res.status, `${step.method} ${step.path}`).toBe(404);
    }
    const [patient] = await db.patientsOfDoctor((await db.userByUsername(userOf(owner)))!.id);
    expect(patient.phone).toBeNull();
  });

  test('USR-06 mutation: session 1 replayed without the login token is refused', async ({ request, db }) => {
    const r = new Replayer(request);
    const results = await r.replay(s1, { dropAuth: true });
    for (const res of results.filter((x) => x.step.auth)) expect(res.status, `${res.step.method} ${res.step.path}`).toBe(401);
    expect(await db.patientsOfDoctor((await db.userByUsername(userOf(r)))!.id)).toHaveLength(0);
  });

  test('USR-07 mutation: requests out of order (analysis before the patient exists) give 404', async ({ request }) => {
    const r = new Replayer(request);
    const steps = [...s1.steps];
    const analyze = steps.findIndex((x) => x.path === '/nlp/analyze');
    const create = steps.findIndex((x) => x.method === 'POST' && x.path === '/patients');
    const [moved] = steps.splice(analyze, 1);
    steps.splice(create, 0, moved);
    let analyzeStatus = 0;
    for (const step of steps) {
      const res = await r.send(step);
      if (step === moved) analyzeStatus = res.status;
    }
    expect(analyzeStatus, 'analysis for a patient that does not exist yet').toBe(404);
  });

  test('USR-08 mutation: a recorded patient form with a NUL character is handled without a crash', async ({ request }) => {
    const r = new Replayer(request);
    let status = 0;
    for (const step of s1.steps) {
      const isCreate = step.method === 'POST' && step.path === '/patients';
      const body = isCreate ? JSON.stringify({ ...JSON.parse(step.body!), first_name: 'a\u0000b' }) : undefined;
      const res = await r.send(step as Step, body !== undefined ? { body } : {});
      if (isCreate) { status = res.status; break; }
    }
    expect([201, 422], `server answered ${status}`).toContain(status);
  });
});
