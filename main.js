/*
 * Desktop shell. Opens the app window, and a second window showing the official
 * maimai DX NET site where YOU log in. Once you are in, it reads your score pages
 * one after another (like opening them by hand) and saves the results locally.
 */
'use strict';
const { app, BrowserWindow, shell, session } = require('electron');
const path = require('path');
const fs = require('fs');
const { createApp } = require('./src/server');

const MOCK = process.argv.includes('--mock');
const HOSTS = { intl: 'https://maimaidx-eng.com', jp: 'https://maimaidx.jp' };
const SCRAPER = fs.readFileSync(path.join(__dirname, 'src', 'scraper.inpage.js'), 'utf8');
const PAGE_DELAY_MS = MOCK ? 30 : 450; // be gentle with the official site: one page at a time, with a pause
const LOGIN_TIMEOUT_MS = 15 * 60 * 1000;

let core = null, mainWin = null, netWin = null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function netHost() {
  if (MOCK) return core.url;
  return HOSTS[core.store.all().settings.region] || HOSTS.intl;
}
function onNet(url, sub) {
  try { const u = new URL(url); return u.origin === netHost() && u.pathname.startsWith('/maimai-mobile/' + sub); } catch { return false; }
}

function createNetWindow() {
  if (netWin && !netWin.isDestroyed()) return netWin;
  netWin = new BrowserWindow({
    width: 520, height: 860, show: false, parent: mainWin || undefined, title: 'maimai DX NET — log in here',
    autoHideMenuBar: true,
    webPreferences: { partition: MOCK ? 'persist:mailog-demo' : 'persist:maimai-net', contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  netWin.webContents.setWindowOpenHandler(({ url }) => { netWin.loadURL(url); return { action: 'deny' }; });
  netWin.on('close', (e) => { if (!app.isQuittingNow) { e.preventDefault(); netWin.hide(); if (sync.state.state === 'login') sync.cancel(); } });
  return netWin;
}

const sync = {
  state: { state: 'idle', step: '', done: 0, total: 0, message: '', result: null, error: '', finishedAt: 0 },
  cancelled: false,
  status() { return this.state; },
  set(patch) { this.state = { ...this.state, ...patch }; },
  busy() { return ['opening', 'login', 'reading', 'saving'].includes(this.state.state); },
  cancel() { if (this.busy()) { this.cancelled = true; this.set({ message: 'Cancelling…' }); } },
  async logout() {
    const part = MOCK ? 'persist:mailog-demo' : 'persist:maimai-net';
    await session.fromPartition(part).clearStorageData();
    if (MOCK && core.mockNet) core.mockNet.loggedIn = false;
  },
  start() {
    if (this.busy()) return;
    this.cancelled = false;
    this.set({ state: 'opening', step: 'Opening maimai DX NET', done: 0, total: 0, message: '', result: null, error: '' });
    this.run().catch((err) => {
      const msg = this.cancelled ? 'Sync cancelled. Nothing was changed.' : friendly(err);
      this.set({ state: this.cancelled ? 'idle' : 'error', error: this.cancelled ? '' : msg, message: msg, finishedAt: Date.now() });
      if (netWin && !netWin.isDestroyed()) netWin.hide();
    });
  },
  check() { if (this.cancelled) throw new Error('cancelled'); },

  async exec(code) {
    this.check();
    const out = await netWin.webContents.executeJavaScript('(async()=>{try{return {ok:await (' + code + ')}}catch(e){return {err:String(e&&e.message||e)}}})()', true);
    if (out.err) throw new Error(out.err);
    await sleep(PAGE_DELAY_MS);
    return out.ok;
  },

  async waitForLogin() {
    const win = createNetWindow();
    const host = netHost();
    await win.loadURL(host + '/maimai-mobile/home/').catch(() => {});
    if (onNet(win.webContents.getURL(), 'home')) return;
    // Not logged in: show the official login page and wait for the player to finish.
    await win.loadURL(host + '/maimai-mobile/').catch(() => {});
    this.set({ state: 'login', step: 'Waiting for you to log in', message: 'Log in on the maimai DX NET window. Your password goes only to the official page.' });
    win.show(); win.focus();
    if (MOCK && process.argv.includes('--auto-login')) win.webContents.executeJavaScript("document.getElementById('mock-login').click()").catch(() => {});
    const started = Date.now();
    while (!onNet(win.webContents.getURL(), 'home')) {
      this.check();
      if (win.isDestroyed()) throw new Error('cancelled');
      if (Date.now() - started > LOGIN_TIMEOUT_MS) throw new Error('Timed out waiting for the login.');
      await sleep(400);
    }
    await sleep(600);
  },

  async run() {
    await this.waitForLogin();
    const win = netWin;
    win.hide();
    const debug = {};
    this.set({ state: 'reading', step: 'Reading your profile', done: 0, total: 7, message: '' });
    await win.webContents.executeJavaScript(SCRAPER, true);

    const prof = await this.exec('window.__mailog.profile()');
    debug.profile = prof.html;
    const lists = {};
    const names = ['BASIC', 'ADVANCED', 'EXPERT', 'MASTER', 'Re:MASTER'];
    let rowsSeen = 0;
    for (let i = 0; i < 5; i++) {
      this.set({ step: 'Reading ' + names[i] + ' scores', done: i + 1 });
      const r = await this.exec('window.__mailog.scoreList(' + i + ')');
      lists[r.data.diff] = r.data.rows; rowsSeen += r.data.total;
      debug['list-' + r.data.diff] = r.html;
    }
    this.set({ step: 'Reading recent plays', done: 6 });
    const rec = await this.exec('window.__mailog.recent()');
    debug.recent = rec.html;

    // Judgement details are only fetched for credits we have not saved before.
    const have = new Set(core.store.all().plays.filter((p) => p.detail).map((p) => p.id));
    const todo = rec.data.rows.filter((p) => p.idx && !have.has(p.id));
    const details = {};
    for (let i = 0; i < todo.length; i++) {
      this.set({ step: 'Reading play details', done: 7 + i, total: 7 + todo.length });
      try {
        const d = await this.exec('window.__mailog.detail(' + JSON.stringify(todo[i].idx) + ')');
        details[todo[i].id] = d.data;
        if (i === 0) debug.detail = d.html;
      } catch (err) { if (/SESSION|cancelled/.test(err.message)) throw err; }
    }

    if (!prof.data.name && rowsSeen === 0) {
      saveDebug(debug);
      throw new Error('The pages loaded but no player or songs could be read. The site layout may have changed; the raw pages were saved to the "debug" folder for troubleshooting.');
    }
    this.check();
    this.set({ state: 'saving', step: 'Saving', done: 7 + todo.length, total: 7 + todo.length });
    await core.loadSongs().catch(() => {});
    const firstSync = core.store.all().syncs.length === 0;
    const result = core.store.applySync({ profile: prof.data, lists, plays: rec.data.rows, details }, core.db, core.matcher);
    saveDebug(debug);
    this.set({ state: 'done', step: 'Done', result, finishedAt: Date.now(),
      message: (firstSync ? result.seen + ' scores saved' : result.changes + ' score change' + (result.changes === 1 ? '' : 's')) + ', ' + result.newPlays + ' new play' + (result.newPlays === 1 ? '' : 's') + '.' });
  },
};

function friendly(err) {
  const m = String((err && err.message) || err);
  if (/SESSION/.test(m)) return 'maimai DX NET ended the session (it allows one login at a time, and closes for maintenance in the early morning, Japan time). Press Sync to log in again. ' + m.replace('SESSION', '').trim();
  if (/ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_CONNECTION/.test(m)) return 'Could not reach maimai DX NET. Check your internet connection and try again.';
  return m;
}

// Keep the raw pages of the latest sync only, so a layout change on the site can be diagnosed.
function saveDebug(pages) {
  try {
    const dir = path.join(core.dataDir, 'debug');
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    for (const [name, html] of Object.entries(pages)) if (html) fs.writeFileSync(path.join(dir, name + '.html'), html);
  } catch { /* debugging aid only */ }
}

async function boot() {
  const base = app.getPath('userData');
  core = await createApp({ dataDir: path.join(base, MOCK ? 'data-demo' : 'data'), cacheDir: path.join(base, 'cache'), mock: MOCK, port: MOCK ? 38574 : 38573 });
  core.sync = sync;
  mainWin = new BrowserWindow({
    width: 1360, height: 900, minWidth: 980, minHeight: 640, backgroundColor: '#141416', autoHideMenuBar: true,
    title: 'MaiLog Local' + (MOCK ? ' — demo' : ''),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  mainWin.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  mainWin.on('closed', () => { mainWin = null; app.isQuittingNow = true; app.quit(); });
  await mainWin.loadURL(core.url + '/');
  if (MOCK && process.argv.includes('--sync-on-start')) sync.start();
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (mainWin) { if (mainWin.isMinimized()) mainWin.restore(); mainWin.focus(); } });
  app.whenReady().then(boot).catch((err) => { console.error(err); app.quit(); });
  app.on('before-quit', () => { app.isQuittingNow = true; });
  app.on('window-all-closed', () => app.quit());
}
