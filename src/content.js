/*
 * Calendar Time Zones: finds Google Calendar's create box or full event editor,
 * reads the date and times from it, and shows them in other zones beside it.
 * Reads the page only. Sends nothing anywhere.
 */
(function () {
  'use strict';
  const G = globalThis.GCZ;
  if (!G || !G.buildEvent || !G.CSS) return;

  // A second copy (extension reload, test injection) replaces the first.
  if (typeof globalThis.__gczTeardown === 'function') { try { globalThis.__gczTeardown(); } catch (e) { /* old copy */ } }
  document.querySelectorAll('[data-gcz-host]').forEach(n => n.remove());

  const HOST_ATTR = 'data-gcz-host';
  const ZONES_KEY = 'gcz_zones_v1';
  const FOLD_KEY = 'gcz_collapsed_v1';
  const CARD_W = 340;
  const NS = 'http://www.w3.org/2000/svg';
  const P = {
    copy: 'M9 18q-.825 0-1.412-.587Q7 16.825 7 16V4q0-.825.588-1.413Q8.175 2 9 2h9q.825 0 1.413.587Q20 3.175 20 4v12q0 .825-.587 1.413Q18.825 18 18 18Zm0-2h9V4H9v12Zm-4 6q-.825 0-1.413-.587Q3 20.825 3 20V6h2v14h11v2Z',
    check: 'M9.55 18 3.85 12.3l1.425-1.425L9.55 15.15l9.175-9.175L20.15 7.4Z',
    less: 'M7.41 15.41 12 10.83l4.59 4.58L18 14l-6-6-6 6z',
    more: 'M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z',
    add: 'M11 19v-6H5v-2h6V5h2v6h6v2h-6v6Z',
    search: 'M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5Zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14Z',
    close: 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  };

  // ------------------------------------------------------------ storage

  const chromeStore = (() => {
    try { return typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync ? chrome.storage.sync : null; } catch (e) { return null; }
  })();
  const orphaned = () => { try { return !!chromeStore && !(chrome.runtime && chrome.runtime.id); } catch (e) { return true; } };

  const store = {
    async get(key, dflt) {
      try {
        if (chromeStore) { const o = await chromeStore.get(key); return o[key] === undefined ? dflt : o[key]; }
        const v = localStorage.getItem(key);
        return v == null ? dflt : JSON.parse(v);
      } catch (e) { return dflt; }
    },
    set(key, val) {
      try {
        if (chromeStore) chromeStore.set({ [key]: val });
        else localStorage.setItem(key, JSON.stringify(val));
      } catch (e) { /* storage full or context gone */ }
    },
  };

  // ------------------------------------------------------------ state

  const state = {
    zones: G.DEFAULT_ZONES.slice(),
    collapsed: false,
    searchOpen: false,
    query: '',
    active: 0,
    results: [],
    ctxEl: null,
    kind: null,
    ev: null,
    rows: [],
    sig: '',
    calZone: null,
  };

  Promise.all([store.get(ZONES_KEY, null), store.get(FOLD_KEY, false)]).then(([z, c]) => {
    if (Array.isArray(z)) state.zones = z.filter(x => x && G.isValidZone(x.tz));
    state.collapsed = !!c;
    schedule(true);
  });
  const onStorage = (changes, area) => {
    if (area !== 'sync') return;
    if (changes[ZONES_KEY]) {
      const v = changes[ZONES_KEY].newValue;
      state.zones = Array.isArray(v) ? v.filter(x => x && G.isValidZone(x.tz)) : G.DEFAULT_ZONES.slice();
      schedule(true);
    }
    if (changes[FOLD_KEY]) { state.collapsed = !!changes[FOLD_KEY].newValue; schedule(true); }
  };
  try { if (chromeStore) chrome.storage.onChanged.addListener(onStorage); } catch (e) { /* no storage events */ }

  // ------------------------------------------------------------ reading the page

  const visible = el => {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  function findContext() {
    for (const d of document.querySelectorAll('[role="dialog"]')) {
      if (!visible(d)) continue;
      if (d.querySelector('[data-key="startTime"], input[aria-label="Start time"]')) return { kind: 'dialog', el: d };
    }
    const st = Array.from(document.querySelectorAll('input[aria-label="Start time"]')).find(visible);
    if (st) return { kind: 'page', el: document.body, anchor: st };
    return null;
  }

  // Calendar keeps hidden copies of these fields for each tab (Event, Task), so the
  // copy on screen wins: visible input, then visible text, then hidden ones.
  function readField(scope, key, label) {
    const inputs = Array.from(scope.querySelectorAll('input[aria-label="' + label + '"]')).filter(i => i.value.trim());
    const spans = Array.from(scope.querySelectorAll('[data-key="' + key + '"]')).filter(s => s.textContent.trim());
    const shownInput = inputs.find(visible);
    if (shownInput) return shownInput.value.trim();
    const shownSpan = spans.find(visible);
    if (shownSpan) return shownSpan.textContent.trim();
    if (inputs.length) return inputs[inputs.length - 1].value.trim();
    return spans.length ? spans[spans.length - 1].textContent.trim() : '';
  }

  function readAllDay(scope) {
    const box = Array.from(scope.querySelectorAll('input[aria-label="All day"]')).find(visible);
    return !!(box && box.checked);
  }

  // Zone labels such as "(GMT-05:00) Eastern Time - New York" near the times.
  const GMT_RE = /\(GMT[+\-−]\d{1,2}:?\d{2}\)[^()]*/;
  function readZoneLabels(ctx) {
    let scope = ctx.el;
    if (ctx.kind === 'page') {
      // The label can sit beside the times or on the line below them, so the "Time zone"
      // button alone does not end the climb: look a few levels further for the label.
      let n = ctx.anchor, found = null, extra = 4;
      for (let i = 0; i < 12 && n && n !== document.body; i++) {
        n = n.parentElement;
        if (!n || !n.querySelector('input[aria-label="End time"]')) continue;
        if (GMT_RE.test(n.textContent)) { found = n; break; }
        if (/Time zone/.test(n.textContent)) found = found || n;
        if (found && extra-- === 0) break;
      }
      scope = found || n || document.body;
    }
    const out = [];
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      const m = GMT_RE.exec(t.data);
      if (m && visible(t.parentElement)) out.push(m[0].trim());
      if (out.length >= 2) break;
    }
    return out;
  }

  function refDate() {
    const m = /\/r\/[a-z0-9]+\/(\d{4})\/(\d{1,2})\/(\d{1,2})/.exec(location.pathname);
    if (m) return { y: +m[1], m: +m[2] - 1, d: +m[3] };
    const title = document.title.replace(/^[^-]*-\s*/, '');
    const t = G.parseDate(title, null);
    if (t) return t;
    const my = /(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{4})/i.exec(title);
    if (my) return { y: +my[2], m: ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(my[1].slice(0, 3).toLowerCase()), d: 15 };
    const n = new Date();
    return { y: n.getFullYear(), m: n.getMonth(), d: n.getDate() };
  }

  // The calendar's own zone, which the create box uses when "Time zone" is untouched.
  // The week grid labels it ("PT"). Usually that matches the computer's zone.
  const GRID_LABEL_RE = /^(?:PT|MT|CT|ET|AKT|HT|HST|PST|PDT|MST|MDT|CST|CDT|EST|EDT|IST|GMT|UTC|(?:GMT|UTC)[+\-−]\d{1,2}(?::?\d{2})?)$/;
  function calendarZone(ts) {
    const browser = G.browserZone();
    const labels = [];
    const main = document.querySelector('[role="main"]') || document.body;
    for (const el of main.querySelectorAll('div, span')) {
      if (el.childElementCount) continue;
      const t = el.textContent.trim();
      if (t.length <= 9 && GRID_LABEL_RE.test(t) && visible(el)) { labels.push(t); if (labels.length > 4) break; }
    }
    if (!labels.length) return state.calZone || browser;
    let zone = browser;
    if (!labels.some(l => G.labelMatchesZone(l, browser, ts))) {
      const uniq = Array.from(new Set(labels));
      if (uniq.length === 1) zone = G.zoneFromShortLabel(uniq[0], ts) || browser;
    }
    state.calZone = zone;
    return zone;
  }

  // ------------------------------------------------------------ building the panel

  let host = null, shadow = null, ui = null;

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const k of Object.keys(attrs || {})) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
    for (const c of kids.flat()) if (c != null) el.append(c.nodeType ? c : document.createTextNode(String(c)));
    return el;
  }

  function icon(path, size) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', String(size || 20));
    svg.setAttribute('height', String(size || 20));
    svg.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', path);
    p.setAttribute('fill', 'currentColor');
    svg.append(p);
    return svg;
  }

  function buildUI() {
    const style = document.createElement('style');
    style.textContent = G.CSS;
    ui = {};
    ui.sub = h('span', { class: 'sub' });
    ui.copy = h('button', { class: 'icon', type: 'button', title: 'Copy times', 'aria-label': 'Copy times', onclick: onCopy }, icon(P.copy, 18));
    ui.fold = h('button', { class: 'icon', type: 'button', onclick: toggleFold });
    ui.head = h('div', { class: 'head' }, h('div', { class: 'titles' }, h('span', { class: 'title' }, 'Time zones'), ui.sub), ui.copy, ui.fold);
    ui.rows = h('div', { class: 'grid rows' });
    ui.add = h('button', { class: 'add', type: 'button', onclick: () => setSearch(true) },
      h('span', { class: 'lead' }, icon(P.add, 18)), h('span', null, 'More time zones'));
    ui.input = h('input', {
      type: 'text', placeholder: 'Search a city, country or zone', 'aria-label': 'Search time zones',
      spellcheck: 'false', autocomplete: 'off', oninput: onQuery, onkeydown: onSearchKey,
    });
    ui.closeSearch = h('button', { class: 'icon', type: 'button', title: 'Close search', 'aria-label': 'Close search', onclick: () => setSearch(false) }, icon(P.close, 18));
    ui.results = h('div', { class: 'grid results', role: 'listbox', 'aria-label': 'Time zone results' });
    ui.search = h('div', { class: 'search' }, h('div', { class: 'field' }, icon(P.search, 18), ui.input, ui.closeSearch), ui.results);
    ui.body = h('div', { class: 'body' }, ui.rows, h('div', { class: 'foot' }, ui.add, ui.search));
    ui.card = h('div', { class: 'card', role: 'region', 'aria-label': 'Event time in other time zones' }, ui.head, ui.body);
    shadow.append(style, ui.card);
  }

  // Events stop at the panel so Calendar never sees them: typing "c" or Enter in the
  // search box must not trigger Calendar shortcuts or save the event.
  const STOPPED = ['keydown', 'keyup', 'keypress', 'mousedown', 'mouseup', 'click', 'dblclick', 'pointerdown',
    'pointerup', 'touchstart', 'touchend', 'contextmenu', 'input', 'change', 'paste', 'cut', 'copy', 'beforeinput'];

  function mount(ctx) {
    const parent = ctx.kind === 'dialog' ? ctx.el : document.body;
    if (host && host.parentNode === parent && state.ctxEl === ctx.el) return false;
    unmount();
    host = document.createElement('div');
    host.setAttribute(HOST_ATTR, '');
    // Inside the dialog element so Calendar counts clicks and focus as inside its box.
    host.style.cssText = 'all:initial;position:fixed;display:block;left:-9999px;top:0;z-index:' + (ctx.kind === 'dialog' ? 10 : 990) + ';';
    shadow = host.attachShadow({ mode: 'open' });
    buildUI();
    for (const t of STOPPED) host.addEventListener(t, e => e.stopPropagation());
    parent.appendChild(host);
    state.ctxEl = ctx.el;
    state.kind = ctx.kind;
    state.ev = null;
    state.sig = '';
    state.searchOpen = false;
    state.query = '';
    applyTheme(ctx);
    startLoop();
    return true;
  }

  function unmount() {
    stopLoop();
    if (host) host.remove();
    host = shadow = ui = null;
    state.ctxEl = null;
    state.ev = null;
    state.sig = '';
  }

  function luminance(color) {
    const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/.exec(color || '');
    if (!m) return 1;
    return (0.2126 * m[1] + 0.7152 * m[2] + 0.0722 * m[3]) / 255;
  }

  function applyTheme(ctx) {
    let bg = null;
    if (ctx.kind === 'dialog') {
      const els = [ctx.el].concat(Array.from(ctx.el.querySelectorAll('div')).slice(0, 40));
      for (const el of els) {
        const c = getComputedStyle(el).backgroundColor;
        if (c && c !== 'transparent' && !/rgba\([^)]*,\s*0\)$/.test(c)) { bg = c; break; }
      }
    }
    const pageBg = getComputedStyle(document.body).backgroundColor;
    const dark = luminance(bg || pageBg) < 0.4;
    if (!bg) bg = dark ? '#282a2c' : '#f0f4f9';
    ui.card.style.setProperty('--bg', bg);
    ui.card.classList.toggle('dark', dark);
  }

  // ------------------------------------------------------------ rendering

  function render() {
    if (!ui || !state.ev) return;
    const ev = state.ev;
    state.rows = G.computeRows(ev, state.zones);
    ui.sub.textContent = G.headerLabel(ev);
    ui.sub.classList.remove('flash');
    ui.rows.replaceChildren(...state.rows.map(rowEl));
    ui.card.classList.toggle('collapsed', state.collapsed);
    ui.card.classList.toggle('searching', state.searchOpen && !state.collapsed);
    ui.fold.replaceChildren(icon(state.collapsed ? P.more : P.less, 20));
    ui.fold.title = state.collapsed ? 'Expand' : 'Collapse';
    ui.fold.setAttribute('aria-label', ui.fold.title);
    if (state.searchOpen) renderResults();
  }

  function hoursNote(cls) {
    return cls === 'work' ? 'working hours' : cls === 'edge' ? 'early or evening' : 'night';
  }

  function chip(r) {
    if (!r.shift) return null;
    return h('span', { class: 'chip', title: (r.shift > 0 ? '+' : '') + r.shift + (Math.abs(r.shift) === 1 ? ' day' : ' days') }, r.dayShort);
  }

  function rowEl(r) {
    const title = r.name + ' · ' + r.code + ' (' + G.gmtLabel(r.offset) + ') · ' + hoursNote(r.cls) + (r.src ? ' · the event’s own zone' : '');
    return h('div', { class: 'row ' + r.cls + (r.src ? ' src' : ''), title },
      h('span', { class: 'lead' },
        h('span', { class: 'dot' }),
        r.temp ? null : h('button', { class: 'rm', type: 'button', title: 'Remove ' + r.name, 'aria-label': 'Remove ' + r.name, onclick: () => removeZone(r.tz) }, icon(P.close, 14))),
      h('span', { class: 'label' }, h('span', { class: 'name' }, r.name), h('span', { class: 'code' }, r.code)),
      h('span', { class: 'time' }, r.time),
      h('span', { class: 'day' }, chip(r)));
  }

  function renderResults() {
    if (!ui || !state.ev) return;
    const q = state.query.trim();
    const pinned = new Set(state.zones.map(z => z.tz));
    const list = q ? G.search(q, state.ev.startTs, 8) : G.suggestions().filter(z => !pinned.has(z.tz));
    state.results = list;
    if (state.active >= list.length) state.active = Math.max(0, list.length - 1);
    const kids = [];
    if (!q && list.length) kids.push(h('div', { class: 'section' }, 'Suggestions'));
    list.forEach((e, i) => {
      const r = G.rowFor(state.ev, e);
      const isPinned = pinned.has(e.tz);
      kids.push(h('div', {
        class: 'res ' + r.cls + (i === state.active ? ' active' : '') + (isPinned ? ' pinned' : ''),
        role: 'option', 'aria-selected': i === state.active ? 'true' : 'false',
        title: isPinned ? 'Already in your list' : 'Add ' + e.name,
        onclick: () => pick(i),
        onmousemove: () => { if (state.active !== i) { state.active = i; markActive(); } },
      },
      h('span', { class: 'lead' }, icon(isPinned ? P.check : P.add, 16)),
      h('span', { class: 'label col' }, h('span', { class: 'name' }, e.name), h('span', { class: 'meta' }, G.resultMeta(e, r))),
      h('span', { class: 'time' }, r.time),
      h('span', { class: 'day' }, chip(r))));
    });
    if (q && !list.length) kids.push(h('div', { class: 'empty' }, 'No time zone matches “' + q + '”'));
    ui.results.replaceChildren(...kids);
  }

  function markActive() {
    Array.from(ui.results.querySelectorAll('.res')).forEach((el, i) => {
      el.classList.toggle('active', i === state.active);
      el.setAttribute('aria-selected', i === state.active ? 'true' : 'false');
    });
    const cur = ui.results.querySelectorAll('.res')[state.active];
    if (cur) cur.scrollIntoView({ block: 'nearest' });
  }

  // ------------------------------------------------------------ actions

  function saveZones() { store.set(ZONES_KEY, state.zones); }

  function removeZone(tz) {
    state.zones = state.zones.filter(z => z.tz !== tz);
    saveZones();
    render();
  }

  function pick(i) {
    const e = state.results[i];
    if (!e) return;
    if (!state.zones.some(z => z.tz === e.tz)) {
      state.zones = state.zones.concat({ tz: e.tz, name: e.name });
      saveZones();
    }
    state.query = '';
    state.active = 0;
    ui.input.value = '';
    render();
    ui.input.focus();
  }

  function setSearch(open) {
    state.searchOpen = open;
    state.query = '';
    state.active = 0;
    if (ui) ui.input.value = '';
    render();
    if (open && ui) setTimeout(() => ui && ui.input.focus(), 0);
  }

  function onQuery() {
    state.query = ui.input.value;
    state.active = 0;
    renderResults();
  }

  function onSearchKey(e) {
    const n = state.results.length;
    if (e.key === 'ArrowDown' && n) { e.preventDefault(); state.active = (state.active + 1) % n; markActive(); }
    else if (e.key === 'ArrowUp' && n) { e.preventDefault(); state.active = (state.active - 1 + n) % n; markActive(); }
    else if (e.key === 'Enter') { e.preventDefault(); pick(state.active); }
    else if (e.key === 'Escape') { e.preventDefault(); setSearch(false); }
  }

  function toggleFold() {
    state.collapsed = !state.collapsed;
    store.set(FOLD_KEY, state.collapsed);
    render();
  }

  async function onCopy() {
    if (!state.ev) return;
    const text = G.copyText(state.ev, state.rows);
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { ok = false; }
    if (!ok) {
      try {
        const ta = h('textarea', { style: 'position:fixed;left:-9999px;top:0;' });
        ta.value = text;
        shadow.append(ta);
        ta.select();
        ok = document.execCommand('copy');
        ta.remove();
      } catch (e) { ok = false; }
    }
    if (!ui) return;
    ui.copy.replaceChildren(icon(ok ? P.check : P.copy, 18));
    ui.sub.textContent = ok ? 'Copied for email' : 'Copy failed';
    ui.sub.classList.add('flash');
    setTimeout(() => {
      if (!ui) return;
      ui.copy.replaceChildren(icon(P.copy, 18));
      if (state.ev) ui.sub.textContent = G.headerLabel(state.ev);
      ui.sub.classList.remove('flash');
    }, 1600);
  }

  // ------------------------------------------------------------ placement

  function place() {
    if (!host || !ui) return;
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    ui.card.style.maxHeight = Math.max(160, vh - 16) + 'px';
    const cardH = ui.card.offsetHeight;
    let left, top;
    if (state.kind === 'dialog' && state.ctxEl) {
      // Left of the box first, so dragging the box right (toward the free columns) never
      // runs into the card. Right only when the box sits too close to the left edge.
      const r = state.ctxEl.getBoundingClientRect();
      if (r.left - 12 - CARD_W >= 8) left = r.left - 12 - CARD_W;
      else if (r.right + 12 + CARD_W <= vw - 8) left = r.right + 12;
      else left = 8;
      top = r.top;
    } else {
      left = vw - CARD_W - 72;
      top = 76;
    }
    top = Math.max(8, Math.min(top, vh - cardH - 8));
    host.style.left = Math.round(left) + 'px';
    host.style.top = Math.round(top) + 'px';
  }

  let raf = 0, lastKey = '';
  function frame() {
    raf = requestAnimationFrame(frame);
    if (!host || !ui) return;
    let key = innerWidth + 'x' + innerHeight + '|' + ui.card.offsetHeight;
    if (state.kind === 'dialog' && state.ctxEl) {
      const r = state.ctxEl.getBoundingClientRect();
      key += '|' + r.left + ',' + r.top + ',' + r.right;
    }
    if (key !== lastKey) { lastKey = key; place(); }
  }
  function startLoop() { if (!raf) { lastKey = ''; raf = requestAnimationFrame(frame); } }
  function stopLoop() { if (raf) cancelAnimationFrame(raf); raf = 0; }

  // ------------------------------------------------------------ main loop

  function scan() {
    if (orphaned()) { teardown(); return; }
    const ctx = findContext();
    if (!ctx) { if (host) unmount(); return; }
    const scope = ctx.el;
    if (readAllDay(scope)) { if (host) unmount(); return; }
    const fields = {
      startDate: readField(scope, 'startDate', 'Start date'),
      startTime: readField(scope, 'startTime', 'Start time'),
      endDate: readField(scope, 'endDate', 'End date'),
      endTime: readField(scope, 'endTime', 'End time'),
    };
    const labels = readZoneLabels(ctx);
    const sig = JSON.stringify([fields, labels, state.zones, state.collapsed, location.pathname]);
    const fresh = mount(ctx);
    if (!fresh && sig === state.sig) return;

    const now = Date.now();
    const calZone = fresh || !state.calZone ? calendarZone(now) : state.calZone;
    const mine = state.zones.map(z => z.tz);
    const zone = labels[0] ? (G.zoneFromGoogleLabel(labels[0], now, mine) || calZone) : calZone;
    const endZone = labels[1] ? (G.zoneFromGoogleLabel(labels[1], now, mine) || zone) : zone;
    const ev = G.buildEvent(Object.assign({ ref: refDate(), zone, endZone }, fields));
    if (!ev) {
      // Mid-typing in a time field: keep the last good times on screen.
      if (!state.ev) host.style.visibility = 'hidden';
      return;
    }
    host.style.visibility = '';
    state.ev = ev;
    state.sig = sig;
    render();
    place();
  }

  let timer = 0;
  function schedule(force) {
    if (force) state.sig = '';
    if (timer) return;
    timer = setTimeout(() => {
      timer = 0;
      try { scan(); } catch (e) { console.warn('[Calendar Time Zones]', e); }
    }, 60);
  }

  const observer = new MutationObserver(records => {
    for (const r of records) {
      if (host && (r.target === host || host.contains(r.target))) continue;
      schedule();
      return;
    }
  });
  observer.observe(document.documentElement, {
    childList: true, subtree: true, characterData: true,
    attributes: true, attributeFilter: ['aria-hidden', 'hidden', 'style', 'aria-checked'],
  });
  const onDocEvent = () => schedule();
  for (const t of ['input', 'change', 'click', 'keyup']) document.addEventListener(t, onDocEvent, true);
  const interval = setInterval(() => schedule(), 1000);

  function teardown() {
    observer.disconnect();
    clearInterval(interval);
    if (timer) clearTimeout(timer);
    for (const t of ['input', 'change', 'click', 'keyup']) document.removeEventListener(t, onDocEvent, true);
    try { if (chromeStore) chrome.storage.onChanged.removeListener(onStorage); } catch (e) { /* context gone */ }
    unmount();
    if (globalThis.__gczTeardown === teardown) globalThis.__gczTeardown = null;
  }
  globalThis.__gczTeardown = teardown;

  schedule();
})();
