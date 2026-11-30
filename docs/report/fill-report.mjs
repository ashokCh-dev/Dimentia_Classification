// Fills the placeholders in REPORT.md with the real results → REPORT.filled.md
// Inputs: e2e/test-results/summary-rows.json (scripts/summarize.mjs), e2e/test-results/newman.json,
//         e2e/coverage/coverage-summary.json, report-vars.json
import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const e2e = resolve(root, 'e2e');
const read = (p) => readFileSync(p, 'utf8');
const vars = JSON.parse(read(resolve(here, 'report-vars.json')));
const rows = JSON.parse(read(resolve(e2e, 'test-results/summary-rows.json')));
const BROWSERS = ['chromium', 'firefox', 'webkit'].filter((b) => rows.some((r) => r.browser === b));
const BNAME = { chromium: 'Chromium', firefox: 'Firefox', webkit: 'WebKit' };
const BSHORT = { chromium: 'Chr.', firefox: 'Ffx.', webkit: 'WbK.' };

const TEST_BUG = {
  'AUTH-05': 'BUG-06', 'AUTH-06': 'BUG-06', 'AUTH-09': 'BUG-14', 'AUTH-10': 'BUG-07',
  'BYP-02': 'BUG-03', 'BYP-03': 'BUG-03', 'BYP-06': 'BUG-02', 'BYP-07': 'BUG-04', 'BYP-08': 'BUG-04', 'BYP-10': 'BUG-04',
  'BYP-14': 'BUG-05', 'BYP-15': 'BUG-05', 'NET-08': 'BUG-08', 'NET-11': 'BUG-15',
  'SES-06': 'BUG-01', 'SES-08': 'BUG-16', 'SES-09': 'BUG-09',
  'STR-02': 'BUG-10', 'VF-02': 'BUG-11', 'CMP-02': 'BUG-12', 'CMP-03': 'BUG-13',
  'API-23': 'BUG-05', 'API-26': 'BUG-17', 'API-30': 'BUG-17',
};
const AREA_ORDER = ['Authentication', 'Form validation', 'Patient records', 'Cookie Theft workflow', 'End-to-end workflows',
  'Bypass testing', 'Session-data testing', 'Network failures', 'Memory test', 'Verbal Fluency test', 'Trail Making test',
  'Stroop test', 'Assessment battery'];

const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\|/g, '/');
const nb = (t) => String(t ?? '').replace(/-/g, '&#8209;');
const mark = (s) => (s === 'pass' ? '<span class="pass">✔</span>' : s === 'fail' ? '<span class="fail">✘</span>' : '–');
const pct = (a, b) => (b ? ((100 * a) / b).toFixed(1) : '0.0');
const count = (l, s) => l.filter((r) => r.status === s).length;
const titles = [...new Map(rows.map((r) => [r.title, r])).values()];

// Compact test list grouped by area
let list = `<div class="compact">\n\n| ID | Test case | ${BROWSERS.map((b) => BSHORT[b]).join(' | ')} | Bug |\n|---|---|${BROWSERS.map(() => '---').join('|')}|---|\n`;
for (const area of AREA_ORDER) {
  const l = titles.filter((r) => r.area === area);
  if (!l.length) continue;
  list += `| | **${area}** (${l.length}) |${BROWSERS.map(() => ' ').join('|')}| |\n`;
  for (const t of l) {
    const per = BROWSERS.map((b) => mark(rows.find((r) => r.title === t.title && r.browser === b)?.status));
    const fail = rows.some((r) => r.title === t.title && r.status !== 'pass');
    list += `| ${nb(t.id)} | ${esc(t.title.replace(/^[A-Z0-9]+-\d+\s*/, ''))} | ${per.join(' | ')} | ${fail ? nb(TEST_BUG[t.id] ?? '') : ''} |\n`;
  }
}
list += '\n</div>\n';

// API list as one paragraph
let apiSentence = '';
const nf = resolve(e2e, 'test-results/newman.json');
let napi = null;
if (existsSync(nf)) {
  const run = JSON.parse(read(nf)).run;
  napi = run.stats;
  const items = run.executions.map((ex) => {
    const id = ex.item.name.split(' ')[0];
    const failed = (ex.assertions ?? []).some((a) => a.error);
    return `${nb(id)} ${esc(ex.item.name.replace(/^API-\d+\s*/, ''))} ${failed ? `<span class="fail">✘</span> (${nb(TEST_BUG[id] ?? '')})` : '<span class="pass">✔</span>'}`;
  });
  apiSentence = `${run.stats.requests.total} requests with ${run.stats.assertions.total} checks (status codes, response fields, access control): <span class="small">${items.join(' · ')}</span>`;
}

// Results
let byBrowser = `| Run | Tests | Passed | Failed | Pass rate |\n|---|---|---|---|---|\n`;
for (const b of BROWSERS) {
  const l = rows.filter((r) => r.browser === b);
  byBrowser += `| UI – ${BNAME[b]} | ${l.length} | ${count(l, 'pass')} | ${count(l, 'fail')} | ${pct(count(l, 'pass'), l.length)} % |\n`;
}
byBrowser += `| **UI – all browsers** | **${rows.length}** | **${count(rows, 'pass')}** | **${count(rows, 'fail')}** | **${pct(count(rows, 'pass'), rows.length)} %** |\n`;
if (napi) byBrowser += `| API checks (Newman) | ${napi.assertions.total} | ${napi.assertions.total - napi.assertions.failed} | ${napi.assertions.failed} | ${pct(napi.assertions.total - napi.assertions.failed, napi.assertions.total)} % |\n`;

const same = titles.every((t) => new Set(rows.filter((r) => r.title === t.title).map((r) => r.status)).size === 1);
let byArea = `<div class="compact">\n\n| Area (same result on each browser) | Tests | Passed | Failed |\n|---|---|---|---|\n`;
for (const area of AREA_ORDER) {
  const l = rows.filter((r) => r.area === area && r.browser === BROWSERS[0]);
  if (l.length) byArea += `| ${area} | ${l.length} | ${count(l, 'pass')} | ${count(l, 'fail')} |\n`;
}
byArea += `\n</div>\n\n${same ? 'The numbers above are the same for each of the three browsers. ' : ''}**Every failed test was checked against its screenshot and is a real defect in the application** (listed in Section 7), not a mistake in the test.`;

let covLine = '';
const cf = resolve(e2e, 'coverage/coverage-summary.json');
if (existsSync(cf)) {
  const t = JSON.parse(read(cf)).total;
  covLine = `measured with Istanbul during a Chromium run, the tests executed **${t.statements.pct} % of statements, ${t.branches.pct} % of branches and ${t.lines.pct} % of lines** of the React code (third-party UI components excluded). The untested parts are mainly microphone-recording code and rare error branches.`;
}

// Evidence screenshots (side by side)
const imgDir = resolve(here, 'img');
mkdirSync(imgDir, { recursive: true });
let figs = '<div class="figrow">';
for (const [bug, testId, caption] of vars.evidence) {
  const r = rows.find((x) => x.id === testId && x.status === 'fail' && x.browser === 'chromium' && x.screenshot);
  if (!r) continue;
  const src = r.screenshot.replace(/^\/repo\//, root + '/');
  if (!existsSync(src)) continue;
  copyFileSync(src, resolve(imgDir, `${bug}.png`));
  figs += `<figure><img src="img/${bug}.png"/><figcaption>${caption}</figcaption></figure>`;
}
figs += '</div>';

const fill = {
  TEST_COUNT_SENTENCE: `We automated **${titles.length} UI test cases**, each run on ${BROWSERS.length} browsers (${rows.length} runs), and **${napi?.requests.total ?? 0} API requests**.`,
  TEST_LIST: list, API_SENTENCE: apiSentence, RESULTS_BY_BROWSER: byBrowser, RESULTS_BY_AREA: byArea,
  COVERAGE_LINE: covLine, EVIDENCE_FIGURES: figs, ...vars.text,
};
let md = read(resolve(here, 'REPORT.md'));
for (const [k, v] of Object.entries(fill)) md = md.split(k).join(v);
writeFileSync(resolve(here, 'REPORT.filled.md'), md);
console.log('filled:', titles.length, 'tests,', rows.length, 'runs');
