// Headless screenshots of showcase.html (desktop full-page + phone + demo).
// Usage:  node scripts\show-shot.mjs
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {existsSync, readdirSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.dirname(here);
const skillDir = path.join(process.env.USERPROFILE || 'C:\\Users\\Administrator',
  '.config', 'opencode', 'skills', 'teardown');
const {chromium} = createRequire(path.join(skillDir, 'package.json'))('playwright');

function findBrowserExe(prefix, rels) {
  const root = path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');
  try {
    for (const d of readdirSync(root).filter((n) => n.startsWith(prefix)).sort().reverse()) {
      for (const rel of rels) {
        const p = path.join(root, d, rel);
        if (existsSync(p)) return p;
      }
    }
  } catch { /* fall through */ }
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

const shotsDir = path.join(projectDir, 'screenshots');
await mkdir(shotsDir, {recursive: true});
const browser = await chromium.launch({
  ...(fullExe ? {executablePath: fullExe} : {}),
  args: ['--enable-unsafe-swiftshader', '--hide-scrollbars'],
});
const file = `file:///${path.join(projectDir, 'showcase.html').replace(/\\/g, '/')}`;

// desktop full page
{
  const ctx = await browser.newContext({viewport: {width: 1440, height: 900}});
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(file, {waitUntil: 'load', timeout: 60000});
  await page.waitForTimeout(3200);
  // scroll through to trigger reveals + counters, then back to top
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 500) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 180));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(1200);
  await page.screenshot({path: path.join(shotsDir, 'show-desktop.png'), fullPage: true});
  console.log(`show-desktop | errors: ${errors.length ? errors.join(' ;; ') : 'none'}`);
  await ctx.close();
}

// phone portrait + explode demo interaction
{
  const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
  const ctx = await browser.newContext({
    viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true,
    deviceScaleFactor: 2, userAgent: UA,
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(file, {waitUntil: 'load', timeout: 60000});
  await page.waitForTimeout(2800);
  await page.screenshot({path: path.join(shotsDir, 'show-mobile.png')});
  console.log(`show-mobile | errors: ${errors.length ? errors.join(' ;; ') : 'none'}`);
  await page.evaluate(() => {
    const s = document.querySelector('#demo-range');
    s.value = 75;
    s.dispatchEvent(new Event('input', {bubbles: true}));
    document.querySelector('#try').scrollIntoView();
  });
  await page.waitForTimeout(1600);
  await page.screenshot({path: path.join(shotsDir, 'show-mobile-explode.png')});
  console.log(`show-mobile-explode | val: ${await page.locator('#demo-val').textContent()} | errors: ${errors.length ? errors.join(' ;; ') : 'none'}`);
  await ctx.close();
}
await browser.close();
console.log('SHOWCASE SHOTS DONE');
