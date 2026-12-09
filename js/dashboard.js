/* =======================================================
   SISTEMA OS — Dashboard Module
   Sprint 1.2 — Painel Executivo Premium
   ======================================================= */

import { STATUS, normalizeStatus } from './status.js';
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

let chartMensal = null;
let chartStatus = null;
let allOrdens   = [];
let allTecnicos = {};

// ── Setup page ──
function setupPage(user) {
  listenOrdens(user);
  listenTecnicos();
  setupExportButton(user);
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
    renderKPIs(ordens, user);
    renderAlerts(ordens);
    renderChartMensal(ordens);
    renderChartStatus(ordens);
    renderActivity(ordens);
    renderRanking(ordens);
  });
}

// ── Listen: Técnicos ──
function listenTecnicos() {
  const tecRef = ref(database, 'tecnicos');
  onValue(tecRef, (snap) => {
    allTecnicos = snap.val() || {};
    renderTecOnline();
  });
}

// ── KPIs ──
function renderKPIs(ordens, user) {
  const hoje       = ordens.filter(os => isToday(os.criadoEm));
  const abertas    = ordens.filter(os => os.status === STATUS.ABERTA).length;
  const andamento  = ordens.filter(os => os.status === STATUS.ANDAMENTO).length;
  const finalizadas= ordens.filter(os => os.status === STATUS.FINALIZADA || os.status === STATUS.FECHADA).length;
  const total      = ordens.length;
  const tempoMedio = calcularTempoMedio(ordens);
  const tecCount   = Object.keys(allTecnicos).length;

  // Atualiza badge da sidebar
  const navBadge = document.getElementById('nav-os-badge');
  if (navBadge) {
    if (abertas > 0) { navBadge.textContent = abertas; navBadge.classList.remove('hidden'); }
    else navBadge.classList.add('hidden');
  }

  // Taxa de resolução
  const taxa = total > 0 ? Math.round((finalizadas / total) * 100) : 0;

  const kpiData = [
    {
      icon: svgIcon('M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" /><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13'),
      value: abertas, label: 'OS Abertas',
      color: 'kpi-blue', link: 'os.html?filter=aberta'
    },
    {
      icon: svgIcon('M12 2v10l4 2" /><circle cx="12" cy="12" r="10'),
      value: andamento, label: 'Em Andamento',
      color: 'kpi-amber', link: 'os.html?filter=andamento'
    },
    {
      icon: svgIcon('M22 11.08V12a10 10 0 11-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01'),
      value: finalizadas, label: 'Finalizadas',
      color: 'kpi-green', link: 'os.html?filter=finalizada'
    },
    {
      icon: svgIcon('M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z'),
      value: hoje.length, label: 'Abertas Hoje',
      color: 'kpi-accent', link: 'os.html'
    },
    {
      icon: svgIcon('M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" /><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87" /><path d="M16 3.13a4 4 0 010 7.75'),
      value: tecCount, label: 'Técnicos',
      color: 'kpi-purple', link: 'usuarios.html'
    },
    {
      icon: svgIcon('M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z'),
      value: tempoMedio?.label || '—', label: 'Tempo Médio',
      color: 'kpi-red', raw: true
    }
  ];

  const grid = document.getElementById('kpi-grid');
  if (!grid) return;

  grid.innerHTML = kpiData.map(({ icon, value, label, color, link, raw }) => `
    ${link ? `<a href="${link}" class="kpi-card ${color}" style="text-decoration:none;">` : `<div class="kpi-card ${color}">`}
      <div class="kpi-card-bg"></div>
      <div class="kpi-top">
        <div class="kpi-icon-wrap">${icon}</div>
      </div>
      <div class="kpi-body">
        <div class="kpi-value">${raw ? value : Number(value).toLocaleString('pt-BR')}</div>
        <div class="kpi-label">${label}</div>
      </div>
    ${link ? '</a>' : '</div>'}
  `).join('');
}

// ── Alertas Operacionais: Urgentes e Atrasadas ──
function renderAlerts(ordens) {
  const container = document.getElementById('dash-alerts-grid');
  if (!container) return;

  const now = new Date();

  // OS Atrasadas: prazo vencido e status não finalizado/cancelado
  const atrasadas = ordens
    .filter(os =>
      os.prazo &&
      ![STATUS.FINALIZADA,STATUS.FECHADA,STATUS.CANCELADA].includes(os.status) &&
      new Date(os.prazo) < now
    )
    .sort((a, b) => new Date(a.prazo) - new Date(b.prazo))
    .slice(0, 5);

  // OS Urgentes: prioridade alta e status ativo (aberta ou andamento)
  const urgentes = ordens
    .filter(os =>
      os.prioridade === 'alta' &&
      [STATUS.ABERTA, STATUS.ANDAMENTO].includes(os.status)
    )
    .sort((a, b) => new Date(a.criadoEm) - new Date(b.criadoEm))
    .slice(0, 5);

  // Só exibe o bloco se houver pelo menos um dos dois
  if (atrasadas.length === 0 && urgentes.length === 0) {
    container.innerHTML = '';
    return;
  }

  container.innerHTML = `
    ${buildAlertCard({
      type: 'danger',
      title: 'OS Atrasadas',
      count: atrasadas.length,
      items: atrasadas,
      emptyMsg: 'Nenhuma OS atrasada',
      badgeLabel: os => {
        const dias = Math.ceil((now - new Date(os.prazo)) / 86_400_000);
        return `Atrasada ${dias}d`;
      },
      badgeClass: 'overdue',
      metaLabel: os => os.tecNome ? `Resp: ${escapeHtml(os.tecNome)}` : (os.setor ? escapeHtml(os.setor) : '—'),
      linkFilter: STATUS.ABERTA,
      svgPath: 'M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z'
    })}
    ${buildAlertCard({
      type: 'warning',
      title: 'Alta Prioridade',
      count: urgentes.length,
      items: urgentes,
      emptyMsg: 'Nenhuma OS urgente',
      badgeLabel: os => os.status === STATUS.ABERTA ? 'Aberta' : 'Andamento',
      badgeClass: 'urgent',
      metaLabel: os => os.tecNome ? `Resp: ${escapeHtml(os.tecNome)}` : (os.setor ? escapeHtml(os.setor) : '—'),
      linkFilter: STATUS.ABERTA,
      svgPath: 'M13 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V9l-7-7zm-1 13H8m4-4H8'
    })}
  `;
}

function buildAlertCard({ type, title, count, items, emptyMsg, badgeLabel, badgeClass, metaLabel, linkFilter, svgPath }) {
  const rows = items.length === 0
    ? `<div class="dash-alert-empty">
        <div class="dash-alert-empty-icon">${type === 'danger' ? '✅' : '👍'}</div>
        <p>${emptyMsg}</p>
       </div>`
    : items.map(os => `
        <a href="os.html?id=${os.id}" class="dash-alert-item">
          <span class="dash-alert-num">OS #${String(os.numero || '').padStart(5, '0')}</span>
          <span class="dash-alert-info">
            <span class="dash-alert-name">${escapeHtml(os.titulo || 'Sem título')}</span>
            <span class="dash-alert-meta">${metaLabel(os)}</span>
          </span>
          <span class="dash-alert-badge ${badgeClass}">${badgeLabel(os)}</span>
        </a>
      `).join('');

  return `
    <div class="dash-alert-card alert-${type}">
      <div class="dash-alert-header">
        <div class="dash-alert-title-wrap">
          <div class="dash-alert-icon">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="${svgPath}"/>
            </svg>
          </div>
          <span class="dash-alert-title">${title}</span>
          ${count > 0 ? `<span class="dash-alert-count">${count}</span>` : ''}
        </div>
        <a href="os.html?filter=${linkFilter}" class="dash-alert-link">
          Ver todas
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" width="12" height="12"><polyline points="9 18 15 12 9 6"/></svg>
        </a>
      </div>
      <div class="dash-alert-list">${rows}</div>
    </div>
  `;
}

// ── Chart.js — configuração para tema claro ──
function chartDefaults() {
  return {
    textColor: '#6b7280',
    gridColor: 'rgba(0,0,0,0.06)',
    bgCard:    '#ffffff'
  };
}

// ── Gráfico Mensal ──
function renderChartMensal(ordens, months = 6) {
  const canvas = document.getElementById('chart-mensal');
  if (!canvas) return;

  const data = agruparPorMes(ordens, months);
  const { textColor, gridColor } = chartDefaults();

  const cfg = {
    type: 'bar',
    data: {
      labels: data.map(d => d.label),
      datasets: [
        {
          label: 'Abertas',
          data: data.map(d => d.abertas),
          backgroundColor: 'rgba(2,132,199,0.12)',
          borderColor: '#0284c7',
          borderWidth: 1.5,
          borderRadius: 5,
          borderSkipped: false,
        },
        {
          label: 'Finalizadas',
          data: data.map(d => d.finalizadas),
          backgroundColor: 'rgba(22,163,74,0.12)',
          borderColor: '#16a34a',
          borderWidth: 1.5,
          borderRadius: 5,
          borderSkipped: false,
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          labels: {
            color: textColor,
            font: { family: 'Inter', size: 12, weight: '500' },
            boxWidth: 10, boxHeight: 10, borderRadius: 3, useBorderRadius: true
          }
        },
        tooltip: {
          mode: 'index', intersect: false,
          backgroundColor: '#fff', borderColor: 'rgba(0,0,0,0.09)',
          borderWidth: 1, titleColor: '#111827', bodyColor: '#6b7280',
          padding: 10,
          titleFont: { family: 'Inter', weight: '700', size: 12 },
          bodyFont: { family: 'Inter', size: 12 }
        }
      },
      scales: {
        x: {
          grid: { color: gridColor, drawBorder: false },
          ticks: { color: textColor, font: { family: 'Inter', size: 11 } }
        },
        y: {
          grid: { color: gridColor, drawBorder: false },
          ticks: { color: textColor, precision: 0, font: { family: 'Inter', size: 11 } },
          beginAtZero: true
        }
      }
    }
  };

  if (chartMensal) { chartMensal.destroy(); }
  chartMensal = new Chart(canvas, cfg);

  // Botões de período
  document.querySelectorAll('.chart-period-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.chart-period-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderChartMensal(allOrdens, parseInt(btn.dataset.period));
    });
  });
}

// ── Gráfico Donut por Status ──
function renderChartStatus(ordens) {
  const canvas   = document.getElementById('chart-status');
  const legend   = document.getElementById('status-legend');
  const totalLabel = document.getElementById('total-os-label');
  if (!canvas) return;

  const counts = {
    aberta:     ordens.filter(o => o.status === STATUS.ABERTA).length,
    andamento:  ordens.filter(o => o.status === STATUS.ANDAMENTO).length,
    finalizada: ordens.filter(o => o.status === STATUS.FINALIZADA || o.status === STATUS.FECHADA).length,
    cancelada:  ordens.filter(o => o.status === STATUS.CANCELADA).length,
    aguardando: ordens.filter(o => o.status === STATUS.AGUARDANDO).length,
  };

  const total = Object.values(counts).reduce((s, v) => s + v, 0);
  if (totalLabel) totalLabel.textContent = `${total} OS no total`;

  const statusItems = [
    { key: STATUS.ABERTA,     label: 'Abertas',     color: '#0284c7' },
    { key: STATUS.ANDAMENTO,  label: 'Andamento',   color: '#d97706' },
    { key: STATUS.FINALIZADA, label: 'Finalizadas', color: '#16a34a' },
    { key: STATUS.CANCELADA,  label: 'Canceladas',  color: '#dc2626' },
    { key: STATUS.AGUARDANDO, label: 'Aguardando',  color: '#7c3aed' },
  ].filter(s => counts[s.key] > 0);

  if (legend) {
    if (statusItems.length === 0) {
      legend.innerHTML = `<p style="font-size:12px;color:var(--text-muted);">Nenhum dado</p>`;
    } else {
      legend.innerHTML = statusItems.map(s => `
        <div class="legend-item">
          <div class="legend-dot" style="background:${s.color};"></div>
          <span>${s.label}</span>
          <span class="legend-val">${counts[s.key]}</span>
          <span class="legend-pct">${total ? Math.round(counts[s.key] / total * 100) : 0}%</span>
        </div>
      `).join('');
    }
  }

  if (chartStatus) chartStatus.destroy();

  if (statusItems.length === 0) {
    // Donut vazio
    chartStatus = new Chart(canvas, {
      type: 'doughnut',
      data: { datasets: [{ data: [1], backgroundColor: ['#e5e7eb'], borderWidth: 0 }] },
      options: { responsive: true, maintainAspectRatio: true, cutout: '65%', plugins: { legend: { display: false }, tooltip: { enabled: false } } }
    });
    return;
  }

  chartStatus = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels: statusItems.map(s => s.label),
      datasets: [{
        data: statusItems.map(s => counts[s.key]),
        backgroundColor: statusItems.map(s => s.color + '22'),
        borderColor: statusItems.map(s => s.color),
        borderWidth: 2, hoverOffset: 5
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: true,
      cutout: '68%',
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#fff', borderColor: 'rgba(0,0,0,0.09)', borderWidth: 1,
          titleColor: '#111827', bodyColor: '#6b7280', padding: 10,
          titleFont: { family: 'Inter', weight: '700', size: 12 },
          bodyFont: { family: 'Inter', size: 12 },
          callbacks: { label: ctx => ` ${ctx.label}: ${ctx.parsed} (${Math.round(ctx.parsed / total * 100)}%)` }
        }
      }
    }
  });
}

// ── Activity Feed ──
function renderActivity(ordens) {
  const list    = document.getElementById('activity-list');
  const countEl = document.getElementById('activity-count');
  if (!list) return;

  const sorted = [...ordens]
    .sort((a, b) => new Date(b.atualizadoEm || b.criadoEm) - new Date(a.atualizadoEm || a.criadoEm))
    .slice(0, 10);

  if (countEl) countEl.textContent = `${sorted.length} recentes`;

  if (sorted.length === 0) {
    list.innerHTML = emptyState('📋', 'Nenhuma OS', 'Nenhuma ordem de serviço registrada ainda.');
    return;
  }

  const statusIcon = {
    aberta:     { bg: '#e0f2fe', icon: '📄' },
    andamento:  { bg: '#fef3c7', icon: '⚙️' },
    finalizada: { bg: '#dcfce7', icon: '✅' },
    cancelada:  { bg: '#fee2e2', icon: '✕'  },
    aguardando: { bg: '#ede9fe', icon: '⏳' },
  };

  list.innerHTML = sorted.map(os => {
    const cfg  = statusIcon[os.status] || statusIcon.aberta;
    const date = os.atualizadoEm || os.criadoEm;
    return `
      <div class="activity-item">
        <div class="activity-icon" style="background:${cfg.bg};">${cfg.icon}</div>
        <div class="activity-content">
          <div class="activity-text">
            <span class="activity-os-num">OS #${String(os.numero || '').padStart(5, '0')}</span>
            — ${escapeHtml(os.titulo || 'Sem título')}
          </div>
          <div class="activity-time">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            ${formatRelativeTime(date)}
            ${os.tecNome ? `· <strong>${escapeHtml(os.tecNome)}</strong>` : ''}
          </div>
        </div>
        <a href="os.html?id=${os.id}" class="btn btn-sm btn-ghost" style="flex-shrink:0;">Ver</a>
      </div>
    `;
  }).join('');
}

// ── Técnicos ──
function renderTecOnline() {
  const list    = document.getElementById('tec-online-list');
  const countEl = document.getElementById('online-count');
  if (!list) return;

  const tecs = Object.entries(allTecnicos).map(([id, t]) => ({ id, ...t }));
  if (countEl) countEl.textContent = `${tecs.length} técnico${tecs.length !== 1 ? 's' : ''}`;

  if (tecs.length === 0) {
    list.innerHTML = `<p style="font-size:12px;color:var(--text-muted);text-align:center;padding:10px 0;">Nenhum técnico cadastrado</p>`;
    return;
  }

  // Contagem de OS ativas por técnico
  const osPerTec = {};
  allOrdens.forEach(os => {
    if (os.tecId && [STATUS.ABERTA, STATUS.ANDAMENTO].includes(os.status)) {
      osPerTec[os.tecId] = (osPerTec[os.tecId] || 0) + 1;
    }
  });

  // Ordena: quem tem mais OS ativas aparece primeiro
  tecs.sort((a, b) => (osPerTec[b.id] || 0) - (osPerTec[a.id] || 0));

  list.innerHTML = tecs.map(t => {
    const initials = getInitials(t.nome);
    const color    = getAvatarColor(t.nome || t.id);
    const count    = osPerTec[t.id] || 0;
    return `
      <div class="tec-online-item">
        <div class="avatar avatar-sm ${color}">${initials}</div>
        <div class="tec-online-info">
          <div class="tec-online-name">${escapeHtml(t.nome)}</div>
          <div class="tec-online-status">${count > 0 ? `${count} OS ativa${count !== 1 ? 's' : ''}` : 'Sem OS ativas'}</div>
        </div>
        ${count > 0 ? `<span class="tec-online-count">${count}</span>` : ''}
      </div>
    `;
  }).join('');
}

// ── Ranking de Categorias ──
function renderRanking(ordens) {
  const list = document.getElementById('rank-list');
  if (!list) return;

  const freq = {};
  ordens.filter(os => os.status !== STATUS.CANCELADA).forEach(os => {
    const cat = os.categoria || 'Sem categoria';
    freq[cat] = (freq[cat] || 0) + 1;
  });

  const ranked = Object.entries(freq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);

  if (ranked.length === 0) {
    list.innerHTML = `<p style="font-size:12px;color:var(--text-muted);text-align:center;padding:10px 0;">Nenhum dado disponível</p>`;
    return;
  }

  const max = ranked[0][1];
  list.innerHTML = ranked.map(([cat, count], i) => `
    <div class="rank-item">
      <div class="rank-num">${i + 1}</div>
      <div class="rank-label">${escapeHtml(cat)}</div>
      <div class="rank-bar-wrap">
        <div class="rank-bar">
          <div class="rank-bar-fill" style="width:${Math.round(count / max * 100)}%"></div>
        </div>
      </div>
      <div class="rank-count">${count}</div>
    </div>
  `).join('');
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

// ── Helpers ──
function svgIcon(path) {
  return `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="${path}"/></svg>`;
}

function emptyState(icon, title, desc) {
  return `
    <div class="dash-empty" style="padding:40px 0;">
      <div class="dash-empty-icon">${icon}</div>
      <h4>${title}</h4>
      <p>${desc}</p>
    </div>
  `;
}
