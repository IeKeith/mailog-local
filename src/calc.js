/*
 * Shared maths: ranks, play rating, DX stars, B50. Runs in Node (sync snapshots)
 * and in the browser (every screen), so it has no dependencies.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Calc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SEP = '\t';
  const DIFFS = ['basic', 'advanced', 'expert', 'master', 'remaster'];
  const DIFF_LABEL = { basic: 'BASIC', advanced: 'ADVANCED', expert: 'EXPERT', master: 'MASTER', remaster: 'Re:MASTER' };
  const DIFF_SHORT = { basic: 'BAS', advanced: 'ADV', expert: 'EXP', master: 'MAS', remaster: 'ReM' };

  // [minimum achievement, rank, multiplier]. The x.9999 rows are the game's own
  // boundary values, one step below each rank threshold.
  const RANK_TABLE = [
    [100.5, 'SSS+', 22.4], [100.4999, 'SSS', 22.2], [100.0, 'SSS', 21.6],
    [99.9999, 'SS+', 21.4], [99.5, 'SS+', 21.1], [99.0, 'SS', 20.8],
    [98.9999, 'S+', 20.6], [98.0, 'S+', 20.3], [97.0, 'S', 20.0],
    [96.9999, 'AAA', 17.6], [94.0, 'AAA', 16.8], [90.0, 'AA', 15.2],
    [80.0, 'A', 13.6], [79.9999, 'BBB', 12.8], [75.0, 'BBB', 12.0],
    [70.0, 'BB', 11.2], [60.0, 'B', 9.6], [50.0, 'C', 8.0],
    [40.0, 'D', 6.4], [30.0, 'D', 4.8], [20.0, 'D', 3.2], [10.0, 'D', 1.6], [0, 'D', 0],
  ];
  const RANK_ORDER = ['D', 'C', 'B', 'BB', 'BBB', 'A', 'AA', 'AAA', 'S', 'S+', 'SS', 'SS+', 'SSS', 'SSS+'];
  const RANK_THRESHOLD = { 'SSS+': 100.5, SSS: 100, 'SS+': 99.5, SS: 99, 'S+': 98, S: 97, AAA: 94, AA: 90, A: 80, BBB: 75, BB: 70, B: 60, C: 50, D: 0 };
  const FC_ORDER = ['', 'FC', 'FC+', 'AP', 'AP+'];
  const FS_ORDER = ['', 'SYNC', 'FS', 'FS+', 'FDX', 'FDX+'];
  const DX_STAR = [0.85, 0.9, 0.93, 0.95, 0.97];

  const RATING_TIERS = [
    [0, 'White', '#e8e8e8'], [1000, 'Blue', '#39a7ff'], [2000, 'Green', '#3fd45c'],
    [4000, 'Yellow', '#f5c518'], [7000, 'Red', '#ff5a5a'], [10000, 'Purple', '#b76bff'],
    [12000, 'Bronze', '#c8804a'], [13000, 'Silver', '#b9c4d4'], [14000, 'Gold', '#f0c64a'],
    [14500, 'Platinum', '#f3e9a8'], [15000, 'Rainbow', 'rainbow'],
  ];

  function chartKey(songId, type, diff) { return songId + SEP + type + SEP + diff; }
  function splitKey(key) { const p = key.split(SEP); return { songId: p[0], type: p[1], diff: p[2] }; }

  function rankRow(ach) {
    for (const row of RANK_TABLE) if (ach >= row[0]) return row;
    return RANK_TABLE[RANK_TABLE.length - 1];
  }
  function rankOf(ach) { return rankRow(ach)[1]; }

  /** Play rating = floor(constant x multiplier x achievement), +1 for an ALL PERFECT. Integer maths. */
  function playRating(constant, ach, fc) {
    if (!constant || ach == null) return 0;
    const a = Math.round(Math.min(ach, 100.5) * 10000);
    const m = Math.round(rankRow(ach)[2] * 10);
    const c = Math.round(constant * 10);
    let r = Math.floor((c * m * a) / 1e8);
    if (fc === 'AP' || fc === 'AP+') r += 1;
    return r;
  }

  /** Lowest achievement on this constant that reaches `target` play rating, or null if impossible. */
  function achForRating(constant, target) {
    if (playRating(constant, 100.5, '') < target) return null;
    const steps = [];
    for (const row of RANK_TABLE) steps.push(row[0]);
    steps.sort((a, b) => a - b);
    for (const lo of steps) {
      if (playRating(constant, lo, '') >= target) return lo;
      // search inside the band above `lo` for the first achievement that reaches the target
      const next = steps.find((s) => s > lo);
      const hi = next == null ? 100.5 : next - 0.0001;
      if (playRating(constant, hi, '') >= target) {
        let a = Math.round(lo * 10000), b = Math.round(hi * 10000);
        while (a < b) {
          const mid = Math.floor((a + b) / 2);
          if (playRating(constant, mid / 10000, '') >= target) b = mid; else a = mid + 1;
        }
        return a / 10000;
      }
    }
    return null;
  }

  function dxStars(dx, dxMax) {
    if (!dxMax) return 0;
    const r = dx / dxMax;
    let s = 0;
    for (let i = 0; i < DX_STAR.length; i++) if (r >= DX_STAR[i]) s = i + 1;
    return s;
  }

  function ratingTier(rating) {
    let t = RATING_TIERS[0], next = null;
    for (let i = 0; i < RATING_TIERS.length; i++) {
      if (rating >= RATING_TIERS[i][0]) { t = RATING_TIERS[i]; next = RATING_TIERS[i + 1] || null; }
    }
    return { name: t[1], color: t[2], from: t[0], next: next ? { at: next[0], name: next[1] } : null };
  }

  /** Versions that count as "new" for the B50 split: the newest version, plus its base when it is a PLUS. */
  function defaultNewVersions(versions, latest) {
    if (!latest) return [];
    if (/ PLUS$/.test(latest)) {
      const base = latest.replace(/ PLUS$/, '');
      return versions.includes(base) ? [base, latest] : [latest];
    }
    return [latest];
  }

  /**
   * songs: normalised song list; scores: {key: {ach, fc, ...}}; newVersions: array of version names.
   * Returns every played chart enriched with constant / rating, plus the B50 split.
   */
  function buildRecords(songs, scores, newVersions) {
    const newSet = new Set(newVersions || []);
    const index = new Map();
    for (const song of songs) {
      for (const sh of song.sheets) index.set(chartKey(song.id, sh.t, sh.d), { song, sheet: sh });
    }
    const records = [];
    for (const key of Object.keys(scores)) {
      const sc = scores[key];
      const hit = index.get(key);
      const k = splitKey(key);
      if (!hit) {
        records.push({ key, matched: false, songId: k.songId, title: sc.title || k.songId, type: k.type, diff: k.diff,
          level: sc.lv || '?', constant: 0, est: true, isNew: false, version: '', rating: 0, ...pickScore(sc) });
        continue;
      }
      const { song, sheet } = hit;
      records.push({ key, matched: true, songId: song.id, title: song.title, artist: song.artist, cat: song.cat, img: song.img, bpm: song.bpm,
        type: sheet.t, diff: sheet.d, level: sheet.lv, constant: sheet.c, est: !!sheet.est, notes: sheet.n, designer: sheet.nd,
        version: sheet.v, isNew: newSet.has(sheet.v), rating: playRating(sheet.c, sc.ach, sc.fc), ...pickScore(sc) });
    }
    return { records, index };
  }
  function pickScore(sc) {
    return { ach: sc.ach, dx: sc.dx || 0, dxMax: sc.dxMax || 0, fc: sc.fc || '', fs: sc.fs || '', rank: rankOf(sc.ach),
      stars: dxStars(sc.dx || 0, sc.dxMax || 0), t0: sc.t0 || 0, t: sc.t || 0, plays: sc.plays || 0 };
  }

  function byRating(a, b) { return b.rating - a.rating || b.ach - a.ach || b.constant - a.constant; }

  function b50(records) {
    const usable = records.filter((r) => r.matched && r.constant > 0);
    const newAll = usable.filter((r) => r.isNew).sort(byRating);
    const oldAll = usable.filter((r) => !r.isNew).sort(byRating);
    const newBest = newAll.slice(0, 15), oldBest = oldAll.slice(0, 35);
    const sum = (xs) => xs.reduce((s, r) => s + r.rating, 0);
    return {
      newBest, oldBest, newRest: newAll.slice(15), oldRest: oldAll.slice(35),
      newSum: sum(newBest), oldSum: sum(oldBest), total: sum(newBest) + sum(oldBest),
      newCut: newBest.length === 15 ? newBest[14].rating : 0,
      oldCut: oldBest.length === 35 ? oldBest[34].rating : 0,
    };
  }

  return { SEP, DIFFS, DIFF_LABEL, DIFF_SHORT, RANK_TABLE, RANK_ORDER, RANK_THRESHOLD, FC_ORDER, FS_ORDER, DX_STAR, RATING_TIERS,
    chartKey, splitKey, rankOf, playRating, achForRating, dxStars, ratingTier, defaultNewVersions, buildRecords, b50, byRating };
});
