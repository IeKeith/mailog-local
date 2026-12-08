/*
 * Everything the app knows about the player, kept as plain JSON files on this computer.
 * A sync is merged in memory first and only written if the whole sync succeeded.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const Calc = require('./calc');

const FILES = ['profile', 'scores', 'history', 'syncs', 'plays', 'settings'];
const DEFAULTS = {
  profile: {}, scores: {}, history: [], syncs: [], plays: [],
  settings: { region: 'intl', newVersions: null },
};

class Store {
  constructor(dir) {
    this.dir = dir;
    fs.mkdirSync(dir, { recursive: true });
    this.data = {};
    for (const f of FILES) this.data[f] = this._read(f);
    this.data.settings = { ...DEFAULTS.settings, ...this.data.settings };
  }
  _file(name) { return path.join(this.dir, name + '.json'); }
  _read(name) {
    try { return JSON.parse(fs.readFileSync(this._file(name), 'utf8')); }
    catch { return JSON.parse(JSON.stringify(DEFAULTS[name])); }
  }
  _write(names) {
    // write every file to a temp name first, then swap them in, so a crash never leaves half a sync
    for (const n of names) fs.writeFileSync(this._file(n) + '.tmp', JSON.stringify(this.data[n]));
    for (const n of names) fs.renameSync(this._file(n) + '.tmp', this._file(n));
  }
  all() { return this.data; }
  setSettings(patch) {
    this.data.settings = { ...this.data.settings, ...patch };
    this._write(['settings']);
    return this.data.settings;
  }
  exportAll() { return { app: 'mailog-local', version: 1, exportedAt: Date.now(), ...this.data }; }
  importAll(obj) {
    if (!obj || obj.app !== 'mailog-local' || typeof obj.scores !== 'object') throw new Error('This file is not a MaiLog Local backup.');
    for (const f of FILES) if (obj[f] !== undefined) this.data[f] = obj[f];
    this.data.settings = { ...DEFAULTS.settings, ...this.data.settings };
    this._write(FILES);
  }
  reset() {
    for (const f of FILES) this.data[f] = JSON.parse(JSON.stringify(DEFAULTS[f]));
    this._write(FILES);
  }

  /**
   * Merge one finished sync.
   * scraped = { profile, lists: {basic:[rows], ...}, plays:[rows], details:{id: detail} }
   */
  applySync(scraped, db, matcher, now = Date.now()) {
    const d = this.data;
    const scores = { ...d.scores };
    const history = d.history.slice();
    const first = Object.keys(scores).length === 0;
    let changes = 0, unmatched = 0, seen = 0;

    for (const diff of Calc.DIFFS) {
      for (const row of scraped.lists[diff] || []) {
        if (row.ach == null || isNaN(row.ach)) continue;
        seen++;
        const song = matcher(row.title, row.type, row.genre);
        if (!song) unmatched++;
        const key = Calc.chartKey(song ? song.id : '?' + row.title, row.type, diff);
        const prev = scores[key];
        const next = { ach: row.ach, dx: row.dx || 0, dxMax: row.dxMax || 0, fc: row.fc || '', fs: row.fs || '', lv: row.lv || '', title: row.title };
        if (!song) next.unmatched = true;
        if (!prev) {
          scores[key] = { ...next, t0: now, t: now };
          if (!first) { history.push({ t: now, key, a: [null, next.ach], dx: [null, next.dx], fc: [null, next.fc], fs: [null, next.fs] }); }
          changes++;
        } else if (prev.ach !== next.ach || prev.dx !== next.dx || prev.fc !== next.fc || prev.fs !== next.fs) {
          history.push({ t: now, key, a: [prev.ach, next.ach], dx: [prev.dx, next.dx], fc: [prev.fc, next.fc], fs: [prev.fs, next.fs] });
          scores[key] = { ...prev, ...next, t: now };
          changes++;
        } else if (prev.lv !== next.lv) {
          scores[key] = { ...prev, lv: next.lv };
        }
      }
    }

    // play log: keep every credit ever seen, newest first on the site, oldest first on disk
    const plays = d.plays.slice();
    const known = new Map(plays.map((p, i) => [p.id, i]));
    let newPlays = 0;
    for (const p of (scraped.plays || []).slice().reverse()) {
      const song = p.type === 'utage' ? null : matcher(p.title, p.type, p.genre);
      const rec = { id: p.id, at: p.at, track: p.track, key: Calc.chartKey(song ? song.id : '?' + p.title, p.type, p.diff),
        title: p.title, type: p.type, diff: p.diff, ach: p.ach, dx: p.dx || 0, dxMax: p.dxMax || 0, fc: p.fc || '', fs: p.fs || '',
        newRecord: !!p.newRecord, newDx: !!p.newDx };
      const detail = scraped.details && scraped.details[p.id];
      if (detail) rec.detail = detail;
      if (known.has(p.id)) {
        const old = plays[known.get(p.id)];
        if (!old.detail && rec.detail) plays[known.get(p.id)] = { ...old, detail: rec.detail };
      } else { plays.push(rec); newPlays++; }
    }
    plays.sort((a, b) => a.at - b.at || a.track - b.track);

    const newVersions = d.settings.newVersions || Calc.defaultNewVersions(db.versions, db.latest);
    const { records } = Calc.buildRecords(db.songs, scores, newVersions);
    const best = Calc.b50(records);
    const profile = { ...d.profile, ...scraped.profile, updatedAt: now };
    const syncs = d.syncs.concat([{ t: now, rating: scraped.profile.rating || 0, calc: best.total, newSum: best.newSum, oldSum: best.oldSum,
      played: Object.keys(scores).length, changes, newPlays, playCount: scraped.profile.playCount || 0 }]);

    this.data = { ...d, profile, scores, history, plays, syncs };
    this._write(['profile', 'scores', 'history', 'plays', 'syncs']);
    return { seen, changes, newPlays, unmatched, rating: profile.rating || 0, calc: best.total };
  }
}

module.exports = { Store };
