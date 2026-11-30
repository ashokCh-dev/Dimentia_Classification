# CogniCare – End-to-End Test Plan (CSE731 Final Project)

## 1. Scope

**System under test:** CogniCare, a web app that helps clinicians screen for dementia.
- **UI:** React 18 + Vite (TypeScript, shadcn/ui), served at `http://localhost:5173`.
- **Application server:** FastAPI (Python 3.11) at `http://localhost:8000`. Login uses OAuth2 password flow and issues a JWT (HS256, 24 h). An NLP model (spaCy + scikit-learn) does the speech analysis.
- **Database:** PostgreSQL 16 (Docker, port 5433), accessed through SQLAlchemy 2.0.

**In scope:**
- user registration and authentication;
- patient records (create, edit, list, per-doctor isolation);
- the Cookie-Theft speech assessment, saved to a patient record;
- access control, session handling and client-side validation;
- behaviour under network failure;
- cross-browser behaviour.

**Out of scope:**
- the clinical accuracy of the ML model;
- real microphone/audio capture (speech is simulated with a test double);
- load and performance testing.

## 2. Test approach

| Level | Tool | What it checks |
|-------|------|----------------|
| E2E UI workflows | Playwright 1.49 (TypeScript) | Real browser flows; each DB-changing step is checked by querying PostgreSQL directly with the `pg` driver |
| Client-side negative tests | Playwright (`page.route`, `page.request`, `context.setOffline`, `localStorage` manipulation) | Bypass testing, session tampering (unauthorized access), network-failure injection, operational transitions |
| User-session based testing | Recorded browser sessions replayed with Playwright's `APIRequestContext` | Replies match the recorded ones; mutated sessions are refused or handled |
| API | Postman collection run with Newman | Status codes, schemas and auth on every endpoint |
| Cross-browser | Playwright projects: Chromium, Firefox, WebKit (WebKit runs in the official Playwright Docker image) | Same suite on 3 engines |
| Code coverage | Istanbul (`vite-plugin-istanbul`) + `nyc` | How much of the frontend source the E2E suite executes |

### 2.1 Client-side testing techniques
The project asks for one client-side technique (bypass or session-data based). Following the course slides, we applied both: **bypass testing** and **user-session based testing** (inputs generated from recorded user-session data).

**Bypass testing** (Offutt et al.): a web app must not rely on client-side checks, because a user can always go around the browser. For each client-side rule (HTML attribute, JS validator, dropdown or hidden option), the test sends a request that breaks the rule and records what happens. It is implemented two ways:
1. **Request tampering in the browser.** Fill the form with valid data so client checks pass, then use `page.route()` to rewrite the outgoing request body with invalid values.
2. **Direct requests using the browser session.** Take the JWT from `localStorage` and send the crafted request with `page.request`.

Each test observes three things: the HTTP status, the message the UI shows, and **whether the database changed**. The expected result is that the server rejects the input (400/422) and the DB is unchanged. The values follow the course's rule lists: values outside dropdowns and radio choices, strings longer than allowed, hidden/hard-coded fields, values the JavaScript flags as errors, a changed transfer mode (GET/DELETE), and the security characters (empty string, quotes, comma, `&`, `<` `>`, `../`, leading `/` or `.`, newline, NUL, characters 254 and 255).

The server's responses are grouped with the course categories: **valid response** (rejected with a message, or the input is ignored or stored safely), **fault and failure** (server error), and **exposure** (invalid input accepted and stored).

**User-session based testing:** real browser sessions were recorded with `e2e/user-sessions/record.mjs` (every request and the server's reply): a new doctor (register, add and edit a patient, Cookie Theft, history), the same doctor returning, and a second doctor who mistypes the password. `e2e/tests/user-session-replay.spec.ts` replays them against the server, mapping the values that change between runs (usernames, patient IDs, tokens). Sessions are replayed unchanged, in sequence, interleaved with another user's session, and mutated (another user's token, no token, requests out of order, invalid values). The oracle is that replayed replies match the recorded ones and the database is correct.

**Session tampering (unauthorized access):** the app keeps its login in `localStorage` (`authToken`, `userData`) and in an axios default header. These tests delete, corrupt, forge, expire and reuse that data. They check that protected pages and APIs refuse access, and that the UI trusts the server over the client-side copy.

**Network-failure injection:**
- `route.abort()` simulates a connection being refused or reset;
- `route.fulfill({status: 500/503})` simulates server errors;
- `context.setOffline(true)` simulates losing the network;
- a delayed `route.continue()` simulates a slow network.

The app must show a clear error, must not show fabricated data, must not corrupt the DB, and must recover once the network is back.

### 2.2 Test data and isolation
- Each test creates its own user (`u<timestamp><random>`) through the API, so tests are independent and can be repeated.
- DB checks run SQL against PostgreSQL, e.g. `SELECT … FROM patients WHERE doctor_id = …`.
- Login through the UI is tested once in AUTH. Other tests seed the session in `localStorage` to save time and to avoid BUG-07 (stale redirect).

### 2.3 Entry / exit criteria
- **Entry:** the backend `/health` reports `healthy` with `nlp_models: loaded`; the frontend is reachable; the DB accepts connections.
- **Exit:** every planned case has run on all 3 browsers; every failure is triaged as a product bug (with a bug report), a known limitation, or a test defect (fixed).

## 3. Test case catalogue

Priority: **H** = critical workflow or security, **M** = important, **L** = cosmetic or minor.
Technique: **FN** = functional, **BV** = boundary value, **EP** = equivalence partition, **BYP** = bypass, **SES** = session tampering, **OPT** = operational transition, **USR** = user-session replay, **NET** = network-failure.

### 3.1 Authentication (AUTH) – `tests/auth.spec.ts`
| ID | Title | Tech | Pri | Steps | Expected result |
|----|-------|------|-----|-------|-----------------|
| AUTH-01 | Register with valid data | FN | H | /register → fill all fields → submit | Redirected to /dashboard with the name in the welcome text; a `users` row exists with a bcrypt hash (not the plain password) and role `doctor` |
| AUTH-02 | Register with a duplicate username | EP | H | Register user X; register again with the same username and a new email | Error "Username or email already exists" shown; still on /register; only 1 DB row |
| AUTH-03 | Register with a duplicate email | EP | M | As above, same email and new username | Same error; no new row |
| AUTH-04 | Login with valid credentials | FN | H | /login → valid user → submit | Redirected to /dashboard; `authToken` in localStorage; `GET /auth/me` returns 200 |
| AUTH-05 | Login with a wrong password | EP | H | Existing username, wrong password | "Invalid username or password" stays visible; no token stored |
| AUTH-06 | Login with an unknown user | EP | M | Random username | Same message as AUTH-05 (no user enumeration) |
| AUTH-07 | Logout | FN | H | Login → user menu → Log out | Redirected to /login; localStorage cleared; /patients redirects to /login |
| AUTH-08 | Session survives a page reload | SES | M | Login → reload /patients | Still on /patients and authenticated |
| AUTH-09 | Return to the requested page after login | FN | L | Open /patients while logged out → redirected to login → log in | Lands on /patients (the `from` state that ProtectedRoute passes) |
| AUTH-10 | Quick navigation right after login | FN | M | Login → open Patients within 1 s → wait 2 s | Stays on /patients (catches BUG-07) |

### 3.2 Client-side form validation (VAL) – `tests/validation.spec.ts`
| ID | Title | Tech | Pri | Input | Expected result |
|----|-------|------|-----|-------|-----------------|
| VAL-01 | Register: all fields empty | EP | M | submit empty | Required-field errors for username, email, full name, password and confirm; no request sent |
| VAL-02 | Register: username boundary | BV | M | `ab` (2) vs `abc` (3) | 2 chars → "at least 3 characters"; 3 chars → accepted |
| VAL-03 | Register: username characters | EP | L | `bad user!` | "letters, numbers, and underscores" error |
| VAL-04 | Register: invalid email | EP | M | `foo@bar` | "valid email" error |
| VAL-05 | Register: password boundary | BV | M | 7 chars vs 8 chars | 7 → "at least 8"; 8 (with complexity) → accepted |
| VAL-06 | Register: password complexity | EP | M | `password1` | uppercase/lowercase/number error |
| VAL-07 | Register: passwords don't match | EP | M | confirm differs | "Passwords do not match" |
| VAL-08 | Login: empty fields | EP | L | submit empty | Required errors; no request to `/auth/token` |
| VAL-09 | Patient: required fields | EP | H | submit empty form | Errors for first name, last name, DOB, gender; no POST sent |
| VAL-10 | Patient: future date of birth | BV | M | DOB = tomorrow | "cannot be in the future" |
| VAL-11 | Patient: invalid email / phone | EP | M | `x@y`, `abc` | Field errors shown |
| VAL-12 | Patient: name length limit | BV | L | type 60 chars | Input stops at 50 (`maxLength`) |
| VAL-13 | Error clears when the user types | FN | L | trigger error → type | Field error disappears |

### 3.3 Patient records – DB updates (PAT) – `tests/patients.spec.ts`
| ID | Title | Tech | Pri | Steps | Expected result |
|----|-------|------|-----|-------|-----------------|
| PAT-01 | Add a patient (required fields) | FN | H | Patients → Add → fill required → Create | Toast "Patient added"; row shown; DB row with `doctor_id` = current user and the next `patient_id` (Pnnn) |
| PAT-02 | Add a patient (all fields) | FN | H | fill every field | Every value saved exactly in the DB |
| PAT-03 | Edit a patient | FN | H | Edit → change last name and email → Save | Table updated; DB values changed; `updated_at` > `created_at` |
| PAT-04 | Cancel an edit | FN | M | Edit → change → Cancel | Table and DB unchanged |
| PAT-05 | Clear an optional field when editing | EP | M | Edit → clear email → Save | DB `email IS NULL` |
| PAT-06 | Data persists across sessions | FN | H | Add → logout → login | Patient still listed |
| PAT-07 | Doctors can't see each other's patients | FN | H | Doctor A adds P; Doctor B opens Patients | B's list is empty |
| PAT-08 | Empty state | FN | L | new user → Patients | "No patients yet" message |
| PAT-09 | HTML/script in a name is shown as text | BYP | M | first name `<img src=x onerror=alert(1)>` | Shown literally; no dialog/script runs |

### 3.4 Assessment workflow (ASM) – `tests/assessment.spec.ts`
| ID | Title | Tech | Pri | Steps | Expected result |
|----|-------|------|-----|-------|-----------------|
| ASM-01 | Cookie-Theft analysis saved to a patient | FN | H | Patients → Assess → Begin → type description → Submit | Result with risk level; `nlp_analyses` row with this `patient_id` and the same word count |
| ASM-02 | Analysis appears in patient history | FN | H | after ASM-01 → History | Item with the same analysis ID and risk |
| ASM-03 | Demo mode (no patient) writes nothing | FN | M | Dashboard → Cookie Theft card → submit | Result shown; `nlp_analyses` count unchanged |
| ASM-04 | Description shorter than the server minimum (10 chars) | BV | M | type `short` (5 chars) on a patient analysis | Clear error; no DB row |
| ASM-05 | Every dashboard assessment card opens | FN | M | click each of the 6 cards → Start/Begin | Correct route; next step renders; no JS errors |
| ASM-06 | Start Over clears the description | FN | L | type → Start Over | Back to instructions; transcript empty |

### 3.5 End-to-end critical workflow (E2E) – `tests/workflow.spec.ts`
| ID | Title | Pri | Steps | Expected result |
|----|-------|-----|-------|-----------------|
| E2E-01 | Clinician lifecycle | H | Register → logout → login → add patient → edit patient → run Cookie Theft → view history → logout → login → verify | Every step succeeds; DB holds 1 user, 1 patient (edited values) and 1 analysis linked to it |
| E2E-02 | Two clinicians in parallel | H | Two browser contexts, each with its own user and patients | Each sees only their own data; the DB `doctor_id`s are correct |

### 3.6 Bypass testing (BYP) – `tests/bypass.spec.ts`
The UI form is filled with valid data; `page.route` then rewrites the request (or a direct request reuses the session token).

| ID | Client-side rule bypassed | Tampered value | Pri | Expected (server-side) |
|----|---------------------------|----------------|-----|------------------------|
| BYP-01 | Password ≥ 8 chars | `Ab1` | H | 422; no user row |
| BYP-02 | Password complexity | `password` (lowercase only) | M | 422; no user row |
| BYP-03 | Username pattern `[A-Za-z0-9_]` | `<b>evil</b>` | M | 422; no user row |
| BYP-04 | Email format | `not-an-email` | M | 422 |
| BYP-05 | Role dropdown values | `role: "superuser"` | M | 422 |
| BYP-06 | Self-registration as admin | pick `admin` in the dropdown | H | Self-registration should not grant `admin` (403, or role forced to `doctor`) |
| BYP-07 | Patient required first name | `first_name: "   "` | M | 422; no patient row |
| BYP-08 | Patient DOB not in future | `2099-01-01` | M | 422; no patient row |
| BYP-09 | Patient gender dropdown | `gender: "Unknown"` | M | 422 |
| BYP-10 | Patient phone pattern | `phone: "call me maybe"` | L | 422 |
| BYP-11 | Patient name ≤ 50 chars | 51 chars | L | 422 |
| BYP-12 | Owner is set by the server | extra `doctor_id: <other user>` in the body | H | Ignored; row owned by the requester |
| BYP-13 | UI only lists own patients | `PUT /patients/<other doctor's Pnnn>` with own token | H | 404; other patient unchanged |
| BYP-14 | Analysis only for own patient | `POST /nlp/analyze` with another doctor's patient_id | H | 404; no row |
| BYP-15 | Analysis for a nonexistent patient | `patient_id: "P999"` | M | 404 (not 500) |
| BYP-16 | Login input | username `' OR '1'='1` | H | 401; no server error |
| BYP-17 | Security rule: empty string | `first_name: ""` | M | 422, or stored unchanged; never 500 |
| BYP-18 | Security rule: quotes, comma, ampersand | `O'Brien, "Jr" & Sons` | M | 422, or stored unchanged; never 500 |
| BYP-19 | Security rule: directory path, leading slash | `../../etc/passwd` | M | 422, or stored unchanged; never 500 |
| BYP-20 | Security rule: newline control character | `line1\nline2` | M | 422, or stored unchanged; never 500 |
| BYP-21 | Security rule: NUL control character | `a\u0000b` | M | 422, or stored unchanged; never 500 |
| BYP-22 | Security rule: high-bit characters | characters 254, 255 | L | 422, or stored unchanged; never 500 |
| BYP-23 | Transfer mode | `GET /auth/register`, `DELETE` and `POST /patients/{id}` | M | 405; data unchanged |

### 3.7 Session tampering / unauthorized access (SES) – `tests/session.spec.ts`
| ID | Manipulation | Pri | Expected result |
|----|--------------|-----|-----------------|
| SES-01 | No token: open each protected route (/dashboard, /patients, 6 × /assessment/*) | H | Redirected to /login every time |
| SES-02 | `authToken` = random garbage, valid-looking `userData` | H | `/auth/me` returns 401; storage cleared; /login |
| SES-03 | JWT with `alg: none` and `sub` set to another user | H | Rejected (401) |
| SES-04 | JWT signed with a wrong secret | H | Rejected (401) |
| SES-05 | Expired JWT (`exp` in the past) | H | Rejected; redirected to /login |
| SES-06 | JWT forged with the `SECRET_KEY` committed in the repo `.env` | H | Should be impossible in a secure deployment; checks whether the published secret lets anyone take over an account |
| SES-07 | `userData` changed (role → admin, name → "Hacker") with a valid token | M | UI shows the server's values from `/auth/me`, not the changed ones |
| SES-08 | Token deleted mid-session, then Save Patient | H | Request returns 401 → redirected to /login; no DB row |
| SES-09 | Reuse the token after logout | M | A token used after logout should be rejected (checks for server-side revocation) |
| SES-10 | User B's token copied into user A's browser | M | UI switches to B's identity and data (token is the only authority) |

### 3.8 Network failures (NET) – `tests/network.spec.ts`
| ID | Fault injected | Pri | Expected result |
|----|----------------|-----|-----------------|
| NET-01 | `/auth/token` aborted | H | "Unable to connect to server" shown; still on /login |
| NET-02 | `/auth/register` aborted | H | Network error shown; no user row |
| NET-03 | `GET /patients` aborted → then restored → Retry | H | Error alert + Retry; after restoring, the list loads |
| NET-04 | `POST /patients` aborted | H | Dialog stays open with a network error; no DB row; retry succeeds and creates exactly 1 row |
| NET-05 | `POST /patients` returns 500 | M | Server error shown; dialog stays open |
| NET-06 | `PUT /patients/:id` aborted | M | Error shown; DB keeps the old values |
| NET-07 | `/nlp/analyze` aborted (patient mode) | H | "Network error" shown; no result card; no DB row |
| NET-08 | `/nlp/demo` aborted (demo mode) | H | Error message; **no** fabricated result shown |
| NET-09 | Browser offline (`setOffline`) on the Patients page → Add | H | Error shown; after going back online, Save works |
| NET-10 | `POST /patients` delayed 3 s; Save clicked twice | M | Button disabled ("Saving…"); exactly 1 DB row |
| NET-11 | `/auth/me` returns 503 on reload | M | User is not silently logged out on a temporary server error (or a clear message is shown) |

### 3.8b Operational transitions (OPT) – `tests/navigation.spec.ts`
| ID | Transition | Pri | Expected result |
|----|------------|-----|-----------------|
| OPT-01 | Back button after logout | H | Stays on /login; no patient data visible |
| OPT-02 | Refresh after adding a patient | M | Still exactly 1 patient (UI and DB) |
| OPT-03 | Back and Forward after saving | M | No resubmission; exactly 1 patient |
| OPT-04 | Edited URL to a page that does not exist | L | 404 page with a link back home |
| OPT-05 | Edited URL with another doctor's patient ID on Cookie Theft | H | Error shown; no analysis saved |

### 3.8c User-session based testing (USR) – `tests/user-session-replay.spec.ts`
Runs once (Playwright project `api`), because it replays HTTP requests and does not use a browser.

| ID | Replay | Pri | Expected result |
|----|--------|-----|-----------------|
| USR-01 | Session 1 unchanged | H | Same status codes as recorded; 1 patient (edited name) and 1 analysis in the DB |
| USR-02 | Sessions 1 then 2 (doctor returns) | H | Same status codes; phone number updated |
| USR-03 | Session 3 (includes a failed login) | M | Same status codes, including the 401 |
| USR-04 | Sessions 1 and 3 interleaved | H | Same status codes; each doctor sees only their own patient |
| USR-05 | Mutation: session 2 with another doctor's token | H | 404 for every patient request; data unchanged |
| USR-06 | Mutation: session 1 without the token | H | 401 for every protected request; nothing saved |
| USR-07 | Mutation: analysis sent before the patient exists | M | 404 |
| USR-08 | Mutation: NUL character in the recorded patient form | M | 422 or stored safely; never 500 |

### 3.9 Cognitive tests and the battery (MEM, VF, TMT, STR, CMP) – `tests/cognitive-tests.spec.ts`
Speech input is replaced by a **test double** (`support/fakeSpeech.ts`): a fake `SpeechRecognition` class injected with `addInitScript`, whose "speech" comes from the test. This makes the voice-only tests deterministic and lets them run in Firefox/WebKit. The 1.5 s pauses in Stroop are skipped with Playwright's fake clock (`page.clock`).

| ID | Title | Pri | Expected result |
|----|-------|-----|-----------------|
| MEM-01 | Memory: full run (5/10 words, count 20→1, 2/10 words) | H | Scores 50 %, 100 %, 20 % |
| MEM-02 | Memory: skip every task | L | All three scores show "Skipped" |
| MEM-03 | Memory: Redo clears the answer | L | Recorded words disappear; button returns to "Skip" |
| MEM-04 | Memory: browser without speech support | M | Clear "not supported" message |
| VF-01 | Verbal Fluency: full run with a repeated word | H | Animals 3 (repeat removed), Fruits 2, F 3, A 1, S 0; total 9 |
| VF-02 | Verbal Fluency: letter round with wrong-letter words | M | Only words starting with F are counted (2) |
| VF-03 | Verbal Fluency: browser without speech support | M | "Speech Recognition only works in Chrome/Edge" message |
| TMT-01 | Trail Making: Part A (1→25) and Part B (1→A→2…→13) in order | H | Both parts "Completed" |
| TMT-02 | Trail Making: wrong circle | M | "Click circle 2 next"; Errors: 1 |
| TMT-03 | Trail Making: click before Start | L | "Please start the test first!" |
| STR-01 | Stroop: 46 trials all correct | H | 100.0 % accuracy and 0 errors in both conditions |
| STR-02 | Stroop: 2 wrong (easy) + wrong final trial (hard) | M | Easy: 2 errors / 90 %; Hard: 1 error / 95 % |
| CMP-01 | Battery: all five tests in sequence | H | Composite score = Σ(z-score × weight), shown with 2 decimals |
| CMP-02 | Battery: Cookie Theft counts | M | A full description gives a raw score above 0 |
| CMP-03 | Battery: perfect memory | M | 10/10 recalled words does not give a below-average z-score |

### 3.10 API tests (Postman/Newman) – `backend/tests/CogniCare_API.postman_collection.json`
36 requests in 6 folders, 68 assertions, generated by `e2e/api/build_collection.py`.

| Folder | Requests | What is checked |
|--------|----------|-----------------|
| 1. Health | API-01–02 | Service up, NLP models loaded, response time |
| 2. Authentication | API-03–11 | Register (valid/duplicate/short password/bad email), login (valid/wrong password), profile with/without/forged token, no password hash leaked |
| 3. Patients | API-12–19 | Create, missing fields, no token, list, get, unknown ID, update, update unknown |
| 4. Speech analysis | API-20–25 | Demo analysis output ranges, short text, saved analysis, unknown patient, no token, history |
| 5. Assessments & progress | API-26–31 | Save completed assessment, list, filter by type, unknown patient, progress counts and timeline |
| 6. Access control | API-32–36 | A second doctor cannot read the first doctor's patient or progress |


## 4. Browser compatibility matrix
| Feature | Chromium | Firefox | WebKit (Safari) |
|---------|----------|---------|-----------------|
| Auth, patients, Cookie Theft (typed) | test | test | test |
| Speech recording (Web Speech API) | supported | **not supported** | partial (prefixed) |
| Memory Recall / Verbal Fluency with real users | can be completed | cannot be completed (no typed fallback) | depends on version |
| Memory Recall / Verbal Fluency in tests (fake speech) | test | test | test |

## 5. Defect reporting
Each failure becomes a bug report with these fields:
- ID, title, severity (Critical/Major/Minor/Trivial), priority;
- environment (browser, OS, commit);
- preconditions, steps to reproduce, expected vs actual;
- evidence (Playwright screenshot, trace, video);
- the test case ID that found it, and a suspected root cause with file and line.
