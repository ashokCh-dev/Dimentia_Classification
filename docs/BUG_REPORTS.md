# CogniCare – Bug Reports

**Environment for all bugs:** Ubuntu 24.04 (WSL2), Node 24, Python 3.11, PostgreSQL 16, Playwright 1.49 (Chromium 131, Firefox 132, WebKit 18.2), Newman 6.2. App started with `scripts/start-stack.sh`.

**Severity scale**

- **Critical:** a security hole or data exposure.
- **Major:** wrong results, or a main feature that misbehaves.
- **Minor:** a small functional or usability problem.
- **Trivial:** cosmetic.

Evidence (screenshots, videos, traces) is saved by Playwright under `e2e/test-results/<test name>/` and in the HTML report (`npx playwright show-report`).

| ID | Title | Severity | Found by |
|----|-------|----------|----------|
| BUG-01 | Secret key in the repository lets anyone log in as any user | Critical | SES-06 |
| BUG-02 | Anyone can register as an Administrator | Critical | BYP-06 |
| BUG-03 | Server does not check password strength or username characters | Major | BYP-02, BYP-03 |
| BUG-04 | Server saves invalid patient data (blank name, future birth date, junk phone) | Major | BYP-07, BYP-08, BYP-10 |
| BUG-05 | Speech analysis gives "500 server error" instead of "404 not found" | Major | BYP-14, BYP-15, API-23, USR-07 |
| BUG-06 | "Wrong password" message is never shown | Major | AUTH-05, AUTH-06 |
| BUG-07 | App jumps back to the Dashboard 1.5 s after login | Major | AUTH-10 |
| BUG-08 | Fake analysis results are shown when the server is down | Major | NET-08 |
| BUG-09 | Logging out does not cancel the login token | Major | SES-09 |
| BUG-10 | Stroop test ignores a mistake on the last question | Major | STR-02 |
| BUG-11 | Verbal Fluency counts wrong-letter words as correct | Major | VF-02 |
| BUG-12 | Cookie Theft always scores 0 in the full battery | Major | CMP-02 |
| BUG-13 | Perfect memory score is still rated "below average" | Major | CMP-03 |
| BUG-14 | After login, the user is not taken back to the page they asked for | Minor | AUTH-09 |
| BUG-15 | A short server hiccup logs the user out | Minor | NET-11 |
| BUG-16 | Logging out in one tab leaves other tabs logged in | Minor | SES-08 |
| BUG-17 | Completed assessments have no completion time | Minor | API-26, API-30 |
| BUG-18 | Memory and Verbal Fluency cannot be used in Firefox or Safari | Minor (compatibility) | Manual audit, MEM-04, VF-03 |
| BUG-19 | "Settings" menu item does nothing; dashboard numbers are fixed; typo on battery page | Trivial | Manual audit |
| BUG-20 | `requirements.txt` cannot be read by pip (wrong file encoding) | Minor | Setup |
| BUG-21 | A NUL character in a text field crashes the server | Major | BYP-21, USR-08 |

---

### BUG-01: Secret key in the repository lets anyone log in as any user
- **Severity:** Critical. **Found by:** SES-06 (session tampering).
- **Steps:**
  1. Doctor A registers and adds a patient "Secret Record".
  2. An attacker who has never logged in takes `SECRET_KEY` from `backend/.env` in the public GitHub repo.
  3. The attacker signs a token `{ "sub": "<doctor A's username>" }` with that key and puts it in `localStorage.authToken`.
  4. The attacker opens `/patients`.
- **Expected:** the forged token is rejected.
- **Actual:** the attacker is logged in as Doctor A and sees "Secret Record".
- **Cause:** `backend/.env` (line 13) is committed to git, and `auth.py:17` signs and checks tokens with that key.
- **Fix:** remove `.env` from git, rotate the key, and load it from the environment in production.

### BUG-02: Anyone can register as an Administrator
- **Severity:** Critical. **Found by:** BYP-06.
- **Steps:** open `/register` → fill in the form → choose Role = **Administrator** → submit.
- **Expected:** a public sign-up page should not give admin rights. The option should be hidden and the server should refuse it.
- **Actual:** the account is created with `role = 'admin'` in the `users` table.
- **Cause:** `Register.tsx` (role dropdown) offers "admin", and `schemas.py:38` accepts any role from the request.

### BUG-03: Server does not check password strength or username characters
- **Severity:** Major. **Found by:** BYP-02 and BYP-03 (bypass testing).
- **Steps:** fill the register form with valid data, then change the request on its way to the server (Playwright `page.route`) to `password: "password"` or `username: "<b>evil</b>"`.
- **Expected:** 422 (rejected), the same as the browser's own checks.
- **Actual:** 201 Created; the user is saved.
- **Cause:** the rules "one uppercase, one lowercase, one number" and "letters, numbers and _ only" exist only in `Register.tsx`. `schemas.py:41` checks only the length.

### BUG-04: Server saves invalid patient data
- **Severity:** Major. **Found by:** BYP-07, BYP-08 and BYP-10.
- **Steps:** on the Patients page, fill the form with valid data, then change the request to send `first_name: "   "`, `date_of_birth: "2099-01-01"` or `phone: "call me maybe"`.
- **Expected:** 422 for each.
- **Actual:** 201; the bad record is stored in `patients`.
- **Cause:** `schemas.py:67–71` has no "not blank", "not in the future" or phone-format rules. These checks exist only in the browser.

### BUG-05: Speech analysis gives "500 server error" instead of "404 not found"
- **Severity:** Major. **Found by:** BYP-14, BYP-15, Postman API-23, and user-session replay USR-07 (analysis request sent before the patient was created).
- **Steps:** `POST /nlp/analyze` with a valid token and `patient_id: "P99999"` (or another doctor's patient).
- **Expected:** `404 Patient not found`.
- **Actual:** `500 {"detail":"Error processing text: "}`. The message is misleading, and the server logs it as a crash.
- **Cause:** `main.py:331`: `except Exception` also catches the `HTTPException(404)` raised a few lines earlier and turns it into a 500.

### BUG-06: "Wrong password" message is never shown
- **Severity:** Major. **Found by:** AUTH-05 and AUTH-06.
- **Steps:** on `/login`, enter a real username with a wrong password → Sign in.
- **Expected:** "Invalid username or password" stays on screen.
- **Actual:** the page reloads and the form comes back empty, with no message. The user doesn't know what went wrong.
- **Cause:** the global 401 handler in `AuthContext.tsx:226–233` runs `window.location.href = '/login'` for every 401, including the login request itself.

### BUG-07: App jumps back to the Dashboard 1.5 s after login
- **Severity:** Major. **Found by:** AUTH-10 (first seen while writing the smoke test).
- **Steps:** log in → straight away click **Patients** (or any page) → wait 2 seconds.
- **Expected:** the user stays on Patients.
- **Actual:** the app jumps back to the Dashboard by itself.
- **Cause:** `Login.tsx:88` and `Register.tsx:135` start a `setTimeout(() => navigate('/dashboard'), 1500)` that is never cancelled, even though the page already redirects at once (`Login.tsx:28`).

### BUG-08: Fake analysis results are shown when the server is down
- **Severity:** Major (wrong medical information). **Found by:** NET-08 (network failure).
- **Steps:** with the analysis server unreachable, open Cookie Theft from the Dashboard → type a description → Submit.
- **Expected:** an error such as "Cannot reach the server".
- **Actual:** a **random** risk level (Low/Medium/High) and confidence are shown as if they were real.
- **Cause:** `CookieTheftAssessment.tsx:297–300`: the `catch` block makes up a "mock" result with `Math.random()`.

### BUG-09: Logging out does not cancel the login token
- **Severity:** Major. **Found by:** SES-09.
- **Steps:** log in and copy the token → Log out → call `GET /patients` with the old token.
- **Expected:** 401.
- **Actual:** 200 with the patient list. A stolen token keeps working for 24 hours.
- **Cause:** `logout()` (`AuthContext.tsx:166`) only deletes the token in the browser. The server has no logout or token blacklist.

### BUG-10: Stroop test ignores a mistake on the last question
- **Severity:** Major (wrong score). **Found by:** STR-02.
- **Steps:** play the Stroop test → answer every question correctly except the **last** one of the hard (incongruent) part.
- **Expected:** Hard part: 1 error, 95.0 % accuracy.
- **Actual:** 0 errors, 100.0 % accuracy.
- **Cause:** `calculateResults()` (`StroopColorAssessment.tsx:157`, `230`) runs inside a timer that still holds the old results, from before the last answer was saved (a stale React state closure). Only 19 of the 20 answers are scored.

### BUG-11: Verbal Fluency counts wrong-letter words as correct
- **Severity:** Major (wrong score). **Found by:** VF-02.
- **Steps:** in the "Letter F" round, say "fish table fox chair".
- **Expected:** 2 words (fish, fox).
- **Actual:** "4 words". "table" and "chair" are counted as valid.
- **Cause:** `VerbalFluencyAssessment.tsx:311`: `validWords = wordCounts.size` counts every unique word. The wrong-letter check only increases a separate `errors` number.

### BUG-12: Cookie Theft always scores 0 in the full battery
- **Severity:** Major (wrong composite score). **Found by:** CMP-02.
- **Steps:** run the Complete Assessment Battery and give a full, detailed Cookie Theft description.
- **Expected:** a raw score above 0.
- **Actual:** raw score 0, so Cookie Theft always pulls the composite score down by 0.45.
- **Cause:** `CookieTheftAssessment.tsx:105` reads `analysisResult.informationUnits`, but the API never returns that field.

### BUG-13: Perfect memory score is still rated "below average"
- **Severity:** Major (wrong composite score). **Found by:** CMP-03.
- **Steps:** in the battery, recall all 10 words in the delayed-recall task.
- **Expected:** a z-score of 0 or above.
- **Actual:** z = −0.89 (below average).
- **Cause:** `ComprehensiveAssessment.tsx:18` uses a population mean of 12.5 words, but the word list has only 10 words, so no one can reach the average.

### BUG-14: After login, the user is not taken back to the page they asked for
- **Severity:** Minor. **Found by:** AUTH-09.
- **Steps:** while logged out, open `/patients` → you are sent to Login → log in.
- **Expected:** you return to `/patients`.
- **Actual:** you always land on `/dashboard`.
- **Cause:** `ProtectedRoute` saves `state.from`, but `Login.tsx:28/89` ignores it.

### BUG-15: A short server hiccup logs the user out
- **Severity:** Minor. **Found by:** NET-11.
- **Steps:** while logged in, reload the page while `/auth/me` returns 503 (temporarily unavailable).
- **Expected:** the user stays logged in, or sees "please try again".
- **Actual:** the saved login is deleted and the user must log in again.
- **Cause:** `AuthContext.tsx:74` deletes the token on **any** error, not only on 401.

### BUG-16: Logging out in one tab leaves other tabs logged in
- **Severity:** Minor. **Found by:** SES-08.
- **Steps:** open the app in two tabs → log out in tab A → in tab B, add a patient.
- **Expected:** tab B is sent to Login and nothing is saved.
- **Actual:** the patient is saved under the logged-out account.
- **Cause:** the token is kept in memory (the axios default header) and the tabs don't listen for `storage` events. Made worse by BUG-09.

### BUG-17: Completed assessments have no completion time
- **Severity:** Minor. **Found by:** Postman API-26 and API-30.
- **Steps:** `POST /assessments` with `status: "completed"` → then `GET /progress/{patient}`.
- **Expected:** `completed_at` is set, and the progress timeline shows dates.
- **Actual:** `completed_at = null`, and every timeline entry has `date: null`.
- **Cause:** `main.py:394` never sets `completed_at`.

### BUG-18: Memory and Verbal Fluency cannot be used in Firefox or Safari
- **Severity:** Minor (browser compatibility). **Found by:** manual audit; the message is checked by MEM-04 and VF-03.
- **Details:** both tests accept answers **only** through the browser's speech recognition (`webkitSpeechRecognition`), which Chrome and Edge support but Firefox doesn't. There is no typed-answer option, so Firefox users cannot finish these tests (they only see "Speech Recognition only works in Chrome/Edge"). Cookie Theft has a typed option.

### BUG-19: Small UI problems
- **Severity:** Trivial. **Found by:** manual audit.
- **Details:**

  - The user menu's "Settings" item does nothing (`Dashboard.tsx:155`).
  - The Dashboard cards "2 assessments completed", "0 days" and "Not set" are hard-coded.
  - The battery start button says "Begin Comprehensive **Assesment**" (`ComprehensiveAssessment.tsx:292`).

### BUG-20: `requirements.txt` cannot be read by pip
- **Severity:** Minor (installation). **Found by:** setting up the test environment.
- **Steps:** `pip install -r backend/requirements.txt` on a fresh machine.
- **Expected:** packages install.
- **Actual:** pip fails, because the file was saved as UTF-16 with Windows line endings.
- **Fix applied for testing:** converted the file to UTF-8. Also, the pinned versions need Python 3.11, not 3.13.

### BUG-21: A NUL character in a text field crashes the server
- **Severity:** Major. **Found by:** BYP-21 (bypass testing with the course's security rule "control character: NIL") and USR-08 (a recorded user session replayed with the same value).
- **Steps:** on the Patients page, fill the form with valid data, then change the request so that `first_name` is `"a\u0000b"` (contains the NUL character). Or send the same JSON directly to `POST /patients`.
- **Expected:** 422 (rejected) or the value stored safely.
- **Actual:** 500 Internal Server Error. The crash reply has no CORS headers, so the browser blocks it and the app shows a misleading "Network error: unable to reach the server".
- **Cause:** PostgreSQL does not allow NUL characters in text (`ValueError: A string literal cannot contain NUL (0x00) characters` in the backend log). The schemas in `schemas.py` do not reject them and the error is not caught.
- **Fix:** reject control characters in the Pydantic schemas, or strip them before saving.

