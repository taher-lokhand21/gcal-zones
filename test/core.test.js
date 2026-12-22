'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../src/core.js');

const REF = { y: 2026, m: 11, d: 8 }; // the week of Dec 8, 2026

function ev(fields) {
  return G.buildEvent(Object.assign({ ref: REF, zone: 'America/Los_Angeles' }, fields));
}
function rowsByName(e, zones) {
  const out = {};
  for (const r of G.computeRows(e, zones || G.DEFAULT_ZONES)) out[r.name] = r;
  return out;
}

test('parseTime: 12-hour, 24-hour and words', () => {
  assert.deepEqual(G.parseTime('12:00pm'), { min: 720, h12: true });
  assert.deepEqual(G.parseTime('11:30am'), { min: 690, h12: true });
  assert.deepEqual(G.parseTime('12am'), { min: 0, h12: true });
  assert.deepEqual(G.parseTime('1:05 PM'), { min: 785, h12: true });
  assert.deepEqual(G.parseTime('7 p.m.'), { min: 1140, h12: true });
  assert.deepEqual(G.parseTime('13:00'), { min: 780, h12: false });
  assert.deepEqual(G.parseTime('noon'), { min: 720, h12: true });
  assert.equal(G.parseTime('25:00'), null);
  assert.equal(G.parseTime('13pm'), null);
  assert.equal(G.parseTime(''), null);
});

test('parseDate: quick-create text without a year uses the visible week', () => {
  assert.deepEqual(G.parseDate('Thursday, December 10', REF), { y: 2026, m: 11, d: 10 });
});

test('parseDate: full editor text with a year', () => {
  assert.deepEqual(G.parseDate('Dec 10, 2026', REF), { y: 2026, m: 11, d: 10 });
  assert.deepEqual(G.parseDate('10 December 2027', REF), { y: 2027, m: 11, d: 10 });
  assert.deepEqual(G.parseDate('2026-03-09', REF), { y: 2026, m: 2, d: 9 });
});

test('parseDate: year boundary picks the year whose weekday matches', () => {
  // Week of Dec 27, 2026 shows Saturday, January 2 -> 2027
  assert.deepEqual(G.parseDate('Saturday, January 2', { y: 2026, m: 11, d: 27 }), { y: 2027, m: 0, d: 2 });
  // Week of Jan 3, 2027 shows Wednesday, December 30 -> 2026
  assert.deepEqual(G.parseDate('Wednesday, December 30', { y: 2027, m: 0, d: 3 }), { y: 2026, m: 11, d: 30 });
});

test('parseDate: rejects impossible dates', () => {
  assert.equal(G.parseDate('Feb 30, 2026', REF), null);
  assert.equal(G.parseDate('Does not repeat', REF), null);
});

test('buildEvent: 12-1pm Pacific on Dec 10, 2026 is 20:00 UTC', () => {
  const e = ev({ startDate: 'Thursday, December 10', startTime: '12:00pm', endTime: '1:00pm' });
  assert.equal(e.startTs, Date.UTC(2026, 11, 10, 20, 0));
  assert.equal(e.endTs, Date.UTC(2026, 11, 10, 21, 0));
});

test('default zones for 12-1pm PT on Thu Dec 10, 2026', () => {
  const e = ev({ startDate: 'Thursday, December 10', startTime: '12:00pm', endTime: '1:00pm' });
  const rows = G.computeRows(e, G.DEFAULT_ZONES);
  assert.deepEqual(rows.map(r => r.name), ['Pacific', 'Central', 'Eastern', 'London', 'India', 'China']);
  const by = rowsByName(e);
  assert.equal(by.Pacific.time, '12 – 1pm');
  assert.equal(by.Central.time, '2 – 3pm');
  assert.equal(by.Eastern.time, '3 – 4pm');
  assert.equal(by.London.time, '8 – 9pm');
  assert.equal(by.India.time, '1:30 – 2:30am');
  assert.equal(by.China.time, '4 – 5am');
  assert.equal(by.India.shift, 1);
  assert.equal(by.India.dayShort, 'Fri');
  assert.equal(by.China.dayShort, 'Fri');
  assert.equal(by.London.shift, 0);
  assert.equal(by.Pacific.src, true);
  assert.equal(by.Eastern.src, false);
  assert.equal(by.Pacific.code, 'PT');
  assert.equal(by.Central.code, 'CT');
  assert.equal(by.Eastern.code, 'ET');
  assert.equal(by.London.code, 'GMT');
  assert.equal(by.India.code, 'IST');
  assert.equal(by.China.code, 'GMT+8');
  assert.equal(by.Pacific.cls, 'work');
  assert.equal(by.London.cls, 'edge');
  assert.equal(by.India.cls, 'night');
});

test('ranges that cross noon keep both am and pm', () => {
  const e = ev({ startDate: 'Thursday, December 10', startTime: '11:30am', endTime: '12:30pm' });
  assert.equal(rowsByName(e).Pacific.time, '11:30am – 12:30pm');
});

test('US already on summer time, UK not yet: London is 7 hours ahead of PT', () => {
  // US DST starts Mar 8, 2026; UK BST starts Mar 29, 2026
  const e = G.buildEvent({ ref: REF, zone: 'America/Los_Angeles', startDate: 'Mar 10, 2026', startTime: '9:00am', endTime: '10:00am' });
  const by = rowsByName(e);
  assert.equal(by.London.time, '4 – 5pm');
  assert.equal(by.London.code, 'GMT');
  assert.equal(by.Pacific.code, 'PT');
  assert.equal(by.India.time, '9:30 – 10:30pm');
});

test('summer: London shows BST', () => {
  const e = G.buildEvent({ ref: REF, zone: 'America/Los_Angeles', startDate: 'Jul 14, 2026', startTime: '9:00am', endTime: '10:00am' });
  const by = rowsByName(e);
  assert.equal(by.London.time, '5 – 6pm');
  assert.equal(by.London.code, 'BST');
});

test('event set to Eastern via the Time zone button', () => {
  const zone = G.zoneFromGoogleLabel('(GMT-05:00) Eastern Time - New York');
  assert.equal(zone, 'America/New_York');
  const e = G.buildEvent({ ref: REF, zone, startDate: 'Thursday, December 10', startTime: '12:00pm', endTime: '1:00pm' });
  const by = rowsByName(e);
  assert.equal(by.Pacific.time, '9 – 10am');
  assert.equal(by.Eastern.time, '12 – 1pm');
  assert.equal(by.Eastern.src, true);
  assert.equal(by.Pacific.src, false);
});

test('Google labels map to zones, including half-hour offsets', () => {
  const k = G.zoneFromGoogleLabel('(GMT+05:30) India Standard Time - Kolkata', Date.UTC(2026, 11, 10));
  assert.equal(G.offsetMinutes(k, Date.UTC(2026, 11, 10)), 330);
  assert.equal(G.zoneFromGoogleLabel('(GMT-08:00) Pacific Time - Los Angeles'), 'America/Los_Angeles');
  assert.equal(G.zoneFromGoogleLabel('(GMT+00:00) United Kingdom Time - London'), 'Europe/London');
  // Unknown city falls back to a zone with the same offset
  const z = G.zoneFromGoogleLabel('(GMT+04:00) Somewhere Time - Nowhereville', Date.UTC(2026, 11, 10));
  assert.equal(G.offsetMinutes(z, Date.UTC(2026, 11, 10)), 240);
});

test('Calendar picker names without a city ("British Time")', () => {
  const ts = Date.UTC(2026, 11, 10);
  assert.equal(G.zoneFromGoogleLabel('(GMT+00:00) British Time', ts), 'Europe/London');
  assert.equal(G.zoneFromGoogleLabel('(GMT+04:00) Gulf Standard Time', ts), 'Asia/Dubai');
  assert.equal(G.zoneFromGoogleLabel('(GMT+05:30) India Standard Time', ts), 'Asia/Kolkata');
  // Unknown name: prefer a zone from the user's own list with the same offset
  assert.equal(G.zoneFromGoogleLabel('(GMT+05:00) Some New Name', ts, ['Asia/Karachi']), 'Asia/Karachi');
  // London-time event: the London row is the event zone and no temporary UTC row appears
  const e = G.buildEvent({ ref: REF, zone: G.zoneFromGoogleLabel('(GMT+00:00) British Time', ts), startDate: 'Thursday, December 10', startTime: '11:30am', endTime: '12:30pm' });
  const rows = G.computeRows(e, G.DEFAULT_ZONES);
  assert.equal(rows.length, 6);
  assert.deepEqual(rows.filter(r => r.src).map(r => r.name), ['London']);
  assert.equal(rows.find(r => r.name === 'Pacific').time, '3:30 – 4:30am');
});

test('search result subtitles stay short', () => {
  const e = ev({ startDate: 'Thursday, December 10', startTime: '12:00pm', endTime: '1:00pm' });
  const meta = z => G.resultMeta(z, G.rowFor(e, z));
  assert.equal(meta({ tz: 'America/Denver', name: 'Mountain' }), 'MT · Denver');
  assert.equal(meta({ tz: 'Asia/Dubai', name: 'Dubai' }), 'GST · GMT+4');
  assert.equal(meta({ tz: 'Asia/Almaty', name: 'Almaty' }), G.zoneCode('Asia/Almaty', e.startTs));
});

test('event zone missing from the list gets a temporary row', () => {
  const e = G.buildEvent({ ref: REF, zone: 'Asia/Dubai', startDate: 'Thursday, December 10', startTime: '10:00am', endTime: '11:00am' });
  const rows = G.computeRows(e, G.DEFAULT_ZONES);
  const dubai = rows.find(r => r.temp);
  assert.ok(dubai);
  assert.equal(dubai.name, 'Dubai');
  assert.equal(dubai.src, true);
  assert.equal(dubai.time, '10 – 11am');
  assert.equal(rows.length, 7);
});

test('overnight event ends the next day', () => {
  const e = ev({ startDate: 'Thursday, December 10', startTime: '11:00pm', endTime: '12:00am' });
  assert.equal(e.endTs - e.startTs, 3600e3);
  assert.equal(rowsByName(e).Pacific.time, '11pm – 12am');
});

test('24-hour calendars stay 24-hour', () => {
  const e = ev({ startDate: 'Thursday, December 10', startTime: '13:00', endTime: '14:30' });
  assert.equal(rowsByName(e).Eastern.time, '16:00 – 17:30');
});

test('event with no end time shows a single time', () => {
  const e = ev({ startDate: 'Thursday, December 10', startTime: '9:00am' });
  assert.equal(e.endTs, null);
  assert.equal(rowsByName(e).London.time, '5pm');
});

test('header label and copy text', () => {
  const e = ev({ startDate: 'Thursday, December 10', startTime: '12:00pm', endTime: '1:30pm' });
  assert.equal(G.headerLabel(e), 'Thu, Dec 10 · 1.5 hr');
  const rows = G.computeRows(e, G.DEFAULT_ZONES);
  assert.equal(G.copyText(e, rows), 'Thu, Dec 10: 12pm PT / 2pm CT / 3pm ET / 8pm GMT / 1:30am IST (Fri) / 4am China (Fri)');
});

test('calendar grid labels', () => {
  const ts = Date.UTC(2026, 11, 10);
  assert.equal(G.zoneFromShortLabel('PT', ts), 'America/Los_Angeles');
  assert.equal(G.labelMatchesZone('PT', 'America/Los_Angeles', ts), true);
  assert.equal(G.labelMatchesZone('PT', 'America/Denver', ts), false);
  assert.equal(G.offsetMinutes(G.zoneFromShortLabel('GMT+05:30', ts), ts), 330);
  assert.equal(G.zoneFromShortLabel('Thursday', ts), null);
});

test('search finds cities, countries, codes and offsets', () => {
  const ts = Date.UTC(2026, 11, 10, 20);
  const first = q => (G.search(q, ts)[0] || {}).tz;
  assert.equal(first('dubai'), 'Asia/Dubai');
  assert.equal(first('Dub'), 'Asia/Dubai');
  assert.equal(first('ist'), 'Asia/Kolkata');
  assert.equal(first('mumbai'), 'Asia/Kolkata');
  assert.equal(first('kazakh'), 'Asia/Almaty');
  assert.equal(first('new york'), 'America/New_York');
  assert.equal(first('tokyo'), 'Asia/Tokyo');
  assert.equal(first('sao paulo'), 'America/Sao_Paulo');
  assert.equal(first('texas'), 'America/Chicago');
  assert.equal(first('karachi'), 'Asia/Karachi');
  assert.ok(G.search('+5:30', ts).some(r => G.offsetMinutes(r.tz, ts) === 330));
  assert.ok(G.search('utc+8', ts).some(r => r.tz === 'Asia/Shanghai'));
  assert.deepEqual(G.search('', ts), []);
  assert.deepEqual(G.search('zzzzqqq', ts), []);
  // no duplicate zones in one result list
  const r = G.search('in', ts, 20).map(x => x.tz);
  assert.equal(new Set(r).size, r.length);
});

test('search covers zones that are only in the full IANA list', () => {
  const ts = Date.UTC(2026, 11, 10, 20);
  assert.ok(G.search('reykjavik', ts).some(r => r.tz === 'Atlantic/Reykjavik'));
  assert.ok(G.search('nairobi', ts).some(r => r.tz === 'Africa/Nairobi'));
});

test('suggestions are valid zones', () => {
  const s = G.suggestions();
  assert.ok(s.length >= 6);
  for (const z of s) assert.ok(G.isValidZone(z.tz), z.tz);
});
