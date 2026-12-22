'use strict';
/*
 * A sample calendar for the README screenshots. Every event is made up. The markup keeps the
 * parts of Google Calendar the extension reads (role="dialog", data-key spans, aria-labelled
 * inputs), so the real extension draws the real card on top of it.
 */
const FONTS = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Google+Sans:wght@400;500;700&family=Roboto:wght@400;500&display=block">';

const BASE = `
  * { box-sizing: border-box; }
  body { margin:0; font-family: Roboto, Arial, sans-serif; color:#1f1f1f; background:#f8fafd; height:100vh; overflow:hidden; -webkit-font-smoothing:antialiased; }
  .gs { font-family:"Google Sans", Roboto, Arial, sans-serif; }
  svg { display:block; fill:#444746; }
`;

const ICON = {
  menu: 'M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z',
  left: 'M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z',
  right: 'M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z',
  close: 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  clock: 'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z',
  people: 'M9 12c1.93 0 3.5-1.57 3.5-3.5S10.93 5 9 5 5.5 6.57 5.5 8.5 7.07 12 9 12zm0-5c.83 0 1.5.67 1.5 1.5S9.83 10 9 10s-1.5-.67-1.5-1.5S8.17 7 9 7zm0 6.75c-2.34 0-7 1.17-7 3.5V19h14v-1.75c0-2.33-4.66-3.5-7-3.5zM4.34 17c.84-.58 2.87-1.25 4.66-1.25s3.82.67 4.66 1.25H4.34zm11.7-3.19c1.16.84 1.96 1.96 1.96 3.44V19h4v-1.75c0-2.02-3.5-3.17-5.96-3.44zM15 12c1.93 0 3.5-1.57 3.5-3.5S16.93 5 15 5c-.54 0-1.04.13-1.5.35.63.89 1 1.98 1 3.15s-.37 2.26-1 3.15c.46.22.96.35 1.5.35z',
  video: 'M15 8v8H5V8h10m1-2H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4V7c0-.55-.45-1-1-1z',
  pin: 'M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zM7 9c0-2.76 2.24-5 5-5s5 2.24 5 5c0 2.88-2.88 7.19-5 9.88C9.92 16.21 7 11.85 7 9z',
  notes: 'M3 18h12v-2H3v2zM3 6v2h18V6H3zm0 7h18v-2H3v2z',
  drop: 'M7 10l5 5 5-5z',
  plus: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
};
const svg = (n, s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24"><path d="${ICON[n]}"/></svg>`;

const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const HOUR = 52;           // pixels per hour
const FIRST = 7;           // first hour shown
const SIDE = 256, GUT = 60, TOP = 64, HEAD = 84;

// day index, start hour, length, title, color
const EVENTS = [
  [0, 14, 1.5, 'Long run', '#33b679'],
  [2, 8, 1, 'Gym', '#8e24aa'], [2, 10, 1, 'Roadmap', '#039be5'], [2, 13, 2, 'Focus time', '#616161'],
  [3, 9, 0.5, 'Standup', '#039be5'], [3, 10.5, 1, 'Customer call', '#f4511e'], [3, 15, 1, 'Demo prep', '#7986cb'],
  [4, 11, 1, 'Product demo', '#f4511e'], [4, 14, 1.5, 'Writing', '#616161'],
  [5, 9, 1, 'Team breakfast', '#33b679'], [5, 11, 1, 'Retro', '#039be5'], [5, 15, 1, 'Wrap-up', '#7986cb'],
];

const label = h => { const p = h >= 12 ? 'pm' : 'am'; const x = Math.floor(h), m = h % 1 ? ':30' : ''; return ((x + 11) % 12 + 1) + m + p; };

function weekPage({ width, zoneText = 'Time zone', start = '8:00am', end = '9:00am', startHour = 8, dark = false }) {
  const col = (width - SIDE - GUT - 16) / 7;
  const x = d => SIDE + GUT + d * col;
  const y = h => TOP + HEAD + (h - FIRST) * HOUR;
  const hours = Array.from({ length: 13 }, (_, i) => FIRST + i);
  const evs = EVENTS.map(([d, h, len, t, c]) => `<div class="ev" style="left:${x(d) + 1}px;top:${y(h)}px;width:${col - 12}px;height:${len * HOUR - 2}px;background:${c}"><b>${t}</b>${len >= 1 ? `<br>${label(h)} – ${label(h + len)}` : ''}</div>`).join('');
  const mini = Array.from({ length: 35 }, (_, i) => { const n = i - 4; const d = n < 1 ? 31 + n : n > 31 ? n - 31 : n; return `<span class="${n < 1 || n > 31 ? 'off' : ''}${n === 14 ? ' sel' : ''}">${d}</span>`; }).join('');
  const boxLeft = x(4) - 8 - 488;
  return `<!doctype html><html lang="en"><head><title>Google Calendar - Week of January 10, 2027</title>${FONTS}<style>${BASE}
  .top { position:absolute; left:0; right:0; top:0; height:${TOP}px; display:flex; align-items:center; gap:14px; padding:0 20px; font-size:22px; }
  .pill { border:1px solid #747775; border-radius:20px; padding:8px 22px; font-size:14px; font-weight:500; }
  .tile { width:34px; height:34px; border-radius:8px; border:3px solid #0b57d0; color:#0b57d0; font-size:15px; font-weight:700; display:grid; place-items:center; }
  .side { position:absolute; left:0; top:${TOP}px; width:${SIDE}px; padding:8px 62px 8px 20px; }
  .create { display:inline-flex; align-items:center; gap:12px; background:#fff; box-shadow:0 1px 3px rgba(0,0,0,.3); border-radius:16px; padding:16px 22px 16px 16px; font-size:14px; font-weight:500; }
  .mini { display:grid; grid-template-columns:repeat(7,1fr); font-size:11px; text-align:center; row-gap:4px; margin-top:8px; }
  .mini span { height:24px; line-height:24px; } .mini .off { color:#8e918f; } .mini .sel { background:#0b57d0; color:#fff; border-radius:50%; width:24px; margin:auto; }
  .cal { display:flex; align-items:center; gap:12px; font-size:13px; padding:7px 0; } .cal i { width:16px; height:16px; border-radius:3px; }
  #grid { position:absolute; left:${SIDE}px; top:${TOP}px; right:16px; bottom:0; background:#fff; border-radius:24px 24px 0 0; }
  .dh { position:absolute; top:${TOP + 10}px; width:${col}px; text-align:center; font-size:11px; font-weight:500; color:#444746; } .dh b { display:block; font-size:25px; font-weight:400; margin-top:4px; color:#1f1f1f; }
  .hl { position:absolute; left:${SIDE + GUT - 8}px; right:16px; border-top:1px solid #dde3ea; } .ht { position:absolute; left:${SIDE}px; width:${GUT - 16}px; text-align:right; font-size:10px; color:#444746; transform:translateY(-6px); }
  .vl { position:absolute; top:${TOP + HEAD - 14}px; bottom:0; border-left:1px solid #dde3ea; }
  .ev { position:absolute; border-radius:6px; color:#fff; font-size:12px; line-height:15px; padding:4px 8px; overflow:hidden; } .ev b { font-weight:500; }
  .new { background:#0b57d0; box-shadow:0 6px 10px rgba(0,0,0,.14),0 1px 18px rgba(0,0,0,.12); }
  #dlg { width:488px; height:500px; border-radius:28px; background:rgb(240,244,249); box-shadow:0 4px 8px 3px rgba(0,0,0,.15),0 1px 3px rgba(0,0,0,.3); padding:16px 24px; font-size:14px; }
  #dlg .bar { display:flex; justify-content:space-between; margin-bottom:14px; }
  #dlg input[aria-label="Add title"] { margin-left:40px; width:392px; font:400 22px "Google Sans",Roboto; border:0; border-bottom:2px solid #0b57d0; background:none; outline:0; padding:4px 0; color:#1f1f1f; }
  .tabs { margin:14px 0 14px 40px; display:flex; gap:8px; font-size:14px; font-weight:500; } .tabs span { padding:7px 12px; border-radius:8px; color:#444746; } .tabs .on { background:#c2e7ff; color:#001d35; }
  .r { display:flex; align-items:center; gap:20px; min-height:44px; color:#444746; } .r .t { color:#1f1f1f; } .r small { display:block; font-size:12px; color:#444746; margin-top:3px; }
  .btns { position:absolute; right:24px; bottom:18px; display:flex; gap:12px; align-items:center; font-weight:500; color:#0b57d0; } .btns b { background:#0b57d0; color:#fff; font-weight:500; border-radius:20px; padding:10px 24px; }
  ${dark ? DARK : ''}</style></head><body>
  <div class="top gs">${svg('menu', 24)}<span class="tile">14</span><span>Calendar</span><span style="width:46px"></span><span class="pill">Today</span>${svg('left')}${svg('right')}<span>January 2027</span></div>
  <div class="side"><span class="create gs">${svg('plus', 24)}Create</span>
    <div class="gs" style="font-size:14px;font-weight:500;margin:22px 0 4px">January 2027</div><div class="mini">${'SMTWTFS'.split('').map(c => `<span>${c}</span>`).join('')}${mini}</div>
    <div class="gs" style="font-size:14px;font-weight:500;margin:22px 0 4px">My calendars</div>
    ${[['Work', '#039be5'], ['Personal', '#33b679'], ['Tasks', '#7986cb']].map(([n, c]) => `<div class="cal"><i style="background:${c}"></i>${n}</div>`).join('')}</div>
  <div role="main"><div id="grid"></div>
    <div class="ht" style="top:${TOP + HEAD - 16}px"><div>PT</div></div>
    ${DAYS.map((d, i) => `<div class="dh gs" style="left:${x(i)}px">${d}<b>${10 + i}</b></div><div class="vl" style="left:${x(i)}px"></div>`).join('')}
    ${hours.map(h => `<div class="hl" style="top:${y(h)}px"></div><div class="ht" style="top:${y(h)}px"><i style="font-style:normal">${label(h).replace(/(am|pm)/, m => ' ' + m.toUpperCase())}</i></div>`).join('')}
    ${evs}<div class="ev new" style="left:${x(4) + 1}px;top:${y(startHour)}px;width:${col - 12}px;height:${HOUR - 2}px"><b>Intro call</b><br>${label(startHour)} – ${label(startHour + 1)}</div></div>
  <div style="position:fixed;z-index:1005;left:${boxLeft}px;top:${TOP + 76}px"><div role="dialog" aria-modal="true" id="dlg">
    <div class="bar">${svg('menu')}${svg('close')}</div>
    <input aria-label="Add title" value="Intro call">
    <div class="tabs gs"><span class="on">Event</span><span>Task</span><span>Appointment schedule</span></div>
    <div class="r">${svg('clock')}<div class="t"><span data-key="startDate">Thursday, January 14</span> &nbsp; <span data-key="startTime">${start}</span> – <span data-key="endTime">${end}</span><small><span>${zoneText}</span> · Does not repeat</small></div></div>
    <div class="r">${svg('people')}Add guests</div>
    <div class="r">${svg('video')}Add video conferencing</div>
    <div class="r">${svg('pin')}Add location</div>
    <div class="r">${svg('notes')}Add description</div>
    <div class="btns gs"><span>More options</span><b>Save</b></div>
  </div></div></body></html>`;
}

const DARK = `
  body { background:#1b1b1b; color:#e3e3e3; } svg { fill:#c4c7c5; }
  #grid { background:#131314; } .hl,.vl { border-color:#333537; } .dh,.ht { color:#c4c7c5; } .dh b { color:#e3e3e3; }
  .create { background:#37393b; } .pill { border-color:#8e918f; } .tile { border-color:#a8c7fa; color:#a8c7fa; } .mini .sel { background:#a8c7fa; color:#062e6f; }
  #dlg { background:rgb(40,42,44); } #dlg input[aria-label="Add title"] { color:#e3e3e3; border-color:#a8c7fa; }
  .r,.r small,.tabs span { color:#c4c7c5; } .r .t { color:#e3e3e3; } .tabs .on { background:#004a77; color:#c2e7ff; } .btns { color:#a8c7fa; } .btns b { background:#a8c7fa; color:#062e6f; }
`;

function editorPage() {
  return `<!doctype html><html lang="en"><head><title>Google Calendar - Event details</title>${FONTS}<style>${BASE}
  body { background:#f8fafd; }
  .f { background:#e9eef6; border:0; border-radius:4px; font:400 14px Roboto; color:#1f1f1f; height:36px; padding:0 12px; outline:0; }
  .row { display:flex; align-items:center; gap:10px; font-size:14px; } .lnk { color:#0b57d0; font-weight:500; }
  .ln { display:flex; align-items:center; gap:22px; margin-top:16px; font-size:14px; color:#444746; } .ln .f { width:430px; display:flex; align-items:center; color:#444746; }
  </style></head><body><div style="padding:22px 28px">
  <div style="display:flex;align-items:center;gap:22px">${svg('close', 24)}<input aria-label="Title" value="Quarterly review" class="gs" style="width:560px;font:400 24px 'Google Sans',Roboto;border:0;border-bottom:1px solid #747775;background:none;outline:0;padding:6px 0;color:#1f1f1f">
  <span class="gs" style="background:#0b57d0;color:#fff;font-weight:500;font-size:14px;border-radius:20px;padding:10px 26px">Save</span></div>
  <div style="margin:18px 0 0 46px"><div class="row">
    <input class="f" style="width:122px" aria-label="Start date" value="Jan 14, 2027"><input class="f" style="width:88px" aria-label="Start time" value="9:00am"> to
    <input class="f" style="width:92px" aria-label="End time" value="10:00am"><input class="f" style="width:122px" aria-label="End date" value="Jan 14, 2027">
    <span class="lnk gs">Time zone</span></div>
    <div class="row" style="margin-top:12px;color:#444746"><span>(GMT+00:00) British Time</span></div></div>
  <div class="gs" style="display:flex;gap:28px;margin:22px 0 0 46px;font-size:14px;font-weight:500;color:#444746;border-bottom:1px solid #dde3ea;width:590px"><span style="color:#0b57d0;border-bottom:3px solid #0b57d0;padding-bottom:10px">Event details</span><span>Find a time</span></div>
  <div class="ln">${svg('video', 24)}<span class="f">Add video conferencing</span></div>
  <div class="ln">${svg('pin', 24)}<span class="f">Add location</span></div>
  <div class="ln">${svg('notes', 24)}<span class="f" style="height:120px;align-items:flex-start;padding-top:10px">Add description</span></div>
  </div></body></html>`;
}

module.exports = { weekPage, editorPage, geometry: { SIDE, GUT, TOP, HEAD, HOUR, FIRST } };
