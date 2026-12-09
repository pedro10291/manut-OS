/* =======================================================
   SISTEMA OS v2 — OS Module
   CRUD completo, numeração automática, filtros, busca,
   histórico, SLA, PDF, Excel
   ======================================================= */

import { STATUS, normalizeStatus } from './status.js';
import { requireAuth, fazerLogout, getUsuarioAtual } from './auth.js';
import { initUI, showToast, showDownloadToast, openDrawer, closeDrawer, confirmAction, renderSidebarUser, applyRoleVisibility, hideLoader, debounce } from './ui.js';
import {
  formatDate, formatRelativeTime, renderStatusBadge,
  renderPriorityBadge, escapeHtml, getInitials, getAvatarColor,
  exportarExcel, prepararDadosExcel, gerarPDF
} from './utils.js';
import { database } from './firebase.js';
import {
  ref, onValue, push, set, get, update, remove, query, orderByChild, equalTo, runTransaction
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js';
import { InterpretationEngine } from './interpretation.js';
import { KnowledgeService } from './knowledge.js';
import { AssignmentEngine } from './assignment.js';
import { TimelineEngine } from './timeline.js';
import { SLAEngine, SLA_EVENT_TYPES } from './sla.js';
import { ExecutionMode } from './executionMode.js';
import { Logger } from './services/Logger.js';

// ── Init ──
initUI();
requireAuth(['admin', 'tecnico', 'usuario'], async (user) => {
  Logger.init(user);
  renderSidebarUser(user);
  applyRoleVisibility(user.role);
  
  console.log("[Auth] currentUser completo:", user);
  console.log("[Auth] Chaves:", Object.keys(user));
  console.log("[Auth] user.profile:", user.profile);
  console.log("[Auth] user.data:", user.data);
  console.log("[Auth] user.company:", user.company);
  console.log("[Auth] user.claims:", user.claims);
  console.log("[Auth] user.empresaId:", user.empresaId);
  console.log("[Auth] user.tenantId:", user.tenantId); // Identificador nativo do Firebase Auth Multi-tenant (se houver)
  
  const companyId = user.empresaId || user.tenantId || user.company || 'default';
  console.log("[Auditoria Auth] companyId resolvido:", companyId);
  
  // Pré-carrega a Base de Conhecimento para o Zero Friction
  try {
    await KnowledgeService.loadKnowledge(companyId);
  } catch (e) {
    console.warn("Falha ao pré-carregar Base de Conhecimento:", e);
  }
  
  setupPage(user);
  hideLoader();
});

// ── State ──
// Referência global ao WorkOrderContext (preenchido pelo Zero Friction)
let _activeContext = null;
let currentUser = null;
let allOrdens   = [];
let allTecnicos = {};
let allSetores  = {};
let editingId   = null;
let currentFilter  = 'todas';
let currentSearch  = '';
let currentPriority = '';
let currentTecFilter = '';
let sortField  = 'criadoEm';
let sortDir    = 'desc';
let currentPage = 1;
const PAGE_SIZE  = 20;

// Validação mínima antes de gravar uma OS (precisa estar no escopo do módulo: usada por saveOS)
function validateOSIntegrity(osData) {
  if (!osData.solicitanteUid) return { valid: false, error: 'Obrigatório: solicitanteUid ausente.' };
  if (!osData.titulo) return { valid: false, error: 'Obrigatório: título ausente.' };
  if (!osData.status) return { valid: false, error: 'Obrigatório: status ausente.' };
  return { valid: true };
}


// ── Setup ──
function setupPage(user) {
  currentUser = user;

  // Check URL params
  const params = new URLSearchParams(location.search);
  const filterParam = params.get('filter');
  if (filterParam) setFilter(filterParam);

  const idParam = params.get('id');
  const newOsParam = params.get('new_os');

  listenOrdens(user, idParam);
  listenTecnicos();
  listenSetores();
  if (user && user.role === 'admin') {
    listenUsuarios();
  }
  setupDrawer(user);
  setupSearch();
  setupFilters();
  setupSort();
  setupExport(user);

  // Auto-open New OS modal
  if (newOsParam === 'true') {
    openNewOS(currentUser);
    const url = new URL(location);
    url.searchParams.delete('new_os');
    history.replaceState(null, '', url);
  }
}

let allUsuarios = {};
function listenUsuarios() {
  onValue(ref(database, 'usuarios'), (snap) => {
    allUsuarios = snap.val() || {};
    const datalist = document.getElementById('users-datalist');
    if (datalist) {
      datalist.innerHTML = '';
      Object.entries(allUsuarios).forEach(([uid, u]) => {
        const option = document.createElement('option');
        option.value = u.nome || 'Sem Nome';
        option.dataset.uid = uid;
        datalist.appendChild(option);
      });
    }
  });
}

// ── Firebase Listeners ──
function listenOrdens(user, openId = null) {
  let dbRef = ref(database, 'ordensServico');

  // Layer 1: Consulta. Técnicos consultam estritamente o que lhes pertence via query (requer index)
  if (user.role === 'tecnico' && user.uid) {
    dbRef = query(ref(database, 'ordensServico'), orderByChild('tecUid'), equalTo(user.uid));
  }

  onValue(dbRef, (snap) => {
    const raw = snap.val() || {};
    let ordens = Object.entries(raw).map(([id, os]) => normalizeStatus({ id, ...os }));

    // Re-filtra na memória (fallback seguro se as regras não travarem)
    if (user.role === 'tecnico' && user.uid) {
      ordens = ordens.filter(os => os.tecUid === user.uid);
    }

    allOrdens = ordens;
    renderTable();

    // Open specific OS if URL param present
    if (openId) {
      const target = ordens.find(os => os.id === openId);
      if (target) { setTimeout(() => window._openOS(target.id), 300); }
    }

    // Update nav badge
    const badge = document.getElementById('nav-os-badge');
    const abertas = ordens.filter(os => os.status === STATUS.ABERTA).length;
    if (badge) {
      badge.textContent = abertas;
      badge.classList.toggle('hidden', abertas === 0);
    }
  });
}

function listenTecnicos() {
  onValue(ref(database, 'tecnicos'), (snap) => {
    allTecnicos = snap.val() || {};
    renderTecGrid();
    renderTecFilter();
  });
}

function listenSetores() {
  onValue(ref(database, 'setores'), (snap) => {
    allSetores = snap.val() || {};
    populateSetorSelect();
    renderTable(); // Re-renderiza a tabela para exibir cores/siglas atualizadas
  });
}

// ── Filtering & Sorting ──
function getFiltered() {
  let list = [...allOrdens];

  if (currentFilter !== 'todas') {
    if (currentFilter === STATUS.FINALIZADA) {
      list = list.filter(os => os.status === STATUS.FINALIZADA || os.status === STATUS.FECHADA);
    } else {
      list = list.filter(os => os.status === currentFilter);
    }
  }
  if (currentPriority) list = list.filter(os => os.prioridade === currentPriority);
  if (currentTecFilter) list = list.filter(os => os.tecUid === currentTecFilter);
  if (currentSearch) {
    const q = currentSearch.toLowerCase();
    list = list.filter(os =>
      String(os.numero).includes(q) ||
      (os.titulo || '').toLowerCase().includes(q) ||
      (os.solicitante || '').toLowerCase().includes(q) ||
      (os.categoria || '').toLowerCase().includes(q) ||
      (os.local || '').toLowerCase().includes(q) ||
      (os.setor || '').toLowerCase().includes(q) ||
      (os.tecNome || '').toLowerCase().includes(q)
    );
  }

  // Sort
  list.sort((a, b) => {
    let av = a[sortField] ?? '', bv = b[sortField] ?? '';
    if (sortField === 'numero') { av = Number(av); bv = Number(bv); }
    else if (sortField === 'criadoEm') { av = new Date(av); bv = new Date(bv); }
    if (av < bv) return sortDir === 'asc' ? -1 : 1;
    if (av > bv) return sortDir === 'asc' ? 1 : -1;
    return 0;
  });

  return list;
}

// ── Render Table ──
function renderTable() {
  const tbody = document.getElementById('os-tbody');
  const countEl = document.getElementById('os-count-label');
  if (!tbody) return;

  const filtered = getFiltered();
  const total = filtered.length;
  const totalPages = Math.ceil(total / PAGE_SIZE);
  if (currentPage > totalPages && totalPages > 0) currentPage = totalPages;

  const pageData = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  // Count label
  if (countEl) {
    countEl.textContent = `${total} ordem${total !== 1 ? 's' : ''} encontrada${total !== 1 ? 's' : ''}`;
  }

  // Table info
  const info = document.getElementById('table-info');
  if (info) {
    const from = total === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
    const to = Math.min(currentPage * PAGE_SIZE, total);
    info.textContent = total === 0 ? 'Nenhum resultado' : `Exibindo ${from}–${to} de ${total}`;
  }

  if (pageData.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9">
      <div class="dash-empty" style="padding: 60px 20px;">
        <div class="dash-empty-icon">📋</div>
        <h4>Nenhuma OS encontrada</h4>
        <p>${currentSearch ? `Nenhum resultado para "<strong>${escapeHtml(currentSearch)}</strong>".` : 'Não há ordens de serviço com os filtros selecionados.'}</p>
        ${currentSearch ? `<button class="btn btn-sm mt-2" onclick="document.getElementById('search-input').value='';document.getElementById('search-input').dispatchEvent(new Event('input'))">Limpar busca</button>` : ''}
      </div>
    </td></tr>`;
    renderPagination(0, 0);
    return;
  }

  tbody.innerHTML = pageData.map(os => {
    const tecInitials = getInitials(os.tecNome || '');
    const tecColor = getAvatarColor(os.tecNome || os.tecUid || '');
    const tecHtml = os.tecNome
      ? `<div style="display:flex; align-items:center; gap:8px;">
           <div class="avatar avatar-sm ${tecColor}">${tecInitials}</div>
           <span style="font-size:13px; font-weight:500; color:var(--text-2); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:120px;">${escapeHtml(os.tecNome)}</span>
         </div>`
      : '<span style="color:var(--text-muted); font-size:12px; font-style:italic;">Não atribuído</span>';

    return `
      <tr style="cursor:pointer; transition:background 0.15s;" onclick="window._openOS('${os.id}')" onmouseover="this.style.background='var(--surface-2)'" onmouseout="this.style.background='transparent'">
        <td style="padding-left:20px;">
          <span style="font-size:13px; font-weight:700; color:var(--accent); font-variant-numeric:tabular-nums;">#${String(os.numero || '').padStart(5,'0')}</span>
        </td>
        <td style="max-width:280px;">
          <div style="font-weight:600; color:var(--text); font-size:13.5px; margin-bottom:4px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${escapeHtml(os.titulo || 'Sem título')}">${escapeHtml(os.titulo || 'Sem título')}</div>
          <div style="font-size:11.5px; display:flex; align-items:center; gap:6px;">
            <span style="background:var(--bg-3); color:var(--text-muted); padding:2px 6px; border-radius:4px;">${escapeHtml(os.categoria || 'Aguardando Triagem')}</span>
            ${os.setor && allSetores[os.setor] ? 
              `<span style="background:${allSetores[os.setor].cor}20; color:${allSetores[os.setor].cor}; padding:2px 6px; border-radius:4px; font-weight:600; font-size:10px;" title="${escapeHtml(allSetores[os.setor].nome)}">${escapeHtml(allSetores[os.setor].sigla)}</span>` : 
              (os.setor ? `<span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis; color:var(--text-muted);" title="Setor Antigo">${escapeHtml(os.setor)}</span>` : '')}
          </div>
        </td>
        <td class="hide-mobile" style="color:var(--text-3); font-size:13px; max-width:140px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${escapeHtml(os.solicitante || '')}">${escapeHtml(os.solicitante || '—')}</td>
        <td>${tecHtml}</td>
        <td>${renderStatusBadge(os.status)}</td>
        <td class="hide-mobile">${renderPriorityBadge(os.prioridade || 'media')}</td>
        <td class="hide-tablet">${SLAEngine.renderTableBadge(os)}</td>
        <td class="hide-mobile">
          <div style="font-size:12px; color:var(--text-2); font-weight:500;">${formatDate(os.criadoEm)}</div>
          <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">${formatRelativeTime(os.criadoEm)}</div>
        </td>
        <td style="padding-right:20px; text-align:right;">
          <div style="display:flex; align-items:center; justify-content:flex-end; gap:6px;" onclick="event.stopPropagation()">
            <button class="btn btn-sm" onclick="window._openOS('${os.id}')" style="background:var(--surface); border:1px solid var(--border); box-shadow:var(--shadow-sm); font-weight:600;">
              Abrir
            </button>
            ${currentUser?.role === 'admin' ? `
            <button class="btn btn-sm btn-ghost" onclick="window._encaminharOS('${os.id}')" title="Encaminhar" style="padding:0 8px;">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" width="14" height="14"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
            </button>` : ''}
            <button class="btn btn-sm btn-ghost" onclick="window._printOS('${os.id}')" title="Imprimir PDF" style="padding:0 8px;">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" width="14" height="14"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  renderPagination(currentPage, totalPages);
}

// ── Pagination ──
function renderPagination(page, totalPages) {
  const el = document.getElementById('pagination');
  if (!el) return;
  if (totalPages <= 1) { el.innerHTML = ''; return; }

  let html = `
    <button class="page-btn" onclick="window._goPage(${page-1})" ${page<=1?'disabled':''}>‹</button>
  `;
  for (let i = 1; i <= totalPages; i++) {
    if (i === 1 || i === totalPages || Math.abs(i - page) <= 2) {
      html += `<button class="page-btn ${i===page?'active':''}" onclick="window._goPage(${i})">${i}</button>`;
    } else if (Math.abs(i - page) === 3) {
      html += `<span style="color:var(--text-muted);padding:0 4px;">…</span>`;
    }
  }
  html += `<button class="page-btn" onclick="window._goPage(${page+1})" ${page>=totalPages?'disabled':''}>›</button>`;
  el.innerHTML = html;
}
window._goPage = (p) => { currentPage = p; renderTable(); };

// ── Filter chips ──
function setupFilters() {
  document.getElementById('filter-bar')?.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    setFilter(chip.dataset.filter);
  });

  document.getElementById('filter-priority')?.addEventListener('change', (e) => {
    currentPriority = e.target.value;
    currentPage = 1;
    renderTable();
  });

  document.getElementById('filter-tec')?.addEventListener('change', (e) => {
    currentTecFilter = e.target.value;
    currentPage = 1;
    renderTable();
  });
}

function setFilter(filter) {
  currentFilter = filter;
  currentPage = 1;
  document.querySelectorAll('#filter-bar .chip').forEach(c => {
    c.classList.toggle('active', c.dataset.filter === filter);
  });
  renderTable();
}

// ── Search ──
function setupSearch() {
  const inp = document.getElementById('search-input');
  if (!inp) return;
  inp.addEventListener('input', debounce((e) => {
    currentSearch = e.target.value.trim();
    currentPage = 1;
    renderTable();
  }, 250));
}

// ── Sort ──
function setupSort() {
  document.querySelectorAll('.sortable').forEach(th => {
    th.addEventListener('click', () => {
      const field = th.dataset.sort;
      if (sortField === field) sortDir = sortDir === 'asc' ? 'desc' : 'asc';
      else { sortField = field; sortDir = 'desc'; }
      document.querySelectorAll('.sortable').forEach(t => t.classList.remove('sort-asc','sort-desc'));
      th.classList.add(`sort-${sortDir}`);
      renderTable();
    });
  });
}

// ── Render Tech Filter Select ──
function renderTecFilter() {
  const sel = document.getElementById('filter-tec');
  if (!sel) return;
  const saved = sel.value;
  const opts = Object.entries(allTecnicos)
    .map(([id, t]) => `<option value="${id}">${escapeHtml(t.nome)}</option>`)
    .join('');
  sel.innerHTML = `<option value="">Todos técnicos</option>${opts}`;
  if (saved) sel.value = saved;
}

// ── Render Tech Grid in drawer ──
function renderTecGrid() {
  const grid = document.getElementById('f-tec-grid');
  if (!grid) return;
  const tecs = Object.entries(allTecnicos);
  if (tecs.length === 0) {
    grid.innerHTML = `<p style="font-size:12px;color:var(--text-muted);">Nenhum técnico cadastrado.</p>`;
    return;
  }

  const current = document.getElementById('f-tecid')?.value;
  grid.innerHTML = tecs.map(([key, t]) => {
    const id = t.uid || t.id || key; // login (Auth UID) do técnico quando vinculado
    const initials = getInitials(t.nome);
    const color = getAvatarColor(t.nome);
    const load = allOrdens.filter(o => o.tecUid === id && [STATUS.ABERTA, STATUS.ATRIBUIDA, STATUS.ANDAMENTO].includes(o.status)).length;
    const loadStr = load === 0 ? 'Livre' : `${load} OS`;
    return `
      <div class="tec-card ${current === id ? 'selected' : ''}" data-tecid="${id}" data-tecnome="${escapeHtml(t.nome)}">
        <div class="avatar avatar-md ${color}">${initials}</div>
        <div class="tec-card-name">${escapeHtml(t.nome)}</div>
        <div style="font-size:10.5px; color:var(--text-muted); margin-top:2px; font-weight:600;">Carga: ${loadStr}</div>
      </div>
    `;
  }).join('');

  grid.querySelectorAll('.tec-card').forEach(card => {
    console.log('Registering listener for:', card.dataset.tecnome);
    card.addEventListener('click', () => {
      console.log('Technician selected:', card.dataset.tecnome);
      grid.querySelectorAll('.tec-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      document.getElementById('f-tecid').value = card.dataset.tecid;
      document.getElementById('f-tecnome').value = card.dataset.tecnome;
      document.getElementById('dist-auto-banner')?.classList.add('hidden');
    });
  });
}

// ── Drawer Setup ──
function setupDrawer(user) {
  console.log('[Drawer] setupDrawer chamado');

  // Prevent multiple initializations
  if (setupDrawer.initialized) {
    console.log('[Drawer] already initialized, skipping');
    return;
  }
  setupDrawer.initialized = true;

  const init = () => {
    console.log('[Drawer] Initializing listeners...');
    document.getElementById('btn-nova-os')?.addEventListener('click', () => openNewOS(currentUser));
    document.getElementById('btn-fechar-drawer')?.addEventListener('click', () => closeDrawer('drawer-os'));
    document.getElementById('drawer-os-close')?.addEventListener('click', () => closeDrawer('drawer-os'));
    document.getElementById('btn-salvar-os')?.addEventListener('click', () => saveOS(currentUser));

    document.getElementById('btn-cancelar-ordem-os')?.addEventListener('click', () => {
      document.getElementById('modal-cancelar-os').classList.remove('hidden');
    });
    document.getElementById('btn-fechar-modal-cancelar')?.addEventListener('click', () => {
      document.getElementById('modal-cancelar-os').classList.add('hidden');
    });
    document.getElementById('btn-confirmar-cancelamento')?.addEventListener('click', () => confirmCancellation(currentUser));

    document.getElementById('btn-tec-iniciar')?.addEventListener('click', () => {
      if (editingId && currentUser) {
        ExecutionMode.open(editingId, allOrdens.find(o => o.id === editingId), currentUser);
        closeDrawer('drawer-os');
      }
    });

    document.getElementById('overlay')?.addEventListener('click', () => closeDrawer('drawer-os'));
    document.getElementById('btn-delete-os')?.addEventListener('click', () => deleteOS(user));
    document.getElementById('btn-print-pdf')?.addEventListener('click', () => printCurrentOS());

    document.getElementById('f-status-selector')?.querySelectorAll('.status-opt')
      .forEach(opt => opt.addEventListener('click', () => selectStatus(opt.dataset.status)));

    document.getElementById('f-categoria')?.addEventListener('change', (e) => {
      if (editingId !== null) return;
      const assignment = AssignmentEngine.findBestTechnician(e.target.value, allTecnicos, allOrdens);
      if (assignment?.technician) {
        document.getElementById('f-tecid').value = assignment.technician.id;
        document.getElementById('f-tecnome').value = assignment.technician.nome;
        renderTecGrid();
      }
    });

    document.getElementById('btn-zf-analisar')?.addEventListener('click', processZeroFriction);
    document.getElementById('btn-zf-voltar')?.addEventListener('click', () => {
      document.getElementById('zf-step-review').classList.remove('active');
      document.getElementById('zf-step-1').classList.add('active');
    });
    document.getElementById('btn-zf-editar')?.addEventListener('click', () => finishZeroFriction());
    document.getElementById('btn-zf-enviar')?.addEventListener('click', () => confirmZeroFriction());
    document.getElementById('zf-close')?.addEventListener('click', () => closeDrawer('drawer-os'));

    console.log('[Drawer] Initialization complete');
  };

  // Ensure init runs after DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
}

// ── Helper to open a new OS ──
function openNewOS(user) {
  editingId = null;
  resetForm();
  startZeroFrictionFlow();
  openDrawer('drawer-os');
}


function normalizeText(text) {
  if (!text) return '';
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // remove accents
    .replace(/[^\w\s]/gi, ' ')       // remove special chars
    .replace(/\s+/g, ' ')            // remove duplicate spaces
    .toLowerCase()
    .trim();
}

// ── ZERO FRICTION MODE ──
function startZeroFrictionFlow() {
  document.getElementById('drawer-os').classList.add('zero-friction-mode');
  
  document.querySelectorAll('.zf-step').forEach(s => s.classList.remove('active'));
  document.getElementById('zf-step-1')?.classList.add('active');
  
  document.getElementById('zf-descricao-input').value = '';
  document.getElementById('zf-review-content').innerHTML = '';

  // Rotate placeholder examples
  const placeholders = [
    'Ex.: O ar-condicionado da sala parou de gelar.',
    'Ex.: A tomada da recepção está sem energia.',
    'Ex.: A empilhadeira não liga após a troca da bateria.',
    'Ex.: Há infiltração próximo ao almoxarifado.'
  ];
  const input = document.getElementById('zf-descricao-input');
  if (input) input.placeholder = placeholders[Math.floor(Math.random() * placeholders.length)];
}

// ── Edit Zero Friction → transition to full form ──
function finishZeroFriction() {
  const drawer = document.getElementById('drawer-os');
  drawer.classList.remove('zero-friction-mode');

  renderTecGrid();

  const titleEl = document.getElementById('drawer-os-title');
  if (titleEl) titleEl.textContent = 'Nova Ordem de Serviço';

  showToast('Dados preenchidos pela IA. Revise e salve.', 'success');
}

// ── Confirm Zero Friction → create the OS directly from the review ──
async function confirmZeroFriction() {
  await saveOS(currentUser);
}

async function processZeroFriction() {
  const text = document.getElementById('zf-descricao-input').value.trim();
  if(!text) return;
  
  const context = {
    metadata: {
      startedAt: Date.now(),
      originalText: text,
      stage: "started"
    },
    interpretation: null,
    assignment: null,
    workOrder: {},
    ui: {
      confidence: 0,
      identified: 0,
      missing: 0
    }
  };
  
  document.getElementById('zf-step-1').classList.remove('active');
  document.getElementById('zf-step-loading').classList.add('active');
  
  const setStage = (msg, stageName) => {
    context.metadata.stage = stageName;
    const el = document.getElementById('zf-loading-status');
    if (el) el.textContent = msg;
  };
  
  let extractedTitle = text.split(/[.?!]/)[0].substring(0,100).trim();
  if(extractedTitle.length === 100) extractedTitle += '...';
  
  context.workOrder.titulo = extractedTitle;
  context.workOrder.descricao = text;
  document.getElementById('f-titulo').value = extractedTitle;
  document.getElementById('f-descricao').value = text;
  const requesterInput = document.getElementById('f-solicitante');
  if (requesterInput && !requesterInput.value.trim()) {
    requesterInput.value = currentUser?.nome || currentUser?.email || '';
  }
  
  setStage('Analisando relato...', 'started');
  await new Promise(r => setTimeout(r, 400));
  
  setStage('Interpretando contexto...', 'interpreting');
  await new Promise(r => setTimeout(r, 400));
  
  setStage('Consultando Base de Conhecimento...', 'interpreting');
  context.interpretation = await InterpretationEngine.interpret(text, currentUser?.empresaId || 'default');
  
  let identifiedCount = 0;
  if (context.interpretation.category) identifiedCount++;
  if (context.interpretation.location) identifiedCount++;
  if (context.interpretation.equipment) identifiedCount++;
  if (context.interpretation.priority) identifiedCount++;
  
  console.log("[Pipeline] Final. Objeto enviado para a UI:", context.interpretation);
  
  context.ui.confidence = context.interpretation.confidence;
  context.ui.identified = identifiedCount;
  context.ui.missing = context.interpretation.missing.length;
  
  await new Promise(r => setTimeout(r, 400));
  
  setStage('Calculando confiança...', 'interpreting');
  await new Promise(r => setTimeout(r, 400));
  
  setStage('Distribuindo chamado...', 'assigning');
  if (context.interpretation.category) {
    context.assignment = AssignmentEngine.findBestTechnician(
      context.interpretation.category.entity.name, 
      allTecnicos, 
      allOrdens
    );
  }
  await new Promise(r => setTimeout(r, 400));
  
  setStage('Concluído.', 'completed');
  await new Promise(r => setTimeout(r, 200));
  
  context.metadata.stage = 'review';
  _activeContext = context;
  renderZeroFrictionReviewV2(context);
  
  document.getElementById('zf-step-loading').classList.remove('active');
  document.getElementById('zf-step-review').classList.add('active');
}

window._updateZFCategoryV2 = function(val) {
  document.getElementById('f-categoria').value = val;
  const assignment = AssignmentEngine.findBestTechnician(val, allTecnicos, allOrdens);
  const winner = assignment?.technician;
  
  if (winner) {
    document.getElementById('f-tecid').value = winner.id;
    document.getElementById('f-tecnome').value = winner.nome;
  } else {
    document.getElementById('f-tecid').value = '';
    document.getElementById('f-tecnome').value = '';
  }
  
  const zfTecCard = document.getElementById('zf-card-tecnico');
  if (winner) {
    if (zfTecCard) {
      zfTecCard.innerHTML = `<span class="zf-review-label">Técnico Alocado</span><span class="zf-review-value zf-success" title="${assignment.reason}"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" width="16" height="16"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>${winner.nome}</span>`;
    } else {
      const content = document.getElementById('zf-review-content');
      content.insertAdjacentHTML('afterbegin', `<div class="zf-review-item" id="zf-card-tecnico"><span class="zf-review-label">Técnico Alocado</span><span class="zf-review-value zf-success" title="${assignment.reason}"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" width="16" height="16"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>${winner.nome}</span></div>`);
    }
  }
};

function renderZeroFrictionReviewV2(context) {
  const content = document.getElementById('zf-review-content');
  content.innerHTML = ''; 
  
  const interp = context.interpretation;
  const winner = context.assignment?.technician;
  
  const confColor = context.ui.confidence >= 80 ? 'var(--success)' : (context.ui.confidence >= 50 ? 'var(--warning)' : 'var(--danger)');
  
  const identText = context.ui.identified === 1 ? '1 informação identificada' : `${context.ui.identified} informações identificadas`;
  const missText = context.ui.missing === 1 ? '1 precisa de confirmação' : `${context.ui.missing} precisam de confirmação`;
  
  content.insertAdjacentHTML('beforeend', `
    <div style="margin-bottom:20px; padding:16px; background:var(--surface-2); border-radius:8px; border:1px solid var(--border); box-shadow:var(--shadow-sm);">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; border-bottom:1px solid var(--border); padding-bottom:12px;">
        <span style="font-size:14px; font-weight:600; color:var(--text); display:flex; align-items:center; gap:8px;">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
          Análise Concluída
        </span>
        <div style="display:flex; align-items:center; gap:8px;">
          <span style="font-size:12px; font-weight:600; color:var(--text-2);">Confiança:</span>
          <div style="width:60px; height:6px; background:var(--bg-2); border-radius:3px; overflow:hidden;">
            <div style="width:${context.ui.confidence}%; height:100%; background:${confColor};"></div>
          </div>
          <span style="font-size:13px; font-weight:700; color:${confColor};">${context.ui.confidence}%</span>
        </div>
      </div>
      <div style="display:flex; flex-direction:column; gap:6px;">
        <div style="font-size:13px; color:var(--text-2); display:flex; align-items:center; gap:8px;">
          <div style="width:6px; height:6px; border-radius:50%; background:var(--success);"></div>
          <span style="font-weight:500; color:var(--text);">${identText}</span> automaticamente.
        </div>
        ${context.ui.missing > 0 ? `
        <div style="font-size:13px; color:var(--text-2); display:flex; align-items:center; gap:8px;">
          <div style="width:6px; height:6px; border-radius:50%; background:var(--warning);"></div>
          <span style="font-weight:500; color:var(--warning-dark);">${missText}.</span>
        </div>` : ''}
      </div>
    </div>
  `);
  
  document.getElementById('f-categoria').value = interp.category ? interp.category.entity.name : '';
  document.getElementById('f-local').value = interp.location ? interp.location.entity.name : '';
  if (winner) {
    document.getElementById('f-tecid').value = winner.id;
    document.getElementById('f-tecnome').value = winner.nome;
  }
  
  const renderCard = (label, val, status) => {
    const isConfirmed = status === 'confirmed';
    const icon = isConfirmed 
      ? `<svg style="color:var(--success)" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" width="16" height="16"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>`
      : `<svg style="color:var(--warning)" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" width="16" height="16"><path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>`;
    
    const statusClass = isConfirmed ? 'zf-success' : 'zf-warning';
    
    content.insertAdjacentHTML('beforeend', `
      <div class="zf-review-item">
        <span class="zf-review-label">${label}</span>
        <span class="zf-review-value ${statusClass}">${icon}${val}</span>
      </div>
    `);
  };

  const renderMissingSelect = (label, targetId, optionsHtml, onchange) => {
    content.insertAdjacentHTML('beforeend', `
      <div class="zf-review-item zf-missing">
        <span class="zf-review-label" style="color:var(--danger); display:flex; align-items:center; gap:6px;">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" width="16" height="16"><path stroke-linecap="round" stroke-linejoin="round" d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
          Qual é o ${label.toLowerCase()}?
        </span>
        <select class="zf-select" onchange="${onchange}">${optionsHtml}</select>
      </div>
    `);
  };

  const renderMissingInput = (label, targetId, placeholder) => {
    content.insertAdjacentHTML('beforeend', `
      <div class="zf-review-item zf-missing">
        <span class="zf-review-label" style="color:var(--danger); display:flex; align-items:center; gap:6px;">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" width="16" height="16"><path stroke-linecap="round" stroke-linejoin="round" d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
          ${label}
        </span>
        <input type="text" class="zf-input" placeholder="${placeholder}" onchange="document.getElementById('${targetId}').value=this.value;">
      </div>
    `);
  };

  if (interp.category) {
    renderCard('Categoria', interp.category.entity.name, 'confirmed');
  } else {
    const originalSelect = document.getElementById('f-categoria').innerHTML;
    renderMissingSelect('Categoria', 'f-categoria', originalSelect, 'window._updateZFCategoryV2(this.value);');
  }

  if (interp.equipment) {
    renderCard('Equipamento', interp.equipment.entity.name, 'confirmed');
  }
  
  if (context.assignment?.technician) {
    content.insertAdjacentHTML('beforeend', `<div class="zf-review-item" id="zf-card-tecnico"><span class="zf-review-label">Técnico Alocado</span><span class="zf-review-value zf-success" title="${context.assignment.reason}"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" width="16" height="16"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>${winner.nome}</span></div>`);
  }
  
  if (interp.location) {
    renderCard('Local', interp.location.entity.name, interp.location.score > 50 ? 'confirmed' : 'inferred');
  } else {
    renderMissingInput('Onde exatamente aconteceu?', 'f-local', 'Ex: Sala 204');
  }
}

async function openEdit(osId) {
  const os = allOrdens.find(o => o.id === osId);
  if (!os) return;

  document.getElementById('drawer-os').classList.remove('zero-friction-mode');
  
  editingId = osId;
  resetForm();

  document.getElementById('drawer-os-title').textContent = 'Editar Ordem de Serviço';
  document.getElementById('drawer-os-number').textContent = `OS #${String(os.numero||'').padStart(5,'0')}`;
  document.getElementById('dist-auto-banner')?.classList.add('hidden');
  document.getElementById('smart-assistant-card')?.classList.add('hidden');

  document.getElementById('group-categoria').style.display = '';
  document.getElementById('group-prioridade').style.display = '';
  document.getElementById('group-tecnico').style.display = '';
  document.getElementById('section-atribuicao-label').style.display = '';
  document.getElementById('section-datas-container').style.display = '';
  document.getElementById('group-solicitante').style.display = '';
  document.getElementById('section-status').style.display = '';
  document.getElementById('f-status-selector').style.display = 'flex';

  document.getElementById('f-titulo').value      = os.titulo || '';
  document.getElementById('f-categoria').value   = os.categoria || '';
  
  const selSetor = document.getElementById('f-setor');
  if (os.setor && !allSetores[os.setor] && ![...selSetor.options].some(o => o.value === os.setor)) {
    const opt = document.createElement('option');
    opt.value = os.setor;
    opt.textContent = `${os.setor} (Legado)`;
    selSetor.appendChild(opt);
  }
  selSetor.value = os.setor || '';

  document.getElementById('f-local').value       = os.local || '';
  document.getElementById('f-descricao').value   = os.descricao || '';
  const elSol = document.getElementById('f-solicitante');
  if (elSol) elSol.value = os.solicitante || '';
  
  const searchInput = document.getElementById('f-solicitante-search');
  if (searchInput) searchInput.value = os.solicitanteNome || os.solicitante || '';

  const displayInput = document.getElementById('f-solicitante-display');
  if (displayInput) displayInput.value = os.solicitanteNome || os.solicitante || '';

  const uidInput = document.getElementById('f-solicitante-uid');
  if (uidInput) uidInput.value = os.solicitanteUid || '';
  document.getElementById('f-prioridade').value  = os.prioridade || 'media';
  document.getElementById('f-data-abertura').value = os.criadoEm ? os.criadoEm.slice(0,10) : '';
  document.getElementById('f-previsao').value    = os.previsao ? os.previsao.slice(0,10) : '';
  document.getElementById('f-solucao').value     = os.solucao || '';
  document.getElementById('f-tecid').value       = os.tecUid || '';
  document.getElementById('f-tecnome').value     = os.tecNome || '';

  selectStatus(os.status || STATUS.ABERTA);
  renderTecGrid();

  if (currentUser.role === 'admin') {
    document.getElementById('btn-delete-os')?.classList.remove('hidden');
    document.getElementById('btn-cancelar-ordem-os')?.classList.remove('hidden');
  } else {
    document.getElementById('btn-delete-os')?.classList.add('hidden');
    document.getElementById('btn-cancelar-ordem-os')?.classList.add('hidden');
  }
  document.getElementById('btn-print-pdf')?.classList.remove('hidden');

  await loadHistorico(osId);

  const slaContainer = document.getElementById('sla-card-container');
  if (slaContainer) {
    slaContainer.innerHTML = SLAEngine.renderCard(os);
  }

  const user = currentUser;
  const isAdmin = user.role === 'admin';
  const isAssignedTec = user.role === 'tecnico' && os.tecUid === user.uid;

  const btnSalvar = document.getElementById('btn-salvar-os');
  const btnIniciar = document.getElementById('btn-tec-iniciar');
  const btnFinalizar = document.getElementById('btn-tec-finalizar');
  
  if (btnIniciar) btnIniciar.classList.add('hidden');
  if (btnFinalizar) btnFinalizar.classList.add('hidden');

  if (!isAdmin) {
    document.querySelectorAll('#drawer-os-body input:not(.search-input), #drawer-os-body select, #drawer-os-body textarea').forEach(el => {
      el.disabled = true;
    });
    document.getElementById('f-status-selector').style.pointerEvents = 'none';
    if (btnSalvar) btnSalvar.classList.add('hidden');
    
    if (isAssignedTec) {
      if (os.status === STATUS.ABERTA || os.status === STATUS.ATRIBUIDA) {
        if (btnIniciar) btnIniciar.classList.remove('hidden');
      } else if (os.status === STATUS.ANDAMENTO) {
        if (btnFinalizar) btnFinalizar.classList.remove('hidden');
      }
    }
  } else {
    if (btnSalvar) {
      btnSalvar.classList.remove('hidden');
      btnSalvar.disabled = false;
    }
    document.getElementById('f-status-selector').style.pointerEvents = 'auto';
  }

  // Renderiza o painel de execução (Checklist do técnico)
  if (typeof renderExecutionPanel === 'function') {
    renderExecutionPanel(os);
  }
  
  renderAuditoriaPanel(os);

  openDrawer('drawer-os');
}

function renderAuditoriaPanel(os) {
  const container = document.getElementById('auditoria-cards-container');
  if (!container) return;
  
  container.innerHTML = '';
  
  if (!os.execucao || (!os.execucao.tecAuthData && !os.execucao.reqAuthData)) {
    container.innerHTML = '<div style="color:var(--text-muted); font-size:14px; text-align:center; padding: 20px;">Nenhum registro de auditoria disponível para esta OS.</div>';
    return;
  }
  
  const renderCard = (auth, titulo) => {
    if (!auth) return '';
    const ts = new Date(auth.timestamp);
    return `
      <div style="background:var(--bg-3); border: 1px solid var(--border); border-radius: 8px; padding: 16px; margin-bottom: 12px;">
        <div style="font-weight: 600; color: var(--text); font-size: 15px; margin-bottom: 12px; display:flex; align-items:center; gap:8px;">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" width="18" height="18" style="color:var(--primary);"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
          ${titulo}
        </div>
        <div style="display:grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: 13px;">
          <div><span style="color:var(--text-muted);">Usuário:</span> <strong style="color:var(--text);">${escapeHtml(auth.nome)}</strong></div>
          <div><span style="color:var(--text-muted);">Data/Hora:</span> <strong style="color:var(--text);">${ts.toLocaleDateString('pt-BR')} às ${ts.toLocaleTimeString('pt-BR')}</strong></div>
          <div><span style="color:var(--text-muted);">Código Auditoria:</span> <strong style="color:var(--text); font-family:monospace; background:var(--bg); padding:2px 4px; border-radius:4px; border:1px solid var(--border);">${escapeHtml(auth.auditId || '-')}</strong></div>
          <div><span style="color:var(--text-muted);">UID:</span> <strong style="color:var(--text);">${escapeHtml(auth.uid || '-')}</strong></div>
          <div style="grid-column: 1 / -1;"><span style="color:var(--text-muted);">Dispositivo:</span> <strong style="color:var(--text);">${escapeHtml(auth.device?.platform || 'Não disponível')} - ${escapeHtml(auth.device?.language || 'Não disponível')}</strong></div>
          <div style="grid-column: 1 / -1;"><span style="color:var(--text-muted);">UserAgent:</span> <strong style="color:var(--text); font-size:11px;">${escapeHtml(auth.device?.userAgent || '-')}</strong></div>
        </div>
      </div>
    `;
  };
  
  let html = '';
  html += renderCard(os.execucao.tecAuthData, 'Auditoria - Assinatura do Técnico');
  html += renderCard(os.execucao.reqAuthData, 'Auditoria - Validação do Solicitante');
  
  container.innerHTML = html;
}

window._editOS = openEdit;
window._openOS = async (osId) => {
  const os = allOrdens.find(o => o.id === osId);
  if (!os) return;
  
  if (currentUser && currentUser.role === 'tecnico' && os.tecUid !== currentUser.uid) {
    alert("Esta Ordem de Serviço está atribuída a outro técnico.");
    return;
  }
  
  ExecutionMode.init();
  ExecutionMode.open(osId, os, currentUser);
};

window._encaminharOS = async (osId) => {
  const os  = allOrdens.find(o => o.id === osId);
  if (!os) return;
  const tecs = Object.entries(allTecnicos);
  if (tecs.length === 0) { showToast('Nenhum técnico cadastrado.', 'warning'); return; }

  const options = tecs.map(([key, t]) => {
    const id = t.uid || t.id || key; // login (Auth UID) do técnico quando vinculado
    const tel = t.telefone ? ` · ${t.telefone}` : ' · (sem telefone)';
    return `<option value="${id}"
      data-nome="${escapeHtml(t.nome)}"
      data-tel="${escapeHtml(t.telefone || '')}"
      ${os.tecUid === id ? 'selected' : ''}
    >${escapeHtml(t.nome)}${tel}</option>`;
  }).join('');

  const numOS   = String(os.numero || '').padStart(5, '0');
  const prioLabel = { baixa:'🟢 Baixa', media:'🟡 Média', alta:'🔴 Alta', urgente:'🚨 Urgente' }[os.prioridade] || os.prioridade;
  const defaultMsg =
`*📋 Nova OS Encaminhada — #${numOS}*

Olá, você recebeu uma nova Ordem de Serviço!

*Título:* ${os.titulo || '—'}
*Solicitante:* ${os.solicitante || '—'}
*Prioridade:* ${prioLabel}
*Local/Setor:* ${[os.local, os.setor].filter(Boolean).join(' · ') || '—'}
*Descrição:*
${os.descricao || '—'}

Acesse o sistema para mais detalhes.
Sistema OS v2`;

  const div = document.createElement('div');
  div.id = '__encaminhar-modal';
  div.innerHTML = `
    <div class="modal-backdrop" id="__enc-backdrop">
      <div class="modal" style="max-width:520px;width:calc(100vw - 32px);" role="dialog" aria-modal="true">

        <div class="modal-header" style="gap:10px;">
          <div>
            <h3 class="modal-title">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" width="18" height="18" style="color:#25d366;vertical-align:-3px;margin-right:6px;"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 0C5.373 0 0 5.373 0 12c0 2.127.558 4.122 1.531 5.855L.057 23.887a.75.75 0 00.916.948l6.188-1.616A11.945 11.945 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 21.75a9.694 9.694 0 01-4.92-1.337l-.354-.211-3.674.96.978-3.568-.231-.368A9.718 9.718 0 012.25 12C2.25 6.615 6.615 2.25 12 2.25S21.75 6.615 21.75 12 17.385 21.75 12 21.75z"/></svg>
              Encaminhar OS #${numOS} via WhatsApp
            </h3>
            <div style="font-size:12px;color:var(--text-muted);margin-top:3px;">Selecione o técnico e confirme a mensagem</div>
          </div>
        </div>

        <div class="modal-body" style="display:flex;flex-direction:column;gap:16px;">

          <div>
            <label class="form-label" style="margin-bottom:6px;display:block;">Técnico responsável</label>
            <select id="__enc-select" class="form-control" style="width:100%;">
              <option value="">— Sem técnico (remover) —</option>
              ${options}
            </select>
            <div id="__enc-tel-info" style="margin-top:8px;font-size:12px;color:var(--text-muted);display:flex;align-items:center;gap:6px;">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" width="13" height="13"><path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013.07 10.8a19.79 19.79 0 01-3.07-8.67A2 2 0 012 0h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L6.09 7.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 14.92l.01 2z"/></svg>
              <span id="__enc-tel-text">Selecione um técnico para ver o telefone</span>
            </div>
          </div>

          <div id="__enc-msg-wrap">
            <label class="form-label" style="margin-bottom:6px;display:flex;align-items:center;justify-content:space-between;">
              <span>Mensagem WhatsApp</span>
              <button type="button" id="__enc-reset-msg" style="font-size:11px;color:var(--accent);background:none;border:none;cursor:pointer;padding:0;">↺ Restaurar padrão</button>
            </label>
            <textarea id="__enc-msg"
              rows="10"
              class="form-control"
              style="width:100%;resize:vertical;font-family:monospace;font-size:12px;line-height:1.6;"
            >${defaultMsg}</textarea>
            <div style="font-size:11px;color:var(--text-muted);margin-top:4px;">
              Você pode editar livremente antes de enviar.
            </div>
          </div>

        </div>

        <div class="modal-footer" style="justify-content:space-between;">
          <button class="btn btn-sm" id="__enc-cancel">Cancelar</button>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-sm btn-ghost" id="__enc-save-only">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
              Só salvar
            </button>
            <button class="btn btn-sm btn-primary" id="__enc-ok" style="background:#25d366;border-color:#25d366;">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" width="14" height="14"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 0C5.373 0 0 5.373 0 12c0 2.127.558 4.122 1.531 5.855L.057 23.887a.75.75 0 00.916.948l6.188-1.616A11.945 11.945 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 21.75a9.694 9.694 0 01-4.92-1.337l-.354-.211-3.674.96.978-3.568-.231-.368A9.718 9.718 0 012.25 12C2.25 6.615 6.615 2.25 12 2.25S21.75 6.615 21.75 12 17.385 21.75 12 21.75z"/></svg>
              Salvar e enviar WhatsApp
            </button>
          </div>
        </div>

      </div>
    </div>
  `;
  document.body.appendChild(div);
  document.body.style.overflow = 'hidden';

  const cleanup = () => { document.body.style.overflow = ''; div.remove(); };

  const sel     = document.getElementById('__enc-select');
  const telText = document.getElementById('__enc-tel-text');
  const updateTelInfo = () => {
    const opt = sel.selectedOptions[0];
    const tel = opt?.dataset.tel || '';
    if (!sel.value) {
      telText.textContent = 'Nenhum técnico selecionado';
    } else if (tel) {
      telText.innerHTML = `<strong>${escapeHtml(opt.dataset.nome)}</strong> · 📱 ${escapeHtml(tel)}`;
    } else {
      telText.innerHTML = `<strong>${escapeHtml(opt.dataset.nome)}</strong> · <span style="color:var(--warning);">⚠ Sem telefone cadastrado — WhatsApp não disponível</span>`;
    }
  };
  sel.addEventListener('change', updateTelInfo);
  updateTelInfo();

  document.getElementById('__enc-reset-msg').addEventListener('click', () => {
    document.getElementById('__enc-msg').value = defaultMsg;
  });

  document.getElementById('__enc-cancel').addEventListener('click', cleanup);
  document.getElementById('__enc-backdrop').addEventListener('click', (e) => {
    if (e.target.id === '__enc-backdrop') cleanup();
  });

  async function saveAssignment(tecUid, tecNome) {
    const now = new Date().toISOString();
    await update(ref(database, `ordensServico/${osId}`), {
      tecUid:       tecUid  || null,
      tecNome:     tecNome || null,
      status:      tecUid ? STATUS.ATRIBUIDA : os.status,
      atualizadoEm: now,
      atualizadoPor: currentUser?.uid
    });
    await push(ref(database, `historico/${osId}`), {
      tipo: 'update',
      descricao: tecUid
        ? `OS encaminhada para ${tecNome} via WhatsApp por ${currentUser?.nome || 'Admin'}.`
        : `Técnico removido por ${currentUser?.nome || 'Admin'}.`,
      em: now,
      usuarioNome: currentUser?.nome || 'Admin',
      usuarioId:   currentUser?.uid
    });
  }

  document.getElementById('__enc-save-only').addEventListener('click', async () => {
    const tecUid   = sel.value;
    const tecNome = sel.selectedOptions[0]?.dataset.nome || '';
    cleanup();
    try {
      await saveAssignment(tecUid, tecNome);
      showToast(tecUid ? `OS encaminhada para ${tecNome}!` : 'Técnico removido.', 'success');
    } catch(e) {
      console.error(e);
      showToast(e.message, 'error');
    }
  });

  document.getElementById('__enc-ok').addEventListener('click', async () => {
    const tecUid   = sel.value;
    const tecNome = sel.selectedOptions[0]?.dataset.nome || '';
    const tel     = sel.selectedOptions[0]?.dataset.tel  || '';
    const msg     = document.getElementById('__enc-msg').value.trim();

    if (!tecUid) { showToast('Selecione um técnico para enviar no WhatsApp.', 'warning'); return; }

    cleanup();

    try {
      await saveAssignment(tecUid, tecNome);
      showToast(`OS encaminhada para ${tecNome}!`, 'success');
    } catch(e) {
      console.error(e);
      showToast('Erro ao salvar encaminhamento.', 'error');
      return;
    }

    if (!tel) {
      showToast(`${tecNome} não tem telefone cadastrado. Cadastre o número em Usuários → Técnicos.`, 'warning', 6000);
      return;
    }

    const cleanTel = tel.replace(/\D/g, '');
    const waUrl    = `https://wa.me/${cleanTel}?text=${encodeURIComponent(msg)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  });
};
async function loadHistorico(osId) {
  const section = document.getElementById('section-os-tabs');
  const container = document.getElementById('historico-timeline');
  if (!section || !container) return;

  section.classList.remove('hidden');

  const updateBadge = (count) => {
    const badge = document.getElementById('tab-timeline-badge');
    if (badge && count > 0) {
      badge.textContent = count;
      badge.style.display = 'inline-block';
    }
  };

  const snapNew = await get(ref(database, `timeline/${osId}`));
  if (snapNew.exists()) {
    const events = Object.values(snapNew.val()).sort((a, b) =>
      new Date(a.createdAt) - new Date(b.createdAt)
    );
    updateBadge(events.length);
    TimelineEngine.render(events, container);
    return;
  }

  const snapLegacy = await get(ref(database, `historico/${osId}`));
  if (!snapLegacy.exists()) {
    container.innerHTML = `<div style="padding:32px 0; text-align:center; font-size:13px; color:var(--text-muted);">Nenhum histórico registrado.</div>`;
    return;
  }

  const legacyMap = { create: 'os_created', update: 'updated', close: 'closed', delete: 'cancelled' };
  const events = Object.values(snapLegacy.val())
    .sort((a, b) => new Date(a.em) - new Date(b.em))
    .map(h => ({
      id: `legacy_${h.em}`,
      type: legacyMap[h.tipo] || 'updated',
      origin: 'user',
      author: h.usuarioNome || 'Sistema',
      description: h.descricao || '',
      createdAt: h.em,
      metadata: {}
    }));
  updateBadge(events.length);
  TimelineEngine.render(events, container);
}

window._switchOsTab = function(tab) {
  ['detalhes', 'timeline', 'auditoria'].forEach(t => {
    document.getElementById(`tab-${t}`)?.classList.toggle('active', t === tab);
    document.getElementById(`panel-${t}`)?.classList.toggle('active', t === tab);
  });
};

function selectStatus(status) {
  document.getElementById('f-status').value = status;
  document.querySelectorAll('#f-status-selector .status-opt').forEach(opt => {
    opt.classList.toggle('selected', opt.dataset.status === status);
  });
  const solucaoSection = document.getElementById('section-solucao-inner');
  if (solucaoSection) {
    solucaoSection.classList.toggle('hidden', status !== STATUS.FINALIZADA && status !== STATUS.FECHADA);
  }
}

function resetForm() {
  ['f-titulo','f-categoria','f-setor','f-local','f-descricao','f-solucao',
   'f-data-abertura','f-previsao','f-tecid','f-tecnome'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  const cat = document.getElementById('f-categoria');
  if (cat) cat.value = '';
  const prio = document.getElementById('f-prioridade');
  if (prio) prio.value = 'media';

  const adminContainer = document.getElementById('solicitante-admin-container');
  const userContainer = document.getElementById('solicitante-user-container');
  const searchInput = document.getElementById('f-solicitante-search');
  const displayInput = document.getElementById('f-solicitante-display');
  const uidInput = document.getElementById('f-solicitante-uid');

  if (currentUser && currentUser.role === 'admin') {
    if (adminContainer) adminContainer.classList.remove('hidden');
    if (userContainer) userContainer.classList.add('hidden');
    if (searchInput) searchInput.value = '';
    if (uidInput) uidInput.value = '';
  } else {
    if (adminContainer) adminContainer.classList.add('hidden');
    if (userContainer) userContainer.classList.remove('hidden');
    if (displayInput) displayInput.value = (currentUser && currentUser.nome) ? currentUser.nome : 'Usuário Atual';
    if (uidInput) uidInput.value = (currentUser && currentUser.uid) ? currentUser.uid : '';
  }

  document.querySelectorAll('#drawer-os-body input, #drawer-os-body select, #drawer-os-body textarea').forEach(el => {
    el.disabled = false;
  });
  
  const btnSalvar = document.getElementById('btn-salvar-os');
  if (btnSalvar) {
    btnSalvar.disabled = false;
    btnSalvar.classList.remove('hidden');
  }
  
  const btnIniciar = document.getElementById('btn-tec-iniciar');
  if (btnIniciar) btnIniciar.classList.add('hidden');
  
  const btnFinalizar = document.getElementById('btn-tec-finalizar');
  if (btnFinalizar) btnFinalizar.classList.add('hidden');

  selectStatus(STATUS.ABERTA);
  const section = document.getElementById('section-os-tabs');
  if (section) section.classList.add('hidden');
  window._switchOsTab('detalhes');
  const badge = document.getElementById('tab-timeline-badge');
  if (badge) { badge.style.display = 'none'; badge.textContent = ''; }
}

async function peekProximoNumeroOS() {
  const snap = await get(ref(database, 'config/contadorOS'));
  const current = snap.exists() ? snap.val() : 16999;
  return current + 1;
}

async function getProximoNumeroOS() {
  const counterRef = ref(database, 'config/contadorOS');
  let numero = null;
  await runTransaction(counterRef, (current) => {
    if (current === null) current = 16999;
    numero = current + 1;
    return numero;
  });
  return numero;
}

async function saveOS(user) {
  const titulo     = document.getElementById('f-titulo').value.trim();
  const categoria  = document.getElementById('f-categoria').value;
  const setor      = document.getElementById('f-setor').value.trim();
  const local      = document.getElementById('f-local').value.trim();
  const descricao  = document.getElementById('f-descricao').value.trim();
  
  let solicitanteNome = '';
  let solicitanteUid = '';
  
  if (currentUser.role === 'admin') {
    const searchVal = document.getElementById('f-solicitante-search')?.value.trim() || '';
    solicitanteNome = searchVal;
    
    if (Object.keys(allUsuarios).length === 0) {
      showToast('Aguarde o carregamento da lista de usuários ou verifique sua conexão.', 'warning');
      return;
    }

    let foundUid = null;
    for (const [uid, u] of Object.entries(allUsuarios)) {
      if ((u.nome || '').trim() === searchVal) {
        foundUid = uid;
        break;
      }
    }
    
    if (foundUid) {
      solicitanteUid = foundUid;
    } else {
      const hiddenUid = document.getElementById('f-solicitante-uid')?.value;
      const displayInput = document.getElementById('f-solicitante-display')?.value;
      if (hiddenUid && searchVal === displayInput) {
        solicitanteUid = hiddenUid;
      }
    }
  } else {
    solicitanteNome = currentUser.nome;
    solicitanteUid = currentUser.uid;
  }
  
  const prioridade = document.getElementById('f-prioridade').value;
  const dataAbertura = document.getElementById('f-data-abertura').value;
  const previsao   = document.getElementById('f-previsao').value;
  const status     = document.getElementById('f-status').value || STATUS.ABERTA;
  const solucao    = document.getElementById('f-solucao').value.trim();
  let tecUid       = document.getElementById('f-tecid').value;
  let tecNome      = document.getElementById('f-tecnome').value;

  // OS nova sem técnico escolhido: distribui automaticamente para o técnico livre da especialidade
  if (!editingId && !tecUid && categoria) {
    const auto = AssignmentEngine.findBestTechnician(categoria, allTecnicos, allOrdens);
    if (auto?.technician) {
      tecUid  = auto.technician.id;
      tecNome = auto.technician.nome;
    }
  }

  if (!titulo)      { showToast('Informe o título da OS.', 'warning'); return; }
  if (!solicitanteNome || !solicitanteUid) { 
    showToast('Usuário solicitante inválido. Selecione uma opção válida da lista.', 'warning'); 
    return; 
  }

  const btn = document.getElementById('btn-salvar-os');
  btn.disabled = true;
  btn.innerHTML = `<span class="spinner" style="border-top-color:white;"></span> Salvando...`;

  try {
    const now = new Date().toISOString();

      const updatePayload = {};

      if (editingId) {
        const existing = allOrdens.find(o => o.id === editingId);
        const finalizadoEm = (status === STATUS.FINALIZADA || status === STATUS.FECHADA) && !existing?.finalizadoEm
          ? now : (existing?.finalizadoEm || null);

        const osData = {
          titulo, categoria, setor, local, descricao, 
          solicitante: solicitanteNome, solicitanteUid: solicitanteUid,
          prioridade, previsao: previsao || null,
          status, solucao: solucao || null, tecUid: tecUid || null, tecNome: tecNome || null,
          atualizadoEm: now, atualizadoPor: user.uid,
          finalizadoEm
        };
        
        const integrity = validateOSIntegrity(osData);
        if (!integrity.valid) throw new Error('Integridade comprometida: ' + integrity.error);

        updatePayload[`ordensServico/${editingId}`] = osData;

        const updateEvt = TimelineEngine.createUpdateEvent(user.nome, status, existing?.status);
        updatePayload[`timeline/${editingId}/${updateEvt.id}`] = updateEvt;

        if ((status === STATUS.FINALIZADA || status === STATUS.FECHADA) && existing?.status !== STATUS.FINALIZADA && existing?.status !== STATUS.FECHADA) {
          const slaEvtData = SLAEngine.buildTimelineEvent({ ...existing, status: existing?.status }, user.nome);
          if (slaEvtData) {
            const slaEvt = TimelineEngine.createEvent(
              slaEvtData.type,
              slaEvtData.description,
              slaEvtData.origin,
              slaEvtData.author,
              slaEvtData.metadata
            );
            updatePayload[`timeline/${editingId}/${slaEvt.id}`] = slaEvt;
          }
        }

        await update(ref(database), updatePayload);
        showToast('OS atualizada com sucesso!', 'success');
      } else {
        const numero = await getProximoNumeroOS();
        const newRef = push(ref(database, 'ordensServico'));
        
        const osData = {
          numero, titulo, categoria, setor, local, descricao, 
          solicitante: solicitanteNome, solicitanteUid: solicitanteUid,
          prioridade, status: tecUid ? STATUS.ATRIBUIDA : STATUS.ABERTA,
          previsao: previsao || null, solucao: null,
          tecUid: tecUid || null, tecNome: tecNome || null,
          criadoEm: dataAbertura ? `${dataAbertura}T${now.slice(11)}` : now,
          criadoPor: user.uid,
          atualizadoEm: now
        };

        const integrity = validateOSIntegrity(osData);
        if (!integrity.valid) throw new Error('Integridade comprometida: ' + integrity.error);

        updatePayload[`ordensServico/${newRef.key}`] = osData;

        let timelineEvents;
        if (_activeContext) {
          timelineEvents = TimelineEngine.buildInitialTimeline(_activeContext, user.nome);
          _activeContext = null;
        } else {
          timelineEvents = TimelineEngine.buildManualCreationTimeline(user.nome, STATUS.ABERTA);
        }
        
        timelineEvents.forEach(evt => {
          updatePayload[`timeline/${newRef.key}/${evt.id}`] = evt;
        });

        await update(ref(database), updatePayload);
        showToast(`OS #${String(numero).padStart(5,'0')} criada com sucesso!`, 'success');
        
        if (tecUid && currentUser?.role === 'admin' && typeof window._encaminharOS === 'function') {
          setTimeout(() => window._encaminharOS(newRef.key), 600);
        }
      }

    closeDrawer('drawer-os');
  } catch (err) {
    console.error(err);
    showToast('Erro ao salvar OS. Tente novamente.', 'error');
  } finally {
    btn.disabled = false;
    const isNewForCommonUser = !editingId && currentUser?.role !== 'admin';
    btn.innerHTML = isNewForCommonUser 
      ? `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" width="16" height="16"><path stroke-linecap="round" stroke-linejoin="round" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"/></svg> Enviar Chamado`
      : `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg> Salvar OS`;
  }
}

// ── Delete OS ──
async function checkPermission(user, feature) {
  if (user.role === 'admin') return true;
  return false;
}

function populateSetorSelect() {
  const selSetor = document.getElementById('f-setor');
  if (!selSetor) return;
  const currentVal = selSetor.value;
  selSetor.innerHTML = '<option value="">Selecione o setor...</option>';
  
  Object.entries(allSetores)
    .filter(([id, s]) => s.ativo)
    .sort((a, b) => a[1].nome.localeCompare(b[1].nome))
    .forEach(([id, s]) => {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = `${s.sigla} - ${s.nome}`;
      selSetor.appendChild(opt);
    });
    
  if (currentVal && [...selSetor.options].some(o => o.value === currentVal)) {
    selSetor.value = currentVal;
  }
}

async function deleteOS(user) {
  if (user.role !== 'admin') { showToast('Sem permissão para excluir OS.', 'error'); return; }
  if (!editingId) return;

  const os = allOrdens.find(o => o.id === editingId);
  const confirmed = await confirmAction({
    title: 'Excluir OS',
    message: `Tem certeza que deseja excluir a OS #${String(os?.numero||'').padStart(5,'0')}? Esta ação não pode ser desfeita.`,
    confirm: 'Excluir', danger: true
  });
  if (!confirmed) return;

  try {
    await remove(ref(database, `ordensServico/${editingId}`));
    await remove(ref(database, `historico/${editingId}`));
    closeDrawer('drawer-os');
    showToast('OS excluída.', 'success');
  } catch {
    showToast('Erro ao excluir OS.', 'error');
  }
}

window.confirmCancellation = async function(user) {
  if (user.role !== 'admin') {
    showToast('Apenas administradores podem cancelar OS.', 'error');
    return;
  }
  if (!editingId) return;

  const motivo = document.getElementById('in-motivo-cancelamento').value.trim();
  if (!motivo) {
    showToast('O motivo do cancelamento é obrigatório.', 'error');
    return;
  }

  const btn = document.getElementById('btn-confirmar-cancelamento');
  btn.disabled = true;
  btn.textContent = 'Cancelando...';

  try {
    const now = new Date().toISOString();
    const updates = {};
    updates[`ordensServico/${editingId}/status`] = STATUS.CANCELADA;
    updates[`ordensServico/${editingId}/atualizadoEm`] = now;
    
    const evt = TimelineEngine.createEvent('OS_CANCELED', `OS Cancelada. Motivo: ${motivo}`, 'admin', user.nome);
    updates[`timeline/${editingId}/${evt.id}`] = evt;

    await update(ref(database), updates);

    document.getElementById('modal-cancelar-os').classList.add('hidden');
    document.getElementById('in-motivo-cancelamento').value = '';
    closeDrawer('drawer-os');
    showToast('OS cancelada com sucesso.', 'success');
  } catch (error) {
    console.error(error);
    showToast('Erro ao cancelar OS.', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Confirmar Cancelamento';
  }
}

// ── PDF ──
async function printCurrentOS() {
  if (!editingId) return;
  const os = allOrdens.find(o => o.id === editingId);
  if (!os) return;
  try {
    const snap = await get(ref(database, `historico/${editingId}`));
    const hist = snap.exists() ? Object.values(snap.val()) : [];
    const { url, filename } = await gerarPDF(os, hist);
    showDownloadToast(url, filename, os.numero);
  } catch (e) {
    console.error(e);
    showToast('Erro ao gerar PDF.', 'error');
  }
}
window._printOS = async (osId) => {
  const os = allOrdens.find(o => o.id === osId);
  if (!os) return;
  try {
    const { url, filename } = await gerarPDF(os, []);
    showDownloadToast(url, filename, os.numero);
  } catch (e) {
    console.error(e);
    showToast('Erro ao gerar PDF.', 'error');
  }
};

// ── Export ──
function setupExport(user) {
  const btn = document.getElementById('btn-export-excel');
  if (!btn) return;
  if (user.role === 'usuario') { btn.classList.add('hidden'); return; }

  btn.addEventListener('click', async () => {
    const filtered = getFiltered();
    if (filtered.length === 0) { showToast('Nenhum dado para exportar.', 'warning'); return; }
    try {
      btn.disabled = true;
      await exportarExcel(prepararDadosExcel(filtered, allTecnicos));
      showToast(`${filtered.length} OS exportadas!`, 'success');
    } catch { showToast('Erro ao exportar.', 'error'); }
    finally { btn.disabled = false; }
  });
}

// ==========================================
// EXECUTION MODE (Technician)
// ==========================================

const CHECKLIST_CONFIG = [
  { id: 'sinalizacao', label: 'Preparativos de sinalização de segurança foram tomados?' },
  { id: 'isolamento', label: 'A área foi corretamente sinalizada através de fita/isolamento?' },
  { id: 'tag', label: 'O equipamento/maquinário foi identificado através de TAG?' }
];

let execData = {};
let isAutosaving = false;

function renderExecutionPanel(os) {
  const panel = document.getElementById('execution-panel');
  if (!panel) return;
  
  if (os.status === STATUS.ABERTA || os.status === STATUS.ATRIBUIDA) {
    panel.classList.add('hidden');
    return;
  }
  
  if (os.status === STATUS.ANDAMENTO || os.status === STATUS.AGUARDANDO_ASSINATURA || os.status === STATUS.FINALIZADA || os.status === STATUS.FECHADA) {
    panel.classList.remove('hidden');
  }

  // Se a OS já foi finalizada ou fechada, tudo fica readonly
  const isReadonly = (os.status === STATUS.AGUARDANDO_ASSINATURA || os.status === STATUS.FINALIZADA || os.status === STATUS.FECHADA) || (currentUser.role !== 'tecnico' && currentUser.role !== 'admin');

  execData = os.execucao || { checklist: {}, pecas: [] };
  if (!execData.checklist) execData.checklist = {};
  if (!execData.pecas) execData.pecas = [];

  // Render Checklist
  const chkContainer = document.getElementById('exec-checklist-container');
  chkContainer.innerHTML = '';
  CHECKLIST_CONFIG.forEach(item => {
    const val = execData.checklist[item.id];
    const isSim = val === true;
    const isNao = val === false;
    
    chkContainer.innerHTML += `
      <div class="exec-card" style="padding:12px 16px;">
        <div style="font-size:14px; font-weight:600; color:var(--text); margin-bottom:12px;">${item.label}</div>
        <div class="exec-toggle-group">
          <div class="exec-toggle ${isSim ? 'active' : ''} ${isReadonly ? '' : 'clickable'}" data-id="${item.id}" data-val="sim">Sim</div>
          <div class="exec-toggle ${isNao ? 'active' : ''} ${isReadonly ? '' : 'clickable'}" data-id="${item.id}" data-val="nao">Não</div>
        </div>
      </div>
    `;
  });

  // Attach toggle listeners
  if (!isReadonly) {
    chkContainer.querySelectorAll('.exec-toggle.clickable').forEach(el => {
      el.addEventListener('click', () => {
        const id = el.getAttribute('data-id');
        const val = el.getAttribute('data-val') === 'sim';
        execData.checklist[id] = val;
        renderExecutionPanel(os); // Re-render para atualizar visuais
        debouncedAutoSave();
      });
    });
  }

  // Ações Corretivas logic
  const acoesCard = document.getElementById('exec-acoes-card');
  const hasNao = Object.values(execData.checklist).some(v => v === false);
  if (hasNao) {
    acoesCard.classList.remove('hidden');
    const acoesInput = document.getElementById('exec-acoes-input');
    acoesInput.value = execData.acoesCorretivas || '';
    acoesInput.disabled = isReadonly;
  } else {
    acoesCard.classList.add('hidden');
  }

  // Text inputs
  const servicoInput = document.getElementById('exec-servico-input');
  servicoInput.value = execData.servicoRealizado || '';
  servicoInput.disabled = isReadonly;
  
  const obsInput = document.getElementById('exec-obs-input');
  obsInput.value = execData.observacoes || '';
  obsInput.disabled = isReadonly;

  // Peças Array UI
  renderPecas(isReadonly);
  
  const btnAddPeca = document.getElementById('btn-exec-add-peca');
  if (isReadonly) {
    btnAddPeca.classList.add('hidden');
  } else {
    btnAddPeca.classList.remove('hidden');
    // Remove old listeners
    const clone = btnAddPeca.cloneNode(true);
    btnAddPeca.parentNode.replaceChild(clone, btnAddPeca);
    clone.addEventListener('click', () => {
      execData.pecas.push({ nome: '', qtd: 1 });
      renderPecas(false);
      debouncedAutoSave();
    });
  }

  // Text inputs Autosave
  if (!isReadonly) {
    ['exec-acoes-input', 'exec-servico-input', 'exec-obs-input'].forEach(id => {
      const el = document.getElementById(id);
      // Remove old listeners (cloning)
      const clone = el.cloneNode(true);
      el.parentNode.replaceChild(clone, el);
      
      clone.addEventListener('input', () => {
        if (id === 'exec-acoes-input') execData.acoesCorretivas = clone.value;
        if (id === 'exec-servico-input') execData.servicoRealizado = clone.value;
        if (id === 'exec-obs-input') execData.observacoes = clone.value;
        debouncedAutoSave();
      });
    });
  }
}

function renderPecas(isReadonly) {
  const container = document.getElementById('exec-pecas-list');
  container.innerHTML = '';
  if (!execData.pecas) execData.pecas = [];
  
  if (execData.pecas.length === 0 && isReadonly) {
    container.innerHTML = '<div style="font-size:13px; color:var(--text-muted);">Nenhuma peça utilizada.</div>';
    return;
  }

  execData.pecas.forEach((p, idx) => {
    const row = document.createElement('div');
    row.className = 'exec-item-row';
    row.innerHTML = `
      <input type="text" class="exec-item-input" value="${escapeHtml(p.nome)}" placeholder="Nome da peça" ${isReadonly ? 'disabled' : ''}>
      <input type="number" class="exec-item-input" style="width:80px; flex:none;" value="${p.qtd}" min="1" placeholder="Qtd" ${isReadonly ? 'disabled' : ''}>
      ${!isReadonly ? `<div class="exec-item-remove" data-idx="${idx}"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" width="16" height="16"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg></div>` : ''}
    `;
    container.appendChild(row);

    if (!isReadonly) {
      const inputs = row.querySelectorAll('input');
      inputs[0].addEventListener('input', (e) => { execData.pecas[idx].nome = e.target.value; debouncedAutoSave(); });
      inputs[1].addEventListener('input', (e) => { execData.pecas[idx].qtd = Number(e.target.value); debouncedAutoSave(); });
      row.querySelector('.exec-item-remove').addEventListener('click', () => {
        execData.pecas.splice(idx, 1);
        renderPecas(false);
        debouncedAutoSave();
      });
    }
  });
}

const debouncedAutoSave = debounce(async () => {
  if (!editingId || !execData) return;
  const os = allOrdens.find(o => o.id === editingId);
  if (!os || (os.status !== STATUS.ANDAMENTO && os.status !== STATUS.AGUARDANDO_ASSINATURA)) return;

  const indicator = document.getElementById('exec-autosave-indicator');
  if (indicator) indicator.style.opacity = '1';

  try {
    await update(ref(database, `ordensServico/${editingId}/execucao`), execData);
    // Add small delay to show indicator
    setTimeout(() => { if (indicator) indicator.style.opacity = '0'; }, 1000);
  } catch (err) {
    console.error('Autosave failed', err);
    if (indicator) {
      indicator.innerHTML = '<span style="color:var(--danger)">Erro ao salvar</span>';
      setTimeout(() => {
        indicator.style.opacity = '0';
        indicator.innerHTML = `<svg class="animate-spin" style="color:var(--text-muted);" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg> Salvando...`;
      }, 2000);
    }
  }
}, 1000);

// Status update function specifically for Technicians (Execution Flow)
window.updateOSStatusTecnico = async function(newStatus) {
  if (!editingId) return;
  const os = allOrdens.find(o => o.id === editingId);
  if (!os) return;

  const user = currentUser;
  const now = new Date().toISOString();
  let finalizadoEm = (newStatus === STATUS.AGUARDANDO_ASSINATURA || newStatus === STATUS.FINALIZADA || newStatus === STATUS.FECHADA) ? now : (os.finalizadoEm || null);

  const btn = newStatus === STATUS.ANDAMENTO ? document.getElementById('btn-tec-iniciar') : document.getElementById('btn-tec-finalizar');
  if (btn) btn.innerHTML = `<span class="spinner" style="border-top-color:white; margin-right:8px;"></span> Atualizando...`;

  try {
    const updates = {
      status: newStatus,
      atualizadoEm: now,
      atualizadoPor: user.uid,
      finalizadoEm
    };

    if (newStatus === STATUS.ANDAMENTO) {
      // INICIAR SERVIÇO
      if (!os.execucao) os.execucao = {};
      if (!os.execucao.inicio) {
        updates['execucao/inicio'] = serverTimestamp();
      }
    } else if (newStatus === STATUS.AGUARDANDO_ASSINATURA) {
      // FINALIZAR SERVIÇO
      // Validation
      const chkKeys = CHECKLIST_CONFIG.map(c => c.id);
      const chk = execData.checklist || {};
      for (const key of chkKeys) {
        if (typeof chk[key] !== 'boolean') {
          showToast('Preencha todo o Checklist de Segurança antes de finalizar.', 'error');
          if (btn) btn.innerHTML = 'Finalizar Serviço';
          return;
        }
      }
      if (Object.values(chk).some(v => v === false) && !(execData.acoesCorretivas || '').trim()) {
        showToast('Você marcou NÃO no checklist. Preencha as Ações Corretivas.', 'error');
        if (btn) btn.innerHTML = 'Finalizar Serviço';
        return;
      }
      if (!(execData.servicoRealizado || '').trim()) {
        showToast('Descreva o Serviço Executado antes de finalizar.', 'error');
        if (btn) btn.innerHTML = 'Finalizar Serviço';
        return;
      }

      // Cleanup and Sign
      updates['execucao/fim'] = serverTimestamp();
      
      const sigData = {
        uid: user.uid,
        nome: user.nome,
        timestamp: serverTimestamp(),
        device: navigator.userAgent
      };
      updates['execucao/assinaturaTecnico'] = sigData;
      
      // Filter empty pieces
      if (execData.pecas) {
        updates['execucao/pecas'] = execData.pecas.filter(p => p.nome.trim() !== '');
      }
    }

    await update(ref(database, `ordensServico/${editingId}`), updates);

    // Timeline Events
    if (newStatus === STATUS.ANDAMENTO) {
      const evt = TimelineEngine.createEvent('execucao', 'Serviço iniciado pelo técnico', 'app', user.nome);
      await set(ref(database, `timeline/${editingId}/${evt.id}`), evt);
    } else if (newStatus === STATUS.AGUARDANDO_ASSINATURA) {
      const evt = TimelineEngine.createEvent('execucao', 'Checklist concluído e serviço finalizado. Assinatura registrada.', 'app', user.nome);
      await set(ref(database, `timeline/${editingId}/${evt.id}`), evt);
      
      const evt2 = TimelineEngine.createUpdateEvent(user.nome, STATUS.AGUARDANDO_ASSINATURA, os.status);
      await set(ref(database, `timeline/${editingId}/${evt2.id}`), evt2);
    }

    showToast('Atualizado com sucesso!', 'success');
    closeDrawer('drawer-os');
  } catch (err) {
    console.error(err);
    showToast('Erro ao atualizar', 'error');
    if (btn) btn.innerHTML = newStatus === STATUS.ANDAMENTO ? 'Iniciar Serviço' : 'Finalizar Serviço';
  }
};
