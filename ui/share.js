/* B50 share image, drawn on a canvas and saved as a PNG. Own layout; not official artwork. */
'use strict';
const Share = (() => {
  const W = 1620, PAD = 40, COLS = 5, GAP = 12, CELL_H = 112;
  const CELL_W = (W - PAD * 2 - GAP * (COLS - 1)) / COLS;
  const DIFF_COLOR = { basic: '#22bb5b', advanced: '#fb9c2d', expert: '#f64861', master: '#9e45e2', remaster: '#ba67f8' };
  const FONT = '"Segoe UI", "Yu Gothic UI", "Meiryo", "Microsoft JhengHei", "Malgun Gothic", sans-serif';

  const loadImg = (name) => new Promise((resolve) => {
    if (!name) return resolve(null);
    const img = new Image();
    img.onload = () => resolve(img); img.onerror = () => resolve(null);
    img.src = '/jacket/' + encodeURIComponent(name);
  });
  function fit(ctx, text, max) {
    if (ctx.measureText(text).width <= max) return text;
    let t = text;
    while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1);
    return t + '…';
  }
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

  async function draw(canvas, App, opts = {}) {
    const b = App.best, prof = App.state.profile || {};
    const rowsOld = Math.ceil(Math.max(b.oldBest.length, 1) / COLS), rowsNew = Math.ceil(Math.max(b.newBest.length, 1) / COLS);
    const HEAD = 190, SEC = 64;
    const H = HEAD + SEC * 2 + (rowsOld + rowsNew) * (CELL_H + GAP) + PAD + 30;
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#121214'; ctx.fillRect(0, 0, W, H);

    // header
    rr(ctx, PAD, PAD, W - PAD * 2, 130, 18); ctx.fillStyle = '#1c1c1f'; ctx.fill();
    ctx.fillStyle = '#efefef'; ctx.textBaseline = 'alphabetic';
    ctx.font = '700 44px ' + FONT; ctx.fillText(opts.hideName ? 'maimai DX' : (prof.name || 'Player'), PAD + 30, PAD + 62);
    ctx.font = '400 20px ' + FONT; ctx.fillStyle = '#9c9c9c';
    const last = App.state.syncs[App.state.syncs.length - 1];
    ctx.fillText('Old 35 + New 15 · ' + (last ? new Date(last.t).toLocaleDateString() : ''), PAD + 30, PAD + 100);
    const rating = opts.official && prof.rating ? prof.rating : b.total;
    const tier = Calc.ratingTier(rating);
    ctx.textAlign = 'right';
    ctx.font = '400 20px ' + FONT; ctx.fillStyle = '#9c9c9c'; ctx.fillText('DX RATING · ' + tier.name, W - PAD - 30, PAD + 42);
    ctx.font = '700 60px ' + FONT; ctx.fillStyle = tier.color === 'rainbow' ? '#ffd86b' : tier.color; ctx.fillText(String(rating), W - PAD - 30, PAD + 104);
    ctx.textAlign = 'left';

    const imgs = await Promise.all(b.oldBest.concat(b.newBest).map((r) => loadImg(r.img)));
    let y = HEAD + 10;
    const section = (title, list, sum, offset) => {
      ctx.font = '700 26px ' + FONT; ctx.fillStyle = '#efefef'; ctx.fillText(title, PAD, y + 34);
      const avg = list.length ? (sum / list.length).toFixed(1) : '0';
      ctx.font = '400 20px ' + FONT; ctx.fillStyle = '#9c9c9c'; ctx.textAlign = 'right';
      ctx.fillText('Total ' + sum + ' · Average ' + avg + (list.length ? ' · Lowest ' + list[list.length - 1].rating : ''), W - PAD, y + 34);
      ctx.textAlign = 'left';
      y += SEC;
      list.forEach((r, i) => {
        const x = PAD + (i % COLS) * (CELL_W + GAP), cy = y + Math.floor(i / COLS) * (CELL_H + GAP);
        rr(ctx, x, cy, CELL_W, CELL_H, 12); ctx.fillStyle = '#1c1c1f'; ctx.fill();
        rr(ctx, x, cy, 8, CELL_H, [12, 0, 0, 12]); ctx.fillStyle = DIFF_COLOR[r.diff]; ctx.fill();
        const img = imgs[offset + i];
        if (img) { ctx.save(); rr(ctx, x + 18, cy + 10, 92, 92, 8); ctx.clip(); ctx.drawImage(img, x + 18, cy + 10, 92, 92); ctx.restore(); }
        else { rr(ctx, x + 18, cy + 10, 92, 92, 8); ctx.fillStyle = '#2a2a2e'; ctx.fill(); }
        const tx = x + 122, tw = CELL_W - 134;
        ctx.font = '600 19px ' + FONT; ctx.fillStyle = '#efefef'; ctx.fillText(fit(ctx, r.title, tw), tx, cy + 30);
        ctx.font = '400 15px ' + FONT; ctx.fillStyle = '#9c9c9c';
        ctx.fillText('#' + (i + 1) + ' · ' + (r.type === 'std' ? 'STD' : 'DX') + ' ' + Calc.DIFF_SHORT[r.diff] + ' · ' + r.constant.toFixed(1), tx, cy + 52);
        ctx.font = '700 22px ' + FONT; ctx.fillStyle = '#efefef'; ctx.fillText(r.ach.toFixed(4) + '%', tx, cy + 80);
        ctx.font = '600 15px ' + FONT; ctx.fillStyle = '#9c9c9c';
        ctx.fillText([r.rank, r.fc, r.fs].filter(Boolean).join(' · '), tx, cy + 100);
        ctx.textAlign = 'right'; ctx.font = '700 22px ' + FONT; ctx.fillStyle = '#6fb1f5'; ctx.fillText(String(r.rating), x + CELL_W - 12, cy + 100); ctx.textAlign = 'left';
      });
      y += Math.ceil(Math.max(list.length, 1) / COLS) * (CELL_H + GAP);
    };
    section('OLD SONGS · BEST 35', b.oldBest, b.oldSum, 0);
    section('NEW SONGS · BEST 15', b.newBest, b.newSum, b.oldBest.length);
    ctx.font = '400 15px ' + FONT; ctx.fillStyle = '#6a6a70';
    ctx.fillText('Made with MaiLog Local · unofficial fan-made tool, not affiliated with SEGA', PAD, H - 22);
  }

  function download(canvas, name) {
    canvas.toBlob((blob) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }, 'image/png');
  }
  return { draw, download };
})();
