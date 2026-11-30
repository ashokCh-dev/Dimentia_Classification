# Demo Script (about 10–12 minutes)

Run everything from the repository folder. Open **two terminals**: terminal A in the repo root, terminal B in `e2e/`.

## 0. Before the demo (5 min earlier)
```bash
scripts/start-stack.sh                        # PostgreSQL :5433, backend :8000, frontend :5173
curl -s localhost:8000/health                 # must say "healthy" and "nlp_models":"loaded"
```
Open http://localhost:5173 in Chrome. Close other heavy apps, because the tests open real browser windows.

Note: a **failing** test waits about 10 seconds before it gives up (Playwright keeps retrying the check). Use that pause to explain the bug.

Tip: if the demo machine has no network or Docker trouble, show the saved HTML report instead (step 7) and the screenshots in the report PDF.

---

## 1. The app (2 min) – "what we tested"
In the browser:
1. **Register** a new doctor → you land on the Dashboard.
2. **Patients** → **Add Patient** (first name, last name, date of birth, gender) → **Create**.
3. **Edit** the patient (change last name) → **Save**.
4. **Assess** → **Begin Assessment** → type a description of the picture → **Submit**. A risk level appears.
5. **History** → the saved analysis is listed.

Show that it really reached the database (terminal A):
```bash
docker exec cognicare-pg psql -U cognicare -c "select patient_id, first_name, last_name, updated_at from patients order by id desc limit 3;"
docker exec cognicare-pg psql -U cognicare -c "select analysis_id, risk_level, word_count from nlp_analyses order by id desc limit 3;"
```
Say: *"Our tests check the screen, and they also read these tables after every action."*

## 2. The architecture (1 min)
Open the report PDF, page 1 (Figure 1): React UI → FastAPI server (JWT login) → PostgreSQL, with Playwright, Newman and the database check underneath.

## 3. A positive end-to-end test, slowed down (1.5 min)
Terminal B:
```bash
SLOWMO=400 npx playwright test -g "E2E-01" --project=chromium --headed
```
The browser registers, logs out, logs in, adds and edits a patient, runs the assessment, checks the history, and logs in again. Then show the test code: `e2e/tests/workflow.spec.ts`. Point at `db.patientsOfDoctor(...)`, the database check.

## 4. Bypass testing (2 min) – client-side technique 1
```bash
SLOWMO=400 npx playwright test -g "BYP-07|BYP-09" --project=chromium --headed
```
Say: *"The form is filled with valid data, so the browser's checks pass. Then `page.route()` changes the request on its way to the server."* Open `e2e/tests/bypass.spec.ts` and show `tamperJson(...)`.
- **BYP-09** (gender "Unknown") → server rejects it with 422 → **test passes**.
- **BYP-07** (first name "   ") → server **accepts** it → **test fails** → this is **BUG-04**.

## 5. Session-data testing (1.5 min) – client-side technique 2
```bash
SLOWMO=400 npx playwright test -g "SES-04|SES-06" --project=chromium --headed
```
- **SES-04**: a token signed with a wrong key is put in `localStorage` → the app sends us to Login → **passes**.
- **SES-06**: a token signed with the key **committed in the repo** → we see another doctor's patient "Secret Record" → **fails** → **BUG-01 (critical)**.
Show `e2e/support/jwt.ts` (how the token is built) and `e2e/tests/session.spec.ts`.

## 6. Network failure (1 min)
```bash
SLOWMO=400 npx playwright test -g "NET-04|NET-08" --project=chromium --headed
```
- **NET-04**: the save request is blocked → error shown, nothing saved; after the network comes back, Save works → **passes**.
- **NET-08**: analysis server blocked → the app shows a **made-up result** → **fails** → **BUG-08**.

## 7. All tests and reports (2 min)
**Playwright UI mode** lets you browse every test, run any one, and watch it step by step with a timeline:
```bash
npx playwright test --ui
```
**HTML report of the full 3-browser run**, with screenshots, video and trace for each failure:
```bash
npx playwright show-report playwright-report/host      # Chromium + Firefox
npx playwright show-report playwright-report/webkit    # WebKit
```
(If a report folder is missing on a fresh clone, run the suite first: `RUN_NAME=host npx playwright test --project=chromium --project=firefox`, which takes about 11 min. Do this **before** the demo, not during it.)

**API tests** (about 2 seconds):
```bash
npm run test:api
```
Point out the 3 red failures at the end, BUG-05 and BUG-17.

**Code coverage**: open `e2e/coverage/index.html` in a browser (83 % of statements).

## 8. Wrap-up (30 s)
Open the report PDF, Section 6: 104 tests × 3 browsers, 83 pass and 21 fail on each, and every failure is a real bug. Then Section 7: 20 bugs, including 2 critical ones.

---

## Likely questions and short answers
| Question | Answer |
|---|---|
| Why Playwright? | One API for Chromium, Firefox and WebKit, plus built-in request interception (`page.route`) for bypass and network tests, an offline mode and a fake clock. |
| What is bypass testing? | Skipping the browser's own checks and sending invalid data straight to the server, to see whether the server checks it again. |
| What is session-data testing? | Changing the login data stored in the browser (delete, corrupt, expire, forge the token) and checking that the app and server refuse it. |
| How do you know data was saved? | Each test reads PostgreSQL directly with the `pg` library after the UI action (`e2e/support/db.ts`). |
| How do you test voice input? | A fake `SpeechRecognition` is injected into the page and "speaks" scripted words (`e2e/support/fakeSpeech.ts`). |
| Why do some tests fail? | They found real bugs. Each failing test is linked to a bug report in `docs/BUG_REPORTS.md`. |
| Do tests depend on each other? | No. Each test creates its own new user and data through the API (`e2e/support/fixtures.ts`). |
| How do you run on WebKit? | In the official Playwright Docker image (`scripts/test-webkit-docker.sh`), because it already has WebKit's system libraries. |
