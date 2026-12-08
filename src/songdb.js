/*
 * Song list + chart constants. Source: arcade-songs (zetaraku), the free community
 * dataset. Downloaded once a day at most, cached on disk, usable offline afterwards.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const DATA_URL = 'https://dp4p6x0xfi5o9.cloudfront.net/maimai/data.json';
const COVER_URL = 'https://dp4p6x0xfi5o9.cloudfront.net/maimai/img/cover/';
const MAX_AGE_MS = 24 * 3600 * 1000;
const DIFFS = ['basic', 'advanced', 'expert', 'master', 'remaster'];

function rawPath(cacheDir) { return path.join(cacheDir, 'songs-raw.json'); }

async function loadRaw(cacheDir, { force = false } = {}) {
  fs.mkdirSync(cacheDir, { recursive: true });
  const file = rawPath(cacheDir);
  let cached = null, age = Infinity;
  if (fs.existsSync(file)) {
    try { cached = JSON.parse(fs.readFileSync(file, 'utf8')); age = Date.now() - fs.statSync(file).mtimeMs; } catch { cached = null; }
  }
  if (cached && !force && age < MAX_AGE_MS) return { raw: cached, fetchedAt: Date.now() - age, fresh: false };
  try {
    const res = await fetch(DATA_URL, { signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const raw = await res.json();
    if (!raw || !Array.isArray(raw.songs) || raw.songs.length < 100) throw new Error('unexpected song data');
    fs.writeFileSync(file + '.tmp', JSON.stringify(raw));
    fs.renameSync(file + '.tmp', file);
    return { raw, fetchedAt: Date.now(), fresh: true };
  } catch (err) {
    if (cached) return { raw: cached, fetchedAt: Date.now() - age, fresh: false, warning: 'Could not refresh song data (' + err.message + '); using the saved copy.' };
    throw new Error('Could not download song data and no saved copy exists: ' + err.message);
  }
}

/** Reduce the raw dataset to what the app needs, with the chosen region's levels, constants and versions. */
function normalize(raw, region) {
  const versions = raw.versions.map((v) => v.version);
  const plateOf = {};
  for (const v of raw.versions) {
    const m = /[（(]([^）)]+)[）)]/.exec(v.abbr || '');
    plateOf[v.version] = m ? m[1] : '';
  }
  const songs = [];
  const seenVersions = new Map();
  for (const s of raw.songs) {
    const sheets = [];
    for (const sh of s.sheets) {
      if (!DIFFS.includes(sh.difficulty) || (sh.type !== 'std' && sh.type !== 'dx')) continue;
      if (!sh.regions || !sh.regions[region]) continue;
      const ov = (sh.regionOverrides && sh.regionOverrides[region]) || {};
      const level = ov.level || sh.level;
      const internal = ov.internalLevel !== undefined ? ov.internalLevel : (ov.level ? null : sh.internalLevel);
      const constant = ov.internalLevelValue !== undefined ? ov.internalLevelValue
        : (ov.levelValue !== undefined ? ov.levelValue : sh.internalLevelValue);
      const version = ov.version || sh.version || s.version;
      const nc = sh.noteCounts || {};
      sheets.push({
        t: sh.type, d: sh.difficulty, lv: level, c: constant || 0, est: internal == null,
        nd: sh.noteDesigner && sh.noteDesigner !== '-' ? sh.noteDesigner : '',
        n: nc.total ? [nc.tap || 0, nc.hold || 0, nc.slide || 0, nc.touch || 0, nc.break || 0, nc.total] : null,
        v: version,
      });
      seenVersions.set(version, (seenVersions.get(version) || 0) + 1);
    }
    if (!sheets.length) continue;
    songs.push({ id: s.songId, title: s.title, artist: s.artist || '', cat: s.category || '', bpm: s.bpm || 0, img: s.imageName || '', date: s.releaseDate || '', sheets });
  }
  // Newest version that has a real set of charts in this region (ignores a stray pre-release entry).
  let latest = '';
  for (const v of versions) if ((seenVersions.get(v) || 0) >= 20) latest = v;
  return { region, versions, plateOf, latest, updateTime: raw.updateTime || '', categories: raw.categories.map((c) => c.category), songs };
}

/** Title lookup used when matching rows scraped from the official site. */
function normTitle(t) {
  const collapsed = String(t).replace(/\s+/g, ' ').trim();
  return collapsed || String(t);
}

function buildMatcher(db) {
  const byTitle = new Map();
  for (const s of db.songs) {
    const k = normTitle(s.title);
    if (!byTitle.has(k)) byTitle.set(k, []);
    byTitle.get(k).push(s);
  }
  return function match(title, type, genre) {
    const list = byTitle.get(normTitle(title));
    if (!list) return null;
    let cands = list.filter((s) => s.sheets.some((sh) => sh.t === type));
    if (!cands.length) cands = list;
    if (cands.length === 1) return cands[0];
    // Same title, different songs (e.g. "Link"): tell them apart by genre.
    const g = String(genre || '').toLowerCase();
    if (g) {
      const nico = g.includes('niconico');
      const hit = cands.find((s) => s.cat.toLowerCase().includes('niconico') === nico);
      if (hit) return hit;
    }
    return cands[0];
  };
}

async function jacket(cacheDir, name) {
  if (!/^[A-Za-z0-9_.-]+\.(png|jpg|jpeg|webp)$/.test(name)) return null;
  const dir = path.join(cacheDir, 'jackets');
  const file = path.join(dir, name);
  if (fs.existsSync(file)) return file;
  fs.mkdirSync(dir, { recursive: true });
  const res = await fetch(COVER_URL + name, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(file + '.tmp', buf);
  fs.renameSync(file + '.tmp', file);
  return file;
}

module.exports = { loadRaw, normalize, buildMatcher, normTitle, jacket, DATA_URL };
