## UI test results by browser

| Browser | Total | Passed | Failed | Pass rate |
|---|---|---|---|---|
| chromium | 104 | 83 | 21 | 79.8 % |
| firefox | 104 | 83 | 21 | 79.8 % |
| webkit | 104 | 83 | 21 | 79.8 % |
| **All** | 312 | 249 | 63 | 79.8 % |

## UI test results by area (all browsers)

| Area | Tests per browser | chromium pass/fail | firefox pass/fail | webkit pass/fail |
|---|---|---|---|---|
| Authentication | 10 | 6 / 4 | 6 / 4 | 6 / 4 |
| Form validation | 13 | 13 / 0 | 13 / 0 | 13 / 0 |
| Patient records | 9 | 9 / 0 | 9 / 0 | 9 / 0 |
| Cookie Theft workflow | 11 | 11 / 0 | 11 / 0 | 11 / 0 |
| End-to-end workflows | 2 | 2 / 0 | 2 / 0 | 2 / 0 |
| Bypass testing | 16 | 8 / 8 | 8 / 8 | 8 / 8 |
| Session-data testing | 17 | 14 / 3 | 14 / 3 | 14 / 3 |
| Network failures | 11 | 9 / 2 | 9 / 2 | 9 / 2 |
| Memory test | 4 | 4 / 0 | 4 / 0 | 4 / 0 |
| Verbal Fluency test | 3 | 2 / 1 | 2 / 1 | 2 / 1 |
| Trail Making test | 3 | 3 / 0 | 3 / 0 | 3 / 0 |
| Stroop test | 2 | 1 / 1 | 1 / 1 | 1 / 1 |
| Assessment battery | 3 | 1 / 2 | 1 / 2 | 1 / 2 |

## Failed tests

| Test | chromium | firefox | webkit | First error line |
|---|---|---|---|---|
| AUTH-05 wrong password shows an error and stores no token | fail | fail | fail | Error: Timed out 10000ms waiting for expect(locator).toContainText(expected) |
| AUTH-06 unknown user gets the same generic error | fail | fail | fail | Error: Timed out 10000ms waiting for expect(locator).toContainText(expected) |
| AUTH-09 after login the user returns to the page they requested | fail | fail | fail | Error: Timed out 10000ms waiting for expect(locator).toHaveURL(expected) |
| AUTH-10 navigating right after login is not overridden by a stale redirect | fail | fail | fail | Error: Timed out 10000ms waiting for expect(locator).toHaveURL(expected) |
| BYP-02 server rejects password without complexity | fail | fail | fail | Error: server accepted tampered payload {"password":"password"} |
| BYP-03 server rejects username with HTML characters | fail | fail | fail | Error: server accepted tampered payload {"username":"<b>evil</b>"} |
| BYP-06 self-registration must not grant the admin role | fail | fail | fail | Error: anonymous visitor became an administrator |
| BYP-07 server rejects blank (whitespace) first name | fail | fail | fail | Error: server accepted tampered payload {"first_name":"   "} |
| BYP-08 server rejects date of birth in the future | fail | fail | fail | Error: server accepted tampered payload {"date_of_birth":"2099-01-01T00:00:00"} |
| BYP-10 server rejects non-numeric phone number | fail | fail | fail | Error: server accepted tampered payload {"phone":"call me maybe"} |
| BYP-14 cannot attach an analysis to another doctor's patient | fail | fail | fail | Error: expect(received).toBe(expected) // Object.is equality |
| BYP-15 analysis for a nonexistent patient returns 404, not a server error | fail | fail | fail | Error: expect(received).toBe(expected) // Object.is equality |
| VF-02 letter round only counts words that start with that letter | fail | fail | fail | Error: words not starting with F were counted as valid |
| STR-02 wrong answers are counted, including the very last trial | fail | fail | fail | Error: Timed out 10000ms waiting for expect(locator).toHaveText(expected) |
| CMP-02 Cookie Theft description contributes to the composite score | fail | fail | fail | Error: a full, detailed description scored 0 information units |
| CMP-03 perfect memory recall is not rated below average | fail | fail | fail | Error: recalling all 10 words still produced a below-average z-score |
| NET-08 analysis (demo mode) must not show fabricated results when offline | fail | fail | fail | Error: a risk level was shown although the analysis server was unreachable |
| NET-11 temporary 503 from /auth/me on reload does not silently log the user out | fail | fail | fail | Error: session was wiped because of a temporary server error |
| SES-06 the secret published in the repo must not allow account takeover | fail | fail | fail | Error: forged token exposed the victim's patient records |
| SES-08 logout in one tab ends the session in other tabs | fail | fail | fail | Error: record created after the user logged out |
| SES-09 token is rejected after logout (server-side revocation) | fail | fail | fail | Error: old token still works after logout |

## API tests (Newman)

| Requests | Assertions | Passed | Failed | Pass rate |
|---|---|---|---|---|
| 36 | 68 | 65 | 3 | 95.6 % |

Failed assertions:
- API-23 Analysis for unknown patient: status is 404 (expected response to have status code 404 but got 500)
- API-26 Save completed assessment: completed assessment has a completion time (expected null not to be null)
- API-30 Patient progress: timeline entries have dates (expected null not to be null)

## Frontend code coverage (Chromium run)

| File | Statements | Branches | Functions | Lines |
|---|---|---|---|---|
| **Total** | 82.97 % | 79.65 % | 79.79 % | 83.74 % |
| src/App.tsx | 100 % | 100 % | 100 % | 100 % |
| src/components/AssessmentCard.tsx | 100 % | 62.5 % | 100 % | 100 % |
| src/components/CogniCareResults.tsx | 67.44 % | 91.3 % | 71.42 % | 63.88 % |
| src/components/MayaAvatar.tsx | 100 % | 80 % | 100 % | 100 % |
| src/components/ProtectedRoute.tsx | 100 % | 42.85 % | 100 % | 100 % |
| src/contexts/AuthContext.tsx | 93.1 % | 58.33 % | 90 % | 92.94 % |
| src/hooks/use-toast.ts | 75.47 % | 43.75 % | 66.66 % | 74.5 % |
| src/lib/utils.ts | 100 % | 100 % | 100 % | 100 % |
| src/pages/ComprehensiveAssessment.tsx | 80.58 % | 65.95 % | 86.36 % | 85.22 % |
| src/pages/CookieTheftAssessment.tsx | 56.39 % | 65.62 % | 47.61 % | 56.25 % |
| src/pages/Dashboard.tsx | 93.33 % | 81.25 % | 87.5 % | 93.1 % |
| src/pages/Login.tsx | 84.21 % | 68.96 % | 77.77 % | 85.18 % |
| src/pages/MemoryAssessment.tsx | 91.17 % | 85.15 % | 90.24 % | 91.27 % |
| src/pages/NotFound.tsx | 40 % | 100 % | 0 % | 25 % |
| src/pages/Patients.tsx | 94.16 % | 91.66 % | 91.3 % | 97.02 % |
| src/pages/Register.tsx | 90.12 % | 83.92 % | 76.92 % | 89.61 % |
| src/pages/StroopColorAssessment.tsx | 88.51 % | 87.91 % | 93.75 % | 87.78 % |
| src/pages/TrailMakingAssessment.tsx | 76.4 % | 81.13 % | 66.66 % | 80 % |
| src/pages/VerbalFluencyAssessment.tsx | 84.95 % | 83.76 % | 82.6 % | 86.22 % |
