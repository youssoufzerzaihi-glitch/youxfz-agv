// Load every built page in headless Chromium, report console/page errors,
// and save a screenshot per page into ../screenshots/.
// Usage:  node scripts\verify.mjs
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {existsSync, readdirSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.dirname(here);
const skillDir = path.join(process.env.USERPROFILE || 'C:\\Users\\Administrator',
  '.config', 'opencode', 'skills', 'teardown');

// playwright is installed inside the skill folder; resolve it from there.
const {chromium} = createRequire(path.join(skillDir, 'package.json'))('playwright');

const pages = ['agv', 'v8-live', 'cessna-live', 'strandbeest-live'];
const shotsDir = path.join(projectDir, 'screenshots');
await mkdir(shotsDir, {recursive: true});

// Headless shell is the default; fall back to the full Chromium build if it
// is not downloaded yet (e.g. while `playwright install` is still running).
function findBrowserExe(prefix, rels) {
  const root = path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');
  try {
    for (const d of readdirSync(root).filter((n) => n.startsWith(prefix)).sort().reverse()) {
      for (const rel of rels) {
        const p = path.join(root, d, rel);
        if (existsSync(p)) return p;
      }
    }
  } catch { /* fall through to playwright default */ }
  return undefined;
}
const shellExe = findBrowserExe('chromium_headless_shell-', [path.join('chrome-headless-shell-win64', 'chrome-headless-shell.exe')]);
const sysChrome = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].find((p) => existsSync(p));
const fullExe = shellExe ? undefined
  : (findBrowserExe('chromium-', [path.join('chrome-win64', 'chrome.exe'), path.join('chrome-win', 'chrome.exe')]) || sysChrome);
console.log('browser:', shellExe || fullExe || '(playwright default)');
const browser = await chromium.launch({
  ...(fullExe ? {executablePath: fullExe} : {}),
  args: ['--enable-unsafe-swiftshader', '--hide-scrollbars'],
});
let failed = false;

for (const name of pages) {
  const file = path.join(projectDir, 'dist', `${name}.html`);
  const page = await browser.newPage({viewport: {width: 1600, height: 900}});
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  try {
    await page.goto(`file:///${file.replace(/\\/g, '/')}`, {waitUntil: 'load', timeout: 60000});
    await page.waitForTimeout(6000); // shader warm-up + first frames
    const shot = path.join(shotsDir, `${name}.png`);
    await page.screenshot({path: shot});
    console.log(`${name} | title: ${await page.title()} | errors: ${errors.length ? errors.join(' ;; ') : 'none'} | shot: ${shot}`);
    if (errors.length) failed = true;
  } catch (e) {
    failed = true;
    console.log(`${name} | FAILED: ${e.message}`);
  }
  await page.close();
}

await browser.close();
console.log(failed ? 'VERIFY: WITH ERRORS' : 'VERIFY: OK');
process.exit(failed ? 1 : 0);
