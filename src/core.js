/*
 * Calendar Time Zones: time zone logic.
 * No DOM access here, so Node can load this file for the unit tests.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.GCZ = Object.assign(root.GCZ || {}, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULT_ZONES = [
    { tz: 'America/Los_Angeles', name: 'Pacific' },
    { tz: 'America/Chicago', name: 'Central' },
    { tz: 'America/New_York', name: 'Eastern' },
    { tz: 'Europe/London', name: 'London' },
    { tz: 'Asia/Kolkata', name: 'India' },
    { tz: 'Asia/Shanghai', name: 'China' },
  ];

  // Shown under the search box before anything is typed.
  const SUGGESTED = [
    { tz: 'America/Denver', name: 'Mountain' },
    { tz: 'Asia/Dubai', name: 'Dubai' },
    { tz: 'Asia/Karachi', name: 'Karachi' },
    { tz: 'Asia/Almaty', name: 'Almaty' },
    { tz: 'Europe/Paris', name: 'Paris' },
    { tz: 'Asia/Singapore', name: 'Singapore' },
    { tz: 'Asia/Tokyo', name: 'Tokyo' },
    { tz: 'Australia/Sydney', name: 'Sydney' },
  ];

  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const MONTH_RE = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?';

  const pad = n => String(n).padStart(2, '0');

  // ---------------------------------------------------------------- zones

  const validCache = new Map();
  function isValidZone(tz) {
    if (typeof tz !== 'string' || !tz) return false;
    if (validCache.has(tz)) return validCache.get(tz);
    let ok = false;
    try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); ok = true; } catch (e) { ok = false; }
    validCache.set(tz, ok);
    return ok;
  }

  function browserZone() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) { return 'UTC'; }
  }

  const fmtCache = new Map();
  function fmt(tz, key, opts) {
    const k = tz + '|' + key;
    let f = fmtCache.get(k);
    if (!f) { f = new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: tz }, opts)); fmtCache.set(k, f); }
    return f;
  }

  // Wall-clock fields of instant `ts` in zone `tz`.
  function wall(tz, ts) {
    const o = {};
    const f = fmt(tz, 'wall', {
      hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric', weekday: 'short',
    });
    for (const p of f.formatToParts(new Date(ts))) o[p.type] = p.value;
    return {
      y: +o.year, m: +o.month - 1, d: +o.day, h: +o.hour % 24, min: +o.minute, s: +o.second,
      wd: WEEKDAYS.indexOf(String(o.weekday).toLowerCase().slice(0, 3)),
    };
  }

  // Minutes east of UTC for zone `tz` at instant `ts`.
  function offsetMinutes(tz, ts) {
    const w = wall(tz, ts);
    const asUtc = Date.UTC(w.y, w.m, w.d, w.h, w.min, w.s);
    return Math.round((asUtc - Math.floor(ts / 1000) * 1000) / 60000);
  }

  // Instant for a wall-clock time in zone `tz`.
  function zonedToUtc(y, m, d, h, min, tz) {
    const guess = Date.UTC(y, m, d, h, min);
    const off1 = offsetMinutes(tz, guess);
    let ts = guess - off1 * 60000;
    const off2 = offsetMinutes(tz, ts);
    if (off2 !== off1) ts = guess - off2 * 60000;
    return ts;
  }

  // Two zone ids that keep the same clock all year count as the same zone.
  function sameZone(a, b, ts) {
    if (a === b) return true;
    if (!isValidZone(a) || !isValidZone(b)) return false;
    const y = new Date(ts).getUTCFullYear();
    const probes = [ts, Date.UTC(y, 0, 15), Date.UTC(y, 3, 15), Date.UTC(y, 6, 15), Date.UTC(y, 9, 15)];
    return probes.every(p => offsetMinutes(a, p) === offsetMinutes(b, p));
  }

  function tzName(tz, ts, style) {
    try {
      const p = fmt(tz, 'name-' + style, { timeZoneName: style }).formatToParts(new Date(ts));
      const part = p.find(x => x.type === 'timeZoneName');
      return part ? part.value : '';
    } catch (e) { return ''; }
  }

  function gmtLabel(off) {
    if (off === 0) return 'GMT';
    const a = Math.abs(off);
    return 'GMT' + (off > 0 ? '+' : '-') + Math.floor(a / 60) + (a % 60 ? ':' + pad(a % 60) : '');
  }

  const CET = ['Europe/Paris', 'Europe/Berlin', 'Europe/Amsterdam', 'Europe/Brussels', 'Europe/Madrid', 'Europe/Rome',
    'Europe/Zurich', 'Europe/Vienna', 'Europe/Stockholm', 'Europe/Oslo', 'Europe/Copenhagen', 'Europe/Prague',
    'Europe/Warsaw', 'Europe/Budapest', 'Europe/Luxembourg', 'Europe/Belgrade'];
  const EET = ['Europe/Athens', 'Europe/Helsinki', 'Europe/Kiev', 'Europe/Kyiv', 'Europe/Bucharest', 'Europe/Sofia',
    'Europe/Riga', 'Europe/Vilnius', 'Europe/Tallinn'];
  const CODE_FN = {
    'Europe/London': o => (o === 0 ? 'GMT' : 'BST'),
    'Europe/Dublin': o => (o === 0 ? 'GMT' : 'IST'),
    'Asia/Kolkata': () => 'IST',
    'Asia/Calcutta': () => 'IST',
    'Asia/Karachi': () => 'PKT',
    'Asia/Dubai': () => 'GST',
    'Asia/Singapore': () => 'SGT',
    'Asia/Hong_Kong': () => 'HKT',
    'Asia/Tokyo': () => 'JST',
    'Asia/Seoul': () => 'KST',
    'Asia/Jakarta': () => 'WIB',
    'Asia/Manila': () => 'PHT',
    'Africa/Johannesburg': () => 'SAST',
    'Europe/Moscow': () => 'MSK',
    'Australia/Sydney': o => (o === 600 ? 'AEST' : 'AEDT'),
    'Australia/Melbourne': o => (o === 600 ? 'AEST' : 'AEDT'),
    'Australia/Brisbane': () => 'AEST',
    'Australia/Adelaide': o => (o === 570 ? 'ACST' : 'ACDT'),
    'Australia/Perth': () => 'AWST',
    'Pacific/Auckland': o => (o === 720 ? 'NZST' : 'NZDT'),
  };
  for (const z of CET) CODE_FN[z] = o => (o === 60 ? 'CET' : 'CEST');
  for (const z of EET) CODE_FN[z] = o => (o === 120 ? 'EET' : 'EEST');

  // Short label for a zone at an instant: PT, ET, GMT, IST, CET, or GMT+8.
  function zoneCode(tz, ts) {
    const off = offsetMinutes(tz, ts);
    if (CODE_FN[tz]) return CODE_FN[tz](off);
    const g = tzName(tz, ts, 'shortGeneric');
    if (/^[A-Z]{1,5}$/.test(g)) return g;
    const s = tzName(tz, ts, 'short');
    if (/^[A-Z]{2,5}$/.test(s)) return s;
    return gmtLabel(off);
  }

  const OFFSET_PREFERRED = ['UTC', 'Europe/London', 'Europe/Paris', 'Europe/Athens', 'Europe/Moscow', 'Asia/Tehran',
    'Asia/Dubai', 'Asia/Kabul', 'Asia/Karachi', 'Asia/Kolkata', 'Asia/Kathmandu', 'Asia/Dhaka', 'Asia/Yangon',
    'Asia/Bangkok', 'Asia/Shanghai', 'Asia/Tokyo', 'Australia/Adelaide', 'Australia/Brisbane', 'Australia/Sydney',
    'Pacific/Auckland', 'America/St_Johns', 'America/Halifax', 'America/New_York', 'America/Chicago',
    'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu',
    'America/Sao_Paulo', 'Atlantic/Azores', 'Atlantic/Cape_Verde'];

  function zoneForOffset(off, ts) {
    for (const z of OFFSET_PREFERRED) if (isValidZone(z) && offsetMinutes(z, ts) === off) return z;
    if (off % 60 === 0 && Math.abs(off) <= 14 * 60) {
      const h = off / 60;
      const z = h === 0 ? 'UTC' : 'Etc/GMT' + (h > 0 ? '-' : '+') + Math.abs(h); // Etc signs are inverted
      if (isValidZone(z)) return z;
    }
    return null;
  }

  let zoneListCache = null;
  function allZoneIds() {
    if (zoneListCache) return zoneListCache;
    let list = [];
    try { list = Intl.supportedValuesOf('timeZone'); } catch (e) { list = []; }
    zoneListCache = list;
    return list;
  }

  const REGIONS = ['America', 'Europe', 'Asia', 'Africa', 'Australia', 'Pacific', 'Atlantic', 'Indian'];
  function zoneByCity(city) {
    if (!city) return null;
    const key = city.trim().replace(/\s+/g, '_');
    const lower = key.toLowerCase();
    const hit = allZoneIds().find(z => z.toLowerCase().endsWith('/' + lower));
    if (hit) return hit;
    for (const r of REGIONS) { const z = r + '/' + key; if (isValidZone(z)) return z; }
    const n = norm(city);
    const alias = aliasEntries().find(e => norm(e.name) === n);
    return alias ? alias.tz : null;
  }

  // Zone names Calendar's picker shows without a city, e.g. "(GMT+00:00) British Time".
  const GOOGLE_NAMES = {
    'british time': 'Europe/London', 'united kingdom time': 'Europe/London', 'irish time': 'Europe/Dublin',
    'greenwich mean time': 'UTC', 'coordinated universal time': 'UTC', 'western european time': 'Europe/Lisbon',
    'central european time': 'Europe/Paris', 'eastern european time': 'Europe/Athens',
    'moscow time': 'Europe/Moscow', 'moscow standard time': 'Europe/Moscow', 'turkey time': 'Europe/Istanbul',
    'israel time': 'Asia/Jerusalem', 'israel standard time': 'Asia/Jerusalem', 'arabian standard time': 'Asia/Riyadh',
    'gulf standard time': 'Asia/Dubai', 'iran time': 'Asia/Tehran', 'iran standard time': 'Asia/Tehran',
    'pakistan standard time': 'Asia/Karachi', 'pakistan time': 'Asia/Karachi',
    'india standard time': 'Asia/Kolkata', 'india time': 'Asia/Kolkata', 'nepal time': 'Asia/Kathmandu',
    'bangladesh standard time': 'Asia/Dhaka', 'kazakhstan time': 'Asia/Almaty', 'east kazakhstan time': 'Asia/Almaty',
    'indochina time': 'Asia/Bangkok', 'western indonesia time': 'Asia/Jakarta',
    'china standard time': 'Asia/Shanghai', 'china time': 'Asia/Shanghai', 'hong kong time': 'Asia/Hong_Kong',
    'hong kong standard time': 'Asia/Hong_Kong', 'taipei time': 'Asia/Taipei', 'taipei standard time': 'Asia/Taipei',
    'singapore standard time': 'Asia/Singapore', 'singapore time': 'Asia/Singapore', 'malaysia time': 'Asia/Kuala_Lumpur',
    'philippine standard time': 'Asia/Manila', 'philippine time': 'Asia/Manila',
    'japan standard time': 'Asia/Tokyo', 'japan time': 'Asia/Tokyo', 'korean standard time': 'Asia/Seoul', 'korean time': 'Asia/Seoul',
    'australian eastern time': 'Australia/Sydney', 'australian central time': 'Australia/Adelaide',
    'australian western time': 'Australia/Perth', 'new zealand time': 'Pacific/Auckland',
    'pacific time': 'America/Los_Angeles', 'mountain time': 'America/Denver', 'central time': 'America/Chicago',
    'eastern time': 'America/New_York', 'atlantic time': 'America/Halifax', 'alaska time': 'America/Anchorage',
    'hawaii-aleutian time': 'Pacific/Honolulu', 'hawaii-aleutian standard time': 'Pacific/Honolulu',
    'brasilia time': 'America/Sao_Paulo', 'argentina time': 'America/Argentina/Buenos_Aires',
    'south africa standard time': 'Africa/Johannesburg', 'east africa time': 'Africa/Nairobi',
    'west africa time': 'Africa/Lagos', 'central africa time': 'Africa/Maputo',
  };

  // "(GMT-05:00) Eastern Time - New York" -> "America/New_York"
  // "(GMT+00:00) British Time" -> "Europe/London"
  // `preferred` (the user's own zones) breaks ties when only the offset is known.
  function zoneFromGoogleLabel(label, ts, preferred) {
    const m = /\(GMT([+\-−])(\d{1,2}):?(\d{2})\)\s*(.*)/.exec(label || '');
    if (!m) return null;
    const at = ts == null ? Date.now() : ts;
    const off = (m[1] === '+' ? 1 : -1) * (+m[2] * 60 + +m[3]);
    const rest = m[4].trim();
    const cut = rest.lastIndexOf(' - ');
    const name = cut > 0 ? rest.slice(0, cut).trim() : rest;
    const city = cut > 0 ? rest.slice(cut + 3).trim() : '';
    const byCity = city && zoneByCity(city);
    if (byCity) return byCity;
    const nn = norm(name);
    const known = GOOGLE_NAMES[nn];
    if (known && isValidZone(known)) return known;
    const byIntl = ianaEntries().find(e => e.longName === nn || e.genericName === nn);
    if (byIntl) return byIntl.tz;
    for (const z of preferred || []) if (isValidZone(z) && offsetMinutes(z, at) === off) return z;
    return zoneByCity(name) || zoneForOffset(off, at);
  }

  const SHORT_CODES = {
    PT: 'America/Los_Angeles', PST: 'America/Los_Angeles', PDT: 'America/Los_Angeles',
    MT: 'America/Denver', MST: 'America/Denver', MDT: 'America/Denver',
    CT: 'America/Chicago', CST: 'America/Chicago', CDT: 'America/Chicago',
    ET: 'America/New_York', EST: 'America/New_York', EDT: 'America/New_York',
    AKT: 'America/Anchorage', HT: 'Pacific/Honolulu', HST: 'Pacific/Honolulu', IST: 'Asia/Kolkata',
  };

  // Calendar grid labels such as "PT" or "GMT+05:30" -> zone id.
  function zoneFromShortLabel(label, ts) {
    const l = String(label || '').trim().toUpperCase().replace('−', '-');
    if (SHORT_CODES[l]) return SHORT_CODES[l];
    const m = /^(?:GMT|UTC)(?:\s*([+-])\s*(\d{1,2})(?::?(\d{2}))?)?$/.exec(l);
    if (!m) return null;
    const off = m[2] ? (m[1] === '+' ? 1 : -1) * (+m[2] * 60 + +(m[3] || 0)) : 0;
    return zoneForOffset(off, ts == null ? Date.now() : ts);
  }

  function labelMatchesZone(label, tz, ts) {
    const z = zoneFromShortLabel(label, ts);
    return !!z && offsetMinutes(z, ts) === offsetMinutes(tz, ts);
  }

  function cityOf(tz) {
    const parts = String(tz).split('/');
    return parts[parts.length - 1].replace(/_/g, ' ');
  }

  // ---------------------------------------------------------------- parsing

  function todayRef() {
    const n = new Date();
    return { y: n.getFullYear(), m: n.getMonth(), d: n.getDate() };
  }

  function addDays(date, n) {
    const t = new Date(Date.UTC(date.y, date.m, date.d + n));
    return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate() };
  }

  // "Thursday, December 10", "Dec 10, 2026", "10 December 2026", "2026-12-10".
  // A missing year comes from `ref`, checked against the weekday when there is one.
  function parseDate(text, ref) {
    if (!text) return null;
    const t = String(text).toLowerCase().replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
    let m = null, d = null, y = null;
    let mm = new RegExp('\\b' + MONTH_RE + '\\s+(\\d{1,2})\\b').exec(t);
    if (mm) { m = MONTHS.indexOf(mm[1]); d = +mm[2]; }
    if (m === null) {
      mm = new RegExp('\\b(\\d{1,2})\\s+' + MONTH_RE).exec(t);
      if (mm) { d = +mm[1]; m = MONTHS.indexOf(mm[2]); }
    }
    if (m === null) {
      mm = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(t);
      if (mm) { y = +mm[1]; m = +mm[2] - 1; d = +mm[3]; }
    }
    if (m === null || m < 0 || !d) return null;
    if (y === null) { const ym = /\b(19|20)\d{2}\b/.exec(t); if (ym) y = +ym[0]; }
    const wm = /\b(sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/.exec(t);
    const wd = wm ? WEEKDAYS.indexOf(wm[1]) : -1;
    if (y === null) {
      const r = ref || todayRef();
      const refTs = Date.UTC(r.y, r.m, r.d);
      let cands = [r.y - 1, r.y, r.y + 1];
      if (wd >= 0) {
        const match = cands.filter(cy => new Date(Date.UTC(cy, m, d)).getUTCDay() === wd);
        if (match.length) cands = match;
      }
      y = cands.reduce((best, cy) =>
        Math.abs(Date.UTC(cy, m, d) - refTs) < Math.abs(Date.UTC(best, m, d) - refTs) ? cy : best);
    }
    const chk = new Date(Date.UTC(y, m, d));
    if (chk.getUTCMonth() !== m || chk.getUTCDate() !== d) return null;
    return { y, m, d };
  }

  // "12:00pm", "1 PM", "13:00", "noon" -> { min: minutes after midnight, h12 }
  function parseTime(text) {
    if (!text) return null;
    const t = String(text).toLowerCase().replace(/[\s.]/g, '');
    if (t === 'noon') return { min: 720, h12: true };
    if (t === 'midnight') return { min: 0, h12: true };
    let mm = /^(\d{1,2})(?::(\d{2}))?(am|pm|a|p)$/.exec(t);
    if (mm) {
      let h = +mm[1];
      const mi = +(mm[2] || 0);
      if (h < 1 || h > 12 || mi > 59) return null;
      if (h === 12) h = 0;
      if (mm[3][0] === 'p') h += 12;
      return { min: h * 60 + mi, h12: true };
    }
    mm = /^(\d{1,2})[:h](\d{2})$/.exec(t);
    if (mm) {
      const h = +mm[1], mi = +mm[2];
      if (h > 23 || mi > 59) return null;
      return { min: h * 60 + mi, h12: false };
    }
    return null;
  }

  // Fields read off the page -> { startTs, endTs, zone, date, h12 }
  function buildEvent(f) {
    const zone = isValidZone(f.zone) ? f.zone : browserZone();
    const sd = parseDate(f.startDate, f.ref);
    const st = parseTime(f.startTime);
    if (!sd || !st) return null;
    const startTs = zonedToUtc(sd.y, sd.m, sd.d, Math.floor(st.min / 60), st.min % 60, zone);
    let endTs = null;
    const et = parseTime(f.endTime);
    if (et) {
      let ed = f.endDate ? parseDate(f.endDate, sd) : null;
      if (!ed) ed = et.min < st.min ? addDays(sd, 1) : sd;
      const endZone = isValidZone(f.endZone) ? f.endZone : zone;
      endTs = zonedToUtc(ed.y, ed.m, ed.d, Math.floor(et.min / 60), et.min % 60, endZone);
      if (endTs < startTs) endTs = null;
    }
    return { startTs, endTs, zone, date: sd, h12: st.h12 };
  }

  // ---------------------------------------------------------------- formatting

  function clock(w, h12) {
    if (!h12) return pad(w.h) + ':' + pad(w.min);
    return String(w.h % 12 || 12) + (w.min ? ':' + pad(w.min) : '');
  }
  const mer = w => (w.h < 12 ? 'am' : 'pm');

  // Google Calendar's own style: "12 – 1pm", "11:30am – 12:30pm", "13:00 – 14:00".
  function formatRange(startTs, endTs, tz, h12) {
    const a = wall(tz, startTs);
    if (endTs == null) return clock(a, h12) + (h12 ? mer(a) : '');
    const b = wall(tz, endTs);
    if (!h12) return clock(a, false) + ' – ' + clock(b, false);
    if (mer(a) === mer(b) && endTs - startTs < 12 * 3600e3) return clock(a, true) + ' – ' + clock(b, true) + mer(b);
    return clock(a, true) + mer(a) + ' – ' + clock(b, true) + mer(b);
  }

  function dayShift(tz, ts, date) {
    const w = wall(tz, ts);
    return Math.round((Date.UTC(w.y, w.m, w.d) - Date.UTC(date.y, date.m, date.d)) / 864e5);
  }

  function weekdayShort(tz, ts) {
    return fmt(tz, 'wd', { weekday: 'short' }).format(new Date(ts));
  }

  // work: 8am to 6pm. edge: 7 to 8am and 6 to 10pm. night: the rest.
  function hourClass(tz, ts) {
    const w = wall(tz, ts);
    const h = w.h + w.min / 60;
    if (h >= 8 && h < 18) return 'work';
    if ((h >= 7 && h < 8) || (h >= 18 && h < 22)) return 'edge';
    return 'night';
  }

  function rowFor(ev, z) {
    const ts = ev.startTs;
    const shift = dayShift(z.tz, ts, ev.date);
    return {
      tz: z.tz,
      name: z.name || cityOf(z.tz),
      code: zoneCode(z.tz, ts),
      offset: offsetMinutes(z.tz, ts),
      time: formatRange(ev.startTs, ev.endTs, z.tz, ev.h12),
      start: formatRange(ts, null, z.tz, ev.h12),
      shift,
      dayShort: shift ? weekdayShort(z.tz, ts) : '',
      cls: hourClass(z.tz, ts),
      src: sameZone(z.tz, ev.zone, ts),
    };
  }

  // Rows sorted west to east. If the event's own zone is not in the list, it is
  // added as a temporary row so the base time is always visible.
  function computeRows(ev, zones) {
    const rows = (zones || []).filter(z => z && isValidZone(z.tz)).map(z => rowFor(ev, z));
    if (!rows.some(r => r.src)) rows.push(Object.assign(rowFor(ev, { tz: ev.zone, name: cityOf(ev.zone) }), { temp: true }));
    rows.sort((a, b) => a.offset - b.offset || a.name.localeCompare(b.name));
    return rows;
  }

  function dateLabel(date) {
    return new Date(Date.UTC(date.y, date.m, date.d))
      .toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  }

  function durationLabel(ev) {
    if (ev.endTs == null) return '';
    const mins = Math.round((ev.endTs - ev.startTs) / 60000);
    if (mins <= 0) return '';
    if (mins < 60) return mins + ' min';
    if (mins < 24 * 60) return String(Math.round(mins / 60 * 100) / 100) + ' hr';
    const d = Math.round(mins / 1440 * 10) / 10;
    return d + (d === 1 ? ' day' : ' days');
  }

  function headerLabel(ev) {
    const dur = durationLabel(ev);
    return dateLabel(ev.date) + (dur ? ' · ' + dur : '');
  }

  // One line for an email or the invite description:
  // "Thu, Dec 10: 12pm PT / 2pm CT / 3pm ET / 8pm GMT / 1:30am IST (Fri) / 4am China (Fri)"
  function copyText(ev, rows) {
    const parts = rows.map(r => {
      const label = /^[A-Z]{2,5}$/.test(r.code) ? r.code : r.name;
      return r.start + ' ' + label + (r.shift ? ' (' + r.dayShort + ')' : '');
    });
    return dateLabel(ev.date) + ': ' + parts.join(' / ');
  }

  // ---------------------------------------------------------------- search

  // name | zone | extra search words
  const ALIASES = `
Pacific|America/Los_Angeles|pt pst pdt pacific time los angeles la california bay area
San Francisco|America/Los_Angeles|sf bay area fremont san jose silicon valley
Seattle|America/Los_Angeles|washington state
California|America/Los_Angeles|ca
Mountain|America/Denver|mt mst mdt mountain time denver
Colorado|America/Denver|co denver larkspur
Arizona|America/Phoenix|az phoenix
Central|America/Chicago|ct cst cdt central time chicago
Texas|America/Chicago|tx dallas houston austin
Dallas|America/Chicago|texas
Houston|America/Chicago|texas
Austin|America/Chicago|texas
Alabama|America/Chicago|al dothan
Oklahoma|America/Chicago|ok tulsa oklahoma city
Missouri|America/Chicago|mo st louis kansas city
Eastern|America/New_York|et est edt eastern time new york nyc
New York|America/New_York|nyc ny manhattan
Boston|America/New_York|massachusetts
Washington DC|America/New_York|dc
Atlanta|America/New_York|georgia
Miami|America/New_York|florida
Toronto|America/Toronto|canada ontario
Vancouver|America/Vancouver|canada british columbia
Alaska|America/Anchorage|akt anchorage
Hawaii|Pacific/Honolulu|hst honolulu
Mexico City|America/Mexico_City|mexico cdmx
São Paulo|America/Sao_Paulo|brazil brt
Buenos Aires|America/Argentina/Buenos_Aires|argentina art
Bogotá|America/Bogota|colombia
UTC|UTC|gmt utc coordinated universal zulu
London|Europe/London|uk united kingdom england britain gmt bst
Dublin|Europe/Dublin|ireland
Paris|Europe/Paris|france cet cest
Berlin|Europe/Berlin|germany cet cest
Frankfurt|Europe/Berlin|germany
Amsterdam|Europe/Amsterdam|netherlands holland
Zurich|Europe/Zurich|switzerland
Madrid|Europe/Madrid|spain
Rome|Europe/Rome|italy
Stockholm|Europe/Stockholm|sweden
Oslo|Europe/Oslo|norway
Helsinki|Europe/Helsinki|finland eet eest
Athens|Europe/Athens|greece
Istanbul|Europe/Istanbul|turkey türkiye
Moscow|Europe/Moscow|russia msk
Kyiv|Europe/Kyiv|ukraine kiev
Dubai|Asia/Dubai|uae emirates gst gulf
Abu Dhabi|Asia/Dubai|uae emirates
Riyadh|Asia/Riyadh|saudi arabia ksa jeddah mecca makkah medina madinah
Doha|Asia/Qatar|qatar
Kuwait|Asia/Kuwait|kuwait city
Bahrain|Asia/Bahrain|manama
Muscat|Asia/Muscat|oman
Tel Aviv|Asia/Jerusalem|israel jerusalem
Tehran|Asia/Tehran|iran
Baghdad|Asia/Baghdad|iraq karbala najaf
Cairo|Africa/Cairo|egypt
Nairobi|Africa/Nairobi|kenya eat mombasa
Dar es Salaam|Africa/Dar_es_Salaam|tanzania
Lagos|Africa/Lagos|nigeria wat
Johannesburg|Africa/Johannesburg|south africa sast cape town
India|Asia/Kolkata|ist mumbai delhi bangalore bengaluru chennai hyderabad kolkata calcutta pune ahmedabad surat indore
Mumbai|Asia/Kolkata|bombay india
Delhi|Asia/Kolkata|new delhi india
Bangalore|Asia/Kolkata|bengaluru india
Kolkata|Asia/Kolkata|calcutta india
Karachi|Asia/Karachi|pakistan pkt lahore islamabad
Dhaka|Asia/Dhaka|bangladesh
Colombo|Asia/Colombo|sri lanka
Kathmandu|Asia/Kathmandu|nepal
Almaty|Asia/Almaty|kazakhstan
Astana|Asia/Almaty|kazakhstan nur-sultan
Tashkent|Asia/Tashkent|uzbekistan
China|Asia/Shanghai|beijing shanghai shenzhen guangzhou prc
Beijing|Asia/Shanghai|china
Shanghai|Asia/Shanghai|china
Shenzhen|Asia/Shanghai|china
Hong Kong|Asia/Hong_Kong|hk hkt
Taipei|Asia/Taipei|taiwan
Singapore|Asia/Singapore|sgt
Kuala Lumpur|Asia/Kuala_Lumpur|malaysia kl
Jakarta|Asia/Jakarta|indonesia wib
Bangkok|Asia/Bangkok|thailand
Ho Chi Minh City|Asia/Ho_Chi_Minh|vietnam saigon hanoi
Manila|Asia/Manila|philippines
Tokyo|Asia/Tokyo|japan jst
Seoul|Asia/Seoul|korea kst
Sydney|Australia/Sydney|australia aest aedt nsw
Melbourne|Australia/Melbourne|australia victoria
Brisbane|Australia/Brisbane|australia queensland
Perth|Australia/Perth|australia awst
Adelaide|Australia/Adelaide|australia
Auckland|Pacific/Auckland|new zealand nzst nzdt
`;

  function norm(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/[^a-z0-9+:\-\s]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  let aliasCache = null;
  function aliasEntries() {
    if (aliasCache) return aliasCache;
    aliasCache = ALIASES.trim().split('\n').map(line => {
      const [name, tz, kw] = line.split('|');
      return { name, tz, meta: tz.replace(/_/g, ' '), nname: norm(name), kw: norm((kw || '') + ' ' + tz.replace(/[/_]/g, ' ')), curated: true };
    }).filter(e => isValidZone(e.tz));
    return aliasCache;
  }

  let ianaCache = null;
  function ianaEntries() {
    if (ianaCache) return ianaCache;
    const now = Date.now();
    ianaCache = allZoneIds()
      .filter(z => z.includes('/') && !/^(Etc|SystemV|US|Canada|Mexico|Brazil|Chile)\//.test(z))
      .map(z => {
        const name = cityOf(z);
        const longName = norm(tzName(z, now, 'long'));
        const genericName = norm(tzName(z, now, 'longGeneric'));
        const words = [z.replace(/[/_]/g, ' '), longName, genericName].join(' ');
        return { name, tz: z, meta: z.replace(/_/g, ' '), nname: norm(name), kw: norm(words), longName, genericName, curated: false };
      });
    return ianaCache;
  }

  function scoreEntry(e, q) {
    let s = 0;
    // A short query that exactly equals a code (ist, pt, uk, sf) beats a city that starts with it.
    const exactCode = q.length <= 4 && e.kw.split(' ').includes(q);
    if (e.nname === q) s = 100;
    else if (exactCode) s = 92;
    else if (e.nname.startsWith(q)) s = 90;
    else if (e.nname.split(' ').some(w => w.startsWith(q))) s = 75;
    else {
      const words = e.kw.split(' ');
      if (words.includes(q)) s = 70;
      else if (q.includes(' ') ? e.kw.includes(q) : words.some(w => w.startsWith(q))) s = 60;
      else if (e.nname.includes(q)) s = 40;
      else if (q.length >= 3 && e.kw.includes(q)) s = 30;
    }
    return s ? s + (e.curated ? 5 : 0) : 0;
  }

  function parseOffsetQuery(q) {
    const m = /^(?:utc|gmt)?\s*([+-])\s*(\d{1,2})(?::?(\d{2}))?$/.exec(q);
    if (!m) return null;
    return (m[1] === '+' ? 1 : -1) * (+m[2] * 60 + +(m[3] || 0));
  }

  function search(query, ts, limit) {
    const q = norm(query);
    if (!q) return [];
    const max = limit || 8;
    const at = ts == null ? Date.now() : ts;
    const offQ = parseOffsetQuery(q);
    const scored = [];
    for (const e of aliasEntries().concat(ianaEntries())) {
      const s = offQ != null ? (offsetMinutes(e.tz, at) === offQ ? (e.curated ? 50 : 20) : 0) : scoreEntry(e, q);
      if (s > 0) scored.push({ e, s });
    }
    scored.sort((a, b) => b.s - a.s || a.e.name.length - b.e.name.length || a.e.name.localeCompare(b.e.name));
    const seen = new Set();
    const out = [];
    for (const { e } of scored) {
      if (seen.has(e.tz)) continue;
      seen.add(e.tz);
      out.push({ name: e.name, tz: e.tz, meta: e.meta });
      if (out.length >= max) break;
    }
    return out;
  }

  // Subtitle under a search result: "MT · Denver", "GST · GMT+4", "GMT+5".
  function resultMeta(entry, row) {
    const parts = [row.code];
    const city = cityOf(entry.tz);
    if (norm(city) !== norm(entry.name)) parts.push(city);
    else if (!/^GMT/.test(row.code)) parts.push(gmtLabel(row.offset));
    return parts.join(' · ');
  }

  function suggestions() {
    return SUGGESTED.filter(z => isValidZone(z.tz)).map(z => ({ name: z.name, tz: z.tz, meta: z.tz.replace(/_/g, ' ') }));
  }

  return {
    DEFAULT_ZONES, isValidZone, browserZone, wall, offsetMinutes, zonedToUtc, sameZone, zoneCode, gmtLabel,
    zoneForOffset, zoneByCity, zoneFromGoogleLabel, zoneFromShortLabel, labelMatchesZone, cityOf,
    parseDate, parseTime, buildEvent, formatRange, dayShift, weekdayShort, hourClass, rowFor, computeRows,
    dateLabel, durationLabel, headerLabel, copyText, norm, search, suggestions, resultMeta,
  };
});
