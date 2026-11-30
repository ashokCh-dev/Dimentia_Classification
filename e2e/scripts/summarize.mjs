// Combines Playwright JSON results (one or more runs) and the Newman report into summary tables.
// Usage: node scripts/summarize.mjs test-results/host/results.json test-results/webkit/results.json
import { readFileSync, existsSync, writeFileSync } from 'fs';

const AREAS = {
  AUTH: 'Authentication', VAL: 'Form validation', PAT: 'Patient records', ASM: 'Cookie Theft workflow',
  E2E: 'End-to-end workflows', BYP: 'Bypass testing', SES: 'Session-data testing', NET: 'Network failures',
  MEM: 'Memory test', VF: 'Verbal Fluency test', TMT: 'Trail Making test', STR: 'Stroop test', CMP: 'Assessment battery',
};

const rows = []; // { id, area, title, browser, status, durationMs }
for (const file of process.argv.slice(2)) {
  if (!existsSync(file)) { console.error('missing', file); continue; }
  const json = JSON.parse(readFileSync(file, 'utf8'));
  const walk = (suite) => {
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests) {
        const id = (spec.title.match(/^([A-Z0-9]+-\d+)/) ?? [])[1] ?? spec.title;
        const prefix = id.split('-')[0];
        const last = t.results[t.results.length - 1] ?? {};
        rows.push({ id, area: AREAS[prefix] ?? prefix, title: spec.title, browser: t.projectName,
          status: t.status === 'expected' ? 'pass' : t.status === 'skipped' ? 'skip' : t.status === 'flaky' ? 'flaky' : 'fail',
          durationMs: t.results.reduce((s, r) => s + (r.duration ?? 0), 0), error: (last.error?.message ?? '').replace(/\x1b\[[0-9;]*m/g, '').split('\n')[0],
          screenshot: (last.attachments ?? []).find((a) => a.name === 'screenshot')?.path ?? null });
      }
    }
    (suite.suites ?? []).forEach(walk);
  };
  json.suites.forEach(walk);
}

const browsers = [...new Set(rows.map((r) => r.browser))];
const count = (list, s) => list.filter((r) => r.status === s).length;
const pct = (a, b) => (b ? ((100 * a) / b).toFixed(1) : '0.0');

let md = '## UI test results by browser\n\n| Browser | Total | Passed | Failed | Pass rate |\n|---|---|---|---|---|\n';
for (const b of browsers) {
  const l = rows.filter((r) => r.browser === b);
  md += `| ${b} | ${l.length} | ${count(l, 'pass')} | ${count(l, 'fail')} | ${pct(count(l, 'pass'), l.length)} % |\n`;
}
md += `| **All** | ${rows.length} | ${count(rows, 'pass')} | ${count(rows, 'fail')} | ${pct(count(rows, 'pass'), rows.length)} % |\n`;

md += '\n## UI test results by area (all browsers)\n\n| Area | Tests per browser | ' + browsers.map((b) => `${b} pass/fail`).join(' | ') + ' |\n|---|---|' + browsers.map(() => '---').join('|') + '|\n';
for (const area of Object.values(AREAS)) {
  const l = rows.filter((r) => r.area === area);
  if (!l.length) continue;
  md += `| ${area} | ${l.length / browsers.length} | ` + browsers.map((b) => { const x = l.filter((r) => r.browser === b); return `${count(x, 'pass')} / ${count(x, 'fail')}`; }).join(' | ') + ' |\n';
}

md += '\n## Failed tests\n\n| Test | ' + browsers.join(' | ') + ' | First error line |\n|---|' + browsers.map(() => '---').join('|') + '|---|\n';
const failedIds = [...new Set(rows.filter((r) => r.status !== 'pass').map((r) => r.title))];
for (const title of failedIds) {
  const l = rows.filter((r) => r.title === title);
  md += `| ${title} | ` + browsers.map((b) => (l.find((r) => r.browser === b)?.status ?? '-')).join(' | ') + ` | ${(l.find((r) => r.status !== 'pass')?.error ?? '').slice(0, 90).replace(/\|/g, '/')} |\n`;
}

const newmanFile = 'test-results/newman.json';
if (existsSync(newmanFile)) {
  const n = JSON.parse(readFileSync(newmanFile, 'utf8')).run;
  const a = n.stats.assertions;
  md += `\n## API tests (Newman)\n\n| Requests | Assertions | Passed | Failed | Pass rate |\n|---|---|---|---|---|\n| ${n.stats.requests.total} | ${a.total} | ${a.total - a.failed} | ${a.failed} | ${pct(a.total - a.failed, a.total)} % |\n\nFailed assertions:\n`;
  for (const f of n.failures) md += `- ${f.source.name}: ${f.error.test} (${f.error.message})\n`;
}

const covFile = 'coverage/coverage-summary.json';
if (existsSync(covFile)) {
  const c = JSON.parse(readFileSync(covFile, 'utf8'));
  md += '\n## Frontend code coverage (Chromium run)\n\n| File | Statements | Branches | Functions | Lines |\n|---|---|---|---|---|\n';
  for (const [file, v] of Object.entries(c)) {
    const name = file === 'total' ? '**Total**' : file.replace(/.*\/src\//, 'src/');
    md += `| ${name} | ${v.statements.pct} % | ${v.branches.pct} % | ${v.functions.pct} % | ${v.lines.pct} % |\n`;
  }
}

writeFileSync('test-results/SUMMARY.md', md);
writeFileSync('test-results/summary-rows.json', JSON.stringify(rows, null, 2));
console.log(md);
