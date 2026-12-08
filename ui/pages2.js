/* Screens: Play history, Version plates, Songs & constants, Share image, Settings, and the song pop-up. */
'use strict';
(() => {
  const P = App.pages;
  const DIFFS = Calc.DIFFS;

  // ------------------------------------------------------------------ HISTORY
  P.history = (main) => {
    if (UI.needData(main, 'Play history')) return;
    const st = (App.ui.history = App.ui.history || { tab: 'plays', days: 10 });
    const S = App.state;
    let body = '';
    if (st.tab === 'plays') {
      const days = new Map();
      for (const p of S.plays.slice().reverse()) {
        const k = new Date(p.at).toDateString();
        if (!days.has(k)) days.set(k, []);
        days.get(k).push(p);
      }
      const list = Array.from(days.values());
      body = list.length ? list.slice(0, st.days).map((ps) => {
        const avg = ps.reduce((s, p) => s + p.ach, 0) / ps.length, nr = ps.filter((p) => p.newRecord).length;
        return '<div class="day"><h2>' + esc(fmt.date(ps[0].at)) + ' <span class="muted small">' + ps.length + ' tracks · average ' + avg.toFixed(4) + '%' + (nr ? ' · ' + nr + ' new record' + (nr > 1 ? 's' : '') : '') + '</span></h2>' +
          '<div class="card tbl-wrap"><table><tbody>' + ps.map((p) => App.playRow(p).replace('<tr class="click"', '<tr class="click" ' + detailTip(p))).join('') + '</tbody></table></div></div>';
      }).join('') + (list.length > st.days ? '<div class="row" style="justify-content:center;margin-top:14px"><button class="btn" id="more-days">Show older days</button></div>' : '')
        : '<div class="empty">No plays saved yet. The official site only shows your latest 50 tracks; every sync adds the new ones here and keeps them.</div>';
    } else if (st.tab === 'changes') {
      const bySync = new Map();
      for (const e of S.history.slice().reverse()) { if (!bySync.has(e.t)) bySync.set(e.t, []); bySync.get(e.t).push(e); }
      body = bySync.size ? Array.from(bySync, ([t, es]) => '<div class="day"><h2>Sync on ' + esc(fmt.dt(t)) + ' <span class="muted small">' + es.length + ' change' + (es.length > 1 ? 's' : '') + '</span></h2>' +
        '<div class="card tbl-wrap"><table><tbody>' + es.slice(0, 80).map(App.changeRow).join('') + '</tbody></table></div></div>').join('')
        : '<div class="empty">No changes recorded yet. Your first sync is the starting point; every later sync lists what improved.</div>';
    } else {
      const rows = S.syncs.map((s, i) => ({ s, prev: S.syncs[i - 1] })).reverse();
      body = '<div class="card tbl-wrap"><table><thead><tr><th>Sync</th><th class="r">Official rating</th><th class="r">Change</th><th class="r">Calculated</th><th class="r">New / Old</th><th class="r">Charts played</th><th class="r">Score changes</th><th class="r">New plays</th></tr></thead><tbody>' +
        rows.map(({ s, prev }) => { const d = prev ? (s.rating || s.calc) - (prev.rating || prev.calc) : 0;
          return '<tr><td>' + esc(fmt.dt(s.t)) + '</td><td class="r">' + (s.rating || '—') + '</td><td class="r ' + (d > 0 ? 'delta-up' : d < 0 ? 'delta-down' : 'muted') + '">' + (d ? fmt.signed(d) : '·') + '</td><td class="r">' + s.calc + '</td>' +
            '<td class="r muted">' + s.newSum + ' / ' + s.oldSum + '</td><td class="r">' + fmt.n(s.played) + '</td><td class="r">' + s.changes + '</td><td class="r">' + (s.newPlays || 0) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    }
    main.innerHTML = '<div class="page"><header><h1>Play history</h1><p class="muted">' + fmt.n(S.plays.length) + ' tracks and ' + S.syncs.length + ' syncs saved on this computer.</p></header>' +
      '<div class="filters">' + UI.seg('tab', [['plays', 'By day'], ['changes', 'Score changes'], ['syncs', 'Syncs']], st.tab) + '</div>' + body + '</div>';
    UI.bind(main, st, App.rerender);
    const more = $('#more-days', main); if (more) more.addEventListener('click', () => { st.days += 20; App.rerender(); });
  };
  function detailTip(p) {
    const d = p.detail; if (!d || !d.notes) return '';
    const names = { tap: 'Tap', hold: 'Hold', slide: 'Slide', touch: 'Touch', break: 'Break' };
    const lines = ['Critical / Perfect / Great / Good / Miss'];
    for (const k of Object.keys(names)) { const v = d.notes[k]; if (v && v.some((x) => x)) lines.push(names[k] + ': ' + v.join(' / ')); }
    if (d.fast != null) lines.push('Fast ' + d.fast + ' · Late ' + d.late);
    if (d.maxCombo) lines.push('Max combo ' + d.maxCombo[0] + ' / ' + d.maxCombo[1]);
    if (p.dxMax) lines.push('DX score ' + fmt.n(p.dx) + ' / ' + fmt.n(p.dxMax));
    return 'data-tip="' + esc(lines.join('\n')) + '"';
  }

  // ------------------------------------------------------------------ PLATES
  const PLATES = [['FC', '極', 'FULL COMBO on every chart', (c) => !!c.fc], ['SSS', '将', 'SSS on every chart', (c) => c.ach >= 100],
    ['AP', '神', 'ALL PERFECT on every chart', (c) => c.fc === 'AP' || c.fc === 'AP+'], ['FDX', '舞舞', 'FULL SYNC DX on every chart', (c) => c.fs === 'FDX' || c.fs === 'FDX+']];
  P.plates = (main) => {
    if (UI.needData(main, 'Version plates')) return;
    const all = App.allCharts().filter((c) => c.matched && c.diff !== 'remaster');
    const byVer = new Map();
    for (const c of all) {
      const v = c.version === 'maimai PLUS' ? 'maimai' : c.version;
      if (!byVer.has(v)) byVer.set(v, []);
      byVer.get(v).push(c);
    }
    const versions = App.db.versions.filter((v) => byVer.has(v));
    App._plateData = { byVer };
    const cell = (v, list, i) => {
      const done = list.filter((c) => c.played !== false && PLATES[i][3](c)).length;
      const pct = list.length ? done / list.length : 0;
      return '<td class="click" data-plate="' + esc(v) + '" data-i="' + i + '" style="cursor:pointer;min-width:130px" data-tip="' + done + ' of ' + list.length + ' charts. Click to list what is left.">' +
        '<div class="row" style="justify-content:space-between"><span class="num">' + done + ' / ' + list.length + '</span>' + (done === list.length ? '<span class="verdict s">✓ Done</span>' : '<span class="muted small">' + Math.floor(pct * 100) + '%</span>') + '</div>' +
        '<div class="bar" style="margin-top:4px"><div style="width:' + pct * 100 + '%"></div></div></td>';
    };
    main.innerHTML = '<div class="page"><header><h1>Version plates</h1><p class="muted">Progress toward each version’s plates, counting BASIC to MASTER charts that are in the song list today. Click a cell to see the charts still missing.</p></header>' +
      '<div class="card tbl-wrap"><table><thead><tr><th>Version</th><th>Plate</th>' + PLATES.map((p) => '<th data-tip="' + esc(p[2]) + '">' + p[1] + ' <span class="muted">' + p[0] + '</span></th>').join('') + '</tr></thead><tbody>' +
      versions.slice().reverse().map((v) => { const list = byVer.get(v);
        return '<tr><td><b>' + esc(v === 'maimai' ? 'maimai + PLUS' : v) + '</b></td><td style="font-size:18px">' + esc(App.db.plateOf[v] || '') + '</td>' + PLATES.map((_, i) => cell(v, list, i)).join('') + '</tr>'; }).join('') +
      '</tbody></table></div><p class="muted small" style="margin-top:10px">A guide, not the game’s own check: the 舞 plates and a few special cases (such as the 真 series having no 将) follow extra rules in the game.</p></div>';
    $$('td[data-plate]', main).forEach((td) => td.addEventListener('click', () => {
      const v = td.dataset.plate, i = +td.dataset.i, list = byVer.get(v).filter((c) => !(c.played !== false && PLATES[i][3](c)));
      list.sort((a, b) => b.constant - a.constant);
      App.modal('<h2>' + esc(App.db.plateOf[v] || v) + PLATES[i][1] + ' — ' + list.length + ' charts left</h2><p class="muted">' + esc(PLATES[i][2]) + ' · ' + esc(v) + '</p>' +
        (list.length ? '<div class="tbl-wrap"><table><thead><tr><th>Song</th><th>Chart</th><th class="r">Const</th><th class="r">Your best</th><th>Lamps</th></tr></thead><tbody>' +
          list.slice(0, 300).map((c) => '<tr><td>' + UI.song(c) + '</td><td>' + UI.chartTags(c) + '</td><td class="r">' + fmt.c(c.constant, c.est) + '</td><td class="r">' + (c.played === false ? '<span class="muted">not played</span>' : fmt.ach(c.ach)) + '</td><td>' + UI.lamps(c) + '</td></tr>').join('') +
          '</tbody></table></div>' : '<p>All done. 🎉</p>'));
    }));
  };

  // ------------------------------------------------------------------ SONGS & CONSTANTS
  P.songs = (main) => {
    const best = App.best.newBest.concat(App.best.oldBest);
    const top = best.length ? Math.max(...best.map((r) => r.constant)) : 14;
    const st = (App.ui.songs = App.ui.songs || { tab: 'table', diff: 'top', from: String(Math.max(10, Math.floor(top) - 1)), q: '' });
    let body = '';
    if (st.tab === 'table') {
      const from = parseFloat(st.from);
      const charts = App.allCharts().filter((c) => c.matched && c.constant >= from && !c.est &&
        (st.diff === 'all' || (st.diff === 'top' ? c.diff === 'master' || c.diff === 'remaster' : c.diff === st.diff)));
      const rows = new Map();
      for (const c of charts) { const k = c.constant.toFixed(1); if (!rows.has(k)) rows.set(k, []); rows.get(k).push(c); }
      const keys = Array.from(rows.keys()).sort((a, b) => b - a);
      body = '<div class="filters">' + UI.seg('diff', [['top', 'MASTER + Re:MASTER'], ['expert', 'EXPERT'], ['all', 'All']], st.diff) +
        '<label class="muted">From constant ' + UI.select('from', [15, 14.5, 14, 13.5, 13, 12.5, 12, 11, 10, 9, 8].map((v) => [String(v), v.toFixed(1)]), st.from, 'From constant') + '</label>' +
        '<span class="muted small">' + fmt.n(charts.length) + ' charts · the label on each jacket is your rank</span></div><div class="card ctable">' +
        (keys.map((k) => { const list = rows.get(k).sort((a, b) => (b.ach || 0) - (a.ach || 0));
          return '<div class="crow"><div class="c">' + k + '</div><div class="ctiles">' + list.map((c) =>
            '<div class="ct ' + (c.played === false ? 'unplayed' : '') + '" style="--dc:var(--' + c.diff + ')" data-song="' + esc(c.songId) + '" data-tip="' +
            esc(c.title + '\n' + (c.type === 'std' ? 'STD ' : 'DX ') + Calc.DIFF_LABEL[c.diff] + ' ' + k + '\n' + (c.played === false ? 'Not played' : fmt.ach(c.ach) + ' ' + [c.rank, c.fc, c.fs].filter(Boolean).join(' · '))) +
            '"><img loading="lazy" alt="" src="/jacket/' + encodeURIComponent(c.img || 'none.png') + '">' + (c.played === false ? '' : '<span>' + c.rank + '</span>') + '</div>').join('') + '</div></div>'; }).join('') ||
          '<p class="muted">No charts in this range.</p>') + '</div>';
    } else {
      const q = st.q.trim().toLowerCase();
      const songs = App.db.songs.filter((s) => !q || s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q));
      body = '<div class="filters"><input type="search" placeholder="Search title or artist" data-inp="q" value="' + esc(st.q) + '"><span class="muted small">' + fmt.n(songs.length) + ' songs</span></div>' +
        '<div class="card tbl-wrap"><table><thead><tr><th>Song</th><th>Artist</th><th>Genre</th><th class="r">BPM</th><th>Charts</th></tr></thead><tbody>' +
        songs.slice(0, 200).map((s) => '<tr class="click" data-song="' + esc(s.id) + '"><td>' + UI.song(s) + '</td><td class="muted">' + esc(s.artist) + '</td><td class="muted">' + esc(s.cat) + '</td><td class="r">' + (s.bpm || '—') + '</td><td>' +
          s.sheets.filter((sh) => sh.d === 'master' || sh.d === 'remaster').map((sh) => '<span class="tag ' + sh.d + '" title="' + (sh.t === 'std' ? 'STD' : 'DX') + '">' + fmt.c(sh.c, sh.est) + '</span>').join(' ') + '</td></tr>').join('') +
        '</tbody></table></div>' + (songs.length > 200 ? '<p class="muted small" style="margin-top:8px">Showing the first 200. Type to narrow it down.</p>' : '');
    }
    main.innerHTML = '<div class="page"><header><h1>Songs &amp; constants</h1><p class="muted">' + fmt.n(App.db.songs.length) + ' songs for the ' + (App.db.region === 'jp' ? 'Japanese' : 'International') +
      ' version. Song data last changed ' + esc((App.db.updateTime || '').slice(0, 10)) + '. A “?” after a constant means it is not confirmed yet.</p></header>' +
      '<div class="filters">' + UI.seg('tab', [['table', 'Constant table'], ['list', 'Song list']], st.tab) + '</div>' + body + '</div>';
    UI.bind(main, st, App.rerender);
  };

  // ------------------------------------------------------------------ SONG POP-UP
  App.openSong = function (songId) {
    const song = App.songById.get(songId);
    if (!song) {
      const recs = App.records.filter((r) => r.songId === songId);
      App.modal('<h2>' + esc(songId.replace(/^\?/, '')) + '</h2><p class="muted">This song is not in the downloaded song list yet (new, or renamed), so its constants are unknown. Try “Refresh song data” in Settings.</p>' +
        recs.map((r) => '<p>' + UI.chartTags(r) + ' Lv ' + esc(r.level) + ' — ' + fmt.ach(r.ach) + ' ' + UI.lamps(r) + '</p>').join(''));
      return;
    }
    const order = (sh) => (sh.t === 'dx' ? 10 : 0) + DIFFS.indexOf(sh.d);
    const sheets = song.sheets.slice().sort((a, b) => order(a) - order(b));
    const keys = new Set(sheets.map((sh) => Calc.chartKey(song.id, sh.t, sh.d)));
    const timeline = [];
    for (const e of App.state.history) if (keys.has(e.key)) timeline.push({ t: e.t, kind: 'sync', e });
    for (const p of App.state.plays) if (keys.has(p.key)) timeline.push({ t: p.at, kind: 'play', p });
    timeline.sort((a, b) => b.t - a.t);
    const yt = 'https://www.youtube.com/results?search_query=' + encodeURIComponent('maimai ' + song.title + ' MASTER 譜面確認');
    App.modal('<div class="row" style="align-items:flex-start;gap:18px">' + UI.jacket(song.img, 'lg') + '<div class="grow"><h1>' + esc(song.title) + '</h1><p class="muted">' + esc(song.artist) + '</p>' +
      '<p class="muted small">' + esc(song.cat) + ' · BPM ' + (song.bpm || '—') + ' · added in ' + esc(sheets[0].v) + '</p>' +
      '<p><a href="' + esc(yt) + '" target="_blank" rel="noopener">Find a chart video on YouTube ↗</a></p></div></div>' +
      '<div class="tbl-wrap section"><table><thead><tr><th>Chart</th><th>Level</th><th class="r">Const</th><th class="r">Notes</th><th>Notes designer</th><th class="r">Your best</th><th>Rank</th><th>Lamps</th><th class="r">DX score</th><th class="r">Rating</th></tr></thead><tbody>' +
      sheets.map((sh) => { const r = App.byKey.get(Calc.chartKey(song.id, sh.t, sh.d));
        return '<tr><td>' + UI.diff(sh.d) + ' ' + UI.type(sh.t) + (App.newVersions.includes(sh.v) ? ' <span class="tag new">NEW</span>' : '') + '</td><td>' + esc(sh.lv) + '</td><td class="r">' + fmt.c(sh.c, sh.est) + '</td>' +
          '<td class="r"' + (sh.n ? ' data-tip="Tap ' + sh.n[0] + ' · Hold ' + sh.n[1] + ' · Slide ' + sh.n[2] + ' · Touch ' + sh.n[3] + ' · Break ' + sh.n[4] + '"' : '') + '>' + (sh.n ? sh.n[5] : '—') + '</td><td class="muted">' + esc(sh.nd || '—') + '</td>' +
          (r ? '<td class="r">' + fmt.ach(r.ach) + '</td><td><span class="rank">' + r.rank + '</span></td><td>' + UI.lamps(r) + '</td><td class="r">' + (r.dxMax ? fmt.n(r.dx) + ' / ' + fmt.n(r.dxMax) + ' ' + UI.stars(r.stars) : '—') + '</td><td class="r">' + r.rating + '</td>'
            : '<td class="r muted">—</td><td></td><td></td><td class="r muted">—</td><td class="r muted" data-tip="Rating at SSS / SSS+">' + (sh.c ? Calc.playRating(sh.c, 100, '') + ' / ' + Calc.playRating(sh.c, 100.5, '') : '—') + '</td>') + '</tr>'; }).join('') +
      '</tbody></table></div>' +
      '<div class="section"><h3>Your history on this song</h3>' + (timeline.length ? '<div class="tbl-wrap"><table><tbody>' + timeline.slice(0, 60).map((x) => {
        if (x.kind === 'play') { const p = x.p; return '<tr ' + detailTip(p) + '><td class="muted">' + esc(fmt.dt(p.at)) + '</td><td>' + UI.diff(p.diff) + ' ' + UI.type(p.type) + '</td><td>Played</td><td class="r">' + fmt.ach(p.ach) + '</td><td>' + UI.lamps(p) + (p.newRecord ? ' <span class="tag new">NEW RECORD</span>' : '') + '</td></tr>'; }
        const e = x.e, k = Calc.splitKey(e.key);
        return '<tr><td class="muted">' + esc(fmt.dt(e.t)) + '</td><td>' + UI.diff(k.diff) + ' ' + UI.type(k.type) + '</td><td>Best changed</td><td class="r">' + (e.a[0] == null ? 'first play → ' : e.a[0].toFixed(4) + ' → ') + fmt.ach(e.a[1]) + '</td><td>' + UI.lamps({ fc: e.fc[1], fs: e.fs[1] }) + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<p class="muted">Nothing recorded yet. Plays and improvements appear here from your syncs.</p>') + '</div>');
  };

  // ------------------------------------------------------------------ SHARE
  P.share = (main) => {
    if (UI.needData(main, 'Share image')) return;
    const st = (App.ui.share = App.ui.share || { hideName: false, official: true });
    main.innerHTML = '<div class="page"><header><h1>Share image</h1><p class="muted">Your B50 as one PNG, drawn on this computer.</p></header>' +
      '<div class="filters"><label class="chk"><input type="checkbox" data-inp="hideName"' + (st.hideName ? ' checked' : '') + '> Hide my player name</label>' +
      '<label class="chk"><input type="checkbox" data-inp="official"' + (st.official ? ' checked' : '') + '> Show the official rating (otherwise the calculated one)</label>' +
      '<button class="btn primary" id="dl">Save PNG</button></div><canvas class="preview" id="b50-canvas"></canvas></div>';
    const canvas = $('#b50-canvas', main);
    Share.draw(canvas, App, st).catch((err) => App.toast('Could not draw the image: ' + err.message));
    UI.bind(main, st, App.rerender);
    $('#dl', main).addEventListener('click', () => Share.download(canvas, 'maimai-b50-' + new Date().toISOString().slice(0, 10) + '.png'));
  };

  // ------------------------------------------------------------------ SETTINGS
  P.settings = (main) => {
    const S = App.state, set = S.settings, auto = Calc.defaultNewVersions(App.db.versions, App.db.latest);
    const recent = App.db.versions.slice(Math.max(0, App.db.versions.indexOf(App.db.latest) - 3), App.db.versions.indexOf(App.db.latest) + 1).reverse();
    main.innerHTML = '<div class="page" style="max-width:820px"><header><h1>Settings</h1></header>' +
      '<div class="card"><h2>Game version</h2><div class="row"><span class="grow">Which maimai DX you play. This picks the site you log in to and the constants used.</span>' +
      UI.select('region', [['intl', 'International (maimaidx-eng.com)'], ['jp', 'Japan (maimaidx.jp)']], set.region, 'Region') + '</div></div>' +

      '<div class="card section"><h2>Which versions count as “new” for the B50</h2><p class="muted">Automatic uses the newest version in the song list: <b>' + esc(auto.join(' + ') || '—') + '</b>.</p>' +
      '<div class="row"><label class="chk"><input type="radio" name="nv" value="auto"' + (!set.newVersions ? ' checked' : '') + '> Automatic</label>' +
      '<label class="chk"><input type="radio" name="nv" value="custom"' + (set.newVersions ? ' checked' : '') + '> Choose:</label>' +
      recent.map((v) => '<label class="chk"><input type="checkbox" class="nv" value="' + esc(v) + '"' + ((set.newVersions || auto).includes(v) ? ' checked' : '') + (set.newVersions ? '' : ' disabled') + '> ' + esc(v) + '</label>').join('') + '</div></div>' +

      '<div class="card section"><h2>Song data</h2><div class="row"><span class="grow">Songs and constants come from the free community dataset arcade-songs. Checked once a day; last changed <b>' + esc((App.db.updateTime || '').slice(0, 10)) + '</b>.</span>' +
      '<button class="btn" id="refresh">Refresh song data</button></div></div>' +

      '<div class="card section"><h2>Backup</h2><div class="row"><span class="grow">Everything lives in one folder on this computer:<br><code class="small">' + esc(S.meta.dataDir) + '</code></span>' +
      '<a class="btn" href="/api/export" download>Export backup</a><label class="btn">Import backup<input type="file" id="import" accept="application/json,.json" hidden></label></div></div>' +

      '<div class="card section"><h2>maimai DX NET login</h2><div class="row"><span class="grow">Your login is kept inside the app’s own browser window so the next sync is one click. Your password is typed only on the official page and is never stored by this app.</span>' +
      '<button class="btn" id="logout"' + (S.meta.canSync ? '' : ' disabled') + '>Forget my login</button></div></div>' +

      '<div class="card section"><h2>Start over</h2><div class="row"><span class="grow">Delete all saved scores, play history and syncs from this computer.</span><button class="btn danger" id="reset">Delete all data</button></div></div>' +

      '<p class="muted small section">MaiLog Local is an unofficial fan-made tool and is not affiliated with SEGA. maimai is a trademark of SEGA. Song data: arcade-songs (zetaraku). ' +
      'It reads only your own pages on maimai DX NET, one at a time, after you log in yourself.</p></div>';

    const post = async (path, body, msg) => { try { const r = await api(path, { method: 'POST', body }); await App.load(); App.go(); if (msg) App.toast(typeof msg === 'function' ? msg(r) : msg); } catch (err) { App.toast(err.message); } };
    $('[data-sel="region"]', main).addEventListener('change', (e) => post('/api/settings', { region: e.target.value }, 'Version changed.'));
    const saveNv = () => {
      const custom = $('input[name=nv]:checked', main).value === 'custom';
      post('/api/settings', { newVersions: custom ? $$('input.nv:checked', main).map((c) => c.value) : null });
    };
    $$('input[name=nv], input.nv', main).forEach((i) => i.addEventListener('change', saveNv));
    $('#refresh', main).addEventListener('click', () => post('/api/songs/refresh', {}, (r) => r.warning || 'Song data is up to date.'));
    $('#logout', main).addEventListener('click', () => post('/api/sync/logout', {}, 'Login forgotten. The next sync will ask you to log in again.'));
    $('#reset', main).addEventListener('click', () => { if (confirm('Delete all saved scores, play history and syncs from this computer? This cannot be undone.')) post('/api/reset', {}, 'All data deleted.'); });
    $('#import', main).addEventListener('change', async (e) => {
      const file = e.target.files[0]; if (!file) return;
      if (!confirm('Replace everything saved here with the contents of "' + file.name + '"?')) return;
      try { post('/api/import', JSON.parse(await file.text()), 'Backup imported.'); } catch { App.toast('That file could not be read as a backup.'); }
    });
  };
})();
