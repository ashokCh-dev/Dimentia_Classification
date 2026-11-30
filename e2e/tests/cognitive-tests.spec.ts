/**
 * Full play-throughs of the four cognitive tests (Memory, Verbal Fluency, Trail Making, Stroop).
 * Speech input is simulated with a fake SpeechRecognition; long waits are skipped with Playwright's clock.
 */
import { test, expect } from '../support/fixtures';
import type { Page } from '@playwright/test';
import { installFakeSpeech, say, removeSpeechSupport } from '../support/fakeSpeech';

const btn = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const scoreRow = (page: Page, label: string) =>
  page.locator('div.flex.justify-between', { has: page.getByText(label, { exact: true }) }).locator('span').last();

// ───────────────────────────── Memory Recall ─────────────────────────────
test.describe('Memory Recall test', () => {
  test('MEM-01 full run scores immediate, counting and delayed recall', async ({ authedPage: page }) => {
    await installFakeSpeech(page);
    await page.goto('/assessment/memory');
    await btn(page, 'Begin Assessment').click();
    await btn(page, 'Show Word List').click();
    await expect(page.getByText('TELEPHONE', { exact: true })).toBeVisible();
    await btn(page, "I've Read the Words").click();

    // Immediate recall: 5 of 10 words → 50 %
    await btn(page, 'Start Speaking').click();
    await say(page, 'apple book clock fire coffee');
    await btn(page, 'Stop Recording').click();
    await expect(page.getByText('You remembered 5/10 words (50%).')).toBeVisible();
    await btn(page, 'Continue').click();

    // Counting backwards 20 → 1 → 100 %
    await btn(page, 'Start Speaking').click();
    await say(page, 'twenty nineteen eighteen seventeen sixteen fifteen fourteen thirteen twelve eleven ten nine eight seven six five four three two one');
    await btn(page, 'Stop Recording').click();
    await expect(page.getByText('Found 20/20 numbers (100%).')).toBeVisible();
    await btn(page, 'Continue').click();

    // Delayed recall: 2 of 10 → 20 %
    await btn(page, 'Start Speaking').click();
    await say(page, 'apple shirt');
    await btn(page, 'Stop Recording').click();
    await btn(page, 'Continue').click();

    await expect(scoreRow(page, 'Immediate Recall:')).toHaveText('50%');
    await expect(scoreRow(page, 'Counting Task:')).toHaveText('100%');
    await expect(scoreRow(page, 'Delayed Recall:')).toHaveText('20%');
  });

  test('MEM-02 skipping every task shows "Skipped"', async ({ authedPage: page }) => {
    await installFakeSpeech(page);
    await page.goto('/assessment/memory');
    await btn(page, 'Begin Assessment').click();
    await btn(page, 'Show Word List').click();
    await btn(page, "I've Read the Words").click();
    for (let i = 0; i < 3; i++) await btn(page, 'Skip').click();
    for (const label of ['Immediate Recall:', 'Counting Task:', 'Delayed Recall:']) {
      await expect(scoreRow(page, label)).toHaveText('Skipped');
    }
  });

  test('MEM-03 Redo clears a recorded answer', async ({ authedPage: page }) => {
    await installFakeSpeech(page);
    await page.goto('/assessment/memory');
    await btn(page, 'Begin Assessment').click();
    await btn(page, 'Show Word List').click();
    await btn(page, "I've Read the Words").click();
    await btn(page, 'Start Speaking').click();
    await say(page, 'apple');
    await btn(page, 'Stop Recording').click();
    await expect(page.getByText('Your words:')).toBeVisible();
    await btn(page, 'Redo This Task').click();
    await expect(page.getByText('Your words:')).toBeHidden();
    await expect(btn(page, 'Skip')).toBeVisible();
  });

  test('MEM-04 browser without speech support gets a clear message', async ({ authedPage: page }) => {
    await removeSpeechSupport(page);
    await page.goto('/assessment/memory');
    await btn(page, 'Begin Assessment').click();
    await btn(page, 'Show Word List').click();
    await btn(page, "I've Read the Words").click();
    await btn(page, 'Start Speaking').click();
    await expect(page.getByText(/not supported|only works in Chrome/i).first()).toBeVisible();
  });
});

// ───────────────────────────── Verbal Fluency ─────────────────────────────
async function vfRound(page: Page, words: string | null) {
  if (words === null) {
    await btn(page, 'Skip This Test').click();
    return;
  }
  await btn(page, 'Start 60-Second Test').click();
  await say(page, words);
  await expect(page.getByText('Words captured:')).toBeVisible();
  await btn(page, 'Stop Test').click();
  await btn(page, 'Continue to Next Test').click();
}

/** Reads the "N words" figure from the results box whose label is `label` (e.g. "Letter F"). */
const vfCount = (page: Page, label: string) =>
  page.getByText(label, { exact: true }).locator('xpath=..').locator('div.text-lg');

test.describe('Verbal Fluency test', () => {
  test('VF-01 full run counts unique words per round and the total', async ({ authedPage: page }) => {
    await installFakeSpeech(page);
    await page.goto('/assessment/verbal-fluency');
    await btn(page, 'Begin Assessment').click();
    await btn(page, 'Start First Test').click();
    await vfRound(page, 'dog cat lion dog');      // animals: 3 unique (1 repeat)
    await vfRound(page, 'apple mango');           // fruits: 2
    await vfRound(page, 'fish fox frog');         // F: 3
    await vfRound(page, 'ant');                   // A: 1 ("ant" has >1 letter)
    await vfRound(page, null);                    // S: skipped
    await expect(vfCount(page, 'Animals')).toHaveText('3 words');
    await expect(vfCount(page, 'Fruits')).toHaveText('2 words');
    await expect(vfCount(page, 'Letter F')).toHaveText('3 words');
    await expect(vfCount(page, 'Letter A')).toHaveText('1 words');
    await expect(vfCount(page, 'Letter S')).toHaveText('0 words');
    await expect(page.getByText('Total Valid Words:').locator('xpath=following-sibling::span')).toHaveText('9');
  });

  test('VF-02 letter round only counts words that start with that letter', async ({ authedPage: page }) => {
    await installFakeSpeech(page);
    await page.goto('/assessment/verbal-fluency');
    await btn(page, 'Begin Assessment').click();
    await btn(page, 'Start First Test').click();
    await vfRound(page, null);
    await vfRound(page, null);
    await vfRound(page, 'fish table fox chair'); // only fish + fox start with F
    await vfRound(page, null);
    await vfRound(page, null);
    await expect(vfCount(page, 'Letter F'), 'words not starting with F were counted as valid').toHaveText('2 words');
  });

  test('VF-03 browser without speech support gets a clear message', async ({ authedPage: page }) => {
    await removeSpeechSupport(page);
    await page.goto('/assessment/verbal-fluency');
    await btn(page, 'Begin Assessment').click();
    await btn(page, 'Start First Test').click();
    await btn(page, 'Start 60-Second Test').click();
    await expect(page.getByText('Speech Recognition only works in Chrome/Edge browsers.')).toBeVisible();
  });
});

// ───────────────────────────── Trail Making ─────────────────────────────
const circle = (page: Page, label: string) =>
  page.locator('svg g', { has: page.locator(`text:text-is("${label}")`) }).locator('circle');

async function connect(page: Page, labels: string[]) {
  for (const l of labels) await circle(page, l).dispatchEvent('click');
}

const partALabels = Array.from({ length: 25 }, (_, i) => String(i + 1));
const partBLabels = Array.from({ length: 13 }, (_, i) => [String(i + 1), i < 12 ? String.fromCharCode(65 + i) : null])
  .flat().filter(Boolean) as string[];

test.describe('Trail Making test', () => {
  test('TMT-01 completing Part A and Part B in order', async ({ authedPage: page }) => {
    await page.goto('/assessment/trail-making');
    await btn(page, 'Begin Assessment').click();
    await btn(page, 'Start Part A').click();
    await btn(page, 'Start Test').click();
    await connect(page, partALabels);
    await expect(page.getByText(/Completed in [\d.]+ seconds!/)).toBeVisible();
    await btn(page, 'Continue to Next Part').click();
    await btn(page, 'Start Part B').click();
    await btn(page, 'Start Test').click();
    await connect(page, partBLabels);
    await btn(page, 'Continue to Next Part').click();
    await expect(page.getByText('Trail Making Test Results')).toBeVisible();
    await expect(page.getByText('Completed', { exact: true })).toHaveCount(2);
    await expect(page.getByText('Not Completed')).toHaveCount(0);
  });

  test('TMT-02 a wrong circle counts as an error', async ({ authedPage: page }) => {
    await page.goto('/assessment/trail-making');
    await btn(page, 'Begin Assessment').click();
    await btn(page, 'Start Part A').click();
    await btn(page, 'Start Test').click();
    await connect(page, ['1', '3']); // 3 is wrong, 2 expected
    await expect(page.getByText('Click circle 2 next')).toBeVisible();
    await expect(page.getByText('Errors: 1')).toBeVisible();
    await connect(page, partALabels.slice(1));
    await expect(page.getByText(/Completed in/)).toBeVisible();
  });

  test('TMT-03 clicking before pressing Start is refused', async ({ authedPage: page }) => {
    await page.goto('/assessment/trail-making');
    await btn(page, 'Begin Assessment').click();
    await btn(page, 'Start Part A').click();
    await connect(page, ['1']);
    await expect(page.getByText('Please start the test first!')).toBeVisible();
    await expect(page.getByText('Ready to Start')).toBeVisible();
  });
});

// ───────────────────────────── Stroop ─────────────────────────────
const RGB_TO_NAME: Record<string, string> = {
  'rgb(239, 68, 68)': 'RED', 'rgb(59, 130, 246)': 'BLUE', 'rgb(16, 185, 129)': 'GREEN',
  'rgb(245, 158, 11)': 'YELLOW', 'rgb(139, 92, 246)': 'PURPLE', 'rgb(249, 115, 22)': 'ORANGE',
};

/** Answers `count` trials; `wrongAt` lists trial indexes (0-based) to answer incorrectly. */
async function answerTrials(page: Page, count: number, wrongAt: number[] = []) {
  for (let i = 0; i < count; i++) {
    const stimulus = page.locator('div.text-8xl');
    await expect(stimulus).toBeVisible();
    const color = RGB_TO_NAME[await stimulus.evaluate((el) => getComputedStyle(el).color)];
    expect(color, 'unknown stimulus colour').toBeTruthy();
    const answer = wrongAt.includes(i) ? Object.values(RGB_TO_NAME).find((c) => c !== color)! : color;
    await page.getByRole('button', { name: answer, exact: true }).click();
    await page.clock.fastForward(1600); // skip the 1.5 s feedback pause
  }
  await page.clock.fastForward(3500); // skip the 2 s phase change + 1 s start delay
}

/** Reads a statistic from the results box headed `condition`. */
const stroopStat = (page: Page, condition: string, label: string) =>
  page.getByText(condition, { exact: true }).locator('xpath=..').locator('div.flex', { hasText: label }).locator('span').last();

test.describe('Stroop Color test', () => {
  test.setTimeout(120_000);

  test('STR-01 all answers correct gives 100 % accuracy', async ({ authedPage: page }) => {
    await page.clock.install();
    await page.goto('/assessment/stroop-color');
    await btn(page, 'Begin Assessment').click();
    await btn(page, 'Start Practice').click();
    await page.clock.fastForward(1100);
    await answerTrials(page, 6);
    await answerTrials(page, 20);
    await answerTrials(page, 20);
    await expect(page.getByText('Stroop Color Test Results')).toBeVisible();
    await expect(stroopStat(page, 'Congruent Condition (Easy)', 'Accuracy')).toHaveText('100.0%');
    await expect(stroopStat(page, 'Incongruent Condition (Hard)', 'Accuracy')).toHaveText('100.0%');
    await expect(stroopStat(page, 'Congruent Condition (Easy)', 'Errors')).toHaveText('0');
    await expect(stroopStat(page, 'Incongruent Condition (Hard)', 'Errors')).toHaveText('0');
  });

  test('STR-02 wrong answers are counted, including the very last trial', async ({ authedPage: page }) => {
    await page.clock.install();
    await page.goto('/assessment/stroop-color');
    await btn(page, 'Begin Assessment').click();
    await btn(page, 'Start Practice').click();
    await page.clock.fastForward(1100);
    await answerTrials(page, 6);
    await answerTrials(page, 20, [3, 7]);     // 2 errors in congruent
    await answerTrials(page, 20, [19]);       // 1 error on the final incongruent trial
    await expect(page.getByText('Stroop Color Test Results')).toBeVisible();
    await expect(stroopStat(page, 'Congruent Condition (Easy)', 'Errors')).toHaveText('2');
    await expect(stroopStat(page, 'Congruent Condition (Easy)', 'Accuracy')).toHaveText('90.0%');
    await expect(stroopStat(page, 'Incongruent Condition (Hard)', 'Errors')).toHaveText('1');
    await expect(stroopStat(page, 'Incongruent Condition (Hard)', 'Accuracy')).toHaveText('95.0%');
  });
});

// ───────────────────── Complete Assessment Battery (all five tests in sequence) ─────────────────────
import { Api, SAMPLE_DESCRIPTION } from '../support/api';
import { seedSession, saveCoverage, COVERAGE } from '../support/fixtures';

const WEIGHTS: Record<string, number> = { memory: 0.35, verbalFluency: 0.15, trailMaking: 0.2, stroop: 0.2, cookieTheft: 0.1 };
const ALL_WORDS = 'apple shirt book telephone grass flower fire coffee movie clock';

test.describe('Complete Assessment Battery', () => {
  let stored: any;
  let shownScore = '';

  test.beforeAll(async ({ browser, playwright }) => {
    test.setTimeout(240_000);
    const request = await playwright.request.newContext();
    const user = await new Api(request).register();
    const page = await browser.newPage();
    await installFakeSpeech(page);
    await page.clock.install();
    await seedSession(page, user);
    await page.goto('/assessment/comprehensive');
    await btn(page, /Begin Comprehensive/).click();

    // 1. Memory – perfect recall (10/10) in both recall tasks
    await btn(page, 'Begin Assessment').click();
    await btn(page, 'Show Word List').click();
    await btn(page, "I've Read the Words").click();
    for (const speech of [ALL_WORDS, 'twenty nineteen eighteen seventeen sixteen fifteen fourteen thirteen twelve eleven ten nine eight seven six five four three two one', ALL_WORDS]) {
      await btn(page, 'Start Speaking').click();
      await say(page, speech);
      await btn(page, 'Stop Recording').click();
      await btn(page, 'Continue').click();
    }

    // 2. Verbal Fluency – 5 animals, other rounds skipped
    await btn(page, 'Begin Assessment').click();
    await btn(page, 'Start First Test').click();
    await vfRound(page, 'dog cat lion tiger horse');
    for (let i = 0; i < 4; i++) await vfRound(page, null);

    // 3. Trail Making – both parts
    await btn(page, 'Begin Assessment').click();
    await btn(page, 'Start Part A').click();
    await btn(page, 'Start Test').click();
    await connect(page, partALabels);
    await btn(page, 'Continue to Next Part').click();
    await btn(page, 'Start Part B').click();
    await btn(page, 'Start Test').click();
    await connect(page, partBLabels);
    await btn(page, 'Continue to Next Part').click();

    // 4. Stroop – all correct
    await btn(page, 'Begin Assessment').click();
    await btn(page, 'Start Practice').click();
    await page.clock.fastForward(1100);
    await answerTrials(page, 6);
    await answerTrials(page, 20);
    await answerTrials(page, 20);

    // 5. Cookie Theft – full typed description
    await btn(page, 'Begin Assessment').click();
    await page.getByTestId('typed-description').fill(SAMPLE_DESCRIPTION);
    await page.getByTestId('submit-analysis').click();

    try {
      await page.waitForFunction(() => !!localStorage.getItem('cognicare_results'), null, { timeout: 30_000 });
    } catch (e) {
      await page.screenshot({ path: 'test-results/battery-stuck.png', fullPage: true });
      throw e;
    }
    stored = JSON.parse((await page.evaluate(() => localStorage.getItem('cognicare_results')))!);
    shownScore = (await page.getByText(/^[+-]\d+\.\d{2}$/).first().innerText()).trim();
    if (COVERAGE) saveCoverage(await page.evaluate(() => (window as any).__coverage__)); // this page is outside the fixtures
    await page.close();
    await request.dispose();
  });

  test('CMP-01 battery completes and the composite score matches its parts', async () => {
    expect(stored.individualScores.map((s: any) => s.testId).sort()).toEqual(Object.keys(WEIGHTS).sort());
    const expected = stored.individualScores.reduce((t: number, s: any) => t + s.zScore * WEIGHTS[s.testId], 0);
    expect(stored.ccs).toBeCloseTo(expected, 6);
    const formatted = stored.ccs >= 0 ? `+${stored.ccs.toFixed(2)}` : stored.ccs.toFixed(2);
    expect(shownScore).toBe(formatted);
    expect(['healthy', 'mild', 'strong']).toContain(stored.interpretation);
  });

  test('CMP-02 Cookie Theft description contributes to the composite score', async () => {
    const cookie = stored.individualScores.find((s: any) => s.testId === 'cookieTheft');
    expect(cookie.rawScore, 'a full, detailed description scored 0 information units').toBeGreaterThan(0);
  });

  test('CMP-03 perfect memory recall is not rated below average', async () => {
    const memory = stored.individualScores.find((s: any) => s.testId === 'memory');
    expect(memory.rawScore).toBe(10);
    expect(memory.zScore, 'recalling all 10 words still produced a below-average z-score').toBeGreaterThanOrEqual(0);
  });
});
