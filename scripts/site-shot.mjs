// Headless screenshots of the redesigned site pages (index + showcase).
// Usage:  node scripts\site-shot.mjs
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
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const fileOf = (name) => `file:///${path.join(projectDir, name).replace(/\\/g, '/')}`;

async function desktopShot(fileName, outName) {
  const ctx = await browser.newContext({viewport: {width: 1440, height: 900}});
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(fileOf(fileName), {waitUntil: 'load', timeout: 60000});
  await page.waitForTimeout(3000);
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 500) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 170));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(1100);
  await page.screenshot({path: path.join(shotsDir, outName), fullPage: true});
  console.log(`${outName} | errors: ${errors.length ? errors.join(' ;; ') : 'none'}`);
  await ctx.close();
}

async function mobileShot(fileName, outName) {
  const ctx = await browser.newContext({
    viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true,
    deviceScaleFactor: 2, userAgent: UA,
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(fileOf(fileName), {waitUntil: 'load', timeout: 60000});
  await page.waitForTimeout(2800);
  await page.screenshot({path: path.join(shotsDir, outName)});
  console.log(`${outName} | errors: ${errors.length ? errors.join(' ;; ') : 'none'}`);
  await ctx.close();
}

await desktopShot('index.html', 'site-home-desktop.png');
await mobileShot('index.html', 'site-home-mobile.png');
await mobileShot('showcase.html', 'site-show-mobile.png');
await browser.close();
console.log('SITE SHOTS DONE');
