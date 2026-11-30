<div class="titleblock">

# End-to-End Testing of CogniCare

**CSE731 Software Testing – Final Project, Term I (2026-27), IIIT Bangalore**

| Roll number | Name |
|---|---|
| ROLL_NO_1 | NAME_1 |
| ROLL_NO_2 | NAME_2 |

**Repository:** REPO_LINK

</div>

## 1. The application

**CogniCare** is a web app that helps doctors screen patients for early signs of dementia. A doctor registers, logs in, adds and edits patients, and runs brain tests with them: Memory Recall, Verbal Fluency, Trail Making, Stroop Color, Cookie Theft picture description (analysed by a machine-learning model), and a battery that combines all five into one score. Our team built the app in an earlier course; for this project we added a **Patients page** (add/edit/list patients and their saved analyses), so that the app has screens that add and edit database records.

**Summary of results:** SUMMARY_SENTENCE

## 2. Architecture

<figure>
<img src="architecture.svg" alt="Architecture diagram"/>
<figcaption>Figure 1 – CogniCare architecture (top) and test tools (bottom)</figcaption>
</figure>

| Layer | Technology | Role |
|---|---|---|
| Web UI | React 18 + TypeScript (Vite), React Router, shadcn/ui | All screens. Stores the login token (JWT) in `localStorage` and sends it with each request. |
| Application server | FastAPI (Python 3.11) | REST API: `/auth/*` (register, login → JWT, profile), `/patients`, `/assessments`, `/progress`, `/nlp/*` (speech analysis with spaCy + scikit-learn). Passwords hashed with bcrypt. |
| Database server | PostgreSQL 16 (Docker), via SQLAlchemy | Tables `users`, `patients` (owned by a doctor), `nlp_analyses`, `assessments`. |

## 3. Testing problems considered

| # | Problem | Our approach |
|---|---|---|
| 1 | **Registration / login** must work and protect every page. | UI tests for register, login, logout, session reload; every protected page opened without a session. |
| 2 | **Adding and editing records** must really change the database. | After each UI action the test reads **PostgreSQL directly** and checks the row (or checks that **no** row was written). |
| 3 | **Critical workflow** across the app. | One test runs register → logout → login → add patient → edit → assessment → history → re-login. |
| 4 | **Form validation** (negative and boundary values). | Empty fields, too short/long values, bad formats, future dates. |
| 5 | **Client-side checks can be skipped.** | **Bypass testing:** fill the form with valid data, then change the request on its way out with Playwright `page.route()`, and check that the server still rejects it and nothing is saved. Also send requests the UI never sends (e.g. another doctor's patient ID) with the user's own token. |
| 6 | **Unauthorized access / session tampering.** | **Session-data testing:** delete, corrupt, expire or forge the JWT in `localStorage`; edit the stored user data; reuse a token after logout; log out in one tab and act in another. |
| 7 | **Network failures.** | `route.abort()` (server unreachable), `route.fulfill(500/503)` (server errors), `context.setOffline()` (no network), delayed responses (slow server). The app must show an error, not save half-data, not invent data, and recover. |
| 8 | **Voice-only tests and long timers.** | A fake speech recogniser injected into the page "speaks" scripted words; Playwright's fake clock skips the 1.5 s pauses in Stroop. |
| 9 | **Tests must be independent.** | Every test creates its own user and data through the API. |

## 4. Choice of tools and browser compatibility

| Need | Tool | Why |
|---|---|---|
| Browser automation | **Playwright 1.49** (TypeScript) | One API for **Chromium, Firefox and WebKit**; built-in request interception (needed for bypass and network-failure tests), offline mode, fake clock, auto-waiting, and screenshots/videos/traces as bug evidence. Cypress has no real WebKit support and Selenium needs separate drivers and has no built-in interception. |
| API testing | **Postman + Newman** | Collection can be used by hand in Postman and run from the command line with Newman. |
| Database checks | **node-postgres (`pg`)** | Reads tables directly from the tests. |
| Code coverage | **Istanbul + nyc** | Measures how much frontend code the tests execute. |

**Browser compatibility.** The whole suite ran on three engines: **Chromium 131** (Chrome/Edge), **Firefox 132** and **WebKit 18.2** (Safari; run in the official Playwright Docker image). All three gave **identical results**, so no bug is browser-specific. One compatibility issue exists in the app itself: Memory and Verbal Fluency accept answers only through the Web Speech API, which Firefox does not support, and there is no typed alternative (BUG-18). Our tests use a fake speech recogniser, so these tests still run on all three browsers.

## 5. Test cases

TEST_COUNT_SENTENCE Full steps and expected results for each case are in `docs/TEST_PLAN.md` in the repository. ✔ = passed, ✘ = failed (the app did not behave as expected; see the bug).

TEST_LIST

**API test cases (Postman/Newman):** API_SENTENCE

## 6. Test execution summary

RESULTS_BY_BROWSER

RESULTS_BY_AREA

**Code coverage:** COVERAGE_LINE

## 7. Bug reports

Environment: Ubuntu 24.04 (WSL2), Node 24, Python 3.11, PostgreSQL 16, Playwright 1.49 (Chromium 131, Firefox 132, WebKit 18.2), Newman 6.2. Severity: **Critical** = security hole; **Major** = wrong results or a main feature misbehaves; **Minor** = small functional/usability problem; **Trivial** = cosmetic. Full reports with step-by-step reproduction are in `docs/BUG_REPORTS.md`; screenshots, videos and traces are saved by Playwright for each failed test.

| ID | Bug | Sev. | Found by | Steps → expected vs. actual | Cause |
|---|---|---|---|---|---|
| BUG&#8209;01 | Secret key in repo lets anyone log in as any user | Critical | SES&#8209;06 | Sign a JWT for another doctor with `SECRET_KEY` from `backend/.env` → should be rejected; **attacker sees the victim's patients** | `.env` committed; `auth.py:17` uses it |
| BUG&#8209;02 | Anyone can register as Administrator | Critical | BYP&#8209;06 | Register with Role = Administrator → should be refused; **account saved with role admin** | role offered in public form; `schemas.py:38` accepts it |
| BUG&#8209;03 | Server does not check password strength / username characters | Major | BYP&#8209;02, 03 | Send `password:"password"` or `username:"<b>evil</b>"` → 422 expected; **201, user saved** | rules only in `Register.tsx` |
| BUG&#8209;04 | Server saves invalid patients | Major | BYP&#8209;07, 08, 10 | Send blank name, DOB 2099, phone "call me maybe" → 422 expected; **201, saved** | no such rules in `schemas.py:67–71` |
| BUG&#8209;05 | Analysis returns 500 instead of 404 | Major | BYP&#8209;14, 15, API&#8209;23 | `POST /nlp/analyze` with unknown/other doctor's patient → 404 expected; **500 "Error processing text"** | `except Exception` (`main.py:331`) swallows the 404 |
| BUG&#8209;06 | "Wrong password" message never shown | Major | AUTH&#8209;05, 06 | Log in with a wrong password → message expected; **page reloads, no message** | global 401 handler reloads `/login` (`AuthContext.tsx:233`) |
| BUG&#8209;07 | App jumps back to Dashboard after login | Major | AUTH&#8209;10 | Log in, open Patients at once → stay expected; **pulled back to Dashboard after 1.5 s** | uncancelled `setTimeout` (`Login.tsx:88`, `Register.tsx:135`) |
| BUG&#8209;08 | Fake results when server is down | Major | NET&#8209;08 | Cookie Theft with server unreachable → error expected; **random risk level shown** | mock result with `Math.random()` (`CookieTheftAssessment.tsx:297`) |
| BUG&#8209;09 | Logout does not cancel the token | Major | SES&#8209;09 | Reuse token after logout → 401 expected; **200** | no server-side logout |
| BUG&#8209;10 | Stroop ignores the last mistake | Major | STR&#8209;02 | Last answer wrong → 1 error / 95 % expected; **0 errors / 100 %** | scores computed from stale state (`StroopColorAssessment.tsx:157`) |
| BUG&#8209;11 | Verbal Fluency counts wrong-letter words | Major | VF&#8209;02 | Letter F: "fish table fox chair" → 2 expected; **4** | `validWords = wordCounts.size` (`VerbalFluencyAssessment.tsx:311`) |
| BUG&#8209;12 | Cookie Theft scores 0 in the battery | Major | CMP&#8209;02 | Full description → score > 0 expected; **0** | reads `informationUnits`, which the API never returns |
| BUG&#8209;13 | Perfect memory rated below average | Major | CMP&#8209;03 | 10/10 words → z ≥ 0 expected; **z = −0.89** | norm mean 12.5 > list size 10 (`ComprehensiveAssessment.tsx:18`) |
| BUG&#8209;14 | Not returned to the requested page after login | Minor | AUTH&#8209;09 | Open /patients logged out, log in → /patients expected; **/dashboard** | `Login.tsx` ignores `state.from` |
| BUG&#8209;15 | Short server error logs the user out | Minor | NET&#8209;11 | `/auth/me` returns 503 on reload → stay logged in expected; **logged out** | token deleted on any error (`AuthContext.tsx:74`) |
| BUG&#8209;16 | Logout in one tab, other tab still works | Minor | SES&#8209;08 | Log out in tab A, add patient in tab B → refused expected; **saved** | token kept in memory; no `storage` listener |
| BUG&#8209;17 | Completed assessment has no completion time | Minor | API&#8209;26, 30 | Save assessment with status completed → `completed_at` set expected; **null** (progress dates null) | `main.py:394` never sets it |
| BUG&#8209;18 | Memory/Verbal Fluency unusable in Firefox | Minor | audit, MEM&#8209;04 | Use these tests in Firefox → usable expected; **"only works in Chrome/Edge"** | speech-only input, no typed option |
| BUG&#8209;19 | Small UI issues | Trivial | audit | "Settings" menu does nothing; dashboard numbers hard-coded; typo "Assesment" | `Dashboard.tsx:155`, `ComprehensiveAssessment.tsx:292` |
| BUG&#8209;20 | `requirements.txt` unreadable by pip | Minor | setup | `pip install -r` → installs expected; **fails** | file saved as UTF-16 |

EVIDENCE_FIGURES

## 8. Repository, installation and running the tests

**Repository:** REPO_LINK — contains the application (`frontend/`, `backend/`), the Playwright tests (`e2e/tests/`, page objects in `e2e/pages/`, helpers in `e2e/support/`), the Postman collection (`backend/tests/CogniCare_API.postman_collection.json`), the test plan and bug reports (`docs/`), and `TESTING.md` with full instructions.

```bash
# install (Python 3.11, Node 18+, Docker)
conda create -y -p .venv python=3.11 && .venv/bin/pip install -r backend/requirements.txt
(cd frontend && npm install) && (cd e2e && npm install && npx playwright install chromium firefox)
# start PostgreSQL + backend + frontend
scripts/start-stack.sh
# run the tests (from e2e/)
npx playwright test --project=chromium --project=firefox   # UI tests
../scripts/test-webkit-docker.sh                           # UI tests on WebKit (Docker)
npm run test:api                                           # Postman collection via Newman
npx playwright show-report playwright-report/local         # HTML report
```
