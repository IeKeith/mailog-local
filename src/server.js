/*
 * Local web server (127.0.0.1 only). Serves the screens, the saved data and cached
 * jackets. Nothing here talks to the internet except the song-data / jacket download.
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { Store } = require('./store');
const songdb = require('./songdb');
const { MockNet } = require('./mocknet');

const ROOT = path.join(__dirname, '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json' };
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGMAAQAABQABDQottAAAAABJRU5ErkJggg==', 'base64');

async function createApp({ dataDir, cacheDir, mock = false, port = 38573 }) {
  const store = new Store(dataDir);
  const app = { store, mock, port, dataDir, cacheDir, sync: null, db: null, matcher: null, mockNet: null, songWarning: '' };

  app.loadSongs = async (force = false) => {
    const { raw, fetchedAt, warning } = await songdb.loadRaw(cacheDir, { force });
    app.db = songdb.normalize(raw, store.all().settings.region || 'intl');
    app.db.fetchedAt = fetchedAt;
    app.matcher = songdb.buildMatcher(app.db);
    app.songWarning = warning || '';
    if (mock && !app.mockNet) app.mockNet = new MockNet(app.db);
    return app.db;
  };
  await app.loadSongs();

  const send = (res, status, body, headers = {}) => {
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
    res.end(buf);
  };
  const readBody = (req) => new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > 64 * 1024 * 1024) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
  const staticFile = (res, file) => {
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return send(res, 404, { error: 'not found' });
    send(res, 200, fs.readFileSync(file), { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
  };

  const server = http.createServer(async (req, res) => {
    try {
      // Only this computer may talk to the app, and only pages served by the app may change anything.
      const host = String(req.headers.host || '').split(':')[0];
      if (host !== '127.0.0.1' && host !== 'localhost') return send(res, 403, { error: 'forbidden' });
      const url = new URL(req.url, 'http://127.0.0.1');
      const p = url.pathname;
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        const origin = req.headers.origin;
        if (origin && !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin)) return send(res, 403, { error: 'forbidden' });
        if (req.headers['x-mailog'] !== '1') return send(res, 403, { error: 'forbidden' });
      }

      if (p === '/' || p === '/index.html') return staticFile(res, path.join(ROOT, 'ui', 'index.html'));
      if (p === '/calc.js') return staticFile(res, path.join(ROOT, 'src', 'calc.js'));
      if (p.startsWith('/ui/')) {
        const file = path.normalize(path.join(ROOT, p));
        if (!file.startsWith(path.join(ROOT, 'ui'))) return send(res, 403, { error: 'forbidden' });
        return staticFile(res, file);
      }
      if (p.startsWith('/jacket/')) {
        const file = await songdb.jacket(cacheDir, decodeURIComponent(p.slice(8))).catch(() => null);
        if (!file) return send(res, 200, PIXEL, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
        return send(res, 200, fs.readFileSync(file), { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'image/png', 'Cache-Control': 'max-age=31536000, immutable' });
      }

      if (p === '/api/state') {
        return send(res, 200, { ...store.all(), meta: { mock, dataDir, canSync: !!app.sync, songWarning: app.songWarning,
          songsUpdated: app.db.updateTime, songsFetchedAt: app.db.fetchedAt, latestVersion: app.db.latest } });
      }
      if (p === '/api/songs') return send(res, 200, app.db);
      if (p === '/api/songs/refresh' && req.method === 'POST') { await app.loadSongs(true); return send(res, 200, { ok: true, warning: app.songWarning, updateTime: app.db.updateTime }); }
      if (p === '/api/settings' && req.method === 'POST') {
        const body = await readBody(req);
        const patch = {};
        if (body.region === 'intl' || body.region === 'jp') patch.region = body.region;
        if (body.newVersions === null || (Array.isArray(body.newVersions) && body.newVersions.every((v) => typeof v === 'string'))) patch.newVersions = body.newVersions;
        const settings = store.setSettings(patch);
        if (patch.region) await app.loadSongs();
        return send(res, 200, { ok: true, settings });
      }
      if (p === '/api/export') {
        return send(res, 200, JSON.stringify(store.exportAll()), { 'Content-Disposition': 'attachment; filename="mailog-backup-' + new Date().toISOString().slice(0, 10) + '.json"' });
      }
      if (p === '/api/import' && req.method === 'POST') { store.importAll(await readBody(req)); await app.loadSongs(); return send(res, 200, { ok: true }); }
      if (p === '/api/reset' && req.method === 'POST') { store.reset(); return send(res, 200, { ok: true }); }

      if (p === '/api/sync/status') return send(res, 200, app.sync ? app.sync.status() : { state: 'unavailable' });
      if (p === '/api/sync/start' && req.method === 'POST') {
        if (!app.sync) return send(res, 400, { error: 'Sync needs the desktop app. Start it with "npm start".' });
        app.sync.start(); return send(res, 200, app.sync.status());
      }
      if (p === '/api/sync/cancel' && req.method === 'POST') { if (app.sync) app.sync.cancel(); return send(res, 200, { ok: true }); }
      if (p === '/api/sync/logout' && req.method === 'POST') { if (app.sync) await app.sync.logout(); return send(res, 200, { ok: true }); }

      if (mock && app.mockNet) {
        if (p.startsWith('/mock-img/cover/')) { res.writeHead(302, { Location: '/jacket/' + p.slice(16) }); return res.end(); }
        if (p.startsWith('/mock-img/')) return send(res, 200, PIXEL, { 'Content-Type': 'image/png' });
        const r = app.mockNet.handle(url);
        if (r) { res.writeHead(r.status, r.headers); return res.end(r.body); }
      }
      send(res, 404, { error: 'not found' });
    } catch (err) {
      send(res, 500, { error: err.message || String(err) });
    }
  });

  await new Promise((resolve, reject) => {
    server.once('error', (err) => {
      if (err.code === 'EADDRINUSE') { server.listen(0, '127.0.0.1', resolve); } else reject(err);
    });
    server.listen(port, '127.0.0.1', resolve);
  });
  app.port = server.address().port;
  app.url = 'http://127.0.0.1:' + app.port;
  app.server = server;
  return app;
}

module.exports = { createApp };
