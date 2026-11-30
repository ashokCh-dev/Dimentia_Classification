// Builds REPORT.md → report.html (pandoc) → PDF (Chromium print). Usage: node build-report.mjs <output.pdf>
import { execFileSync } from 'child_process';
import { createRequire } from 'module';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(resolve(here, '../../e2e/package.json'));
const { chromium } = require('@playwright/test');
const out = resolve(process.argv[2] ?? resolve(here, 'report.pdf'));

execFileSync('pandoc', ['REPORT.filled.md', '-o', 'report.html', '--standalone', '--embed-resources',
  '--css', 'report.css', '--metadata', 'title=CSE731 Final Project Report', '--metadata', 'pagetitle=CSE731 Report',
  '-V', 'title='], { cwd: here, stdio: 'inherit' });

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto('file://' + resolve(here, 'report.html'));
await page.pdf({ path: out, format: 'A4', printBackground: true, displayHeaderFooter: true,
  headerTemplate: '<span></span>',
  footerTemplate: '<div style="font-size:8px;width:100%;text-align:center;color:#64748b">CSE731 Software Testing – CogniCare E2E Testing · page <span class="pageNumber"></span> of <span class="totalPages"></span></div>',
  margin: { top: '16mm', bottom: '18mm', left: '15mm', right: '15mm' } });
await browser.close();
console.log('wrote', out);
