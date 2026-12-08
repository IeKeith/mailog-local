/*
 * Runs INSIDE the maimai DX NET window, after you have logged in there yourself.
 * It only reads pages you could open by hand (same-origin GET requests with your
 * own session) and hands the numbers back to the app. It never sees your password.
 */
(function () {
  'use strict';
  if (window.__mailog) return;

  const DIFF_NAMES = ['basic', 'advanced', 'expert', 'master', 'remaster'];
  const FC_ICON = { fc: 'FC', fcp: 'FC+', ap: 'AP', app: 'AP+', fcplus: 'FC+', applus: 'AP+' };
  const FS_ICON = { sync: 'SYNC', fs: 'FS', fsp: 'FS+', fsd: 'FDX', fsdp: 'FDX+', fdx: 'FDX', fdxp: 'FDX+',
    fsplus: 'FS+', fsdplus: 'FDX+', fdxplus: 'FDX+' };

  const text = (el) => (el ? el.textContent : '');
  const src = (el) => (el ? el.getAttribute('src') || '' : '');
  const fileName = (s) => { const m = /([^/?#]+)\.(?:png|jpg|jpeg|webp)(?:[?#].*)?$/i.exec(s || ''); return m ? m[1] : ''; };
  const num = (s) => { const n = parseInt(String(s).replace(/[^\d-]/g, ''), 10); return isNaN(n) ? 0 : n; };
  const cleanTitle = (s) => { const t = String(s).replace(/^[\n\t\r]+|[\n\t\r]+$/g, ''); return t.trim() === '' ? t : t.trim(); };

  async function page(path) {
    const res = await fetch(path, { credentials: 'include', cache: 'no-store' });
    const html = await res.text();
    const finalPath = new URL(res.url).pathname;
    if (!finalPath.startsWith('/maimai-mobile/') || finalPath.includes('/error') || /\/maimai-mobile\/?$/.test(finalPath)) {
      const code = /ERROR CODE[^0-9]*([0-9]+)/i.exec(html.replace(/<[^>]+>/g, ' '));
      throw new Error('SESSION' + (code ? ' (site error ' + code[1] + ')' : ''));
    }
    return { doc: new DOMParser().parseFromString(html, 'text/html'), html };
  }

  function dxPair(s) {
    const m = /([\d,]+)\s*\/\s*([\d,]+)/.exec(s || '');
    return m ? [num(m[1]), num(m[2])] : [0, 0];
  }

  async function profile() {
    const { doc, html } = await page('/maimai-mobile/playerData/');
    const out = { name: text(doc.querySelector('.name_block')).trim(), rating: num(text(doc.querySelector('.rating_block'))) };
    const title = doc.querySelector('.trophy_inner_block');
    if (title) out.title = text(title).trim();
    const avatar = doc.querySelector('img.w_112.f_l') || doc.querySelector('.basic_block img.w_112');
    if (avatar) out.avatar = new URL(src(avatar), location.href).href;
    const imgs = Array.from(doc.querySelectorAll('img')).map(src);
    const course = imgs.find((s) => /course_rank_/.test(s)); if (course) out.courseRank = fileName(course);
    const klass = imgs.find((s) => /class_rank_/.test(s)); if (klass) out.classRank = fileName(klass);
    const star = /×\s*([\d,]+)/.exec(text(doc.querySelector('.user_data_block, .basic_block')) || '');
    if (star) out.stars = num(star[1]);
    // "play count of current version：123" / "maimaiDX total play count：456" (wording differs by language)
    const counts = Array.from(doc.querySelectorAll('.m_5.t_r.f_12, .m_5.m_b_5.t_r.f_12')).map((e) => text(e));
    const nums = counts.join(' ').match(/[：:]\s*([\d,]+)/g) || [];
    if (nums.length >= 1) out.playCountVersion = num(nums[0]);
    if (nums.length >= 2) out.playCount = num(nums[1]); else if (nums.length === 1) out.playCount = num(nums[0]);
    return { data: out, html };
  }

  async function scoreList(diffIndex) {
    const { doc, html } = await page('/maimai-mobile/record/musicGenre/search/?genre=99&diff=' + diffIndex);
    const rows = [];
    let genre = '', total = 0;
    for (const n of doc.querySelectorAll('.screw_block, .w_450.m_15.p_r.f_0')) {
      if (n.classList.contains('screw_block')) { genre = text(n).trim(); continue; }
      const nameEl = n.querySelector('.music_name_block');
      if (!nameEl) continue;
      total++;
      const blocks = n.querySelectorAll('.music_score_block');
      if (!blocks.length) continue; // not played yet
      const ach = parseFloat(text(blocks[0]).replace(/[^\d.]/g, ''));
      if (isNaN(ach)) continue;
      let type = 'dx';
      if (n.id) type = /^sta_/.test(n.id) ? 'std' : 'dx';
      else {
        const kind = n.querySelector('.music_kind_icon, .music_kind_icon_standard, .music_kind_icon_dx');
        if (/_standard/.test(src(kind)) || (kind && /standard/.test(kind.className))) type = 'std';
      }
      const row = { title: cleanTitle(text(nameEl)), genre, type, lv: text(n.querySelector('.music_lv_block')).trim(), ach, fc: '', fs: '' };
      const dx = dxPair(blocks[1] ? text(blocks[1]) : ''); row.dx = dx[0]; row.dxMax = dx[1];
      for (const img of n.querySelectorAll('img')) {
        const m = /music_icon_([a-z0-9]+)/.exec(fileName(src(img)));
        if (!m) continue;
        if (FC_ICON[m[1]]) row.fc = FC_ICON[m[1]];
        else if (FS_ICON[m[1]]) row.fs = FS_ICON[m[1]];
      }
      const idx = n.querySelector('input[name=idx]'); if (idx) row.idx = idx.value;
      rows.push(row);
    }
    return { data: { diff: DIFF_NAMES[diffIndex], rows, total }, html };
  }

  function jstToEpoch(s) {
    const m = /(\d{4})\/(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{2})/.exec(s || '');
    if (!m) return 0;
    return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - 9, +m[5]); // the site shows Japan time (UTC+9)
  }

  async function recent() {
    const { doc, html } = await page('/maimai-mobile/record/');
    const rows = [];
    for (const n of doc.querySelectorAll('.p_10.t_l.f_0.v_b')) {
      const top = n.querySelector('.playlog_top_container');
      const achEl = n.querySelector('.playlog_achievement_txt');
      if (!top || !achEl) continue;
      const spans = top.querySelectorAll('.sub_title span');
      const dateText = text(spans[1] || spans[0]).trim();
      const track = num(text(spans[0]));
      const diffM = /diff_([a-z]+)/.exec(fileName(src(top.querySelector('img.playlog_diff'))));
      const nameEl = n.querySelector('.basic_block.break') || n.querySelector('.m_5.p_5.f_13');
      let title = '';
      if (nameEl) {
        const texts = Array.from(nameEl.childNodes).filter((c) => c.nodeType === 3 && c.nodeValue.replace(/[\n\t\r]/g, '') !== '');
        title = cleanTitle(texts.length ? texts[texts.length - 1].nodeValue : text(nameEl));
      }
      let type = 'dx';
      if (n.querySelector('.playlog_music_kind_icon_utage')) type = 'utage';
      else if (/_standard/.test(src(n.querySelector('.playlog_music_kind_icon')))) type = 'std';
      const row = { title, type, diff: diffM ? diffM[1] : 'master', track, at: jstToEpoch(dateText), id: dateText + '#' + track,
        ach: parseFloat(text(achEl).replace(/[^\d.]/g, '')), fc: '', fs: '' };
      const dx = dxPair(text(n.querySelector('.playlog_result_innerblock .playlog_score_block') || n.querySelector('.playlog_score_block')));
      row.dx = dx[0]; row.dxMax = dx[1];
      for (const img of n.querySelectorAll('.playlog_result_innerblock img')) {
        const f = fileName(src(img));
        if (FC_ICON[f]) row.fc = FC_ICON[f]; else if (FS_ICON[f]) row.fs = FS_ICON[f];
      }
      row.newRecord = !!n.querySelector('.playlog_achievement_newrecord');
      row.newDx = !!n.querySelector('.playlog_deluxscore_newrecord');
      row.jacket = fileName(src(n.querySelector('img.music_img')));
      const idx = n.querySelector('input[name=idx]'); if (idx) row.idx = idx.value;
      rows.push(row);
    }
    return { data: { rows }, html };
  }

  async function detail(idx) {
    const { doc, html } = await page('/maimai-mobile/record/playlogDetail/?idx=' + encodeURIComponent(idx));
    const out = {};
    const table = doc.querySelector('.playlog_notes_detail');
    if (table) {
      const kinds = ['tap', 'hold', 'slide', 'touch', 'break'];
      const trs = Array.from(table.querySelectorAll('tr')).filter((tr) => tr.querySelectorAll('td').length >= 5);
      out.notes = {};
      trs.slice(-5).forEach((tr, i) => {
        const tds = Array.from(tr.querySelectorAll('td')).slice(-5).map((td) => num(text(td)));
        out.notes[kinds[i]] = tds; // [critical perfect, perfect, great, good, miss]
      });
    }
    const fl = Array.from(doc.querySelectorAll('.playlog_fl_block *')).filter((e) => e.children.length === 0);
    const flNums = fl.map((e) => text(e).trim()).filter((t) => /^\d[\d,]*$/.test(t)).map(num);
    if (flNums.length >= 2) { out.fast = flNums[0]; out.late = flNums[1]; }
    const pairs = Array.from(doc.querySelectorAll('.playlog_score_block')).map((e) => text(e));
    const combos = pairs.map((t) => /(\d[\d,]*)\s*\/\s*(\d[\d,]*)/.exec(t)).filter(Boolean).map((m) => [num(m[1]), num(m[2])]);
    if (combos.length >= 2) out.maxCombo = combos[1];
    if (combos.length >= 3) out.maxSync = combos[2];
    const place = doc.querySelector('#placeName span, #placeName');
    if (place) out.place = text(place).trim();
    return { data: out, html };
  }

  window.__mailog = { profile, scoreList, recent, detail, version: 1 };
})();
