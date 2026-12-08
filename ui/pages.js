/* Screens: Home, Rating & B50, Scores, Stats, Your strengths. */
'use strict';
(() => {
  const P = App.pages;
  const DIFFS = Calc.DIFFS;
  const rankIdx = (r) => Calc.RANK_ORDER.indexOf(r);

  /** Every chart in the song list, with your score attached when you have one. */
  App.allCharts = function () {
    if (App._all && App._allFor === App.records) return App._all;
    const out = [];
    for (const s of App.db.songs) for (const sh of s.sheets) {
      const key = Calc.chartKey(s.id, sh.t, sh.d);
      const rec = App.byKey.get(key);
      out.push(rec || { key, matched: true, played: false, songId: s.id, title: s.title, artist: s.artist, cat: s.cat, img: s.img, bpm: s.bpm, type: sh.t, diff: sh.d,
        level: sh.lv, constant: sh.c, est: !!sh.est, notes: sh.n, designer: sh.nd, version: sh.v, isNew: App.newVersions.includes(sh.v),
        ach: null, rating: 0, dx: 0, dxMax: sh.n ? sh.n[5] * 3 : 0, fc: '', fs: '', rank: '', stars: 0 });
    }
    for (const r of App.records) { if (r.played === undefined) r.played = true; if (!r.matched) out.push(r); }
    App._all = out; App._allFor = App.records;
    return out;
  };

  function lineChart(points, { w = 760, h = 220, label = (v) => v } = {}) {
    const m = { l: 52, r: 16, t: 12, b: 26 };
    const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
    let y0 = Math.min(...ys), y1 = Math.max(...ys);
    if (y0 === y1) { y0 -= 10; y1 += 10; }
    const padY = (y1 - y0) * 0.12; y0 -= padY; y1 += padY;
    const x0 = Math.min(...xs), x1 = Math.max(...xs) === x0 ? x0 + 1 : Math.max(...xs);
    const X = (x) => m.l + ((x - x0) / (x1 - x0)) * (w - m.l - m.r), Y = (y) => m.t + (1 - (y - y0) / (y1 - y0)) * (h - m.t - m.b);
    let s = '<svg viewBox="0 0 ' + w + ' ' + h + '" width="100%" role="img" aria-label="Rating over time">';
    for (let i = 0; i <= 3; i++) {
      const v = y0 + ((y1 - y0) * i) / 3;
      s += '<line class="grid" x1="' + m.l + '" x2="' + (w - m.r) + '" y1="' + Y(v) + '" y2="' + Y(v) + '"/><text x="' + (m.l - 8) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + Math.round(v) + '</text>';
    }
    s += '<text x="' + m.l + '" y="' + (h - 6) + '">' + esc(fmt.date(x0)) + '</text><text x="' + (w - m.r) + '" y="' + (h - 6) + '" text-anchor="end">' + esc(fmt.date(x1)) + '</text>';
    s += '<polyline fill="none" stroke="var(--series-1)" stroke-width="2" stroke-linejoin="round" points="' + points.map((p) => X(p.x) + ',' + Y(p.y)).join(' ') + '"/>';
    const colW = Math.max(12, (w - m.l - m.r) / points.length);
    points.forEach((p, i) => {
      const showDot = points.length <= 40 || i === points.length - 1;
      if (showDot) s += '<circle cx="' + X(p.x) + '" cy="' + Y(p.y) + '" r="4" fill="var(--series-1)" stroke="var(--surface-1)" stroke-width="2"/>';
      s += '<rect x="' + (X(p.x) - colW / 2) + '" y="' + m.t + '" width="' + colW + '" height="' + (h - m.t - m.b) + '" fill="transparent" data-tip="' + esc(label(p)) + '"/>';
    });
    const lastP = points[points.length - 1];
    s += '<text class="lbl" x="' + (X(lastP.x) - 8) + '" y="' + (Y(lastP.y) - 10) + '" text-anchor="end">' + lastP.y + '</text></svg>';
    return s;
  }

  // ------------------------------------------------------------------ HOME
  P.home = (main) => {
    if (UI.needData(main, 'Home')) return;
    const st = App.state, p = st.profile || {}, b = App.best;
    const rating = p.rating || b.total, tier = Calc.ratingTier(rating);
    const all = App.allCharts().filter((c) => c.matched);
    const played = App.records;
    const dxSum = played.reduce((s, r) => s + r.dx, 0), dxMax = played.reduce((s, r) => s + r.dxMax, 0);
    const ap = played.filter((r) => r.fc === 'AP' || r.fc === 'AP+').length;
    const top = all.filter((c) => c.diff === 'master' || c.diff === 'remaster');
    const topSss = top.filter((c) => c.played !== false && c.ach >= 100).length;
    const lastSync = st.syncs[st.syncs.length - 1];
    const trend = st.syncs.filter((s) => s.rating || s.calc).map((s) => ({ x: s.t, y: s.rating || s.calc, s }));
    const lastChanges = lastSync ? st.history.filter((e) => e.t === lastSync.t) : [];
    const plays = st.plays;
    const lastDay = plays.length ? new Date(plays[plays.length - 1].at).toDateString() : null;
    const session = plays.filter((x) => new Date(x.at).toDateString() === lastDay).reverse();

    main.innerHTML = '<div class="page">' +
      (st.meta.mock ? '<div class="notice">Demo mode: this is a made-up player on a pretend site, so you can look around safely. Run <b>npm start</b> for your real account.</div>' : '') +
      (st.meta.songWarning ? '<div class="notice">' + esc(st.meta.songWarning) + '</div>' : '') +
      '<div class="card profile"><div class="grow"><div class="muted small">' + esc(p.title || 'maimai DX') + '</div><div class="name">' + esc(p.name || 'Player') + '</div>' +
      '<div class="muted small">Last synced ' + esc(fmt.dt(lastSync && lastSync.t)) + (p.playCount ? ' · ' + fmt.n(p.playCount) + ' credits played' : '') + '</div></div>' +
      '<div><div class="rating-pill ' + (tier.color === 'rainbow' ? 'rainbow' : '') + '" style="--tier:' + (tier.color === 'rainbow' ? '#f5c518' : tier.color) + '"><span class="muted small">DX RATING</span><b>' + rating + '</b><span class="small">' + tier.name + '</span></div>' +
      '<div class="muted small" style="margin-top:6px">New ' + b.newSum + ' · Old ' + b.oldSum +
      (p.rating && p.rating !== b.total ? ' · <span data-tip="The official number comes from the site. The calculated number is rebuilt from your scores and the constant table; a gap usually means a constant in the table is out of date.">calculated ' + b.total + '</span>' : '') +
      (tier.next ? ' · ' + (tier.next.at - rating) + ' to ' + tier.next.name : '') + '</div></div></div>' +

      '<div class="grid g4 section">' +
      tile(fmt.n(played.length), 'Charts played', 'of ' + fmt.n(all.length) + ' in the song list') +
      tile(dxMax ? fmt.pct(dxSum / dxMax, 2) : '—', 'DX score', fmt.n(dxSum) + ' / ' + fmt.n(dxMax)) +
      tile(fmt.n(ap), 'ALL PERFECT or better', 'across every difficulty') +
      tile(fmt.n(topSss) + ' / ' + fmt.n(top.length), 'SSS or better', 'MASTER + Re:MASTER') + '</div>' +

      '<div class="card section"><h2>Rating over time</h2>' +
      (trend.length >= 2 ? lineChart(trend, { label: (pt) => fmt.dt(pt.x) + '\nRating ' + pt.y + (pt.s.changes ? '\n' + pt.s.changes + ' score changes' : '') })
        : '<p class="muted">One sync so far. Sync again after your next session and the trend starts here; every sync is kept.</p>') + '</div>' +

      '<div class="grid g2 section"><div class="card"><h2>Latest session' + (lastDay ? ' <span class="muted small">' + esc(fmt.date(plays[plays.length - 1].at)) + '</span>' : '') + '</h2>' +
      (session.length ? '<div class="tbl-wrap"><table><tbody>' + session.slice(0, 12).map((x) => playRow(x)).join('') + '</tbody></table></div>' +
        (session.length > 12 ? '<p class="muted small" style="margin-top:8px">' + (session.length - 12) + ' more in <a href="#/history">Play history</a>.</p>' : '')
        : '<p class="muted">No play log yet.</p>') + '</div>' +
      '<div class="card"><h2>Changed in the last sync</h2>' +
      (lastChanges.length ? '<div class="tbl-wrap"><table><tbody>' + lastChanges.slice(0, 12).map(changeRow).join('') + '</tbody></table></div>' +
        (lastChanges.length > 12 ? '<p class="muted small" style="margin-top:8px">' + (lastChanges.length - 12) + ' more in <a href="#/history">Play history</a>.</p>' : '')
        : '<p class="muted">' + (st.syncs.length <= 1 ? 'Your first sync saved everything as the starting point. Improvements show up here from the next sync on.' : 'No score changed in the last sync.') + '</p>') +
      '</div></div></div>';
    UI.bind(main, {}, () => {});
  };
  const tile = (v, l, s) => '<div class="card tile"><div class="l">' + l + '</div><div class="v">' + v + '</div><div class="s">' + (s || '') + '</div></div>';

  function playRow(x) {
    const k = Calc.splitKey(x.key), song = App.songById.get(k.songId);
    return '<tr class="click" data-song="' + esc(k.songId) + '"><td class="muted num">' + esc(fmt.time(x.at)) + '</td><td><div class="song">' + UI.jacket(song && song.img) + '<div class="t">' + esc(x.title) + '</div></div></td>' +
      '<td>' + (DIFFS.includes(x.diff) ? UI.diff(x.diff) : '<span class="tag type">' + esc(x.diff) + '</span>') + '</td><td class="r">' + fmt.ach(x.ach) + '</td><td><span class="rank">' + Calc.rankOf(x.ach) + '</span></td>' +
      '<td>' + UI.lamps(x) + (x.newRecord ? ' <span class="tag new">NEW RECORD</span>' : '') + '</td></tr>';
  }
  App.playRow = playRow;
  function changeRow(e) {
    const r = App.byKey.get(e.key), k = Calc.splitKey(e.key);
    const title = r ? r.title : k.songId.replace(/^\?/, '');
    const d = e.a[0] == null ? null : e.a[1] - e.a[0];
    const lampUp = (e.fc[0] || '') !== (e.fc[1] || '') ? e.fc[1] : (e.fs[0] || '') !== (e.fs[1] || '') ? e.fs[1] : '';
    return '<tr class="click" data-song="' + esc(k.songId) + '"><td><div class="song">' + UI.jacket(r && r.img) + '<div class="t">' + esc(title) + '</div></div></td><td>' + UI.diff(k.diff) + '</td>' +
      '<td class="r">' + (e.a[0] == null ? '<span class="tag new">FIRST PLAY</span>' : '<span class="muted">' + e.a[0].toFixed(4) + '</span> → ') + (e.a[1] != null ? fmt.ach(e.a[1]) : '') + '</td>' +
      '<td class="r ' + (d > 0 ? 'delta-up' : '') + '">' + (d ? '▲ ' + d.toFixed(4) : '') + (lampUp ? ' <span class="tag lamp">' + esc(lampUp) + '</span>' : '') + '</td></tr>';
  }
  App.changeRow = changeRow;

  // ------------------------------------------------------------------ RATING
  P.rating = (main) => {
    if (UI.needData(main, 'Rating & B50')) return;
    const st = (App.ui.rating = App.ui.rating || { group: 'both' });
    const b = App.best, prof = App.state.profile || {};
    const card = (r, i) => '<div class="b50c" style="--dc:var(--' + r.diff + ')" data-song="' + esc(r.songId) + '"><img loading="lazy" alt="" src="/jacket/' + encodeURIComponent(r.img || 'none.png') + '">' +
      '<div style="min-width:0"><div class="t" title="' + esc(r.title) + '">' + esc(r.title) + '</div>' +
      '<div class="m"><span class="idx">#' + (i + 1) + ' · ' + (r.type === 'std' ? 'STD' : 'DX') + ' ' + Calc.DIFF_SHORT[r.diff] + ' ' + fmt.c(r.constant, r.est) + '</span><b>' + r.rating + '</b></div>' +
      '<div class="m"><span>' + fmt.ach(r.ach) + '</span><span class="muted small">' + [r.rank, r.fc, r.fs].filter(Boolean).join(' · ') + '</span></div></div></div>';
    const avg = (xs) => (xs.length ? (xs.reduce((s, r) => s + r.rating, 0) / xs.length).toFixed(1) : '—');

    // What would move the number: the next rank on charts you already play.
    const inBest = new Set(b.newBest.concat(b.oldBest).map((r) => r.key));
    const gains = [];
    for (const r of App.records) {
      if (!r.matched || !r.constant || r.ach >= 100.5) continue;
      if (st.group !== 'both' && (st.group === 'new') !== r.isNew) continue;
      const cut = r.isNew ? b.newCut : b.oldCut;
      for (const T of [97, 98, 99, 99.5, 100, 100.5]) {
        if (T <= r.ach) continue;
        const nr = Calc.playRating(r.constant, T, r.fc);
        const gain = inBest.has(r.key) ? nr - r.rating : nr - cut;
        if (gain > 0) { gains.push({ r, T, need: T - r.ach, gain }); break; }
      }
    }
    gains.sort((x, y) => x.need - y.need || y.gain - x.gain);

    // Charts you have not played where a realistic score beats your lowest B50 entry.
    const fresh = [];
    for (const c of App.allCharts()) {
      if (c.played !== false || !c.constant || c.est) continue;
      if (st.group !== 'both' && (st.group === 'new') !== c.isNew) continue;
      const cut = c.isNew ? b.newCut : b.oldCut;
      const need = Calc.achForRating(c.constant, cut + 1);
      if (need == null || need < 97) continue;
      fresh.push({ c, need, atSss: Calc.playRating(c.constant, 100, '') - cut, atSssP: Calc.playRating(c.constant, 100.5, '') - cut });
    }
    fresh.sort((x, y) => x.need - y.need);
    // keep the reachable middle: skip charts so hard that even a low S would count
    const reach = fresh.filter((f) => f.need >= 98.5).concat(fresh.filter((f) => f.need < 98.5).reverse()).slice(0, 40);

    main.innerHTML = '<div class="page"><header><h1>Rating &amp; B50</h1><p class="muted">Best 35 old charts plus best 15 new charts. New = ' + esc(App.newVersions.join(' + ') || 'none') +
      ' (<a href="#/settings">change</a>).</p></header>' +
      '<div class="grid g4">' + tile(String(b.total), 'Calculated rating', prof.rating ? 'Official: ' + prof.rating : '') +
      tile(String(b.newSum), 'New 15', 'average ' + avg(b.newBest) + ' · lowest ' + (b.newCut || '—')) +
      tile(String(b.oldSum), 'Old 35', 'average ' + avg(b.oldBest) + ' · lowest ' + (b.oldCut || '—')) +
      tile((() => { const t = Calc.ratingTier(prof.rating || b.total); return t.next ? String(t.next.at - (prof.rating || b.total)) : '—'; })(), 'To next colour',
        (() => { const t = Calc.ratingTier(prof.rating || b.total); return t.name + (t.next ? ' → ' + t.next.name : ''); })()) + '</div>' +
      '<div class="section"><h2>New songs · best ' + b.newBest.length + '</h2><div class="b50">' + (b.newBest.map(card).join('') || '<p class="muted">No scores on new-version charts yet.</p>') + '</div></div>' +
      '<div class="section"><h2>Old songs · best ' + b.oldBest.length + '</h2><div class="b50">' + b.oldBest.map(card).join('') + '</div></div>' +
      '<div class="section"><div class="row"><h2 class="grow">Where your next points are</h2>' + UI.seg('group', [['both', 'All'], ['new', 'New'], ['old', 'Old']], st.group) + '</div>' +
      '<div class="grid g2"><div class="card"><h3>Closest rank-ups on charts you play</h3><div class="tbl-wrap"><table><thead><tr><th>Chart</th><th></th><th class="r">Now</th><th class="r">Target</th><th class="r">Gap</th><th class="r">Rating</th></tr></thead><tbody>' +
      (gains.slice(0, 25).map((g) => '<tr class="click" data-song="' + esc(g.r.songId) + '"><td>' + UI.song(g.r) + '</td><td>' + UI.diff(g.r.diff) + ' <span class="muted num">' + fmt.c(g.r.constant, g.r.est) + '</span></td>' +
        '<td class="r">' + g.r.ach.toFixed(4) + '</td><td class="r"><span class="rank">' + Calc.rankOf(g.T) + '</span></td><td class="r">' + g.need.toFixed(4) + '</td><td class="r delta-up">+' + g.gain + '</td></tr>').join('') ||
        '<tr><td colspan="6" class="muted">Nothing here.</td></tr>') + '</tbody></table></div></div>' +
      '<div class="card"><h3>Unplayed charts that would enter your B50</h3><div class="tbl-wrap"><table><thead><tr><th>Chart</th><th></th><th class="r">Needs</th><th class="r">At SSS</th><th class="r">At SSS+</th></tr></thead><tbody>' +
      (reach.slice(0, 25).map((f) => '<tr class="click" data-song="' + esc(f.c.songId) + '"><td>' + UI.song(f.c) + '</td><td>' + UI.diff(f.c.diff) + ' <span class="muted num">' + fmt.c(f.c.constant) + '</span>' + (f.c.isNew ? ' <span class="tag new">NEW</span>' : '') + '</td>' +
        '<td class="r">' + f.need.toFixed(2) + '%</td><td class="r ' + (f.atSss > 0 ? 'delta-up' : 'muted') + '">' + (f.atSss > 0 ? '+' + f.atSss : '—') + '</td><td class="r delta-up">+' + f.atSssP + '</td></tr>').join('') ||
        '<tr><td colspan="5" class="muted">Nothing here.</td></tr>') + '</tbody></table></div></div></div></div></div>';
    UI.bind(main, st, App.rerender);
  };

  // ------------------------------------------------------------------ SCORES
  P.scores = (main) => {
    if (UI.needData(main, 'Scores')) return;
    const st = (App.ui.scores = App.ui.scores || { q: '', diff: 'all', type: 'all', cmin: '', cmax: '', ver: 'all', cat: 'all', rank: 'all', lamp: 'all', show: 'played', sort: 'rating', dir: -1, limit: 150 });
    const q = st.q.trim().toLowerCase();
    let rows = App.allCharts().filter((c) => {
      if (st.show === 'played' && c.played === false) return false;
      if (st.show === 'unplayed' && c.played !== false) return false;
      if (st.diff !== 'all' && c.diff !== st.diff) return false;
      if (st.type !== 'all' && c.type !== st.type) return false;
      if (st.ver !== 'all' && c.version !== st.ver) return false;
      if (st.cat !== 'all' && c.cat !== st.cat) return false;
      if (st.cmin !== '' && !(c.constant >= parseFloat(st.cmin))) return false;
      if (st.cmax !== '' && !(c.constant <= parseFloat(st.cmax))) return false;
      if (st.rank !== 'all') { if (c.played === false) return false; if (st.rank === 'below' ? c.ach >= 97 : rankIdx(c.rank) < rankIdx(st.rank)) return false; }
      if (st.lamp !== 'all') {
        if (st.lamp === 'nofc') { if (c.fc) return false; }
        else if (Calc.FC_ORDER.includes(st.lamp)) { if (Calc.FC_ORDER.indexOf(c.fc) < Calc.FC_ORDER.indexOf(st.lamp)) return false; }
        else if (Calc.FS_ORDER.indexOf(c.fs) < Calc.FS_ORDER.indexOf(st.lamp)) return false;
      }
      if (q && !(c.title.toLowerCase().includes(q) || (c.artist || '').toLowerCase().includes(q) || (c.designer || '').toLowerCase().includes(q))) return false;
      return true;
    });
    const val = { rating: (c) => c.rating, ach: (c) => (c.ach == null ? -1 : c.ach), constant: (c) => c.constant, title: (c) => c.title.toLowerCase(),
      dx: (c) => (c.dxMax && c.played !== false ? c.dx / c.dxMax : -1), updated: (c) => c.t || 0 }[st.sort];
    rows.sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : 0) * st.dir || a.title.localeCompare(b.title); });
    const th = (id, label, cls = '') => '<th class="sortable ' + cls + '" data-sort="' + id + '">' + label + (st.sort === id ? (st.dir < 0 ? ' ▾' : ' ▴') : '') + '</th>';
    const vers = App.db.versions.filter((v) => App.db.songs.some((s) => s.sheets.some((sh) => sh.v === v)));

    main.innerHTML = '<div class="page"><header><h1>Scores</h1><p class="muted">' + fmt.n(rows.length) + ' charts match.</p></header><div class="filters">' +
      '<input type="search" placeholder="Search title, artist, notes designer" data-inp="q" value="' + esc(st.q) + '">' +
      UI.seg('show', [['played', 'Played'], ['unplayed', 'Unplayed'], ['all', 'All']], st.show) +
      UI.select('diff', [['all', 'All difficulties']].concat(DIFFS.map((d) => [d, Calc.DIFF_LABEL[d]])), st.diff, 'Difficulty') +
      UI.select('type', [['all', 'STD + DX'], ['std', 'STD'], ['dx', 'DX']], st.type, 'Chart type') +
      '<input type="number" step="0.1" min="1" max="15" placeholder="Const from" style="width:104px" data-inp="cmin" value="' + esc(st.cmin) + '">' +
      '<input type="number" step="0.1" min="1" max="15" placeholder="to" style="width:74px" data-inp="cmax" value="' + esc(st.cmax) + '">' +
      UI.select('rank', [['all', 'Any rank'], ['SSS+', 'SSS+'], ['SSS', 'SSS or better'], ['SS+', 'SS+ or better'], ['SS', 'SS or better'], ['S', 'S or better'], ['below', 'Below S']], st.rank, 'Rank') +
      UI.select('lamp', [['all', 'Any lamp'], ['FC', 'FC or better'], ['FC+', 'FC+ or better'], ['AP', 'AP or better'], ['AP+', 'AP+'], ['nofc', 'No FC yet'], ['FS', 'FS or better'], ['FDX', 'FDX or better']], st.lamp, 'Lamp') +
      UI.select('ver', [['all', 'All versions']].concat(vers.map((v) => [v, v])), st.ver, 'Version') +
      UI.select('cat', [['all', 'All genres']].concat(App.db.categories.filter((c) => c !== '宴会場').map((c) => [c, c])), st.cat, 'Genre') + '</div>' +
      '<div class="card tbl-wrap"><table><thead><tr>' + th('title', 'Song') + '<th>Chart</th>' + th('constant', 'Const', 'r') + th('ach', 'Achievement', 'r') + '<th>Rank</th><th>Lamps</th>' +
      th('dx', 'DX score', 'r') + th('rating', 'Rating', 'r') + th('updated', 'Updated', 'r') + '</tr></thead><tbody>' +
      rows.slice(0, st.limit).map((c) => '<tr class="click" data-song="' + esc(c.songId) + '"><td>' + UI.song(c) + '</td><td>' + UI.chartTags(c) + (c.isNew ? ' <span class="tag new">NEW</span>' : '') + '</td>' +
        '<td class="r">' + (c.matched ? fmt.c(c.constant, c.est) : '<span data-tip="This chart is not in the song list yet, so it has no constant and does not count toward the calculated rating.">' + esc(c.level) + ' ?</span>') + '</td>' +
        (c.played === false ? '<td class="r muted">—</td><td></td><td></td><td class="r muted">—</td><td class="r muted">—</td><td></td>'
          : '<td class="r">' + fmt.ach(c.ach) + '</td><td><span class="rank">' + c.rank + '</span></td><td>' + UI.lamps(c) + '</td>' +
            '<td class="r">' + (c.dxMax ? fmt.pct(c.dx / c.dxMax) + ' ' + UI.stars(c.stars) : '—') + '</td><td class="r">' + (c.rating || '—') + '</td><td class="r muted">' + esc(fmt.date(c.t)) + '</td>') + '</tr>').join('') +
      '</tbody></table></div>' + (rows.length > st.limit ? '<div class="row" style="justify-content:center;margin-top:12px"><button class="btn" id="more">Show more (' + fmt.n(rows.length - st.limit) + ' hidden)</button></div>' : '') + '</div>';
    UI.bind(main, st, () => { st.limit = 150; App.rerender(); });
    $$('th[data-sort]', main).forEach((h) => h.addEventListener('click', () => {
      if (st.sort === h.dataset.sort) st.dir = -st.dir; else { st.sort = h.dataset.sort; st.dir = st.sort === 'title' ? 1 : -1; }
      App.rerender();
    }));
    const more = $('#more', main); if (more) more.addEventListener('click', () => { st.limit += 300; App.rerender(); });
  };

  // ------------------------------------------------------------------ STATS
  P.stats = (main) => {
    if (UI.needData(main, 'Stats')) return;
    const st = (App.ui.stats = App.ui.stats || { diff: 'top' });
    const pick = (c) => c.matched && (st.diff === 'all' || (st.diff === 'top' ? c.diff === 'master' || c.diff === 'remaster' : c.diff === st.diff));
    const charts = App.allCharts().filter(pick);
    const groups = new Map();
    for (const c of charts) {
      if (!groups.has(c.level)) groups.set(c.level, { level: c.level, minC: c.constant, list: [] });
      const g = groups.get(c.level); g.list.push(c); g.minC = Math.min(g.minC, c.constant);
    }
    const levels = Array.from(groups.values()).sort((a, b) => b.minC - a.minC);
    const COLS = [['S', (c) => c.ach >= 97], ['S+', (c) => c.ach >= 98], ['SS', (c) => c.ach >= 99], ['SS+', (c) => c.ach >= 99.5], ['SSS', (c) => c.ach >= 100], ['SSS+', (c) => c.ach >= 100.5],
      ['FC', (c) => !!c.fc], ['AP', (c) => c.fc === 'AP' || c.fc === 'AP+'], ['FDX', (c) => c.fs === 'FDX' || c.fs === 'FDX+'], ['✦5', (c) => c.stars >= 5]];
    const cell = (n, total) => '<td class="r cellbar" data-tip="' + n + ' of ' + total + ' charts (' + (total ? Math.round((n / total) * 100) : 0) + '%)">' + (n || '<span class="muted">·</span>') +
      '<i style="width:' + (total ? (n / total) * 100 : 0) + '%"></i></td>';
    const row = (label, list) => {
      const played = list.filter((c) => c.played !== false);
      const avg = played.length ? played.reduce((s, c) => s + c.ach, 0) / played.length : null;
      return '<tr><td><b>' + esc(label) + '</b></td><td class="r">' + list.length + '</td>' + cell(played.length, list.length) + COLS.map(([, f]) => cell(played.filter(f).length, list.length)).join('') +
        '<td class="r">' + (avg == null ? '<span class="muted">—</span>' : avg.toFixed(4) + '%') + '</td></tr>';
    };
    const played = charts.filter((c) => c.played !== false);
    const rankCounts = Calc.RANK_ORDER.slice().reverse().map((r) => [r, played.filter((c) => c.rank === r).length]).filter(([, n]) => n);
    const maxRank = Math.max(1, ...rankCounts.map(([, n]) => n));
    const starCounts = [5, 4, 3, 2, 1, 0].map((s) => [s, played.filter((c) => c.stars === s).length]);
    const maxStar = Math.max(1, ...starCounts.map(([, n]) => n));
    const hbar = (label, n, max, total) => '<div class="hbar" data-tip="' + esc(label) + ': ' + n + ' charts (' + (total ? ((n / total) * 100).toFixed(1) : 0) + '% of played)"><div>' + esc(label) + '</div><div class="track"><div class="fill" style="width:' + (n / max) * 100 + '%"></div></div><div class="num" style="text-align:right">' + n + '</div></div>';

    main.innerHTML = '<div class="page"><header><h1>Stats</h1><p class="muted">Counts are cumulative: “SS” means SS or better. The thin bar under each number is its share of all charts at that level.</p></header>' +
      '<div class="filters">' + UI.seg('diff', [['top', 'MASTER + Re:MASTER'], ['all', 'All'], ['basic', 'BASIC'], ['advanced', 'ADVANCED'], ['expert', 'EXPERT'], ['master', 'MASTER'], ['remaster', 'Re:MASTER']], st.diff) + '</div>' +
      '<div class="card tbl-wrap"><table><thead><tr><th>Level</th><th class="r">Charts</th><th class="r">Played</th>' + COLS.map(([l]) => '<th class="r">' + l + '</th>').join('') + '<th class="r">Avg. achievement</th></tr></thead><tbody>' +
      levels.map((g) => row(g.level, g.list)).join('') + row('All', charts) + '</tbody></table></div>' +
      '<div class="grid g2 section"><div class="card"><h2>Rank spread</h2>' + (rankCounts.map(([r, n]) => hbar(r, n, maxRank, played.length)).join('') || '<p class="muted">No plays in this filter.</p>') + '</div>' +
      '<div class="card"><h2>DX score stars</h2>' + starCounts.map(([s, n]) => hbar(s ? '✦'.repeat(s) + ' (' + [0, 85, 90, 93, 95, 97][s] + '%+)' : 'No star', n, maxStar, played.length)).join('') + '</div></div></div>';
    UI.bind(main, st, App.rerender);
  };

  // ------------------------------------------------------------------ STRENGTHS
  function radar(axes) {
    const w = 520, h = 400, cx = 260, cy = 200, R = 140, n = axes.length;
    const pt = (i, v) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return [cx + Math.cos(a) * R * v, cy + Math.sin(a) * R * v]; };
    const ring = (v) => axes.map((_, i) => pt(i, v).map((x) => x.toFixed(1)).join(',')).join(' ');
    let s = '<svg viewBox="0 0 ' + w + ' ' + h + '" width="100%" style="max-width:560px" role="img" aria-label="Strength profile: ' + esc(axes.map((a) => a.label + ' ' + a.score).join(', ')) + '">';
    for (const v of [0.25, 0.75, 1]) s += '<polygon class="grid" points="' + ring(v) + '"/>';
    s += '<polygon points="' + ring(0.5) + '" fill="none" stroke="#6a6a70" stroke-width="1.5" stroke-dasharray="4 4"/>';
    axes.forEach((_, i) => { const [x, y] = pt(i, 1); s += '<line class="axis" x1="' + cx + '" y1="' + cy + '" x2="' + x + '" y2="' + y + '"/>'; });
    s += '<polygon points="' + axes.map((a, i) => pt(i, a.score / 100).map((x) => x.toFixed(1)).join(',')).join(' ') + '" fill="var(--series-1)" fill-opacity="0.22" stroke="var(--series-1)" stroke-width="2" stroke-linejoin="round"/>';
    axes.forEach((a, i) => {
      const [x, y] = pt(i, a.score / 100), [lx, ly] = pt(i, 1.2);
      const few = a.verdict === 'Too few charts';
      s += '<circle cx="' + x + '" cy="' + y + '" r="5" fill="' + (few ? 'var(--surface-1)' : 'var(--series-1)') + '" stroke="' + (few ? 'var(--series-1)' : 'var(--surface-1)') + '" stroke-width="2"/>' +
        '<circle cx="' + x + '" cy="' + y + '" r="16" fill="transparent" data-tip="' + esc(a.label + ': ' + a.score + ' / 100 (' + a.verdict + ')\n' + a.desc + '\nBased on ' + a.charts + ' charts that lean on it.') + '"/>';
      const anchor = Math.abs(lx - cx) < 8 ? 'middle' : lx > cx ? 'start' : 'end';
      s += '<text class="lbl" x="' + lx.toFixed(1) + '" y="' + ly.toFixed(1) + '" text-anchor="' + anchor + '">' + esc(a.label) + '</text>' +
        '<text x="' + lx.toFixed(1) + '" y="' + (ly + 15).toFixed(1) + '" text-anchor="' + anchor + '">' + a.score + '</text>';
    });
    s += '<line x1="16" y1="' + (h - 14) + '" x2="44" y2="' + (h - 14) + '" stroke="#6a6a70" stroke-width="1.5" stroke-dasharray="4 4"/><text x="50" y="' + (h - 10) + '">50 = your own average</text></svg>';
    return s;
  }
  const dbar = (label, z, n, tip) => {
    const wdt = Math.min(50, Math.abs(z) * 40);
    return '<div class="hbar dbar" data-tip="' + esc(tip) + '"><div class="t" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(label) + '</div>' +
      '<div class="track"><div class="fill ' + (z >= 0 ? 'pos' : 'neg') + '" style="width:' + wdt + '%"></div></div><div class="num small muted" style="text-align:right">' + (z >= 0 ? '+' : '') + z.toFixed(2) + ' · ' + n + '</div></div>';
  };
  const fitRow = (p) => '<tr class="click" data-song="' + esc(p.r.songId) + '"><td>' + UI.song(p.r) + '</td><td>' + UI.diff(p.r.diff) + ' <span class="muted num">' + fmt.c(p.r.constant, p.r.est) + '</span></td>' +
    '<td class="r">' + p.r.ach.toFixed(4) + '</td><td class="r muted" data-tip="What you usually score at this constant, from your own curve.">' + p.expAch.toFixed(2) + '</td>' +
    '<td class="r ' + (p.z >= 0 ? 'delta-up' : 'delta-down') + '">' + (p.z >= 0 ? '+' : '') + p.z.toFixed(1) + '</td></tr>';

  P.strengths = (main) => {
    if (UI.needData(main, 'Your strengths')) return;
    const st = (App.ui.strengths = App.ui.strengths || { group: 'designer', axis: '' });
    const A = (App.analysis = App.analysis || Strengths.analyse(App));
    if (!A.ok) { main.innerHTML = '<div class="page"><header><h1>Your strengths</h1></header><div class="empty">' + esc(A.reason) + '</div></div>'; return; }
    const ranked = A.axes.filter((a) => a.verdict !== 'Too few charts').slice().sort((a, b) => b.contrast - a.contrast);
    const strong = ranked.filter((a) => a.verdict === 'Strength'), weak = ranked.filter((a) => a.verdict === 'Weak spot').reverse();
    const headline = (strong.length ? 'Strongest: <b>' + strong.slice(0, 2).map((a) => esc(a.label)).join('</b> and <b>') + '</b>. ' : 'No skill stands clearly above your average yet. ') +
      (weak.length ? 'Costing you the most: <b>' + weak.slice(0, 2).map((a) => esc(a.label)).join('</b> and <b>') + '</b>.' : 'No clear weak spot either.');
    const axis = A.axes.find((a) => a.id === st.axis) || (weak[0] || ranked[ranked.length - 1] || A.axes[0]);
    const J = A.judge;
    const gl = A.groups[st.group] || [];
    const gshow = gl.length > 12 ? gl.slice(0, 6).concat(gl.slice(-6)) : gl;
    const kindName = { tap: 'Tap', hold: 'Hold', slide: 'Slide', touch: 'Touch', break: 'Break' };
    const maxLost = J ? Math.max(0.0001, ...J.rows.map((r) => r.lostPct)) : 1;

    main.innerHTML = '<div class="page"><header><h1>Your strengths</h1><p class="muted">Worked out on this computer from your own ' + A.n + ' charts at constant ' + A.lo.toFixed(1) +
      ' and above. Each chart is compared with what <i>you</i> usually score at that constant, so this shows what suits you, not how good you are overall.</p></header>' +
      '<div class="card"><p style="font-size:16px;margin:0">' + headline + '</p></div>' +
      '<div class="grid g2 section"><div class="card"><h2>Skill profile</h2>' + radar(A.axes) + '</div>' +
      '<div class="card"><h2>Skill by skill</h2><div class="tbl-wrap"><table><thead><tr><th>Skill</th><th class="r">Score</th><th></th><th class="r">Charts</th></tr></thead><tbody>' +
      A.axes.slice().sort((a, b) => b.score - a.score).map((a) => '<tr class="click" data-axis="' + a.id + '" data-tip="' + esc(a.desc) + '"><td><b>' + esc(a.label) + '</b></td><td class="r">' + a.score + '</td>' +
        '<td><span class="verdict ' + (a.verdict === 'Strength' ? 's' : a.verdict === 'Weak spot' ? 'w' : '') + '">' + (a.verdict === 'Strength' ? '▲ ' : a.verdict === 'Weak spot' ? '▼ ' : '') + a.verdict + '</span></td><td class="r muted">' + a.charts + '</td></tr>').join('') +
      '</tbody></table></div><p class="muted small" style="margin-top:10px">Score 50 is your own average. Above 50: you score better than usual on charts heavy in that element. Click a row to see the charts behind it.</p></div></div>' +

      '<div class="card section"><h2>' + esc(axis.label) + '-heavy charts <span class="muted small">' + esc(axis.desc) + '</span></h2><div class="grid g2">' +
      '<div><h3>Where it goes well</h3><table><tbody>' + axis.bestCharts.map(fitRow).join('') + '</tbody></table></div>' +
      '<div><h3>Where it costs you</h3><table><tbody>' + axis.worstCharts.map(fitRow).join('') + '</tbody></table></div></div>' +
      '<p class="muted small" style="margin-top:10px">Columns: your achievement, your usual achievement at that constant, and the gap in units of your normal scatter (+ is better than usual).</p></div>' +

      (J ? '<div class="grid g2 section"><div class="card"><h2>Where your lost points come from</h2><p class="muted small">From the judgement details of ' + J.plays + ' saved plays. Average achievement lost per play, by note type.</p>' +
        J.rows.slice().sort((a, b) => b.lostPct - a.lostPct).map((r) => '<div class="hbar" data-tip="' + esc(kindName[r.kind] + ': ' + r.lostPct.toFixed(3) + '% achievement lost per play (' + Math.round(r.share * 100) + '% of everything you drop)') + '"><div>' + kindName[r.kind] + '</div>' +
          '<div class="track"><div class="fill" style="width:' + (r.lostPct / maxLost) * 100 + '%"></div></div><div class="num" style="text-align:right">' + r.lostPct.toFixed(3) + '%</div></div>').join('') +
        '<p class="muted small" style="margin-top:10px">Break values are approximate: the site does not show which grade of Great each break was.</p></div>' +
        '<div class="card"><h2>Accuracy by note type</h2><div class="tbl-wrap"><table><thead><tr><th>Note</th><th class="r">Notes</th><th class="r">Critical</th><th class="r">Perfect+</th><th class="r">Great</th><th class="r">Good</th><th class="r">Miss</th></tr></thead><tbody>' +
        J.rows.map((r) => '<tr><td><b>' + kindName[r.kind] + '</b></td><td class="r">' + fmt.n(r.n) + '</td><td class="r">' + fmt.pct(r.crit) + '</td><td class="r">' + fmt.pct(r.perfect, 2) + '</td><td class="r">' + fmt.pct(r.great, 2) + '</td><td class="r">' + fmt.pct(r.good, 2) + '</td><td class="r">' + fmt.pct(r.miss, 2) + '</td></tr>').join('') +
        '</tbody></table></div>' + (J.fast + J.late ? '<p style="margin-top:12px">Timing: <b>' + fmt.pct(J.fast / (J.fast + J.late), 0) + ' FAST</b> / <b>' + fmt.pct(J.late / (J.fast + J.late), 0) + ' LATE</b> <span class="muted small">(' + fmt.n(J.fast) + ' vs ' + fmt.n(J.late) + ' off-centre hits)</span></p>' : '') +
        '<p class="muted small">This builds up: each sync saves the details of plays it has not seen before (the site only keeps your latest 50).</p></div></div>'
        : '<div class="card section"><h2>Accuracy by note type</h2><p class="muted">No play details saved yet. They are collected from your recent plays at each sync.</p></div>') +

      '<div class="grid g2 section"><div class="card"><div class="row"><h2 class="grow">What suits you</h2>' +
      UI.select('group', [['designer', 'By notes designer'], ['genre', 'By genre'], ['version', 'By version'], ['level', 'By level'], ['type', 'STD vs DX']], st.group, 'Group by') + '</div>' +
      (gshow.map((g) => dbar(g.name, g.z, g.n, g.name + ': on average ' + (g.z >= 0 ? '+' : '') + g.z.toFixed(2) + ' vs your usual, over ' + g.n + ' charts')).join('') || '<p class="muted">Not enough charts per group yet.</p>') +
      '<p class="muted small" style="margin-top:10px">Bars right of centre: better than your usual. Numbers: average gap · charts counted.' + (gl.length > 12 ? ' Showing the top and bottom six.' : '') + '</p></div>' +
      '<div class="card"><h2>Your biggest over- and under-performances</h2><h3>Above your curve</h3><table><tbody>' + A.over.slice(0, 6).map(fitRow).join('') + '</tbody></table>' +
      '<h3 style="margin-top:14px">Below your curve</h3><table><tbody>' + A.under.slice(0, 6).map(fitRow).join('') + '</tbody></table>' +
      '<p class="muted small" style="margin-top:10px">Charts far below your curve are often just old scores you never went back to, which also makes them the cheapest rating to pick up.</p></div></div></div>';
    UI.bind(main, st, App.rerender);
    $$('tr[data-axis]', main).forEach((tr) => tr.addEventListener('click', () => { st.axis = tr.dataset.axis; App.rerender(); }));
  };
})();
