'use strict';
/*
 * End-to-end test: loads the unpacked extension into Playwright's Chromium and serves
 * a stand-in for calendar.google.com. The stand-in copies the parts of Calendar's markup
 * the extension reads (role="dialog", data-key spans, aria-labelled inputs) and imitates
 * the Calendar behaviour that could break the panel: closing on an outside click, Enter
 * saving, Escape closing, a focus trap, and single-key shortcuts.
 *
 * Run: PLAYWRIGHT_PATH=/path/to/node_modules/playwright node test/e2e.js
 */
const path = require('path');
const fs = require('fs');
const assert = require('assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const EXT = path.resolve(__dirname, '..');
const SHOTS = path.join(__dirname, 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });

const QUICK_PAGE = `<!doctype html><html lang="en"><head><title>Google Calendar - Week of December 6, 2026</title>
<style>
  body { margin:0; font-family: Roboto, Arial, sans-serif; background:#f8fafd; height:100vh; overflow:hidden; }
  #grid { position:absolute; left:250px; top:60px; right:60px; bottom:0; background:#fff; border-radius:16px; }
  #gutter { position:absolute; left:12px; top:20px; font-size:10px; color:#444; }
  .surface { background: rgb(240,244,249); height:100%; padding:20px 24px; box-sizing:border-box; }
  .surface input[aria-label="Add title"] { font-size:22px; border:0; border-bottom:2px solid #0b57d0; background:none; width:100%; }
  #dt { margin-top:24px; border:0; background:none; font-size:14px; text-align:left; }
  #save { position:absolute; right:24px; bottom:20px; background:#0b57d0; color:#fff; border:0; border-radius:20px; padding:10px 24px; }
</style></head><body>
<div role="main"><div id="grid"><div id="gutter"><div>PT</div></div></div></div>
<script>
  window.__events = [];
  let dlg = null;
  function openDialog() {
    if (dlg) return;
    const wrap = document.createElement('div');
    wrap.id = 'wrap';
    wrap.style.cssText = 'position:absolute;z-index:5004;left:0;top:0';
    wrap.innerHTML = \`<div style="position:fixed;z-index:1005;left:454px;top:175px"><div style="position:absolute">
      <div role="dialog" aria-modal="true" id="dlg" style="overflow:hidden;width:488px;height:513px;border-radius:28px;box-shadow:0 1px 8px rgba(0,0,0,.2)">
        <div class="surface">
          <input aria-label="Add title" placeholder="Add title">
          <div id="other-tab" style="display:none">
            <span data-key="startDate">Friday, December 11</span><span data-key="startTime">9:00am</span>
            <span data-key="endTime">11:00am</span><span>(GMT+09:00) Japan Standard Time</span>
            <input aria-label="Start time" value="9:00am"><input aria-label="End time" value="11:00am">
            <input type="checkbox" aria-label="All day" checked>
          </div>
          <div id="collapsed"><button id="dt" type="button">
            <span aria-label=" Thursday, December 10 "><span data-key="startDate">Thursday, December 10</span></span>
            <span><span data-key="startTime">12:00pm</span> – <span data-key="endTime">1:00pm</span></span>
            <div><span class="tzlabel">Time zone</span> · Does not repeat</div>
          </button></div>
          <div id="expanded" style="display:none">
            <input aria-label="Start date" value="Thursday, December 10">
            <input role="combobox" aria-label="Start time" value="12:00pm">
            <input role="combobox" aria-label="End time" value="1:00pm">
            <label><input type="checkbox" aria-label="All day"> All day</label>
            <button type="button" class="tzlabel">Time zone</button>
          </div>
          <button id="save" type="button">Save</button>
        </div>
      </div></div></div>\`;
    document.body.appendChild(wrap);
    dlg = document.getElementById('dlg');
    dlg.addEventListener('keydown', e => {
      if (e.key === 'Enter') window.__events.push('saved');
      if (e.key === 'Escape') { window.__events.push('closed-by-escape'); closeDialog(); }
    });
    document.getElementById('save').addEventListener('click', () => window.__events.push('saved'));
    document.querySelector('input[aria-label="Add title"]').focus();
  }
  function closeDialog() { if (dlg) { document.getElementById('wrap').remove(); dlg = null; } }
  // Calendar closes the box on a click outside it
  document.addEventListener('mousedown', e => {
    if (dlg && !dlg.contains(e.target)) { window.__events.push('closed-by-outside-click'); closeDialog(); }
  });
  // Calendar keeps focus inside a modal
  document.addEventListener('focusin', e => {
    if (dlg && !dlg.contains(e.target)) { window.__events.push('focus-trapped'); document.querySelector('input[aria-label="Add title"]').focus(); }
  });
  // Single-key shortcuts, ignored while typing in a real input
  document.addEventListener('keydown', e => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
    if (/^[a-z]$/.test(e.key)) window.__events.push('shortcut-' + e.key);
  });
  window.setTimes = (st, et) => {
    document.querySelector('#collapsed [data-key="startTime"]').textContent = st;
    document.querySelector('#collapsed [data-key="endTime"]').textContent = et;
    document.querySelector('#expanded input[aria-label="Start time"]').value = st;
    document.querySelector('#expanded input[aria-label="End time"]').value = et;
  };
  window.setZoneLabel = t => { document.querySelectorAll('.tzlabel').forEach(e => { e.textContent = t; }); };
  window.expand = () => { document.getElementById('collapsed').style.display = 'none'; document.getElementById('expanded').style.display = ''; };
  window.setAllDay = v => { const b = document.querySelector('#expanded input[aria-label="All day"]'); b.checked = v; b.dispatchEvent(new Event('change', { bubbles: true })); };
  window.openDialog = openDialog;
  window.closeDialog = closeDialog;
  openDialog();
</script></body></html>`;

const EDITOR_PAGE = `<!doctype html><html lang="en"><head><title>Google Calendar - Event details</title>
<style> body { margin:0; font-family: Roboto, Arial, sans-serif; background:#fff; } .row { position:absolute; left:80px; top:92px; display:flex; gap:12px; align-items:center; font-size:14px; } input { width:100px; } </style>
</head><body>
<input aria-label="Title" placeholder="Add title" style="position:absolute;left:80px;top:29px;width:600px">
<div class="row">
  <input aria-label="Start date" value="Dec 10, 2026"><input aria-label="Start time" value="7:00am"> to
  <input aria-label="End time" value="8:00am"><input aria-label="End date" value="Dec 10, 2026">
  <span>(GMT+04:00) Gulf Standard Time - Dubai</span><button>Time zone</button>
</div>
</body></html>`;

const EDITOR_PAGE_BELOW = EDITOR_PAGE
  .replace('<span>(GMT+04:00) Gulf Standard Time - Dubai</span>', '')
  .replace('</body>', '').replace('<div class="row">', '<div><div class="row">')
  .replace('</html>', '<div style="position:absolute;left:80px;top:130px"><span>(GMT+00:00) British Time</span></div></div></body></html>');

async function panel(page) {
  return page.evaluate(() => {
    const host = document.querySelector('[data-gcz-host]');
    if (!host || !host.shadowRoot) return null;
    const sr = host.shadowRoot;
    const card = sr.querySelector('.card');
    const rows = Array.from(sr.querySelectorAll('.row')).map(r => ({
      name: r.querySelector('.name').textContent,
      code: r.querySelector('.code').textContent,
      time: r.querySelector('.time').textContent,
      day: (r.querySelector('.chip') || {}).textContent || '',
      src: r.classList.contains('src'),
    }));
    const results = Array.from(sr.querySelectorAll('.res')).map(r => r.querySelector('.name').textContent + ' ' + r.querySelector('.time').textContent);
    const cr = card.getBoundingClientRect();
    const dlg = document.querySelector('[role="dialog"]');
    const dr = dlg ? dlg.getBoundingClientRect() : null;
    return {
      inDialog: !!(dlg && dlg.contains(host)),
      sub: sr.querySelector('.sub').textContent,
      collapsed: card.classList.contains('collapsed'),
      searching: card.classList.contains('searching'),
      rows, results,
      card: { left: cr.left, top: cr.top, width: cr.width, height: cr.height },
      dialog: dr && { left: dr.left, right: dr.right, top: dr.top },
      fontFamily: getComputedStyle(sr.querySelector('.time')).fontFamily,
    };
  });
}

async function waitRows(page, pred, what) {
  const start = Date.now();
  let p = null;
  while (Date.now() - start < 5000) {
    p = await panel(page);
    if (p && pred(p)) return p;
    await page.waitForTimeout(80);
  }
  throw new Error('Timed out waiting for: ' + what + '\nLast panel state: ' + JSON.stringify(p, null, 1));
}

const byName = p => Object.fromEntries(p.rows.map(r => [r.name, r]));
const events = page => page.evaluate(() => window.__events.slice());

(async () => {
  const ctx = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    viewport: { width: 1512, height: 862 },
    timezoneId: 'America/Los_Angeles',
    locale: 'en-US',
    args: ['--disable-extensions-except=' + EXT, '--load-extension=' + EXT],
  });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'https://calendar.google.com' });
  await ctx.route('https://calendar.google.com/**', route => {
    const url = route.request().url();
    route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: url.includes('zone=below') ? EDITOR_PAGE_BELOW : url.includes('/eventedit') ? EDITOR_PAGE : QUICK_PAGE });
  });
  const page = ctx.pages()[0] || await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' || /Calendar Time Zones/.test(m.text())) errors.push(m.text()); });
  const step = (n) => console.log('  ✓ ' + n);

  await page.goto('https://calendar.google.com/calendar/u/0/r/week/2026/12/8');

  // 1. Default rows for 12-1pm PT on Thu Dec 10, 2026
  let p = await waitRows(page, x => x.rows.length === 6, 'six default rows');
  await page.waitForTimeout(250); // let the 140ms slide-in finish before measuring
  p = await panel(page);
  let r = byName(p);
  assert.deepEqual(p.rows.map(x => x.name), ['Pacific', 'Central', 'Eastern', 'London', 'India', 'China']);
  assert.equal(r.Pacific.time, '12 – 1pm');
  assert.equal(r.Central.time, '2 – 3pm');
  assert.equal(r.Eastern.time, '3 – 4pm');
  assert.equal(r.London.time, '8 – 9pm');
  assert.equal(r.India.time, '1:30 – 2:30am');
  assert.equal(r.India.day, 'Fri');
  assert.equal(r.China.time, '4 – 5am');
  assert.equal(r.Pacific.src, true);
  assert.equal(p.sub, 'Thu, Dec 10 · 1 hr');
  assert.ok(p.inDialog, 'panel lives inside the dialog element');
  assert.ok(p.card.left + p.card.width <= p.dialog.left - 8 && p.card.left + p.card.width >= p.dialog.left - 16, 'panel sits just left of the dialog');
  assert.equal(Math.round(p.card.top), Math.round(p.dialog.top));
  assert.match(p.fontFamily, /Google Sans/);
  await page.screenshot({ path: path.join(SHOTS, '1-default.png') });
  step('default six zones, placed beside the create box');

  // 2. Times change live, in collapsed and expanded modes
  await page.evaluate(() => window.setTimes('9:00am', '10:30am'));
  p = await waitRows(page, x => byName(x).Pacific && byName(x).Pacific.time === '9 – 10:30am', 'updated times');
  assert.equal(byName(p).London.time, '5 – 6:30pm');
  assert.equal(p.sub, 'Thu, Dec 10 · 1.5 hr');
  await page.evaluate(() => { window.expand(); window.setTimes('3:00pm', '4:00pm'); });
  p = await waitRows(page, x => byName(x).Pacific.time === '3 – 4pm', 'expanded-mode times');
  assert.equal(byName(p).India.time, '4:30 – 5:30am');
  step('follows time changes');

  // 3. Event time zone set to Eastern through the Time zone button
  await page.evaluate(() => window.setZoneLabel('(GMT-05:00) Eastern Time - New York'));
  p = await waitRows(page, x => byName(x).Eastern.src, 'Eastern becomes the event zone');
  assert.equal(byName(p).Eastern.time, '3 – 4pm');
  assert.equal(byName(p).Pacific.time, '12 – 1pm');
  await page.evaluate(() => window.setZoneLabel('Time zone'));
  await waitRows(page, x => byName(x).Pacific.src, 'back to Pacific');
  step('follows the event time zone');

  // 4. Search opens inline with suggestions; typing does not leak to Calendar
  await page.evaluate(() => { window.__events.length = 0; });
  await page.locator('button.add').click();
  p = await waitRows(page, x => x.searching && x.results.length > 0, 'suggestions');
  assert.ok(p.results.some(t => t.startsWith('Dubai')), 'Dubai suggested');
  await page.screenshot({ path: path.join(SHOTS, '2-suggestions.png') });
  const input = page.locator('input[aria-label="Search time zones"]');
  await input.pressSequentially('karachi', { delay: 15 });
  p = await waitRows(page, x => x.results[0] && x.results[0].startsWith('Karachi'), 'Karachi result');
  assert.match(p.results[0], /^Karachi 4 – 5am$/);
  await page.screenshot({ path: path.join(SHOTS, '3-search.png') });
  await page.keyboard.press('Enter');
  p = await waitRows(page, x => byName(x).Karachi, 'Karachi pinned');
  assert.deepEqual(p.rows.map(x => x.name), ['Pacific', 'Central', 'Eastern', 'London', 'Karachi', 'India', 'China']);
  assert.equal(await input.evaluate(el => el.matches(':focus')), true, 'search keeps focus for the next add');
  await page.keyboard.press('Escape');
  p = await waitRows(page, x => !x.searching, 'search closed');
  let ev = await events(page);
  assert.deepEqual(ev, [], 'Calendar saw no keys, clicks or focus changes: ' + JSON.stringify(ev));
  assert.ok(await page.locator('[role="dialog"]').count(), 'create box still open');
  step('inline search adds Karachi; Calendar never saw the typing, Enter or Escape');

  // 5. Remove a row with its hover button
  await page.locator('.row', { hasText: 'Karachi' }).hover();
  await page.locator('button[aria-label="Remove Karachi"]').click();
  p = await waitRows(page, x => !byName(x).Karachi, 'Karachi removed');
  assert.equal(p.rows.length, 6);
  step('removes a zone');

  // 6. Click a suggestion, then check it survives a reload
  await page.locator('button.add').click();
  await page.locator('.res', { hasText: 'Dubai' }).click();
  p = await waitRows(page, x => byName(x).Dubai, 'Dubai pinned by click');
  ev = await events(page);
  assert.deepEqual(ev, [], 'clicks inside the panel did not close the box: ' + JSON.stringify(ev));
  await page.reload();
  p = await waitRows(page, x => x.rows.length === 7, 'seven rows after reload');
  assert.equal(byName(p).Dubai.time, '12 – 1am');
  assert.equal(byName(p).Dubai.day, 'Fri');
  step('saved list survives a reload (chrome.storage)');

  // 7. Copy for email
  await page.locator('button[aria-label="Copy times"]').click();
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  assert.equal(clip, 'Thu, Dec 10: 12pm PT / 2pm CT / 3pm ET / 8pm GMT / 12am GST (Fri) / 1:30am IST (Fri) / 4am China (Fri)');
  step('copy line: ' + clip);

  // 8. Collapse persists
  await page.locator('button[aria-label="Collapse"]').click();
  p = await waitRows(page, x => x.collapsed, 'collapsed');
  assert.ok(p.card.height < 60, 'collapsed card is just the header');
  await page.screenshot({ path: path.join(SHOTS, '4-collapsed.png') });
  await page.reload();
  p = await waitRows(page, x => x.rows.length === 7, 'rows after reload');
  assert.equal(p.collapsed, true);
  await page.locator('button[aria-label="Expand"]').click();
  await waitRows(page, x => !x.collapsed, 'expanded');
  step('collapse state persists');

  // 9. All-day events hide the panel; closing the box removes it
  await page.evaluate(() => { window.expand(); window.setAllDay(true); });
  await page.waitForFunction(() => !document.querySelector('[data-gcz-host]'));
  await page.evaluate(() => window.setAllDay(false));
  await waitRows(page, x => x.rows.length === 7, 'back after all-day off');
  await page.evaluate(() => window.closeDialog());
  await page.waitForFunction(() => !document.querySelector('[data-gcz-host]'));
  step('hides for all-day events and when the box closes');

  // 10. Dragging the box: the card follows it, and flips right when the box nears the left edge
  await page.evaluate(() => window.openDialog());
  const moveBox = (x) => page.evaluate((x) => { document.getElementById('dlg').parentElement.parentElement.style.left = x + 'px'; }, x);
  await moveBox(800);
  p = await waitRows(page, x => x.dialog && Math.round(x.dialog.left) === 800 && x.card.left + x.card.width <= 792, 'follows the box right, stays on its left');
  await moveBox(200);
  p = await waitRows(page, x => x.dialog && Math.round(x.dialog.left) === 200 && x.card.left >= x.dialog.right + 8, 'flips right near the left edge');
  await moveBox(454);
  await waitRows(page, x => x.dialog && x.card.left + x.card.width <= x.dialog.left - 8, 'back on the left');
  step('card follows a dragged box and keeps clear of it');

  // 11. Narrow window: the card stays on screen
  await page.setViewportSize({ width: 1000, height: 700 });
  p = await waitRows(page, x => x.rows.length === 7 && x.card.left + x.card.width <= 1000, 'fits a narrow window');
  assert.ok(p.card.top + p.card.height <= 700, 'fits vertically');
  await page.setViewportSize({ width: 1512, height: 862 });
  step('stays on screen in a narrow window');

  // 12. Full event editor ("More options")
  await page.goto('https://calendar.google.com/calendar/u/0/r/eventedit');
  p = await waitRows(page, x => x.rows.length >= 7, 'editor rows');
  r = byName(p);
  assert.equal(p.inDialog, false);
  assert.equal(r.Dubai.src, true, 'Dubai is the event zone');
  assert.equal(r.Dubai.time, '7 – 8am');
  assert.equal(r.Pacific.time, '7 – 8pm');
  assert.equal(r.Pacific.day, 'Wed');
  assert.equal(r.India.time, '8:30 – 9:30am');
  await page.screenshot({ path: path.join(SHOTS, '5-full-editor.png') });
  step('full editor, event set to Dubai time');

  // 13. Full editor with the zone label on its own line, below the row that holds the "Time zone" button
  await page.goto('https://calendar.google.com/calendar/u/0/r/eventedit?zone=below');
  p = await waitRows(page, x => x.rows.length >= 7, 'editor rows, label below');
  r = byName(p);
  assert.equal(r.London.src, true, 'London is the event zone');
  assert.equal(r.London.time, '7 – 8am');
  assert.equal(r.Pacific.time, '11pm – 12am');
  assert.equal(r.Pacific.day, 'Wed');
  step('full editor, zone label on the line below the times');

  assert.deepEqual(errors, [], 'no page errors');
  await ctx.close();
  console.log('\nAll end-to-end checks passed. Screenshots in ' + SHOTS);
})().catch(async e => {
  console.error('\nFAILED:', e.message);
  process.exit(1);
});
