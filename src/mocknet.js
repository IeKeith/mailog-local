/*
 * Demo mode only: a pretend maimai DX NET with a made-up player, served from this
 * computer. It lets the whole app (login window, sync, every screen) be tried and
 * tested without touching the real site. Song titles and constants are real.
 */
'use strict';
const Calc = require('./calc');

const DIFFS = Calc.DIFFS;
const GENRE_EN = { 'POPS＆アニメ': 'POPS & ANIME', 'niconico＆ボーカロイド': 'niconico & VOCALOID', '東方Project': 'TOUHOU Project',
  'ゲーム＆バラエティ': 'GAME & VARIETY', maimai: 'maimai', 'オンゲキ＆CHUNITHM': 'ONGEKI & CHUNITHM' };
const FC_FILE = { FC: 'fc', 'FC+': 'fcp', AP: 'ap', 'AP+': 'app' };
const FS_FILE = { SYNC: 'sync', FS: 'fs', 'FS+': 'fsp', FDX: 'fdx', 'FDX+': 'fdxp' };
const FC_LOG = { FC: 'fc', 'FC+': 'fcplus', AP: 'ap', 'AP+': 'applus' };
const FS_LOG = { SYNC: 'sync', FS: 'fs', 'FS+': 'fsplus', FDX: 'fdx', 'FDX+': 'fdxplus' };
const RANK_FILE = (r) => r.toLowerCase().replace('+', 'p');

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

class MockNet {
  constructor(db) {
    this.db = db;
    this.rand = rng(20261208);
    this.skill = 13.25;
    this.scores = new Map(); // key -> {song, sheet, ach, dx, fc, fs}
    this.plays = [];
    this.clock = Date.UTC(2026, 10, 20, 9, 0); // pretend "now", moves forward with each session
    this.loggedIn = false;
    this.playCount = 812;
    this.visits = 0;
    this._seed();
  }
  gauss() { const r = this.rand; return Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r()); }

  // This pretend player is good at taps and breaks, and weak at slides and long charts.
  perform(song, sheet) {
    const n = sheet.n || [300, 30, 20, 0, 10, 360];
    const total = n[5] || 1;
    const slide = n[2] / total, tap = n[0] / total, touch = n[3] / total;
    const bias = 7.0 * (slide - 0.09) - 1.2 * (tap - 0.62) + 2.0 * (touch - 0.03) + 0.0009 * (total - 600);
    const loss = 0.5 * Math.exp(0.95 * (sheet.c - this.skill) + bias + 0.45 * this.gauss());
    const ach = Math.max(55, Math.min(101, 101 - loss));
    const a4 = Math.round(ach * 10000) / 10000;
    const dxMax = total * 3;
    const dxRatio = Math.max(0.6, Math.min(1, 0.985 - loss * 0.035 + 0.01 * this.gauss()));
    let fc = '';
    const r = this.rand();
    if (a4 >= 100.9 && r < 0.5) fc = a4 >= 101 ? 'AP+' : 'AP';
    else if (loss < 0.35 && r < 0.6) fc = r < 0.25 ? 'FC+' : 'FC';
    else if (loss < 1.2 && r < 0.25) fc = 'FC';
    let fs = '';
    const q = this.rand();
    if (q < 0.03) fs = 'FDX'; else if (q < 0.09) fs = 'FS+'; else if (q < 0.2) fs = 'FS'; else if (q < 0.3) fs = 'SYNC';
    return { ach: a4, dx: Math.round(dxMax * dxRatio), dxMax, fc, fs };
  }

  _seed() {
    for (const song of this.db.songs) {
      for (const sheet of song.sheets) {
        if (!sheet.c) continue;
        const gap = sheet.c - this.skill;
        let p = sheet.d === 'master' || sheet.d === 'remaster' ? 0.55 : sheet.d === 'expert' ? 0.4 : 0.08;
        if (gap > 1.4) p *= 0.25; if (gap < -4) p *= 0.4;
        if (this.rand() > p) continue;
        this.scores.set(Calc.chartKey(song.id, sheet.t, sheet.d), { song, sheet, ...this.perform(song, sheet) });
      }
    }
    for (let i = 0; i < 3; i++) this.session(14 + Math.floor(this.rand() * 6));
  }

  /** Simulate one arcade visit: a handful of credits, some of them new bests. */
  session(tracks) {
    this.clock += (20 + Math.floor(this.rand() * 30)) * 3600 * 1000;
    const pool = Array.from(this.scores.values()).filter((s) => Math.abs(s.sheet.c - this.skill) < 1.3 && s.sheet.n);
    const fresh = [];
    for (const song of this.db.songs) for (const sheet of song.sheets) {
      if (sheet.n && Math.abs(sheet.c - this.skill) < 0.8 && !this.scores.has(Calc.chartKey(song.id, sheet.t, sheet.d))) fresh.push({ song, sheet });
    }
    for (let i = 0; i < tracks; i++) {
      const pickNew = fresh.length && this.rand() < 0.3;
      const target = pickNew ? fresh.splice(Math.floor(this.rand() * fresh.length), 1)[0] : pool[Math.floor(this.rand() * pool.length)];
      if (!target) continue;
      const { song, sheet } = target;
      const key = Calc.chartKey(song.id, sheet.t, sheet.d);
      const res = this.perform(song, sheet);
      const prev = this.scores.get(key);
      const newRecord = !prev || res.ach > prev.ach, newDx = !prev || res.dx > prev.dx;
      if (!prev) this.scores.set(key, { song, sheet, ...res });
      else {
        if (res.ach > prev.ach) prev.ach = res.ach;
        if (res.dx > prev.dx) prev.dx = res.dx;
        if (Calc.FC_ORDER.indexOf(res.fc) > Calc.FC_ORDER.indexOf(prev.fc)) prev.fc = res.fc;
        if (Calc.FS_ORDER.indexOf(res.fs) > Calc.FS_ORDER.indexOf(prev.fs)) prev.fs = res.fs;
      }
      this.clock += (3 + Math.floor(this.rand() * 3)) * 60 * 1000;
      this.playCount += i % 4 === 0 ? 1 : 0;
      this.plays.unshift({ song, sheet, ...res, at: this.clock, track: (i % 4) + 1, newRecord, newDx, detail: this.judgements(sheet, res) });
    }
    this.plays = this.plays.slice(0, 50);
  }

  judgements(sheet, res) {
    const n = sheet.n; const kinds = ['tap', 'hold', 'slide', 'touch', 'break'];
    const lossShare = Math.max(0, 101 - res.ach) / 101;
    const notes = {}; let fast = 0, late = 0;
    kinds.forEach((k, i) => {
      const count = n[i];
      if (!count) { notes[k] = [0, 0, 0, 0, 0]; return; }
      const weak = k === 'slide' ? 2.6 : k === 'tap' ? 0.7 : 1;
      const bad = Math.min(count, Math.round(count * lossShare * 4 * weak * (0.6 + this.rand())));
      const miss = Math.round(bad * 0.18 * this.rand()), good = Math.round(bad * 0.2 * this.rand()), great = Math.max(0, bad - miss - good);
      const rest = count - bad;
      const crit = Math.round(rest * (0.55 + 0.35 * this.rand()));
      notes[k] = [crit, rest - crit, great, good, miss];
      const off = rest - crit + bad; const f = Math.round(off * (0.3 + 0.25 * this.rand())); fast += f; late += off - f;
    });
    const total = n[5];
    return { notes, fast, late, maxCombo: [res.fc ? total : Math.round(total * (0.3 + 0.5 * this.rand())), total] };
  }

  rating() {
    const scores = {};
    for (const [k, s] of this.scores) scores[k] = { ach: s.ach, fc: s.fc };
    const nv = Calc.defaultNewVersions(this.db.versions, this.db.latest);
    return Calc.b50(Calc.buildRecords(this.db.songs, scores, nv).records).total;
  }

  // ---------- pages ----------
  wrap(body) {
    return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>maimai DX NET (demo)</title>' +
      '<style>body{font-family:sans-serif;background:#51bcf3;margin:0;padding:24px;text-align:center}' +
      '.box{background:#fff;border-radius:12px;padding:24px;max-width:420px;margin:40px auto}' +
      'a.btn{display:inline-block;margin-top:16px;padding:12px 28px;background:#ff5a8a;color:#fff;border-radius:24px;text-decoration:none;font-weight:bold}</style>' +
      '</head><body><div class="wrapper main_wrapper t_c">' + body + '</div></body></html>';
  }
  top() {
    return this.wrap('<div class="box"><h2>maimai DX NET — demo</h2><p>This is a pretend login page that lives on your computer. ' +
      'No real account is involved.</p><a class="btn" id="mock-login" href="/maimai-mobile/mocklogin/">Log in (demo)</a></div>');
  }
  home() {
    return this.wrap('<div class="box"><h2>HOME</h2><div class="name_block f_l f_16">ＤＥＭＯ</div><p>Logged in to the demo site.</p></div>');
  }
  error() { return this.wrap('<div class="box"><p>ERROR CODE：200002</p><p>Please login again.</p></div>'); }
  playerData() {
    return this.wrap(
      '<div class="see_through_block m_15 m_t_0 p_10 t_l f_0 p_r"><div class="basic_block p_10 f_0">' +
      '<img src="/mock-img/avatar.png" class="w_112 f_l" />' +
      '<div class="trophy_block trophy_Gold p_3 t_c f_0"><div class="trophy_inner_block f_13"><span>Demo Player</span></div></div>' +
      '<div class="m_b_5"><div class="name_block f_l f_16">ＤＥＭＯ</div><div class="f_r t_r f_0">' +
      '<div class="p_r p_3"><img src="/mock-img/rating_base_gold.png" class="h_30 f_r" /><div class="rating_block">' + this.rating() + '</div></div></div></div>' +
      '<div class="clearfix"></div><img src="/mock-img/line_01.png" class="user_data_block_line" />' +
      '<img src="/mock-img/course/course_rank_08.png" class="h_35 f_l" /><img src="/mock-img/class/class_rank_s_05.png" class="p_l_10 h_35 f_l" />' +
      '<div class="p_l_10 f_l f_14"><img src="/mock-img/icon_star.png" class="h_30 m_3 v_b" />×412</div></div>' +
      '<div class="m_5 m_b_5 t_r f_12">play count of current version：' + (this.playCount - 500) + '</div>' +
      '<div class="m_5 m_b_5 t_r f_12">maimaiDX total play count：' + this.playCount + '</div></div>');
  }
  scoreList(diffIndex) {
    const diff = DIFFS[diffIndex];
    const byGenre = new Map();
    for (const song of this.db.songs) {
      const g = GENRE_EN[song.cat] || song.cat;
      if (!byGenre.has(g)) byGenre.set(g, []);
      byGenre.get(g).push(song);
    }
    let html = '';
    for (const [genre, songs] of byGenre) {
      html += '<div class="screw_block m_15 f_15 p_s">' + esc(genre) + '</div>';
      for (const song of songs) {
        const sheets = song.sheets.filter((sh) => sh.d === diff);
        const dual = sheets.length > 1;
        for (const sheet of sheets) {
          const sc = this.scores.get(Calc.chartKey(song.id, sheet.t, sheet.d));
          const id = dual ? ' id="' + (sheet.t === 'std' ? 'sta_' : 'dx_') + Math.abs(hash(song.id)) + '"' : '';
          const kind = dual
            ? '<img src="/mock-img/music_' + (sheet.t === 'std' ? 'standard' : 'dx') + '.png" class="music_kind_icon_' + (sheet.t === 'std' ? 'standard' : 'dx') + ' f_r" />'
            : '<img src="/mock-img/music_' + (sheet.t === 'std' ? 'standard' : 'dx') + '.png" class="music_kind_icon f_r" />';
          html += '<div class="w_450 m_15 p_r f_0"' + id + '><div class="music_' + diff + '_score_back pointer w_450 m_15 p_3 f_0">' +
            '<form action="/maimai-mobile/record/musicDetail/" method="get"><img src="/mock-img/diff_' + diff + '.png" class="h_20 f_l" />' + kind +
            '<div class="clearfix"></div><div class="music_lv_block f_r t_c f_14">' + esc(sheet.lv) + '</div>' +
            '<div class="music_name_block t_l f_13 break">' + esc(song.title) + '</div>';
          if (sc) {
            html += '<div class="music_score_block w_112 t_r f_l f_12">' + sc.ach.toFixed(4) + '%</div>' +
              '<div class="music_score_block w_190 t_r f_l f_12"><img src="/mock-img/music_icon_dxstar_' + Calc.dxStars(sc.dx, sc.dxMax) + '.png" class="h_19 f_l" />' +
              sc.dx.toLocaleString('en-US') + ' / ' + sc.dxMax.toLocaleString('en-US') + '</div>' +
              '<img src="/mock-img/music_icon_' + (FS_FILE[sc.fs] || 'back') + '.png?ver=1.55" class="h_30 f_r" />' +
              '<img src="/mock-img/music_icon_' + (FC_FILE[sc.fc] || 'back') + '.png?ver=1.55" class="h_30 f_r" />' +
              '<img src="/mock-img/music_icon_' + RANK_FILE(Calc.rankOf(sc.ach)) + '.png?ver=1.55" class="h_30 f_r" />';
          }
          html += '<div class="clearfix"></div><input type="hidden" name="idx" value="' + esc(Buffer.from(song.id).toString('base64')) + '" /></form></div></div>';
        }
      }
    }
    return this.wrap(html);
  }
  recent() {
    let html = '';
    this.plays.forEach((p, i) => {
      const d = new Date(p.at + 9 * 3600 * 1000);
      const pad = (x) => String(x).padStart(2, '0');
      const date = d.getUTCFullYear() + '/' + pad(d.getUTCMonth() + 1) + '/' + pad(d.getUTCDate()) + ' ' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes());
      const [whole, frac] = p.ach.toFixed(4).split('.');
      html += '<div class="p_10 t_l f_0 v_b"><div class="playlog_top_container p_r"><img src="/mock-img/diff_' + p.sheet.d + '.png" class="playlog_diff v_b" />' +
        '<div class="sub_title t_c f_r f_11"><span class="red f_b v_b">TRACK 0' + p.track + '</span>　<span class="v_b">' + date + '</span></div><div class="clearfix"></div></div>' +
        '<div class="playlog_' + p.sheet.d + '_container"><div class="basic_block m_5 p_5 p_l_10 f_13 break"><img src="/mock-img/playlog/clear.png" class="w_80 f_r" />' + esc(p.song.title) + '</div>' +
        '<div class="p_r f_0"><img src="/mock-img/cover/' + esc(p.song.img) + '" class="music_img m_5 m_r_0 f_l" />' +
        '<img src="/mock-img/playlog/' + (p.sheet.t === 'std' ? 'music_standard' : 'music_dx') + '.png" class="playlog_music_kind_icon" />' +
        '<div class="playlog_result_block m_t_5 f_l">' +
        (p.newRecord ? '<img src="/mock-img/playlog/newrecord.png" class="playlog_achievement_newrecord" />' : '') +
        '<div class="playlog_achievement_txt t_r">' + whole + '<span class="f_20">.' + frac + '%</span></div>' +
        '<img src="/mock-img/playlog/' + Calc.rankOf(p.ach).toLowerCase().replace('+', 'plus') + '.png?ver=1.55" class="playlog_scorerank" />' +
        '<div class="playlog_result_innerblock basic_block p_5 f_13">' +
        '<div class="playlog_score_block p_5"><div class="p_r_5 f_l w_80 t_l">でらっくスコア</div><div class="white p_r_5 f_15 f_r">' + p.dx.toLocaleString('en-US') + ' / ' + p.dxMax.toLocaleString('en-US') + '</div>' +
        (p.newDx ? '<img src="/mock-img/playlog/newrecord.png" class="playlog_deluxscore_newrecord" />' : '') + '</div>' +
        '<img src="/mock-img/playlog/' + (FC_LOG[p.fc] || 'fc_dummy') + '.png?ver=1.55" class="h_35 m_5 f_l" />' +
        '<img src="/mock-img/playlog/' + (FS_LOG[p.fs] || 'sync_dummy') + '.png?ver=1.55" class="h_35 m_5 f_l" />' +
        '<form action="/maimai-mobile/record/playlogDetail/" method="get"><input type="hidden" name="idx" value="' + i + ',' + Math.floor(p.at / 1000) + '" /></form>' +
        '</div></div></div></div></div>';
    });
    return this.wrap(html);
  }
  detail(idx) {
    const p = this.plays[parseInt(String(idx).split(',')[0], 10)];
    if (!p) return this.error();
    const rows = ['tap', 'hold', 'slide', 'touch', 'break'].map((k) => {
      const v = p.detail.notes[k];
      return '<tr><th class="f_0"><img src="/mock-img/playlog/' + k + '.png" class="h_25" /></th>' + v.map((x) => '<td>' + (v.every((y) => y === 0) ? '' : x) + '</td>').join('') + '</tr>';
    }).join('');
    return this.wrap('<div class="gray_block m_10 m_t_0 p_b_5 f_0"><table class="playlog_notes_detail t_r f_l f_11 f_b"><tbody>' +
      '<tr><th></th><th>CP</th><th>P</th><th>GR</th><th>GD</th><th>MISS</th></tr>' + rows + '</tbody></table>' +
      '<div class="playlog_fl_block m_5 f_r f_12"><div class="w_96 f_l t_r"><div class="p_t_5">' + p.detail.fast + '</div><div class="p_t_5">' + p.detail.late + '</div></div></div></div>' +
      '<div class="playlog_score_block p_5"><div class="white f_15 f_r">' + p.dx + ' / ' + p.dxMax + '</div></div>' +
      '<div class="col2 f_l t_l f_0"><div class="playlog_score_block p_5"><img src="/mock-img/playlog/maxcombo.png" class="h_20 f_l" /><div class="f_r f_14 white">' +
      p.detail.maxCombo[0] + '/' + p.detail.maxCombo[1] + '</div></div></div>' +
      '<div class="col2 f_l t_l f_0"><div class="playlog_score_block p_5"><img src="/mock-img/playlog/maxsync.png" class="h_20 f_l" /><div class="f_r f_14 white">―/―</div></div></div>' +
      '<div id="placeName" class="basic_block m_5 p_5 f_12"><span class="v_b">DEMO ARCADE</span></div>');
  }

  /** Returns {status, headers, body} for a /maimai-mobile/ path, or null. */
  handle(url) {
    const p = url.pathname;
    const html = (body, extra = {}) => ({ status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...extra }, body });
    const redirect = (to) => ({ status: 302, headers: { Location: to }, body: '' });
    if (p === '/maimai-mobile/' || p === '/maimai-mobile') return html(this.top());
    if (p === '/maimai-mobile/mocklogin/') { this.loggedIn = true; return redirect('/maimai-mobile/home/'); }
    if (p === '/maimai-mobile/mocklogout/') { this.loggedIn = false; return redirect('/maimai-mobile/'); }
    if (p.startsWith('/maimai-mobile/error')) return html(this.error());
    if (!p.startsWith('/maimai-mobile/')) return null;
    if (!this.loggedIn) return redirect('/maimai-mobile/error/');
    if (p === '/maimai-mobile/home/') { if (this.visits++ > 0) this.session(4 + Math.floor(this.rand() * 5)); return html(this.home()); }
    if (p === '/maimai-mobile/playerData/') return html(this.playerData());
    if (p === '/maimai-mobile/record/musicGenre/search/') return html(this.scoreList(parseInt(url.searchParams.get('diff') || '0', 10)));
    if (p === '/maimai-mobile/record/') return html(this.recent());
    if (p === '/maimai-mobile/record/playlogDetail/') return html(this.detail(url.searchParams.get('idx')));
    return { status: 404, headers: { 'Content-Type': 'text/plain' }, body: 'not found' };
  }
}
function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }

module.exports = { MockNet };
