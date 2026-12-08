/* App core: data loading, routing, sync button, small shared UI helpers. */
'use strict';
const App = {
  state: null, db: null, records: [], byKey: new Map(), index: new Map(), best: null, newVersions: [],
  pages: {}, route: 'home', ui: {},
};
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const fmt = {
  ach: (a) => (a == null ? '—' : a.toFixed(4) + '%'),
  c: (c, est) => (c ? c.toFixed(1) + (est ? '?' : '') : '?'),
  n: (n) => Number(n || 0).toLocaleString('en-US'),
  pct: (x, d = 1) => (x * 100).toFixed(d) + '%',
  date: (t) => (t ? new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—'),
  time: (t) => (t ? new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : ''),
  dt: (t) => (t ? fmt.date(t) + ' ' + fmt.time(t) : '—'),
  signed: (n) => (n > 0 ? '+' + n : String(n)),
  ago: (t) => {
    if (!t) return 'never';
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return 'just now'; if (m < 60) return m + ' min ago';
    if (m < 1440) return Math.round(m / 60) + ' h ago';
    return Math.round(m / 1440) + ' d ago';
  },
};

async function api(path, opts = {}) {
  const res = await fetch(path, { method: opts.method || 'GET', headers: { 'Content-Type': 'application/json', 'X-Mailog': '1' },
    body: opts.body ? JSON.stringify(opts.body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed (' + res.status + ')');
  return data;
}

App.load = async function () {
  const [state, db] = await Promise.all([api('/api/state'), api('/api/songs')]);
  App.state = state; App.db = db;
  App.newVersions = state.settings.newVersions || Calc.defaultNewVersions(db.versions, db.latest);
  const built = Calc.buildRecords(db.songs, state.scores, App.newVersions);
  App.records = built.records; App.index = built.index;
  App.byKey = new Map(App.records.map((r) => [r.key, r]));
  App.best = Calc.b50(App.records);
  App.songById = new Map(db.songs.map((s) => [s.id, s]));
  App.analysis = null;
  const last = state.syncs[state.syncs.length - 1];
  $('#sync-note').textContent = (state.meta.mock ? 'Demo data · ' : '') + 'Last sync: ' + fmt.ago(last && last.t);
  $('#sync-btn').disabled = !state.meta.canSync;
  if (!state.meta.canSync) $('#sync-note').textContent = 'View-only mode. Run "npm start" to sync.';
};

App.go = function () {
  const route = (location.hash.replace(/^#\//, '') || 'home').split('?')[0];
  App.route = App.pages[route] ? route : 'home';
  $$('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.route === App.route));
  const main = $('#main');
  main.scrollTop = 0;
  try { App.pages[App.route](main); } catch (err) { main.innerHTML = '<div class="empty">Something went wrong drawing this page: ' + esc(err.message) + '</div>'; console.error(err); }
};
App.rerender = () => { const top = $('#main').scrollTop; App.pages[App.route]($('#main')); $('#main').scrollTop = top; };

App.toast = function (msg, ms = 4000) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(App._toast); App._toast = setTimeout(() => { t.hidden = true; }, ms);
};
App.modal = function (html) { $('#modal-body').innerHTML = html; $('#modal').hidden = false; $('.modal-box').scrollTop = 0; };
App.closeModal = () => { $('#modal').hidden = true; };

// ---------- small render helpers ----------
const UI = {
  jacket: (img, cls = '') => '<img class="jk ' + cls + '" loading="lazy" alt="" src="/jacket/' + encodeURIComponent(img || 'none.png') + '">',
  diff: (d) => '<span class="tag ' + d + '">' + Calc.DIFF_SHORT[d] + '</span>',
  type: (t) => '<span class="tag type">' + (t === 'std' ? 'STD' : 'DX') + '</span>',
  lamps: (r) => (r.fc ? '<span class="tag lamp">' + r.fc + '</span> ' : '') + (r.fs ? '<span class="tag lamp">' + r.fs + '</span>' : ''),
  stars: (n) => (n ? '<span class="muted" title="DX score stars">✦' + n + '</span>' : ''),
  song: (r) => '<div class="song">' + UI.jacket(r.img) + '<div class="t" title="' + esc(r.title) + '">' + esc(r.title) + '</div></div>',
  chartTags: (r) => UI.diff(r.diff) + ' ' + UI.type(r.type),
  empty: (msg) => '<div class="empty">' + msg + (App.state.meta.canSync ? '<br><button class="btn primary" onclick="App.startSync()">Sync now</button>' : '') + '</div>',
  needData: (main, title) => {
    if (App.records.length) return false;
    main.innerHTML = '<div class="page"><header><h1>' + title + '</h1></header>' +
      UI.empty('No scores yet. Press <b>Sync</b>, log in to maimai DX NET in the window that opens, and your scores are saved on this computer.') + '</div>';
    return true;
  },
  seg: (name, options, current) => '<div class="seg" data-seg="' + name + '">' + options.map(([v, l]) =>
    '<button data-v="' + esc(v) + '" class="' + (String(v) === String(current) ? 'on' : '') + '">' + esc(l) + '</button>').join('') + '</div>',
  select: (name, options, current, label) => '<select data-sel="' + name + '" aria-label="' + esc(label || name) + '">' + options.map(([v, l]) =>
    '<option value="' + esc(v) + '"' + (String(v) === String(current) ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select>',
  /** Wire [data-seg] / [data-sel] / [data-inp] controls inside `el` to a state object, re-rendering on change. */
  bind: (el, st, render) => {
    $$('[data-seg] button', el).forEach((b) => b.addEventListener('click', () => { st[b.parentElement.dataset.seg] = b.dataset.v; render(); }));
    $$('[data-sel]', el).forEach((s) => s.addEventListener('change', () => { st[s.dataset.sel] = s.value; render(); }));
    $$('[data-inp]', el).forEach((i) => i.addEventListener('input', () => {
      st[i.dataset.inp] = i.type === 'checkbox' ? i.checked : i.value;
      clearTimeout(i._t); i._t = setTimeout(() => { render(); const again = $('[data-inp="' + i.dataset.inp + '"]', el); if (again && i.type !== 'checkbox') { again.focus(); again.setSelectionRange(again.value.length, again.value.length); } }, 200);
    }));
    $$('[data-song]', el).forEach((n) => n.addEventListener('click', () => App.openSong(n.dataset.song)));
  },
};

// Hover tooltips for anything carrying data-tip.
document.addEventListener('mousemove', (e) => {
  const tip = $('#tip');
  const el = e.target.closest && e.target.closest('[data-tip]');
  if (!el) { tip.hidden = true; return; }
  tip.textContent = el.dataset.tip; tip.hidden = false;
  const w = tip.offsetWidth, hgt = tip.offsetHeight;
  tip.style.left = Math.min(window.innerWidth - w - 8, e.clientX + 14) + 'px';
  tip.style.top = (e.clientY + 18 + hgt > window.innerHeight ? e.clientY - hgt - 10 : e.clientY + 18) + 'px';
});

// ---------- sync ----------
App.startSync = async function () {
  try { await api('/api/sync/start', { method: 'POST' }); } catch (err) { App.toast(err.message); return; }
  $('#sync-panel').hidden = false; $('#sync-cancel').hidden = false; $('#sync-close').hidden = true;
  App.pollSync();
};
App.pollSync = async function () {
  let s;
  try { s = await api('/api/sync/status'); } catch { setTimeout(App.pollSync, 1000); return; }
  $('#sync-step').textContent = s.step || '';
  $('#sync-msg').textContent = s.message || '';
  $('#sync-bar').style.width = (s.total ? Math.round((s.done / s.total) * 100) : s.state === 'login' ? 5 : 0) + '%';
  if (['opening', 'login', 'reading', 'saving'].includes(s.state)) { setTimeout(App.pollSync, 500); return; }
  $('#sync-cancel').hidden = true; $('#sync-close').hidden = false;
  if (s.state === 'done') {
    $('#sync-bar').style.width = '100%';
    $('#sync-step').textContent = 'Sync complete';
    const r = s.result || {};
    $('#sync-msg').textContent = s.message + (r.unmatched ? ' ' + r.unmatched + ' chart(s) could not be matched to the song list (shown without a constant).' : '') +
      (r.rating && r.calc && r.rating !== r.calc ? ' Official rating ' + r.rating + ', calculated ' + r.calc + '.' : '');
    await App.load(); App.go();
  } else if (s.state === 'error') {
    $('#sync-step').textContent = 'Sync failed — nothing was changed';
  } else { $('#sync-panel').hidden = true; if (s.message) App.toast(s.message); }
};

window.addEventListener('hashchange', App.go);
window.addEventListener('DOMContentLoaded', async () => {
  $('#sync-btn').addEventListener('click', App.startSync);
  $('#sync-cancel').addEventListener('click', () => api('/api/sync/cancel', { method: 'POST' }));
  $('#sync-close').addEventListener('click', () => { $('#sync-panel').hidden = true; });
  $('.modal-x').addEventListener('click', App.closeModal);
  $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') App.closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') App.closeModal(); });
  try {
    await App.load();
    App.go();
    const s = await api('/api/sync/status');
    if (['opening', 'login', 'reading', 'saving'].includes(s.state)) { $('#sync-panel').hidden = false; App.pollSync(); }
  } catch (err) {
    $('#main').innerHTML = '<div class="empty">Could not load: ' + esc(err.message) + '</div>';
  }
});
