'use strict';
/*
 * Takes the README screenshots: the real extension, loaded in Chromium, over the sample calendar
 * in demo-calendar.js. The install shot is Chromium's own extensions page.
 *
 * Run: PLAYWRIGHT_PATH=/path/to/node_modules/playwright npm run screenshots
 */
const path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const demo = require('./demo-calendar.js');

const EXT = path.resolve(process.env.EXT_DIR || path.join(__dirname, '..'));
const OUT = path.join(__dirname, 'screenshots');
const W = 1680, H = 860;

(async () => {
  const ctx = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true, viewport: { width: W, height: H }, deviceScaleFactor: 2,
    timezoneId: 'America/Los_Angeles', locale: 'en-US',
    args: ['--disable-extensions-except=' + EXT, '--load-extension=' + EXT],
  });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'https://calendar.google.com' });
  let opts = { width: W };
  await ctx.route('https://calendar.google.com/**', r => r.fulfill({
    status: 200, contentType: 'text/html; charset=utf-8',
    body: r.request().url().includes('/eventedit') ? demo.editorPage() : demo.weekPage(opts),
  }));
  const page = ctx.pages()[0] || await ctx.newPage();
  const open = async (url) => {
    await page.goto('https://calendar.google.com/calendar/u/0/r/' + url);
    await page.locator('[data-gcz-host] .row').first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
  };
  const shot = (name, clip) => page.screenshot({ path: path.join(OUT, name + '.png'), clip });
  const week = 'week/2027/1/14';
  const box = { x: 222, y: 0, width: 1090, height: 660 };
  const close = { x: 222, y: 124, width: 880, height: 540 };

  await open(week);
  await shot('create-box', box);

  await page.locator('button.add').click();
  await page.locator('input[aria-label="Search time zones"]').pressSequentially('dub', { delay: 20 });
  await page.waitForTimeout(300);
  await shot('search', close);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  await page.locator('button[aria-label="Copy times"]').click();
  console.log('copied:', await page.evaluate(() => navigator.clipboard.readText()));

  await page.setViewportSize({ width: 1180, height: 460 });
  await open('eventedit');
  await shot('full-editor', { x: 0, y: 0, width: 1180, height: 460 });

  await page.setViewportSize({ width: W, height: H });
  opts = { width: W, dark: true };
  await page.mouse.move(1500, 700);
  await open(week);
  await shot('dark', close);

  await page.setViewportSize({ width: 1100, height: 420 });
  await page.goto('chrome://extensions');
  await page.waitForTimeout(600);
  const dev = page.locator('#devMode');
  if (await dev.getAttribute('aria-pressed') !== 'true') await dev.click();
  await page.waitForTimeout(900);
  await shot('install', { x: 0, y: 0, width: 1100, height: 420 });
  await ctx.close();
})().catch(e => { console.error(e); process.exit(1); });
