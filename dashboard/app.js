// TOKEN LAUNCH RADAR — dashboard. Reads window.RADAR_DATA (written by
// main.ts beside the page), renders the ranked board, filters, the
// per-protocol pricing breakdown with its farm plan, a TVL-vs-implied
// scatter and the category-multiple audit. No network, no libraries.
(function () {
  const data = window.RADAR_DATA;
  const rows = data.rows;
  const $ = id => document.getElementById(id);
  const money = v => v >= 1e9 ? '$' + (v / 1e9).toFixed(2) + 'B'
    : v >= 1e6 ? '$' + (v / 1e6).toFixed(1) + 'M'
    : '$' + Math.round(v / 1e3) + 'K';
  const esc = s => String(s).replace(/[&<>"]/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  $('meta-line').textContent =
    `Sealed snapshot as of ${data.as_of} · ${data.protocol_count} protocols scanned · ` +
    `${data.watchlist_count} on the $${Math.round(data.floor_usd / 1e6)}M watchlist · ` +
    `global neighbour multiple ${data.global_multiple.toFixed(2)}× TVL`;

  const totalImplied = rows.reduce((a, r) => a + r.implied_value_usd, 0);
  const early = rows.filter(r => !r.watchlist).length;
  $('kpis').innerHTML = [
    [rows.length, 'protocols priced', ''],
    [money(totalImplied), 'total implied value', 'amber'],
    [money(rows[0].implied_value_usd), 'top contact · ' + rows[0].name, ''],
    [early, 'off-watchlist finds', 'amber'],
  ].map(([v, label, cls]) =>
    `<div class="kpi ${cls}"><b>${esc(v)}</b><span>${esc(label)}</span></div>`).join('');

  const categories = [...new Set(rows.map(r => r.category))].sort();
  $('category-filter').innerHTML = '<option value="">All categories</option>' +
    categories.map(c => `<option>${esc(c)}</option>`).join('');

  let selected = rows[0].slug;
  function visibleRows() {
    const q = $('search').value.trim().toLowerCase();
    const cat = $('category-filter').value;
    const conf = $('confidence-filter').value;
    const watchOnly = $('watchlist-only').checked;
    const earlyOnly = $('early-only').checked;
    return rows.filter(r =>
      (!q || (r.name + ' ' + r.category + ' ' + r.chains.join(' ')).toLowerCase().includes(q)) &&
      (!cat || r.category === cat) &&
      (!conf || r.confidence === conf) &&
      (!watchOnly || r.watchlist) &&
      (!earlyOnly || !r.watchlist));
  }

  function renderBoard() {
    const visible = visibleRows();
    $('result-count').textContent = `${visible.length} of ${rows.length} contacts`;
    $('board-body').innerHTML = visible.slice(0, 120).map(r => `
      <tr data-slug="${esc(r.slug)}" class="${r.slug === selected ? 'selected' : ''}">
        <td class="rank">${r.rank}</td>
        <td><span class="pname">${esc(r.name)}${r.watchlist
          ? '<span class="badge">WATCHLIST</span>'
          : '<span class="badge early">OFF-LIST</span>'}</span>
          <div class="chains">${esc(r.chains.slice(0, 4).join(' · '))}${r.chains.length > 4 ? ' +' + (r.chains.length - 4) : ''}</div></td>
        <td>${esc(r.category)}</td>
        <td class="num">${money(r.tvl_usd)}</td>
        <td class="num ${r.change_7d === null ? '' : r.change_7d >= 0 ? 'up' : 'down'}">${
          r.change_7d === null ? '—' : (r.change_7d >= 0 ? '+' : '') + r.change_7d.toFixed(1) + '%'}</td>
        <td class="num">${r.multiple.toFixed(2)}×</td>
        <td class="num implied">${money(r.implied_value_usd)}</td>
        <td><span class="conf ${r.confidence}">${r.confidence}</span></td>
        <td><button class="farm-btn" data-slug="${esc(r.slug)}">FARM PLAN</button></td>
      </tr>`).join('');
    for (const tr of document.querySelectorAll('#board-body tr')) {
      tr.addEventListener('click', () => select(tr.dataset.slug));
    }
  }

  function select(slug) {
    selected = slug;
    const r = rows.find(x => x.slug === slug);
    if (!r) return;
    $('detail-title').textContent = `#${r.rank} ${r.name}`;
    const f = r.factors;
    $('detail-body').innerHTML = `
      <p class="thesis">${esc(r.thesis)}</p>
      <div class="factor-grid">
        <div class="factor"><b>${money(r.implied_value_usd)}</b><span>implied value</span></div>
        <div class="factor"><b>${money(r.tvl_usd)}</b><span>TVL in snapshot</span></div>
        <div class="factor"><b>${r.multiple.toFixed(2)}×</b><span>${esc(r.category)} multiple</span></div>
        <div class="factor"><b>${r.comp_count}</b><span>priced neighbours</span></div>
        <div class="factor"><b>${f.momentum.toFixed(2)}×</b><span>momentum factor</span></div>
        <div class="factor"><b>${f.breadth.toFixed(2)}×</b><span>${r.chains.length}-chain breadth</span></div>
        <div class="factor"><b>${f.age.toFixed(2)}×</b><span>listing-age factor</span></div>
        <div class="factor"><b>${f.size.toFixed(2)}×</b><span>size damper</span></div>
        <div class="factor"><b>${r.confidence}</b><span>confidence</span></div>
      </div>
      <h3>Farm plan — before or after it issues</h3>
      <ol>${r.farm_steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>`;
    renderBoard();
  }

  function drawScatter() {
    const c = $('scatter'), ctx = c.getContext('2d');
    const W = c.width, H = c.height, pad = 44;
    ctx.clearRect(0, 0, W, H);
    const xs = rows.map(r => Math.log10(r.tvl_usd));
    const ys = rows.map(r => Math.log10(r.implied_value_usd));
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    const y0 = Math.min(...ys), y1 = Math.max(...ys);
    const px = v => pad + (v - x0) / (x1 - x0) * (W - pad - 14);
    const py = v => H - pad - (v - y0) / (y1 - y0) * (H - pad - 16);
    ctx.strokeStyle = '#1d3d2f'; ctx.fillStyle = '#93b3a2';
    ctx.font = '11px "Trebuchet MS", sans-serif';
    for (let e = 7; e <= 9; e++) {
      ctx.beginPath(); ctx.moveTo(px(e), 10); ctx.lineTo(px(e), H - pad); ctx.stroke();
      ctx.fillText('$' + (e === 7 ? '10M' : e === 8 ? '100M' : '1B'), px(e) - 12, H - pad + 16);
      ctx.beginPath(); ctx.moveTo(pad, py(e)); ctx.lineTo(W - 10, py(e)); ctx.stroke();
      ctx.fillText('$' + (e === 7 ? '10M' : e === 8 ? '100M' : '1B'), 4, py(e) + 4);
    }
    ctx.strokeStyle = 'rgba(255,200,87,.55)'; ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.moveTo(px(x0), py(x0)); ctx.lineTo(px(x1), py(x1)); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffc857';
    ctx.fillText('implied = TVL', px(8.55), py(8.62));
    for (const r of rows) {
      ctx.fillStyle = r.watchlist ? '#ffc857' : 'rgba(46,230,168,.75)';
      ctx.beginPath();
      ctx.arc(px(Math.log10(r.tvl_usd)), py(Math.log10(r.implied_value_usd)),
        r.rank <= 5 ? 5 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#e6f4ec'; ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
    for (const r of rows.slice(0, 4)) {
      ctx.fillText(r.name, px(Math.log10(r.tvl_usd)) + 8, py(Math.log10(r.implied_value_usd)) - 6);
    }
  }

  function drawCategories() {
    const cats = data.categories.filter(c => rows.some(r => r.category === c.category));
    const max = Math.max(...cats.map(c => c.multiple), data.global_multiple);
    $('category-bars').innerHTML = cats.slice(0, 12).map(c => `
      <div class="cat-row"><span>${esc(c.category)} <span class="dim">(${c.comps})</span></span>
        <span class="cat-bar"><i style="width:${Math.round(c.multiple / max * 100)}%"></i></span>
        <span class="val">${c.multiple.toFixed(2)}× TVL</span></div>`).join('') +
      `<p class="dim small">Global median ${data.global_multiple.toFixed(2)}× · categories with no priced neighbours inherit it. Comp counts in brackets.</p>`;
  }

  // Radar sweep: rings, spokes, a rotating beam and blips for the
  // top contacts. Pure canvas, runs forever, costs nothing.
  function drawSweep(now) {
    const c = $('sweep'), ctx = c.getContext('2d');
    const cx = 75, cy = 75, R = 70;
    ctx.clearRect(0, 0, 150, 150);
    ctx.strokeStyle = 'rgba(46,230,168,.5)';
    for (const rr of [R, R * 0.66, R * 0.33]) {
      ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy);
    ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
    const angle = now / 1400;
    const grad = ctx.createConicGradient
      ? ctx.createConicGradient(angle, cx, cy) : null;
    if (grad) {
      grad.addColorStop(0, 'rgba(46,230,168,.55)');
      grad.addColorStop(0.12, 'rgba(46,230,168,0)');
      grad.addColorStop(1, 'rgba(46,230,168,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    }
    rows.slice(0, 14).forEach((r, i) => {
      const a = i * 2.39996;
      const d = R * (0.22 + 0.72 * (1 - Math.log10(r.implied_value_usd) / 9));
      const bx = cx + Math.cos(a) * d, by = cy + Math.sin(a) * d;
      const sweepDist = ((angle - a) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      const glow = Math.max(0.18, 1 - sweepDist / 2.4);
      ctx.fillStyle = `rgba(255,200,87,${glow})`;
      ctx.beginPath(); ctx.arc(bx, by, r.rank <= 3 ? 4 : 2.6, 0, Math.PI * 2); ctx.fill();
    });
    requestAnimationFrame(drawSweep);
  }

  for (const id of ['search', 'category-filter', 'confidence-filter', 'watchlist-only', 'early-only']) {
    $(id).addEventListener('input', renderBoard);
    $(id).addEventListener('change', renderBoard);
  }
  $('method-foot').textContent =
    `Board: ${rows.length} tokenless protocols priced · every watchlist protocol included · ` +
    'farm steps sized against each protocol\'s TVL base and chains.';

  // Screenshot staging: ?shot=1 board, 2 detail, 3 method, 4 early finds.
  const shot = Number(new URLSearchParams(location.search).get('shot')) || 0;
  select(rows[0].slug);
  drawScatter();
  drawCategories();
  requestAnimationFrame(drawSweep);
  if (shot === 2) {
    const target = rows.find(r => r.name.includes('Gauntlet')) || rows[1];
    select(target.slug);
    document.getElementById('detail-card').scrollIntoView();
  } else if (shot === 3) {
    document.getElementById('method-card').scrollIntoView();
  } else if (shot === 4) {
    $('early-only').checked = true;
    renderBoard();
  }
  window.__radar = { rows, select };
})();
