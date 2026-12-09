/* =======================================================
   SISTEMA OS — Dashboard Module
   Sprint 1.2 — Painel Executivo Premium
   ======================================================= */

import { STATUS, normalizeStatus, STATUS_META } from './status.js';
import { SLAEngine, SLA_STATUS } from './sla.js';
import { columnChart, barList, stackedBars } from './charts.js';
import { requireAuth, fazerLogout, getUsuarioAtual } from './auth.js';
import { initUI, showToast, renderSidebarUser, applyRoleVisibility, hideLoader } from './ui.js';
import {
  formatRelativeTime, formatDate, agruparPorMes,
  calcularTempoMedio, isToday, getStatusConfig, getInitials,
  getAvatarColor, escapeHtml, exportarExcel, prepararDadosExcel,
  calcularSLA, renderStatusBadge, renderPriorityBadge
} from './utils.js';
import { database } from './firebase.js';
import { ref, onValue, query, orderByChild, equalTo } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js';

// ── Init ──
initUI();
requireAuth(['admin', 'tecnico', 'usuario'], (user) => {
  renderSidebarUser(user);
  applyRoleVisibility(user.role);
  setupPage(user);
  hideLoader();
});

let chartMonths = 6;
let allOrdens   = [];
let allTecnicos = {};

// ── Setup page ──
function setupPage(user) {
  listenOrdens(user);
  listenTecnicos();
  setupExportButton(user);
  setupPeriodButtons();
  setupMoreArea();
  renderGreeting(user);
  updateLastUpdateTime();
  setInterval(updateLastUpdateTime, 60_000);
}

// ── Listen: Ordens de Serviço ──
function listenOrdens(user) {
  let ordensRef = ref(database, 'ordensServico');
  
  if (user.role === 'tecnico') {
    // Para técnicos, o Firebase Rules exige a query explicitamente para permitir leitura
    ordensRef = query(ref(database, 'ordensServico'), orderByChild('tecUid'), equalTo(user.uid));
  }
  
  onValue(ordensRef, (snap) => {
    const raw = snap.val() || {};
    let ordens = Object.entries(raw).map(([id, os]) => normalizeStatus({ id, ...os }));

    // Fallback de compatibilidade (tecUid vs tecId)
    if (user.role === 'tecnico' && user.tecId) {
      ordens = ordens.filter(os => os.tecUid === user.uid || os.tecId === user.tecId);
    }

    allOrdens = ordens;
    renderKPIs(ordens);
    renderAlerts(ordens);
    renderActivity(ordens);
    renderCharts();
  });
}

// ── Listen: Técnicos ──
function listenTecnicos() {
  const tecRef = ref(database, 'tecnicos');
  onValue(tecRef, (snap) => {
    allTecnicos = snap.val() || {};
    if (chartsVisible()) renderTecLoad(allOrdens);
  });
}

// ── Grupos de status ──
const ATIVOS     = [STATUS.ABERTA, STATUS.ATRIBUIDA, STATUS.ANDAMENTO, STATUS.AGUARDANDO_ASSINATURA];
const CONCLUIDOS = [STATUS.AGUARDANDO_ASSINATURA, STATUS.FINALIZADA, STATUS.FECHADA];
const DAY = 86_400_000;

const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const fmtN = n => Number(n || 0).toLocaleString('pt-BR');
const osNum = os => `#${String(os.numero || '').padStart(5, '0')}`;
const isAtivo = os => ATIVOS.includes(os.status);
// Serviço concluído pelo técnico (o horário de término é gravado ao pedir a assinatura)
const isConcluido = os => CONCLUIDOS.includes(os.status) && os.finalizadoEm;

function horas(ms) {
  const h = ms / 3_600_000;
  if (h < 1) return { v: Math.max(1, Math.round(h * 60)), u: 'min' };
  if (h < 48) return { v: h < 10 ? h.toFixed(1).replace('.', ',') : Math.round(h), u: 'h' };
  return { v: (h / 24).toFixed(1).replace('.', ','), u: 'd' };
}

// ── Saudação (nome do usuário logado) ──
function renderGreeting(user) {
  const el = document.getElementById('dash-greet');
  if (!el) return;
  const h = new Date().getHours();
  const periodo = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const nome = (user?.nome || '').trim().split(/\s+/)[0];
  el.textContent = nome ? `${periodo}, ${nome}` : periodo;
}

// ── Gráficos: no celular ficam numa área recolhida e só são desenhados quando abertos ──
const desktopMq = window.matchMedia('(min-width: 641px)');
let moreOpen = false;
function chartsVisible() { return desktopMq.matches || moreOpen; }

function renderCharts() {
  if (!chartsVisible()) return;
  renderChartMensal(allOrdens);
  renderChartStatus(allOrdens);
  renderTecLoad(allOrdens);
  renderRanking(allOrdens);
}

function setupMoreArea() {
  const btn = document.getElementById('dash-more-toggle');
  const area = document.getElementById('dash-more');
  if (!btn || !area) return;
  btn.addEventListener('click', () => {
    moreOpen = !moreOpen;
    area.classList.toggle('is-open', moreOpen);
    btn.setAttribute('aria-expanded', String(moreOpen));
    btn.querySelector('span').textContent = moreOpen ? 'Ocultar indicadores e gráficos' : 'Ver indicadores e gráficos';
    renderCharts();
  });
  desktopMq.addEventListener('change', renderCharts);
}

function mesmoMes(d, ref) { return d.getMonth() === ref.getMonth() && d.getFullYear() === ref.getFullYear(); }

// ── Indicadores ──
function renderKPIs(ordens) {
  const now = new Date();
  const ativos = ordens.filter(isAtivo);
  const semTec = ativos.filter(os => !os.tecUid && !os.tecId).length;
  const andamento = ordens.filter(os => os.status === STATUS.ANDAMENTO).length;
  const aguardAss = ordens.filter(os => os.status === STATUS.AGUARDANDO_ASSINATURA).length;
  const atrasadas = ativos.filter(os => os.status !== STATUS.AGUARDANDO_ASSINATURA && SLAEngine.calculate(os).status === SLA_STATUS.OVERDUE).length;

  const concl = ordens.filter(isConcluido);
  const prevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const conclMes  = concl.filter(os => mesmoMes(new Date(os.finalizadoEm), now)).length;
  const conclPrev = concl.filter(os => mesmoMes(new Date(os.finalizadoEm), prevMonth)).length;
  const delta = conclMes - conclPrev;

  // SLA e tempo médio: serviços concluídos nos últimos 30 dias
  const rec = concl.filter(os => now - new Date(os.finalizadoEm) <= 30 * DAY && os.criadoEm);
  const noPrazo = rec.filter(os => new Date(os.finalizadoEm) <= new Date(SLAEngine.calculate(os).dueAt)).length;
  const slaPct = rec.length ? Math.round(noPrazo / rec.length * 100) : null;
  const mttr = rec.length ? horas(rec.reduce((s, os) => s + (new Date(os.finalizadoEm) - new Date(os.criadoEm)), 0) / rec.length) : null;

  // Badge do menu
  const abertas = ordens.filter(os => os.status === STATUS.ABERTA).length;
  const navBadge = document.getElementById('nav-os-badge');
  if (navBadge) {
    navBadge.textContent = abertas;
    navBadge.classList.toggle('hidden', abertas === 0);
  }

  const sub = document.getElementById('dash-subtitle');
  if (sub) sub.textContent = `${fmtN(ordens.length)} ordens de serviço · atualizado às ${now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;

  const primary = [
    { label: 'Backlog', value: fmtN(ativos.length), foot: semTec ? `${semTec} sem técnico` : 'Todas atribuídas', link: 'os.html?filter=aberta' },
    { label: 'Em andamento', value: fmtN(andamento), foot: `${aguardAss} aguardando assinatura`, link: 'os.html?filter=andamento' },
    { label: 'Atrasadas', value: fmtN(atrasadas), foot: ativos.length ? `${Math.round(atrasadas / ativos.length * 100)}% do backlog` : 'Sem backlog', alert: atrasadas > 0, link: 'os.html' },
    { label: 'Concluídas no mês', value: fmtN(conclMes),
      foot: delta === 0 ? 'Igual ao mês anterior' : `<span class="${delta > 0 ? 'up' : 'down'}">${delta > 0 ? '+' : '−'}${Math.abs(delta)}</span> vs. mês anterior` },
  ];
  const secondary = [
    { label: 'SLA cumprido', value: slaPct == null ? '—' : `${slaPct}<small>%</small>`,
      foot: rec.length ? `${noPrazo} de ${rec.length} no prazo · 30 dias` : 'Sem dados em 30 dias', meter: slaPct },
    { label: 'Tempo de atendimento', value: mttr ? `${mttr.v}<small>${mttr.u}</small>` : '—',
      foot: rec.length ? `Média de 30 dias` : 'Sem dados em 30 dias' },
  ];

  const tile = k => {
    const tag = k.link ? 'a' : 'div';
    return `<${tag} class="kpi${k.alert ? ' is-alert' : ''}" ${k.link ? `href="${k.link}"` : ''}>
      <div class="kpi-label" title="${k.label}">${k.label}</div>
      <div class="kpi-value tabular">${k.value}</div>
      ${k.meter != null ? `<div class="kpi-meter"><span style="width:${k.meter}%"></span></div>` : ''}
      <div class="kpi-foot">${k.foot}</div>
    </${tag}>`;
  };
  const grid = document.getElementById('kpi-grid');
  if (grid) grid.innerHTML = primary.map(tile).join('');
  const grid2 = document.getElementById('kpi-secondary');
  if (grid2) grid2.innerHTML = secondary.map(tile).join('');
}

// ── Abertas × concluídas por mês ──
function renderChartMensal(ordens) {
  const box = document.getElementById('chart-mensal');
  if (!box) return;
  const now = new Date();
  const months = [];
  for (let i = chartMonths - 1; i >= 0; i--) months.push(new Date(now.getFullYear(), now.getMonth() - i, 1));
  const key = d => `${d.getFullYear()}-${d.getMonth()}`;
  const idx = Object.fromEntries(months.map((d, i) => [key(d), i]));
  const abertas = months.map(() => 0), concl = months.map(() => 0);
  ordens.forEach(os => {
    const c = new Date(os.criadoEm);
    if (!isNaN(c) && idx[key(c)] != null) abertas[idx[key(c)]]++;
    if (isConcluido(os)) {
      const f = new Date(os.finalizadoEm);
      if (!isNaN(f) && idx[key(f)] != null) concl[idx[key(f)]]++;
    }
  });
  const short = d => d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
  columnChart(box, {
    categories: months.map(d => (d.getMonth() === 0 || chartMonths <= 6 && d === months[0]) ? `${short(d)} ${String(d.getFullYear()).slice(2)}` : short(d)),
    fullLabels: months.map(d => d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })),
    series: [
      { name: 'Abertas', color: css('--chart-s1'), values: abertas },
      { name: 'Concluídas', color: css('--chart-s2'), values: concl },
    ],
    height: box.clientWidth < 480 ? 190 : 250,
  });
}

function setupPeriodButtons() {
  document.querySelectorAll('.chart-period-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.chart-period-btn').forEach(b => b.classList.toggle('active', b === btn));
      chartMonths = parseInt(btn.dataset.period, 10);
      renderChartMensal(allOrdens);
    });
  });
}

// ── OS por status ──
const STATUS_ORDER = [
  [STATUS.ABERTA, '--st-aberta'], [STATUS.ATRIBUIDA, '--st-atribuida'], [STATUS.ANDAMENTO, '--st-andamento'],
  [STATUS.AGUARDANDO_ASSINATURA, '--st-aguardando'], [STATUS.FINALIZADA, '--st-finalizada'],
  [STATUS.FECHADA, '--st-fechada'], [STATUS.CANCELADA, '--st-cancelada'],
];
function renderChartStatus(ordens) {
  const box = document.getElementById('chart-status');
  if (!box) return;
  const total = ordens.length;
  const lbl = document.getElementById('total-os-label');
  if (lbl) lbl.textContent = `${fmtN(total)} OS no total`;
  const filterOf = { [STATUS.ATRIBUIDA]: null, [STATUS.AGUARDANDO_ASSINATURA]: null, [STATUS.FECHADA]: 'finalizada' };
  barList(box, STATUS_ORDER.map(([st, color]) => ({
    label: STATUS_META[st]?.label || st,
    value: ordens.filter(os => os.status === st).length,
    color: css(color), dot: true,
    href: (st in filterOf) ? (filterOf[st] ? `os.html?filter=${filterOf[st]}` : null) : `os.html?filter=${st}`,
  })), { total, showPct: true, emptyText: 'Nenhuma OS registrada.' });
}

// ── Carga por técnico (backlog empilhado por status) ──
function renderTecLoad(ordens) {
  const box = document.getElementById('chart-tecnicos');
  if (!box) return;
  const keys = [
    { key: STATUS.ATRIBUIDA, name: 'Na fila', color: css('--st-aberta') },
    { key: STATUS.ANDAMENTO, name: 'Em andamento', color: css('--st-andamento') },
    { key: STATUS.AGUARDANDO_ASSINATURA, name: 'Aguard. assinatura', color: css('--st-aguardando') },
  ];
  const map = {};
  Object.entries(allTecnicos).forEach(([id, t]) => {
    if (t && t.ativo !== false) map[t.uid || id] = { label: t.nome || 'Técnico', values: {} };
  });
  let semTec = 0;
  ordens.filter(isAtivo).forEach(os => {
    const k = os.tecUid || os.tecId;
    if (!k) { semTec++; return; }
    if (!map[k]) map[k] = { label: os.tecNome || 'Técnico', values: {} };
    const st = os.status === STATUS.ABERTA ? STATUS.ATRIBUIDA : os.status;
    map[k].values[st] = (map[k].values[st] || 0) + 1;
  });
  const rows = Object.values(map)
    .map(r => ({ ...r, t: Object.values(r.values).reduce((a, b) => a + b, 0) }))
    .sort((a, b) => b.t - a.t || a.label.localeCompare(b.label))
    .slice(0, 8);
  const sub = document.getElementById('tec-sub');
  if (sub) sub.textContent = semTec ? `OS em aberto por técnico · ${semTec} ainda sem técnico` : 'OS em aberto atribuídas a cada técnico';
  stackedBars(box, keys, rows, { emptyText: 'Nenhum técnico cadastrado.' });
}

// ── Categorias (90 dias) ──
function renderRanking(ordens) {
  const box = document.getElementById('chart-categorias');
  if (!box) return;
  const since = Date.now() - 90 * DAY;
  const freq = {};
  ordens.filter(os => os.status !== STATUS.CANCELADA && new Date(os.criadoEm).getTime() >= since).forEach(os => {
    const cat = os.categoria || 'Sem categoria';
    freq[cat] = (freq[cat] || 0) + 1;
  });
  let ranked = Object.entries(freq).sort((a, b) => b[1] - a[1]);
  if (ranked.length > 7) {
    const rest = ranked.slice(6).reduce((s, [, n]) => s + n, 0);
    ranked = [...ranked.slice(0, 6), ['Outras', rest]];
  }
  const color = css('--accent');
  barList(box, ranked.map(([label, value]) => ({ label, value, color })), { showPct: true, emptyText: 'Nenhuma OS nos últimos 90 dias.' });
}

// ── Requer atenção: atrasadas + alta prioridade ──
function renderAlerts(ordens) {
  const box = document.getElementById('dash-alerts-grid');
  if (!box) return;
  const ativos = ordens.filter(os => isAtivo(os) && os.status !== STATUS.AGUARDANDO_ASSINATURA);
  const withSla = ativos.map(os => ({ os, sla: SLAEngine.calculate(os) }));
  const atrasadas = withSla.filter(x => x.sla.status === SLA_STATUS.OVERDUE).sort((a, b) => a.sla.remainingHours - b.sla.remainingHours);
  const alta = withSla.filter(x => x.sla.status !== SLA_STATUS.OVERDUE && x.os.prioridade === 'alta')
    .sort((a, b) => a.sla.remainingHours - b.sla.remainingHours);
  const sub = document.getElementById('attention-sub');
  if (sub) sub.textContent = `${atrasadas.length} atrasada${atrasadas.length !== 1 ? 's' : ''} · ${alta.length} de alta prioridade no prazo`;
  const total = atrasadas.length + alta.length;
  const link = document.getElementById('attention-link');
  if (link) link.textContent = total ? `Ver todas (${total})` : 'Ver todas';

  const rows = [...atrasadas, ...alta].slice(0, 8);
  if (!rows.length) {
    box.innerHTML = `<div class="att-empty">Nenhuma OS atrasada ou de alta prioridade em aberto.</div>`;
    return;
  }
  box.innerHTML = `<div class="table-scroll"><table class="att-table">
    <thead><tr><th>OS</th><th>Título</th><th class="hide-sm">Técnico</th><th class="hide-sm">Prioridade</th><th>Prazo</th></tr></thead>
    <tbody>${rows.map(({ os, sla }) => `
      <tr onclick="location.href='os.html?id=${encodeURIComponent(os.id)}'">
        <td><span class="os-num">${osNum(os)}</span></td>
        <td><div class="os-title" title="${escapeHtml(os.titulo || '')}">${escapeHtml(os.titulo || 'Sem título')}</div></td>
        <td class="hide-sm">${os.tecNome ? escapeHtml(os.tecNome) : '<span class="os-unassigned">Sem técnico</span>'}</td>
        <td class="hide-sm">${renderPriorityBadge(os.prioridade || 'media')}</td>
        <td>${SLAEngine.renderTableBadge(os)}</td>
      </tr>`).join('')}
    </tbody></table></div>`;
}

// ── Últimas atualizações ──
function renderActivity(ordens) {
  const list = document.getElementById('activity-list');
  const countEl = document.getElementById('activity-count');
  if (!list) return;
  const sorted = [...ordens]
    .sort((a, b) => new Date(b.atualizadoEm || b.criadoEm) - new Date(a.atualizadoEm || a.criadoEm))
    .slice(0, 7);
  if (countEl) countEl.textContent = 'Atualizadas por último';
  if (!sorted.length) {
    list.innerHTML = `<div class="att-empty" style="border-top:0;margin-top:0">Nenhuma ordem de serviço registrada ainda.</div>`;
    return;
  }
  list.innerHTML = sorted.map(os => `
    <a class="activity-row" href="os.html?id=${encodeURIComponent(os.id)}">
      <div class="activity-title"><span class="os-num">${osNum(os)}</span>${escapeHtml(os.titulo || 'Sem título')}</div>
      <div class="activity-time">${formatRelativeTime(os.atualizadoEm || os.criadoEm)}</div>
      <div class="activity-meta">${renderStatusBadge(os.status)}${os.tecNome ? `<span>${escapeHtml(os.tecNome)}</span>` : ''}</div>
    </a>`).join('');
}

// ── Export Button ──
function setupExportButton(user) {
  const btn = document.getElementById('btn-export-excel');
  if (!btn || user.role === 'usuario') {
    if (btn) btn.classList.add('hidden');
    return;
  }
  btn.addEventListener('click', async () => {
    if (allOrdens.length === 0) { showToast('Nenhum dado para exportar.', 'warning'); return; }
    try {
      btn.disabled = true;
      await exportarExcel(prepararDadosExcel(allOrdens, allTecnicos), 'ordens_servico');
      showToast('Excel exportado com sucesso!', 'success');
    } catch { showToast('Erro ao exportar. Tente novamente.', 'error'); }
    finally { btn.disabled = false; }
  });
}

// ── Last Update Label ──
function updateLastUpdateTime() {
  const el = document.getElementById('last-update');
  if (el) el.textContent = `Atualizado às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
}
