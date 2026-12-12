// Headless phone-sized screenshots of dist/emo.html (portrait + landscape),
// plus tap-throughs of the part-exploration hotspots.
// Usage:  node scripts\emo-shot.mjs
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
const file = `file:///${path.join(projectDir, 'dist', 'emo.html').replace(/\\/g, '/')}`;
const views = [
  {name: 'emo-mobile-portrait', width: 390, height: 844, wait: 9000},
  {name: 'emo-mobile-landscape', width: 844, height: 390, wait: 15000},
];
for (const v of views) {
  const ctx = await browser.newContext({
    viewport: {width: v.width, height: v.height},
    isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: UA,
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(file, {waitUntil: 'load', timeout: 60000});
  await page.waitForTimeout(v.wait);
  const shot = path.join(shotsDir, `${v.name}.png`);
  await page.screenshot({path: shot});
  console.log(`${v.name} | ${v.width}x${v.height} | errors: ${errors.length ? errors.join(' ;; ') : 'none'} | ${shot}`);
  await ctx.close();
}

// Part-exploration shots: tap screen chip, then motor (-> xray), then battery
{
  const ctx = await browser.newContext({
    viewport: {width: 844, height: 390}, isMobile: true, hasTouch: true,
    deviceScaleFactor: 2, userAgent: UA,
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(file, {waitUntil: 'load', timeout: 60000});
  await page.waitForTimeout(13000);
  const shot = async (name) => {
    await page.screenshot({path: path.join(shotsDir, name)});
    console.log(`${name} | card: ${await page.locator('#pc-title').textContent()} | errors: ${errors.length ? errors.join(' ;; ') : 'none'}`);
  };
  await page.locator('[data-part="screen"]').dispatchEvent('click');
  await page.waitForTimeout(2500);
  await shot('emo-mobile-part-screen.png');
  await page.locator('[data-part="motor"]').dispatchEvent('click'); // enables xray, revealing the battery chip
  await page.waitForTimeout(2000);
  await page.locator('[data-part="battery"]').dispatchEvent('click');
  await page.waitForTimeout(2500);
  await shot('emo-mobile-part-battery.png');
  // manual mode: explode + head sliders (like the AGV manual drive)
  await page.locator('#btn-mode').dispatchEvent('click');
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    const set = (id, v) => { const s = document.querySelector(id); s.value = v; s.dispatchEvent(new Event('input', {bubbles: true})); };
    set('#man-explode', 70); set('#man-yaw', 35); set('#man-pitch', 18);
  });
  await page.waitForTimeout(2500);
  await page.screenshot({path: path.join(shotsDir, 'emo-mobile-manual.png')});
  console.log(`manual | box hidden: ${await page.locator('#manualbox').evaluate((e) => e.hidden)} | explode: ${await page.locator('#r-explode').textContent()} | mode btn: ${await page.locator('#btn-mode').textContent()} | errors: ${errors.length ? errors.join(' ;; ') : 'none'}`);
  await ctx.close();
}
await browser.close();
console.log('EMO MOBILE SHOTS DONE');
