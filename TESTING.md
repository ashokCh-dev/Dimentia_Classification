# Testing CogniCare – Setup and How-To

This guide shows how to install the app and run all the tests.

## 1. What you need
- Linux, macOS or WSL2
- Docker (for PostgreSQL, and for the WebKit tests)
- Node.js 18 or newer
- Conda or another way to get **Python 3.11** (the pinned ML libraries do not install on 3.12+)

## 2. Install (one time)
```bash
# Backend (FastAPI + ML models)
conda create -y -p .venv python=3.11
.venv/bin/pip install -r backend/requirements.txt

# Frontend (React + Vite)
cd frontend && npm install && cd ..

# Tests (Playwright + Newman)
cd e2e && npm install && npx playwright install chromium firefox && cd ..
```

## 3. Start the app
```bash
scripts/start-stack.sh     # PostgreSQL :5433, backend :8000, frontend :5173
scripts/stop-stack.sh      # stop everything
```
Open http://localhost:5173 and register an account.

## 4. Run the tests
All commands are run from the `e2e/` folder.

| What | Command |
|------|---------|
| All UI tests, Chromium | `npm run test:chromium` |
| All UI tests, Firefox | `npm run test:firefox` |
| All UI tests, WebKit (Safari engine, runs in Docker) | `../scripts/test-webkit-docker.sh` |
| One file / one test | `npx playwright test tests/patients.spec.ts` / `npx playwright test -g "PAT-03"` |
| Watch the browser while testing | add `--headed` (or `--ui` for Playwright's UI mode) |
| User-session replay tests (no browser) | `npm run test:sessions` |
| Record new user sessions (scripted, or `--manual` to click yourself) | `npm run record:sessions` |
| API tests (Postman collection via Newman) | `npm run test:api` |
| Code coverage | start the frontend with `VITE_COVERAGE=true`, then `npm run coverage` |
| Open the last HTML report | `npx playwright show-report playwright-report/local` |

## 5. Where things are
```
e2e/
  playwright.config.ts     browsers, reports, timeouts
  global-setup.ts          checks the app is up before testing
  support/
    api.ts                 creates users/patients through the API (fast test setup)
    db.ts                  reads PostgreSQL to check that data was really saved
    fixtures.ts            gives each test a fresh logged-in user + page objects
    fakeSpeech.ts          fake microphone/speech recognition for voice tests
    sessionReplay.ts       replays recorded user sessions against the server
    jwt.ts                 builds tokens for the session-tampering tests
  pages/                   page objects (Login, Register, Dashboard, Patients, CookieTheft)
  tests/                   the test files (one per area, IDs match docs/TEST_PLAN.md)
  user-sessions/           recorded user sessions (JSON) and the recorder record.mjs
  api/build_collection.py  generates the Postman collection
backend/tests/CogniCare_API.postman_collection.json
docs/TEST_PLAN.md          every test case with expected results
docs/BUG_REPORTS.md        every bug found
```

## 6. How one test works (PAT-03 – edit a patient)
```ts
test('PAT-03 edit a patient updates the DB', async ({ authedPage, patientsPage, api, user, db }) => {
  const p = await api.createPatient(user.token, { first_name: 'Old', last_name: 'Name' }); // 1. set up data via API
  await patientsPage.goto();                                                               // 2. open the page
  await patientsPage.editPatient(p.patient_id, { last_name: 'Changed' });                  // 3. act like a user
  await expect(patientsPage.row(p.patient_id).getByTestId('patient-name'))
    .toHaveText('Old Changed');                                                            // 4. check the screen
  expect((await db.patientByCode(p.patient_id)).last_name).toBe('Changed');                // 5. check the database
});
```
- `authedPage` is a browser page that is already logged in as a brand-new user, so tests never share data.
- To add a test, copy one from the same file, give it the next ID, and add a row to `docs/TEST_PLAN.md`.
