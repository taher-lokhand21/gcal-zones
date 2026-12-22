/* Calendar Time Zones: panel styles, applied inside a shadow root. */
(function (root) {
  'use strict';
  root.GCZ = root.GCZ || {};
  root.GCZ.CSS = `
:host { all: initial; }
* { box-sizing: border-box; }
.card {
  --bg: #f0f4f9; --fg: #1f1f1f; --fg2: #444746; --fg3: #747775;
  --accent: #0b57d0; --accent-soft: rgba(11, 87, 208, .08); --hover: rgba(31, 31, 31, .06);
  --src-bg: #d3e3fd; --src-fg: #041e49; --field: #ffffff; --outline: #c4c7c5; --line: rgba(31, 31, 31, .08);
  --work: #1e8e3e; --edge: #f29900; --night: #80868b;
  width: 340px; display: flex; flex-direction: column; overflow: hidden;
  background: var(--bg); color: var(--fg); border-radius: 24px; padding: 8px 6px 6px;
  box-shadow: 0 3px 4px 0 rgba(0,0,0,.14), 0 3px 3px -2px rgba(0,0,0,.12), 0 1px 8px 0 rgba(0,0,0,.2);
  font-family: "Google Sans Text", "Google Sans", Roboto, Arial, sans-serif; font-size: 14px; line-height: 20px;
  -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale;
  animation: gcz-in .14s ease-out;
}
.card.dark {
  --fg: #e3e3e3; --fg2: #c4c7c5; --fg3: #8e918f; --accent: #a8c7fa; --accent-soft: rgba(168, 199, 250, .12);
  --hover: rgba(227, 227, 227, .08); --src-bg: #004a77; --src-fg: #c2e7ff; --field: #1b1b1b; --outline: #8e918f;
  --line: rgba(227, 227, 227, .12); --work: #6dd58c; --edge: #fdd663; --night: #9aa0a6;
}
@keyframes gcz-in { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }

.head { display: flex; align-items: center; gap: 2px; padding: 0 2px 4px 14px; min-height: 36px; }
.titles { flex: 1; min-width: 0; display: flex; align-items: baseline; gap: 8px; white-space: nowrap; overflow: hidden; }
.title { font-family: "Google Sans", "Google Sans Text", Roboto, Arial, sans-serif; font-weight: 500; font-size: 14px; letter-spacing: .1px; }
.sub { font-size: 12px; line-height: 16px; color: var(--fg2); overflow: hidden; text-overflow: ellipsis; }
.sub.flash { color: var(--accent); }
.icon {
  width: 32px; height: 32px; flex: none; border: 0; padding: 0; margin: 0; border-radius: 50%;
  display: grid; place-items: center; background: transparent; color: var(--fg2); cursor: pointer;
}
.icon:hover { background: var(--hover); color: var(--fg); }
.icon:focus-visible, .add:focus-visible, .rm:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }

.head { flex: none; }
.body { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; }
.rows { flex: 0 1 auto; min-height: 72px; }
.foot { flex: none; display: flex; flex-direction: column; min-height: 0; }
.card.collapsed .body { display: none; }
.card.collapsed { padding-bottom: 4px; }

.grid { display: grid; grid-template-columns: 16px minmax(0, 1fr) auto 36px; column-gap: 10px; }
.rows { overflow-y: auto; }
.row, .res {
  grid-column: 1 / -1; display: grid; grid-template-columns: subgrid; align-items: center;
  position: relative; padding: 6px 8px 6px 10px; border-radius: 14px; min-height: 36px;
}
.row:hover, .res:hover, .res.active { background: var(--hover); }
.row.src { background: var(--src-bg); }
.row.src .name, .row.src .time { color: var(--src-fg); }
.row.src .code { color: var(--src-fg); opacity: .8; }

.lead { width: 16px; height: 16px; display: grid; place-items: center; position: relative; }
.dot { width: 7px; height: 7px; border-radius: 50%; background: var(--night); }
.work .dot { background: var(--work); }
.edge .dot { background: var(--edge); }
.rm {
  position: absolute; left: -2px; top: -2px; width: 20px; height: 20px; border: 0; padding: 0; border-radius: 50%;
  display: grid; place-items: center; background: var(--bg); color: var(--fg2); cursor: pointer; opacity: 0;
}
.row.src .rm { background: var(--src-bg); color: var(--src-fg); }
.row:hover .rm, .rm:focus-visible { opacity: 1; }
.rm:hover { color: var(--fg); }

.label { display: flex; align-items: baseline; gap: 6px; min-width: 0; }
.label.col { flex-direction: column; gap: 0; }
.name {
  font-family: "Google Sans", "Google Sans Text", Roboto, Arial, sans-serif; font-weight: 500;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 3.5em; flex: 0 1 auto;
}
/* When space runs out the code gives way before the name does */
.code { font-size: 12px; line-height: 16px; color: var(--fg2); white-space: nowrap; overflow: hidden; min-width: 0; flex: 0 100 auto; }
.label.col .name { min-width: 0; max-width: 100%; }
.meta { font-size: 12px; line-height: 16px; color: var(--fg2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
.time {
  font-family: "Google Sans", "Google Sans Text", Roboto, Arial, sans-serif;
  font-variant-numeric: tabular-nums; white-space: nowrap; text-align: right;
}
.night .time { color: var(--fg3); }
.row.src.night .time { color: var(--src-fg); }
.day { display: flex; justify-content: flex-start; }
.chip {
  font-size: 11px; line-height: 16px; font-weight: 500; padding: 0 6px; border-radius: 8px;
  color: var(--accent); background: var(--accent-soft); white-space: nowrap;
}
.row.src .chip { background: rgba(255,255,255,.55); }

.foot { margin-top: 2px; padding-top: 4px; border-top: 1px solid var(--line); }
.add {
  width: 100%; height: 36px; display: flex; align-items: center; gap: 10px; padding: 0 12px 0 10px;
  border: 0; border-radius: 18px; background: transparent; color: var(--accent); cursor: pointer;
  font-family: "Google Sans", "Google Sans Text", Roboto, Arial, sans-serif; font-weight: 500; font-size: 14px;
}
.add:hover { background: var(--accent-soft); }
.add .lead { color: var(--accent); }
.card.searching .add { display: none; }

.search { display: none; padding: 2px 2px 0; }
.card.searching .search { display: block; }
.field {
  display: flex; align-items: center; gap: 8px; height: 40px; padding: 0 6px 0 12px; border-radius: 20px;
  background: var(--field); box-shadow: inset 0 0 0 1px var(--outline); color: var(--fg2);
}
.field:focus-within { box-shadow: inset 0 0 0 2px var(--accent); }
.field input {
  flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; padding: 0; margin: 0; background: transparent;
  color: var(--fg); font: inherit; font-size: 14px;
}
.field input::placeholder { color: var(--fg3); }
.field .icon { width: 28px; height: 28px; }
.results { margin-top: 4px; overflow-y: auto; max-height: 300px; }
.res { cursor: pointer; padding-top: 4px; padding-bottom: 4px; }
.res .lead { color: var(--fg3); }
.res:hover .lead, .res.active .lead { color: var(--accent); }
.res.pinned .lead { color: var(--work); }
.section {
  grid-column: 1 / -1; font-size: 11px; line-height: 16px; font-weight: 500; letter-spacing: .4px;
  color: var(--fg2); padding: 8px 10px 2px; text-transform: uppercase;
}
.empty { grid-column: 1 / -1; color: var(--fg2); font-size: 13px; padding: 10px; }
.rows::-webkit-scrollbar, .results::-webkit-scrollbar { width: 8px; }
.rows::-webkit-scrollbar-thumb, .results::-webkit-scrollbar-thumb { background: var(--line); border-radius: 4px; }
`;
})(typeof globalThis !== 'undefined' ? globalThis : this);
