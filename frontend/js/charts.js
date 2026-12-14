'use strict';
/* Lightweight chart library: plain SVG/HTML, no dependencies.
   Every function returns markup; App.animate() plays the draw-in animation. */
const Charts = {};

const cut = (text, n) => { const t = String(text); return t.length > n ? t.slice(0, Math.max(1, n - 1)) + '…' : t; };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
Charts.gradeColors = { 'A+': 'var(--c1)', A: 'var(--c4)', B: 'var(--c2)', C: 'var(--c3)', D: 'var(--c5)', F: 'var(--bad)' };

/* Horizontal bars. items: [{label, value, tip?, href?, marker?}] */
Charts.hbar = (items, { max = 100, suffix = '%', decimals = 1, gold = false } = {}) => {
  if (!items.length) return '';
  return '<div class="hbars">' + items.map((it, i) => {
    const w = clamp(max ? it.value * 100 / max : 0, 0, 100);
    const label = it.href ? `<a href="${it.href}">${esc(it.label)}</a>` : esc(it.label);
    return `<div class="hbar-row" data-tip="${esc(it.tip || `${it.label}: ${Number(it.value).toFixed(decimals)}${suffix}`)}">
      <span class="hbar-label">${label}</span>
      <span class="hbar-track"><span class="hbar-fill ${gold ? 'gold' : ''}" style="--i:${i}" data-w="${w.toFixed(2)}"></span>${it.marker != null ? `<span class="hbar-marker" style="left:${clamp(it.marker, 0, 100)}%" data-tip="Class average ${Number(it.marker).toFixed(1)}%"></span>` : ''}</span>
      <span class="hbar-value">${Number(it.value).toFixed(decimals)}${suffix}</span></div>`;
  }).join('') + '</div>';
};

/* Vertical (grouped) bars. series: [{name, values:[n|null]}] aligned with categories. */
Charts.bars = ({ categories, series, max = 100, suffix = '%', decimals = 1, height = 250, width = 640, valueLabels = true }) => {
  const W = width; const H = height; const L = 38; const R = 8; const T = 14; const B = 40;
  const pw = W - L - R; const ph = H - T - B; const group = pw / categories.length;
  const bw = Math.min(44, (group * 0.72) / series.length);
  const y = (v) => T + ph - clamp(v / max, 0, 1) * ph;
  let svg = `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Bar chart">`;
  for (let g = 0; g <= 4; g++) {
    const val = (max / 4) * g; const gy = y(val);
    svg += `<line class="grid-line" x1="${L}" x2="${W - R}" y1="${gy}" y2="${gy}"/><text class="axis-text" x="${L - 8}" y="${gy + 4}" text-anchor="end">${Math.round(val)}</text>`;
  }
  let i = 0;
  categories.forEach((cat, c) => {
    const gx = L + c * group + (group - bw * series.length) / 2;
    series.forEach((s, k) => {
      const v = s.values[c]; if (v == null) return;
      const by = y(v); const h = Math.max(0, T + ph - by);
      svg += `<rect class="bar s${k % 5}" style="--i:${i++}" x="${gx + k * bw}" y="${by}" width="${Math.max(4, bw - 3)}" height="${h}" rx="4" data-tip="${esc(`${s.name ? s.name + ' · ' : ''}${cat}: ${Number(v).toFixed(decimals)}${suffix}`)}"/>`;
      if (valueLabels && series.length === 1 && categories.length <= 10) {
        svg += `<text class="axis-text" x="${gx + bw / 2 - 1.5}" y="${by - 6}" text-anchor="middle">${Number(v).toFixed(0)}</text>`;
      }
    });
    svg += `<text class="axis-text" x="${L + c * group + group / 2}" y="${H - 16}" text-anchor="middle">${esc(cut(cat, Math.max(5, Math.floor(group / 6.5))))}</text>`;
  });
  svg += '</svg></div>';
  if (series.length > 1) {
    svg += '<div class="legend-inline">' + series.map((s, k) => `<span><i class="s${k % 5}" style="background:${['var(--c1)', 'var(--c3)', 'var(--c2)', 'var(--c5)', 'var(--c4)'][k % 5]}"></i>${esc(s.name)}</span>`).join('') + '</div>';
  }
  return svg;
};

/* Line + area chart. points: [{label, value, tip?}] */
Charts.line = (points, { max = 100, suffix = '%', alt = false, height = 250, width = 640 } = {}) => {
  const W = width; const H = height; const L = 38; const R = 18; const T = 16; const B = 48;
  const pw = W - L - R; const ph = H - T - B;
  const n = points.length;
  const x = (i) => (n === 1 ? L + pw / 2 : L + (pw * i) / (n - 1));
  const y = (v) => T + ph - clamp(v / max, 0, 1) * ph;
  let svg = `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Line chart">`;
  for (let g = 0; g <= 4; g++) {
    const val = (max / 4) * g; const gy = y(val);
    svg += `<line class="grid-line" x1="${L}" x2="${W - R}" y1="${gy}" y2="${gy}"/><text class="axis-text" x="${L - 8}" y="${gy + 4}" text-anchor="end">${Math.round(val)}</text>`;
  }
  let d = `M ${x(0)} ${y(points[0].value)}`;
  for (let i = 1; i < n; i++) {
    const mid = (x(i - 1) + x(i)) / 2;
    d += ` C ${mid} ${y(points[i - 1].value)}, ${mid} ${y(points[i].value)}, ${x(i)} ${y(points[i].value)}`;
  }
  if (n > 1) {
    svg += `<path class="line-area" d="${d} L ${x(n - 1)} ${T + ph} L ${x(0)} ${T + ph} Z"/>`;
    svg += `<path class="line-path ${alt ? 'alt' : ''}" pathLength="1" d="${d}"/>`;
  }
  const step = Math.ceil(n / 8);
  points.forEach((p, i) => {
    svg += `<circle class="line-dot ${alt ? 'alt' : ''}" style="--i:${i}" cx="${x(i)}" cy="${y(p.value)}" r="5" data-tip="${esc(p.tip || `${p.label}: ${Number(p.value).toFixed(1)}${suffix}`)}"/>`;
    if (i % step === 0 || i === n - 1) {
      svg += `<text class="axis-text" x="${x(i)}" y="${H - (p.sub ? 22 : 16)}" text-anchor="middle">${esc(cut(p.label, 14))}</text>`;
      if (p.sub) svg += `<text class="axis-text" x="${x(i)}" y="${H - 8}" text-anchor="middle" style="opacity:.75">${esc(cut(p.sub, 14))}</text>`;
    }
  });
  return svg + '</svg></div>';
};

/* Donut. segments: [{label, value, color}] */
Charts.donut = (segments, { center = '', caption = '' } = {}) => {
  const total = segments.reduce((a, s) => a + s.value, 0);
  let circles = '<circle class="track" cx="20" cy="20" r="16"/>'; let cum = 0;
  if (total > 0) {
    segments.forEach((s) => {
      if (s.value <= 0) return;
      const share = s.value * 100 / total;
      circles += `<circle cx="20" cy="20" r="16" pathLength="100" style="stroke:${s.color}" stroke-dasharray="0 100" stroke-dashoffset="${-cum}" data-dash="${share.toFixed(3)} ${(100 - share).toFixed(3)}" data-tip="${esc(`${s.label}: ${s.value} (${share.toFixed(1)}%)`)}"/>`;
      cum += share;
    });
  }
  const legend = segments.map((s) => `<div><i style="background:${s.color}"></i>${esc(s.label)}<b>${s.value}</b></div>`).join('');
  return `<div class="donut-wrap chart"><div class="donut"><svg viewBox="0 0 40 40" role="img" aria-label="Donut chart">${circles}</svg>
    <div class="donut-center"><b>${esc(center)}</b><span>${esc(caption)}</span></div></div><div class="legend">${legend}</div></div>`;
};
