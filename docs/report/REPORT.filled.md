<div class="titleblock">

# End-to-End Testing of CogniCare

**CSE731 Software Testing – Final Project, Term I (2026-27), IIIT Bangalore**

| Roll number | Name |
|---|---|
| ROLL_NO_1 | NAME_1 |
| ROLL_NO_2 | NAME_2 |

**Repository:** https://github.com/ashokCh-dev/Dimentia_Classification/tree/e2e-testing

</div>

## 1. The application

**CogniCare** is a web app that helps doctors screen patients for early signs of dementia. A doctor registers, logs in, adds and edits patients, and runs brain tests with them: Memory Recall, Verbal Fluency, Trail Making, Stroop Color, Cookie Theft picture description (analysed by a machine-learning model), and a battery that combines all five into one score. Our team built the app in an earlier course; for this project we added a **Patients page** (add/edit/list patients and their saved analyses), so that the app has screens that add and edit database records.

**Summary of results:** We automated **104 UI test cases** in Playwright and ran each on **Chromium, Firefox and WebKit** (312 runs), plus **36 API requests (68 checks)** in Postman/Newman. **83 of 104 UI tests pass on every browser (79.8 %)** and **65 of 68 API checks pass (95.6 %)**. All failures are real bugs in the application: we report **20 bugs**, including two critical security problems (anyone can log in as any doctor; anyone can register as administrator).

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

We automated **104 UI test cases**, each run on 3 browsers (312 runs), and **36 API requests**. Full steps and expected results for each case are in `docs/TEST_PLAN.md` in the repository. ✔ = passed, ✘ = failed (the app did not behave as expected; see the bug).

<div class="compact">

| ID | Test case | Chr. | Ffx. | WbK. | Bug |
|---|---|---|---|---|---|
| | **Authentication** (10) | | | | |
| AUTH&#8209;01 | register with valid data creates a hashed user row | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| AUTH&#8209;02 | duplicate username is rejected | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| AUTH&#8209;03 | duplicate email is rejected | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| AUTH&#8209;04 | login with valid credentials stores a working token | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| AUTH&#8209;05 | wrong password shows an error and stores no token | <span class="fail">✘</span> | <span class="fail">✘</span> | <span class="fail">✘</span> | BUG&#8209;06 |
| AUTH&#8209;06 | unknown user gets the same generic error | <span class="fail">✘</span> | <span class="fail">✘</span> | <span class="fail">✘</span> | BUG&#8209;06 |
| AUTH&#8209;07 | logout clears the session and protects routes again | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| AUTH&#8209;08 | session survives a page reload | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| AUTH&#8209;09 | after login the user returns to the page they requested | <span class="fail">✘</span> | <span class="fail">✘</span> | <span class="fail">✘</span> | BUG&#8209;14 |
| AUTH&#8209;10 | navigating right after login is not overridden by a stale redirect | <span class="fail">✘</span> | <span class="fail">✘</span> | <span class="fail">✘</span> | BUG&#8209;07 |
| | **Form validation** (13) | | | | |
| VAL&#8209;01 | register with all fields empty shows required errors and sends nothing | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| VAL&#8209;02 | username length boundary (2 rejected, 3 accepted) | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| VAL&#8209;03 | username with illegal characters | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| VAL&#8209;04 | invalid email format | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| VAL&#8209;05 | password length boundary (7 rejected, 8 accepted) | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| VAL&#8209;06 | password without uppercase is rejected | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| VAL&#8209;07 | password confirmation mismatch | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| VAL&#8209;08 | login with empty fields sends nothing | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| VAL&#8209;13 | a field error clears when the user types | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| VAL&#8209;09 | required patient fields | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| VAL&#8209;10 | date of birth in the future | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| VAL&#8209;11 | invalid email and phone | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| VAL&#8209;12 | name input is limited to 50 characters | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| | **Patient records** (9) | | | | |
| PAT&#8209;01 | add a patient with required fields | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| PAT&#8209;02 | add a patient with every field | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| PAT&#8209;03 | edit a patient updates the DB | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| PAT&#8209;04 | cancelling an edit changes nothing | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| PAT&#8209;05 | clearing an optional field stores NULL | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| PAT&#8209;06 | patients persist across logout and login | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| PAT&#8209;07 | a doctor cannot see another doctor's patients | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| PAT&#8209;08 | empty state for a new doctor | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| PAT&#8209;09 | HTML in a name is rendered as text, not executed | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| | **Cookie Theft workflow** (11) | | | | |
| ASM&#8209;01 | analysis is saved to the selected patient | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| ASM&#8209;02 | saved analysis appears in the patient history | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| ASM&#8209;03 | demo mode (no patient) shows a result but writes nothing | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| ASM&#8209;04 | description shorter than the server minimum is rejected cleanly | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| ASM&#8209;05 | dashboard card "Complete Assessment Battery" opens and starts | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| ASM&#8209;05 | dashboard card "Memory Recall Test" opens and starts | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| ASM&#8209;05 | dashboard card "Cookie Theft Picture" opens and starts | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| ASM&#8209;05 | dashboard card "Verbal Fluency Test" opens and starts | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| ASM&#8209;05 | dashboard card "Trail Making Test" opens and starts | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| ASM&#8209;05 | dashboard card "Stroop Color Test" opens and starts | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| ASM&#8209;06 | Start Over clears the typed description | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| | **End-to-end workflows** (2) | | | | |
| E2E&#8209;01 | clinician lifecycle: register → patient → edit → assess → history → re-login | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| E2E&#8209;02 | two clinicians working at the same time stay isolated | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| | **Bypass testing** (16) | | | | |
| BYP&#8209;01 | server rejects password shorter than 8 chars | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| BYP&#8209;02 | server rejects password without complexity | <span class="fail">✘</span> | <span class="fail">✘</span> | <span class="fail">✘</span> | BUG&#8209;03 |
| BYP&#8209;03 | server rejects username with HTML characters | <span class="fail">✘</span> | <span class="fail">✘</span> | <span class="fail">✘</span> | BUG&#8209;03 |
| BYP&#8209;04 | server rejects malformed email | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| BYP&#8209;05 | server rejects role outside the dropdown | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| BYP&#8209;06 | self-registration must not grant the admin role | <span class="fail">✘</span> | <span class="fail">✘</span> | <span class="fail">✘</span> | BUG&#8209;02 |
| BYP&#8209;07 | server rejects blank (whitespace) first name | <span class="fail">✘</span> | <span class="fail">✘</span> | <span class="fail">✘</span> | BUG&#8209;04 |
| BYP&#8209;08 | server rejects date of birth in the future | <span class="fail">✘</span> | <span class="fail">✘</span> | <span class="fail">✘</span> | BUG&#8209;04 |
| BYP&#8209;09 | server rejects gender outside the dropdown | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| BYP&#8209;10 | server rejects non-numeric phone number | <span class="fail">✘</span> | <span class="fail">✘</span> | <span class="fail">✘</span> | BUG&#8209;04 |
| BYP&#8209;11 | server rejects first name longer than 50 chars | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| BYP&#8209;12 | injected doctor_id is ignored; owner comes from the token | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| BYP&#8209;13 | cannot edit another doctor's patient by ID | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| BYP&#8209;14 | cannot attach an analysis to another doctor's patient | <span class="fail">✘</span> | <span class="fail">✘</span> | <span class="fail">✘</span> | BUG&#8209;05 |
| BYP&#8209;15 | analysis for a nonexistent patient returns 404, not a server error | <span class="fail">✘</span> | <span class="fail">✘</span> | <span class="fail">✘</span> | BUG&#8209;05 |
| BYP&#8209;16 | SQL-injection style username is handled safely | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| | **Session-data testing** (17) | | | | |
| SES&#8209;01 | no session → /dashboard redirects to login | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| SES&#8209;01 | no session → /patients redirects to login | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| SES&#8209;01 | no session → /assessment/memory redirects to login | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| SES&#8209;01 | no session → /assessment/cookie-theft redirects to login | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| SES&#8209;01 | no session → /assessment/verbal-fluency redirects to login | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| SES&#8209;01 | no session → /assessment/trail-making redirects to login | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| SES&#8209;01 | no session → /assessment/stroop-color redirects to login | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| SES&#8209;01 | no session → /assessment/comprehensive redirects to login | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| SES&#8209;02 | garbage token is rejected and storage is cleared | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| SES&#8209;03 | unsigned alg=none token for another user is rejected | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| SES&#8209;04 | token signed with the wrong secret is rejected | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| SES&#8209;05 | expired token is rejected | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| SES&#8209;06 | the secret published in the repo must not allow account takeover | <span class="fail">✘</span> | <span class="fail">✘</span> | <span class="fail">✘</span> | BUG&#8209;01 |
| SES&#8209;07 | tampered userData is overridden by the server profile | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| SES&#8209;08 | logout in one tab ends the session in other tabs | <span class="fail">✘</span> | <span class="fail">✘</span> | <span class="fail">✘</span> | BUG&#8209;16 |
| SES&#8209;09 | token is rejected after logout (server-side revocation) | <span class="fail">✘</span> | <span class="fail">✘</span> | <span class="fail">✘</span> | BUG&#8209;09 |
| SES&#8209;10 | swapping in another user's token switches identity and data | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| | **Network failures** (11) | | | | |
| NET&#8209;01 | login while the API is unreachable | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| NET&#8209;02 | registration while the API is unreachable | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| NET&#8209;03 | patient list fails to load, then recovers with Retry | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| NET&#8209;04 | save fails on network error; retry creates exactly one record | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| NET&#8209;05 | server error (500) on save is reported | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| NET&#8209;06 | edit fails on network error; DB keeps old values | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| NET&#8209;07 | analysis (patient mode) fails cleanly on network error | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| NET&#8209;08 | analysis (demo mode) must not show fabricated results when offline | <span class="fail">✘</span> | <span class="fail">✘</span> | <span class="fail">✘</span> | BUG&#8209;08 |
| NET&#8209;09 | offline browser: save fails, then succeeds back online | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| NET&#8209;10 | slow network: Save is disabled while pending, so only one record is created | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| NET&#8209;11 | temporary 503 from /auth/me on reload does not silently log the user out | <span class="fail">✘</span> | <span class="fail">✘</span> | <span class="fail">✘</span> | BUG&#8209;15 |
| | **Memory test** (4) | | | | |
| MEM&#8209;01 | full run scores immediate, counting and delayed recall | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| MEM&#8209;02 | skipping every task shows "Skipped" | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| MEM&#8209;03 | Redo clears a recorded answer | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| MEM&#8209;04 | browser without speech support gets a clear message | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| | **Verbal Fluency test** (3) | | | | |
| VF&#8209;01 | full run counts unique words per round and the total | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| VF&#8209;02 | letter round only counts words that start with that letter | <span class="fail">✘</span> | <span class="fail">✘</span> | <span class="fail">✘</span> | BUG&#8209;11 |
| VF&#8209;03 | browser without speech support gets a clear message | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| | **Trail Making test** (3) | | | | |
| TMT&#8209;01 | completing Part A and Part B in order | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| TMT&#8209;02 | a wrong circle counts as an error | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| TMT&#8209;03 | clicking before pressing Start is refused | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| | **Stroop test** (2) | | | | |
| STR&#8209;01 | all answers correct gives 100 % accuracy | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| STR&#8209;02 | wrong answers are counted, including the very last trial | <span class="fail">✘</span> | <span class="fail">✘</span> | <span class="fail">✘</span> | BUG&#8209;10 |
| | **Assessment battery** (3) | | | | |
| CMP&#8209;01 | battery completes and the composite score matches its parts | <span class="pass">✔</span> | <span class="pass">✔</span> | <span class="pass">✔</span> |  |
| CMP&#8209;02 | Cookie Theft description contributes to the composite score | <span class="fail">✘</span> | <span class="fail">✘</span> | <span class="fail">✘</span> | BUG&#8209;12 |
| CMP&#8209;03 | perfect memory recall is not rated below average | <span class="fail">✘</span> | <span class="fail">✘</span> | <span class="fail">✘</span> | BUG&#8209;13 |

</div>


**API test cases (Postman/Newman):** 36 requests with 68 checks (status codes, response fields, access control): <span class="small">API&#8209;01 Root health check <span class="pass">✔</span> · API&#8209;02 Detailed health <span class="pass">✔</span> · API&#8209;03 Register valid user <span class="pass">✔</span> · API&#8209;04 Register duplicate user <span class="pass">✔</span> · API&#8209;05 Register with short password <span class="pass">✔</span> · API&#8209;06 Register with invalid email <span class="pass">✔</span> · API&#8209;07 Login valid <span class="pass">✔</span> · API&#8209;08 Login wrong password <span class="pass">✔</span> · API&#8209;09 Profile with token <span class="pass">✔</span> · API&#8209;10 Profile without token <span class="pass">✔</span> · API&#8209;11 Profile with forged token <span class="pass">✔</span> · API&#8209;12 Create patient <span class="pass">✔</span> · API&#8209;13 Create patient with missing fields <span class="pass">✔</span> · API&#8209;14 Create patient without token <span class="pass">✔</span> · API&#8209;15 List my patients <span class="pass">✔</span> · API&#8209;16 Get patient by ID <span class="pass">✔</span> · API&#8209;17 Get unknown patient <span class="pass">✔</span> · API&#8209;18 Update patient <span class="pass">✔</span> · API&#8209;19 Update unknown patient <span class="pass">✔</span> · API&#8209;20 Demo analysis <span class="pass">✔</span> · API&#8209;21 Demo analysis with too-short text <span class="pass">✔</span> · API&#8209;22 Analysis saved to patient <span class="pass">✔</span> · API&#8209;23 Analysis for unknown patient <span class="fail">✘</span> (BUG&#8209;05) · API&#8209;24 Analysis without token <span class="pass">✔</span> · API&#8209;25 Patient analysis history <span class="pass">✔</span> · API&#8209;26 Save completed assessment <span class="fail">✘</span> (BUG&#8209;17) · API&#8209;27 List patient assessments <span class="pass">✔</span> · API&#8209;28 Filter assessments by type <span class="pass">✔</span> · API&#8209;29 Assessment for unknown patient <span class="pass">✔</span> · API&#8209;30 Patient progress <span class="fail">✘</span> (BUG&#8209;17) · API&#8209;31 Progress for unknown patient <span class="pass">✔</span> · API&#8209;32 Register second doctor <span class="pass">✔</span> · API&#8209;33 Login second doctor <span class="pass">✔</span> · API&#8209;34 Second doctor cannot read first doctor's patient <span class="pass">✔</span> · API&#8209;35 Second doctor cannot see first doctor's progress <span class="pass">✔</span> · API&#8209;36 Second doctor's patient list is empty <span class="pass">✔</span></span>

## 6. Test execution summary

| Run | Tests | Passed | Failed | Pass rate |
|---|---|---|---|---|
| UI – Chromium | 104 | 83 | 21 | 79.8 % |
| UI – Firefox | 104 | 83 | 21 | 79.8 % |
| UI – WebKit | 104 | 83 | 21 | 79.8 % |
| **UI – all browsers** | **312** | **249** | **63** | **79.8 %** |
| API checks (Newman) | 68 | 65 | 3 | 95.6 % |


<div class="compact">

| Area (same result on each browser) | Tests | Passed | Failed |
|---|---|---|---|
| Authentication | 10 | 6 | 4 |
| Form validation | 13 | 13 | 0 |
| Patient records | 9 | 9 | 0 |
| Cookie Theft workflow | 11 | 11 | 0 |
| End-to-end workflows | 2 | 2 | 0 |
| Bypass testing | 16 | 8 | 8 |
| Session-data testing | 17 | 14 | 3 |
| Network failures | 11 | 9 | 2 |
| Memory test | 4 | 4 | 0 |
| Verbal Fluency test | 3 | 2 | 1 |
| Trail Making test | 3 | 3 | 0 |
| Stroop test | 2 | 1 | 1 |
| Assessment battery | 3 | 1 | 2 |

</div>

The numbers above are the same for each of the three browsers. **Every failed test was checked against its screenshot and is a real defect in the application** (listed in Section 7), not a mistake in the test.

**Code coverage:** measured with Istanbul during a Chromium run, the tests executed **82.97 % of statements, 79.65 % of branches and 83.74 % of lines** of the React code (third-party UI components excluded). The untested parts are mainly microphone-recording code and rare error branches.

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

<div class="figrow"><figure><img src="img/BUG-01.png"/><figcaption>BUG-01: a forged token shows another doctor's patient ("Secret Record").</figcaption></figure><figure><img src="img/BUG-08.png"/><figcaption>BUG-08: server unreachable, yet a made-up risk level is shown.</figcaption></figure></div>

## 8. Repository, installation and running the tests

**Repository:** https://github.com/ashokCh-dev/Dimentia_Classification/tree/e2e-testing — contains the application (`frontend/`, `backend/`), the Playwright tests (`e2e/tests/`, page objects in `e2e/pages/`, helpers in `e2e/support/`), the Postman collection (`backend/tests/CogniCare_API.postman_collection.json`), the test plan and bug reports (`docs/`), and `TESTING.md` with full instructions.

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
