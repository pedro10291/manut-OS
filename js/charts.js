/* =======================================================
   manutOS — Gráficos (SVG/HTML, sem dependências)

   Regras seguidas em todos os gráficos:
   - barras finas (máx. 24px), ponta arredondada de 4px e base reta;
   - grade em linha fina e sólida, eixos discretos;
   - texto sempre na cor do texto, nunca na cor da série;
   - legenda quando há 2+ séries; tooltip ao passar o mouse/tocar;
   - cores por entidade (status, série), nunca pela posição.
   ======================================================= */

const NS = 'http://www.w3.org/2000/svg';
const fmt = n => Number(n || 0).toLocaleString('pt-BR');

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ── Tooltip compartilhado ── */
let tipEl = null;
function tip() {
  if (!tipEl) {
    tipEl = document.createElement('div');
    tipEl.className = 'viz-tip';
    tipEl.setAttribute('role', 'tooltip');
    document.body.appendChild(tipEl);
  }
  return tipEl;
}
export function showTip(html, x, y) {
  const t = tip();
  t.innerHTML = html;
  t.style.display = 'block';
  const r = t.getBoundingClientRect();
  let left = x + 14, top = y - r.height - 10;
  if (left + r.width > window.innerWidth - 8) left = x - r.width - 14;
  if (top < 8) top = y + 16;
  t.style.left = `${Math.max(8, left)}px`;
  t.style.top = `${top}px`;
}
export function hideTip() { if (tipEl) tipEl.style.display = 'none'; }
window.addEventListener('scroll', hideTip, { passive: true });

function tipRow(color, label, value) {
  return `<div class="viz-tip-row"><span class="viz-key" style="background:${color}"></span><span>${esc(label)}</span><b>${value}</b></div>`;
}

/* ── Legenda ── */
export function legendHtml(items) {
  return `<div class="viz-legend">${items.map(i =>
    `<span class="viz-legend-item"><span class="viz-key" style="background:${i.color}"></span>${esc(i.name)}</span>`
  ).join('')}</div>`;
}

/* ── Escala "bonita" para o eixo Y ── */
function niceMax(v, ticks = 4) {
  if (v <= 0) return { max: ticks, step: 1 };
  const raw = v / ticks;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw && (s >= 1));
  const s = Math.max(1, step);
  return { max: Math.ceil(v / s) * s, step: s };
}

function el(tag, attrs = {}, parent) {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(n);
  return n;
}

/* Barra vertical com topo arredondado (4px) e base reta */
function colPath(x, y, w, h, r = 4) {
  if (h <= 0) return '';
  r = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

/* ══════════════════════════════════════════
   Colunas agrupadas (série temporal curta)
   opts: { categories: [..], series: [{ name, color, values: [] }], height }
   ══════════════════════════════════════════ */
export function columnChart(container, opts) {
  const draw = () => {
    const { categories, series, height = 240 } = opts;
    const width = container.clientWidth || 600;
    container.innerHTML = legendHtml(series);
    const svg = el('svg', { width, height, viewBox: `0 0 ${width} ${height}`, class: 'viz-svg', role: 'img',
      'aria-label': series.map(s => `${s.name}: ${s.values.join(', ')}`).join('; ') });
    container.appendChild(svg);

    const pad = { top: 10, right: 4, bottom: 26, left: 32 };
    const iw = width - pad.left - pad.right, ih = height - pad.top - pad.bottom;
    const maxV = Math.max(0, ...series.flatMap(s => s.values));
    const { max, step } = niceMax(maxV);
    const y = v => pad.top + ih - (v / max) * ih;

    // Grade + rótulos do eixo Y
    for (let v = 0; v <= max + 1e-9; v += step) {
      el('line', { x1: pad.left, x2: width - pad.right, y1: y(v), y2: y(v), class: v === 0 ? 'viz-base' : 'viz-grid' }, svg);
      const t = el('text', { x: pad.left - 8, y: y(v) + 4, 'text-anchor': 'end', class: 'viz-tick' }, svg);
      t.textContent = fmt(v);
    }

    const band = iw / categories.length;
    const gap = 2;
    const bw = Math.min(24, Math.max(6, (band * 0.6 - gap * (series.length - 1)) / series.length));
    const groupW = bw * series.length + gap * (series.length - 1);

    categories.forEach((cat, i) => {
      const gx = pad.left + band * i + (band - groupW) / 2;
      series.forEach((s, j) => {
        const v = s.values[i] || 0;
        const h = (v / max) * ih;
        const d = colPath(gx + j * (bw + gap), y(v), bw, h);
        if (d) el('path', { d, fill: s.color, class: 'viz-mark' }, svg);
      });
      const lbl = el('text', { x: pad.left + band * i + band / 2, y: height - 8, 'text-anchor': 'middle', class: 'viz-tick' }, svg);
      lbl.textContent = cat;

      // Área de interação: a faixa inteira da categoria
      const hit = el('rect', { x: pad.left + band * i, y: pad.top, width: band, height: ih, fill: 'transparent', class: 'viz-hit' }, svg);
      const html = `<div class="viz-tip-title">${esc(opts.fullLabels?.[i] || cat)}</div>` +
        series.map(s => tipRow(s.color, s.name, fmt(s.values[i]))).join('');
      const on = e => {
        svg.querySelectorAll('.viz-hover').forEach(n => n.remove());
        const hl = el('rect', { x: pad.left + band * i, y: pad.top, width: band, height: ih, class: 'viz-hover' });
        svg.insertBefore(hl, svg.firstChild);
        const p = e.touches ? e.touches[0] : e;
        showTip(html, p.clientX, p.clientY);
      };
      hit.addEventListener('mousemove', on);
      hit.addEventListener('touchstart', on, { passive: true });
      hit.addEventListener('mouseleave', () => { svg.querySelectorAll('.viz-hover').forEach(n => n.remove()); hideTip(); });
    });
  };
  draw();
  observe(container, draw);
}

/* ══════════════════════════════════════════
   Barras horizontais com rótulo (uma série por linha)
   rows: [{ label, value, color, note, href }]
   ══════════════════════════════════════════ */
export function barList(container, rows, { total, showPct = false, emptyText = 'Sem dados no período.' } = {}) {
  if (!rows.length || rows.every(r => !r.value)) {
    container.innerHTML = `<div class="viz-empty">${esc(emptyText)}</div>`;
    return;
  }
  const max = Math.max(...rows.map(r => r.value), 1);
  const sum = total ?? rows.reduce((s, r) => s + r.value, 0);
  container.innerHTML = `<div class="viz-bars">${rows.map((r, i) => {
    const pct = sum ? Math.round(r.value / sum * 100) : 0;
    const w = r.value ? Math.max(1.5, r.value / max * 100) : 0;
    const tag = r.href ? 'a' : 'div';
    return `<${tag} class="viz-bar-row" data-i="${i}" ${r.href ? `href="${r.href}"` : ''}>
        <span class="viz-bar-label">${r.dot ? `<span class="viz-key" style="background:${r.color}"></span>` : ''}${esc(r.label)}</span>
        <span class="viz-bar-track"><span class="viz-bar-fill" style="width:${w}%;background:${r.color}"></span></span>
        <span class="viz-bar-value">${fmt(r.value)}${showPct ? `<small>${pct}%</small>` : ''}</span>
      </${tag}>`;
  }).join('')}</div>`;
  container.querySelectorAll('.viz-bar-row').forEach(row => {
    const r = rows[+row.dataset.i];
    const pct = sum ? Math.round(r.value / sum * 100) : 0;
    row.addEventListener('mousemove', e => showTip(
      `<div class="viz-tip-title">${esc(r.label)}</div>` + tipRow(r.color, 'OS', `${fmt(r.value)} · ${pct}%`) +
      (r.note ? `<div class="viz-tip-note">${esc(r.note)}</div>` : ''), e.clientX, e.clientY));
    row.addEventListener('mouseleave', hideTip);
  });
}

/* ══════════════════════════════════════════
   Barras horizontais empilhadas (ex.: backlog por técnico)
   keys: [{ key, name, color }]
   rows: [{ label, values: { key: n } }]
   ══════════════════════════════════════════ */
export function stackedBars(container, keys, rows, { emptyText = 'Sem dados.' } = {}) {
  if (!rows.length) {
    container.innerHTML = legendHtml(keys) + `<div class="viz-empty">${esc(emptyText)}</div>`;
    return;
  }
  const totals = rows.map(r => keys.reduce((s, k) => s + (r.values[k.key] || 0), 0));
  const max = Math.max(...totals, 1);
  container.innerHTML = legendHtml(keys) + `<div class="viz-bars">${rows.map((r, i) => {
    const segs = keys.filter(k => r.values[k.key]).map(k =>
      `<span class="viz-seg" data-k="${k.key}" style="flex:${r.values[k.key]} 0 0;background:${k.color}"></span>`).join('');
    return `<div class="viz-bar-row" data-i="${i}">
        <span class="viz-bar-label">${esc(r.label)}</span>
        <span class="viz-bar-track"><span class="viz-stack" style="width:${totals[i] / max * 100}%">${segs}</span></span>
        <span class="viz-bar-value">${fmt(totals[i])}</span>
      </div>`;
  }).join('')}</div>`;
  container.querySelectorAll('.viz-bar-row').forEach(row => {
    const i = +row.dataset.i, r = rows[i];
    row.addEventListener('mousemove', e => showTip(
      `<div class="viz-tip-title">${esc(r.label)}</div>` +
      keys.map(k => tipRow(k.color, k.name, fmt(r.values[k.key] || 0))).join('') +
      `<div class="viz-tip-total"><span>Total</span><b>${fmt(totals[i])}</b></div>`, e.clientX, e.clientY));
    row.addEventListener('mouseleave', hideTip);
  });
}

/* Redesenha quando a largura do contêiner muda */
const observed = new WeakMap();
function observe(container, draw) {
  if (!('ResizeObserver' in window)) return;
  const prev = observed.get(container);
  if (prev) prev.disconnect();
  let w = container.clientWidth, raf;
  const ro = new ResizeObserver(() => {
    if (Math.abs(container.clientWidth - w) < 2) return;
    w = container.clientWidth;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(draw);
  });
  ro.observe(container);
  observed.set(container, ro);
}
