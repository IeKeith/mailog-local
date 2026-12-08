/*
 * "Your strengths": everything is worked out from your own scores on this computer.
 *
 * 1. Your own curve. For every constant we estimate what YOU usually score there
 *    (a smoothed average over your charts near that constant).
 * 2. Each chart gets a residual: how far above or below your own curve it sits,
 *    in units of your usual scatter at that constant.
 * 3. Each chart is described by what it is made of (share of taps / holds / slides /
 *    touches / breaks, note count, BPM), ranked against other charts of similar constant.
 * 4. A skill's score compares your residuals on charts that lean on it with the
 *    charts that barely use it. 50 = same as your average.
 */
'use strict';
const Strengths = (() => {
  const AXES = [
    { id: 'tap', label: 'Taps', desc: 'Charts where plain taps are an unusually large share of the notes.' },
    { id: 'hold', label: 'Holds', desc: 'Charts with an unusually large share of hold notes.' },
    { id: 'slide', label: 'Slides', desc: 'Charts with an unusually large share of slides.' },
    { id: 'touch', label: 'Touch', desc: 'DX charts with an unusually large share of touch notes.' },
    { id: 'break', label: 'Breaks', desc: 'Charts with an unusually large share of break notes.' },
    { id: 'stamina', label: 'Stamina', desc: 'Charts with far more notes than usual for their constant.' },
    { id: 'speed', label: 'Speed', desc: 'Charts with a higher BPM than usual for their constant.' },
  ];
  const KINDS = ['tap', 'hold', 'slide', 'touch', 'break'];
  const WEIGHT = { tap: 1, hold: 2, slide: 3, touch: 1, break: 5 };

  function feat(n, bpm) {
    const t = n[5] || 1;
    return { tap: n[0] / t, hold: n[1] / t, slide: n[2] / t, touch: n[3] / t, break: n[4] / t, stamina: t, speed: bpm || 0 };
  }
  const perf = (ach) => -Math.log(101.05 - Math.min(ach, 101));

  function analyse(App) {
    const best = App.best.newBest.concat(App.best.oldBest);
    const usable = App.records.filter((r) => r.matched && r.notes && r.constant > 0 && r.ach >= 50);
    if (best.length < 10 || usable.length < 40) return { ok: false, reason: 'Not enough scores yet. This page needs at least 40 played charts with known constants.' };
    const top = best.reduce((s, r) => s + r.constant, 0) / best.length;
    const lo = Math.round((top - 3) * 10) / 10;
    const pool = usable.filter((r) => r.constant >= lo).map((r) => ({ r, c: r.constant, y: perf(r.ach), f: feat(r.notes, r.bpm) }));
    if (pool.length < 40) return { ok: false, reason: 'Not enough scores near your level yet (need 40 charts at constant ' + lo.toFixed(1) + ' or higher).' };

    // --- your own curve (leave-one-out kernel average over constant) ---
    const H = 0.3;
    for (const p of pool) {
      let sw = 0, sy = 0;
      for (const q of pool) { if (q === p) continue; const d = (q.c - p.c) / H; if (d > 3 || d < -3) continue; const w = Math.exp(-0.5 * d * d); sw += w; sy += w * q.y; }
      p.exp = sw > 0 ? sy / sw : p.y; p.e = p.y - p.exp;
    }
    for (const p of pool) {
      let sw = 0, se = 0;
      for (const q of pool) { const d = (q.c - p.c) / (H * 1.5); if (d > 3 || d < -3) continue; const w = Math.exp(-0.5 * d * d); sw += w; se += w * q.e * q.e; }
      const sd = Math.sqrt(se / sw) || 1;
      p.z = Math.max(-3, Math.min(3, p.e / sd));
      p.expAch = 101.05 - Math.exp(-p.exp);
    }

    // --- how much each chart leans on each skill, relative to charts of similar constant ---
    const all = [];
    for (const s of App.db.songs) for (const sh of s.sheets) if (sh.n && sh.c >= lo - 0.6) all.push({ c: sh.c, f: feat(sh.n, s.bpm) });
    all.sort((a, b) => a.c - b.c);
    const lower = (c) => { let a = 0, b = all.length; while (a < b) { const m = (a + b) >> 1; if (all[m].c < c) a = m + 1; else b = m; } return a; };
    for (const p of pool) {
      const i0 = lower(p.c - 0.5), i1 = lower(p.c + 0.5001);
      p.pct = {};
      for (const ax of AXES) {
        let less = 0, eq = 0, n = 0;
        for (let i = i0; i < i1; i++) {
          if (ax.id === 'speed' && !all[i].f.speed) continue;
          n++; const v = all[i].f[ax.id]; if (v < p.f[ax.id]) less++; else if (v === p.f[ax.id]) eq++;
        }
        p.pct[ax.id] = n ? (less + eq / 2) / n : 0.5;
      }
    }

    const axes = AXES.map((ax) => {
      let wh = 0, zh = 0, wh2 = 0, wl = 0, zl = 0;
      const leaning = [];
      for (const p of pool) {
        if (ax.id === 'speed' && !p.f.speed) continue;
        const u = p.pct[ax.id];
        if (u > 0.5) { const w = (u - 0.5) * 2; wh += w; zh += w * p.z; wh2 += w * w; if (u >= 0.8) leaning.push(p); }
        else { const w = (0.5 - u) * 2; wl += w; zl += w * p.z; }
      }
      const hi = wh ? zh / wh : 0, low = wl ? zl / wl : 0;
      const contrast = hi - low;
      const nEff = wh2 ? (wh * wh) / wh2 : 0;
      const score = Math.round(50 + 50 * Math.tanh(contrast * 1.1));
      const verdict = nEff < 8 ? 'Too few charts' : contrast >= 0.25 ? 'Strength' : contrast <= -0.25 ? 'Weak spot' : 'Average';
      leaning.sort((a, b) => b.z - a.z);
      return { ...ax, hi, low, contrast, nEff, score, verdict, charts: leaning.length, bestCharts: leaning.slice(0, 5), worstCharts: leaning.slice(-5).reverse() };
    });

    const sorted = pool.slice().sort((a, b) => b.z - a.z);
    const group = (keyFn, min) => {
      const m = new Map();
      for (const p of pool) { const k = keyFn(p.r); if (!k) continue; if (!m.has(k)) m.set(k, []); m.get(k).push(p.z); }
      return Array.from(m, ([name, zs]) => ({ name, n: zs.length, z: zs.reduce((a, b) => a + b, 0) / zs.length }))
        .filter((g) => g.n >= min).sort((a, b) => b.z - a.z);
    };

    return {
      ok: true, lo, n: pool.length, axes, pool,
      over: sorted.slice(0, 10), under: sorted.slice(-10).reverse(),
      groups: {
        designer: group((r) => r.designer, 6), genre: group((r) => r.cat, 6),
        version: group((r) => r.version, 6), type: group((r) => (r.type === 'std' ? 'STD charts' : 'DX charts'), 6),
        level: group((r) => r.level, 6),
      },
      judge: judgements(App),
    };
  }

  /** Judgement accuracy per note type, from the play details saved at each sync. */
  function judgements(App) {
    const plays = App.state.plays.filter((p) => p.detail && p.detail.notes);
    if (!plays.length) return null;
    const tot = {}; KINDS.forEach((k) => { tot[k] = [0, 0, 0, 0, 0]; });
    let base = 0, fast = 0, late = 0;
    const lost = { tap: 0, hold: 0, slide: 0, touch: 0, break: 0 };
    for (const p of plays) {
      for (const k of KINDS) {
        const v = p.detail.notes[k]; if (!v) continue;
        for (let i = 0; i < 5; i++) tot[k][i] += v[i] || 0;
        const count = v.reduce((a, b) => a + b, 0);
        base += count * WEIGHT[k];
        // share of a note's value lost per judgement (break greats/goods are averaged across their sub-tiers)
        const frac = k === 'break' ? [0, 0, 0.4, 0.6, 1] : [0, 0, 0.2, 0.5, 1];
        lost[k] += WEIGHT[k] * (v[2] * frac[2] + v[3] * frac[3] + v[4] * frac[4]);
      }
      fast += p.detail.fast || 0; late += p.detail.late || 0;
    }
    const rows = KINDS.map((k) => {
      const v = tot[k], n = v.reduce((a, b) => a + b, 0);
      return { kind: k, n, crit: n ? v[0] / n : 0, perfect: n ? (v[0] + v[1]) / n : 0, great: n ? v[2] / n : 0, good: n ? v[3] / n : 0, miss: n ? v[4] / n : 0,
        lostPct: base ? (lost[k] / base) * 100 : 0 };
    }).filter((r) => r.n > 0);
    const totalLost = rows.reduce((s, r) => s + r.lostPct, 0);
    rows.forEach((r) => { r.share = totalLost ? r.lostPct / totalLost : 0; });
    return { plays: plays.length, rows, fast, late, totalLost };
  }

  return { AXES, analyse };
})();
