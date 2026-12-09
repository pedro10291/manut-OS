/* =======================================================
   SISTEMA OS v2 — Usuários Module
   Listagem de usuários, convites, equipe técnica
   ======================================================= */

import { STATUS, normalizeStatus } from './status.js';
import { requireAuth, criarConvite, getUsuarioAtual } from './auth.js';
import { initUI, showToast, openDrawer, closeDrawer, confirmAction, renderSidebarUser, applyRoleVisibility, hideLoader } from './ui.js';
import UserService from './services/UserService.js';
import { formatDate, formatRelativeTime, getInitials, getAvatarColor, escapeHtml, copyToClipboard } from './utils.js';
import { database } from './firebase.js';
import { ref, onValue, push, set, update, remove, get } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js';

// ── Init ──
initUI();
requireAuth(['admin'], (user) => {
  renderSidebarUser(user);
  applyRoleVisibility(user.role);
  setupPage(user);
  hideLoader();
});

let allUsuarios = {};
let allTecnicos = {};
let allConvites = {};
let allOS = {};
let searchTecnico = '';
let searchUsuario = '';
let searchConvite = '';
let searchSetores = '';
let filterRole = 'todos';
let filterConvite = 'todos';
let currentTab = 'usuarios';

// ── Setup ──
function setupPage(user) {
  listenUsuarios();
  listenTecnicos();
  listenConvites();
  listenOS();
  listenSetores();
  setupTabs();
  setupConviteDrawer(user);
  setupSetorDrawer();
  setupEditModal();
  setupExcluirModal();
  setupTecnicoDrawer();

  document.getElementById('search-tecnicos')?.addEventListener('input', (e) => {
    searchTecnico = e.target.value.toLowerCase().trim();
    renderTecnicos();
  });

  document.getElementById('search-setores')?.addEventListener('input', (e) => {
    searchSetores = e.target.value.toLowerCase().trim();
    renderSetores();
  });

  document.getElementById('search-usuarios')?.addEventListener('input', (e) => {
    searchUsuario = e.target.value.toLowerCase().trim();
    renderUsuarios();
  });

  document.querySelectorAll('#filter-role-bar .chip').forEach(chip => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('#filter-role-bar .chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      filterRole = chip.dataset.role;
      renderUsuarios();
    });
  });
}

// ── Firebase Listeners ──
function listenUsuarios() {
  onValue(ref(database, 'usuarios'), (snap) => {
    allUsuarios = snap.val() || {};
    renderUsuarios();
    populateTecSelects();
    const label = document.getElementById('users-count-label');
    if (label) {
      const total = Object.keys(allUsuarios).length;
      label.textContent = `${total} usuário${total !== 1 ? 's' : ''} cadastrado${total !== 1 ? 's' : ''}`;
    }
  });
}

function listenTecnicos() {
  onValue(ref(database, 'tecnicos'), (snap) => {
    allTecnicos = snap.val() || {};
    renderTecnicos();
    populateTecSelects();
  });
}

function listenConvites() {
  onValue(ref(database, 'convites'), (snap) => {
    allConvites = snap.val() || {};
    renderConvites();
  });
}

function listenOS() {
  onValue(ref(database, 'ordensServico'), (snap) => {
    allOS = snap.val() || {};
    if (currentTab === 'tecnicos') renderTecnicos();
  });
}

function listenSetores() {
  onValue(ref(database, 'setores'), (snap) => {
    allSetores = snap.val() || {};
    renderSetores();
    populateSetorSelects(); // Preenche select do edit-setor
  });
}

// ── Tabs ──
function setupTabs() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      currentTab = btn.dataset.tab;
      document.querySelectorAll('.tab-btn').forEach(b => {
        const isActive = b.dataset.tab === currentTab;
        b.style.borderBottomColor = isActive ? 'var(--accent)' : 'transparent';
        b.style.color = isActive ? 'var(--accent)' : 'var(--text-muted)';
        b.style.fontWeight = isActive ? '600' : '500';
      });
      document.getElementById('panel-usuarios').classList.toggle('hidden', currentTab !== 'usuarios');
      document.getElementById('panel-tecnicos').classList.toggle('hidden', currentTab !== 'tecnicos');
      document.getElementById('panel-convites').classList.toggle('hidden', currentTab !== 'convites');
      document.getElementById('panel-setores').classList.toggle('hidden', currentTab !== 'setores');
    });
  });
}

// ── Render Usuários ──
function renderUsuarios() {
  const tbody = document.getElementById('usuarios-tbody');
  const info  = document.getElementById('usuarios-table-info');
  if (!tbody) return;

  let entries = Object.entries(allUsuarios);
  if (info) info.textContent = `${entries.length} usuário${entries.length !== 1 ? 's' : ''}`;

  if (filterRole !== 'todos') {
    entries = entries.filter(([uid, u]) => u.role === filterRole);
  }

  if (searchUsuario) {
    entries = entries.filter(([uid, u]) => 
      (u.nome || '').toLowerCase().includes(searchUsuario) ||
      (u.email || '').toLowerCase().includes(searchUsuario) ||
      (u.setor || '').toLowerCase().includes(searchUsuario)
    );
  }

  if (entries.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7">
      <div class="dash-empty" style="padding: 60px 20px;">
        <div class="dash-empty-icon">👥</div>
        <h4>Nenhum usuário encontrado</h4>
        <p>${searchUsuario || filterRole !== 'todos' ? 'Não há usuários com os filtros selecionados.' : 'Convide usuários para acessar o sistema.'}</p>
        ${searchUsuario ? `<button class="btn btn-sm mt-2" onclick="document.getElementById('search-usuarios').value='';document.getElementById('search-usuarios').dispatchEvent(new Event('input'))">Limpar busca</button>` : ''}
      </div>
    </td></tr>`;
    return;
  }

  const roleLabels = { admin: 'Administrador', tecnico: 'Técnico', usuario: 'Usuário' };
  const roleBadgeClass = { admin: 'role-admin', tecnico: 'role-tecnico', usuario: 'role-usuario' };

  tbody.innerHTML = entries.map(([uid, u]) => {
    const initials = getInitials(u.nome || u.email || '?');
    const avatarColor = getAvatarColor(u.nome || uid);
    const tecNome = u.tecId && allTecnicos[u.tecId] ? allTecnicos[u.tecId].nome : '—';
    const ativo = u.ativo !== false;

    return `
      <tr style="cursor:pointer; transition:background 0.15s;" onclick="window._editarUsuario('${uid}')" onmouseover="this.style.background='var(--surface-2)'" onmouseout="this.style.background='transparent'">
        <td style="padding-left:20px;">
          <div style="display:flex; align-items:center; gap:12px;">
            <div class="avatar avatar-md ${avatarColor}" style="font-size:14px; font-weight:600;">${initials}</div>
            <div>
              <div style="font-weight:600; color:var(--text); font-size:13.5px; margin-bottom:2px;">${escapeHtml(u.nome || '—')}</div>
              <div style="font-size:11.5px; display:flex; align-items:center; gap:6px;">
                ${u.setor && allSetores[u.setor] ? 
                  `<span style="background:${allSetores[u.setor].cor}20; color:${allSetores[u.setor].cor}; padding:2px 6px; border-radius:4px; font-weight:600; font-size:10px;">${escapeHtml(allSetores[u.setor].sigla)}</span>` : 
                  (u.setor ? `<span style="color:var(--text-muted);">${escapeHtml(u.setor)}</span>` : '<span style="color:var(--text-muted);">Sem setor</span>')}
                ${u.criadoAutomaticamente ? '<span style="color:var(--warning); font-weight:600;">⚡ Primeiro admin</span>' : ''}
              </div>
            </div>
          </div>
        </td>
        <td style="color:var(--text-3); font-size:13px;">${escapeHtml(u.email || '—')}</td>
        <td><span class="role-chip ${roleBadgeClass[u.role] || 'role-usuario'}">${roleLabels[u.role] || u.role}</span></td>
        <td class="hide-mobile" style="color:var(--text-3); font-size:12.5px;">${escapeHtml(tecNome)}</td>
        <td class="hide-mobile">
          <div style="font-size:12px; color:var(--text-2); font-weight:500;">${formatDate(u.criadoEm)}</div>
          <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">${formatRelativeTime(u.criadoEm)}</div>
        </td>
        <td>
          <span style="display:inline-flex; align-items:center; gap:5px; font-size:12px; font-weight:600; color:${ativo ? 'var(--success)' : 'var(--text-muted)'}; background:${ativo ? 'var(--success-10)' : 'var(--bg-3)'}; padding:4px 8px; border-radius:12px;">
            <span style="width:6px; height:6px; border-radius:50%; background:${ativo ? 'var(--success)' : 'var(--text-muted)'};"></span>
            ${ativo ? 'Ativo' : 'Inativo'}
          </span>
        </td>
        <td style="padding-right:20px; text-align:right;">
          <div class="table-actions" style="justify-content:flex-end;" onclick="event.stopPropagation()">
            <button class="btn btn-sm" onclick="window._editarUsuario('${uid}')" style="background:var(--surface); border:1px solid var(--border); box-shadow:var(--shadow-sm); font-weight:600;">
              Editar
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

// ── Render Técnicos ──
function renderTecnicos() {
  const grid = document.getElementById('tecnicos-grid');
  if (!grid) return;

  const activeOS = Object.values(allOS).map(normalizeStatus).filter(o => o.status !== STATUS.FINALIZADA && o.status !== STATUS.CANCELADA);

  let entries = Object.entries(allTecnicos);

  if (searchTecnico) {
    entries = entries.filter(([id, t]) => 
      (t.nome || '').toLowerCase().includes(searchTecnico) ||
      (t.especialidade || '').toLowerCase().includes(searchTecnico)
    );
  }

  if (entries.length === 0) {
    grid.innerHTML = `<div class="dash-empty" style="grid-column:1/-1; padding:60px 20px;">
      <div class="dash-empty-icon">🔧</div>
      <h4>Nenhum técnico encontrado</h4>
      <p>${searchTecnico ? `Nenhum resultado para "<strong>${escapeHtml(searchTecnico)}</strong>"` : 'Adicione técnicos para atribuir às ordens de serviço.'}</p>
      ${searchTecnico ? `<button class="btn btn-sm mt-2" onclick="document.getElementById('search-tecnicos').value='';document.getElementById('search-tecnicos').dispatchEvent(new Event('input'))">Limpar busca</button>` : ''}
    </div>`;
    return;
  }

  grid.innerHTML = entries.map(([id, t]) => {
    const initials = getInitials(t.nome);
    const color = getAvatarColor(t.nome);
    const osCount = activeOS.filter(o => o.tecId === id).length;
    
    const isAtivo = t.ativo !== false;
    const statusDot = isAtivo ? 'var(--success)' : 'var(--text-muted)';
    const statusLabel = isAtivo ? 'Disponível' : 'Indisponível';

    return `
      <div class="card" style="cursor:pointer; transition:transform 0.2s, box-shadow 0.2s; position:relative; overflow:hidden; border:1px solid var(--border);" onmouseover="this.style.transform='translateY(-2px)';this.style.boxShadow='var(--shadow-md)'" onmouseout="this.style.transform='none';this.style.boxShadow='var(--shadow-sm)'" onclick="window._editarTecnico('${id}')">
        <!-- Accent bar -->
        <div style="position:absolute; top:0; left:0; right:0; height:4px; background:${isAtivo ? 'var(--accent)' : 'var(--text-muted)'};"></div>
        
        <div class="card-body" style="padding:24px 20px 20px; display:flex; flex-direction:column; gap:16px;">
          
          <div style="display:flex; justify-content:space-between; align-items:flex-start;">
            <div style="display:flex; gap:12px; align-items:center;">
              <div class="avatar avatar-lg ${color}" style="font-size:18px;">${initials}</div>
              <div>
                <div style="font-weight:700; color:var(--text); font-size:15.5px; margin-bottom:3px;">${escapeHtml(t.nome)}</div>
                <div style="font-size:12px; color:var(--text-2); display:flex; align-items:center; gap:6px;">
                  <span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:${statusDot};"></span>
                  ${statusLabel}
                </div>
              </div>
            </div>
            <button class="btn btn-sm btn-ghost" onclick="event.stopPropagation();window._editarTecnico('${id}')" style="padding:6px; margin:-6px;" title="Editar">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </button>
          </div>
          
          <div style="background:var(--bg-2); border-radius:8px; padding:12px 14px; display:flex; flex-direction:column; gap:8px; margin-top:4px;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; letter-spacing:0.05em;">Especialidade</span>
              <span style="font-size:12.5px; font-weight:600; color:var(--text);">${escapeHtml(t.especialidade || 'Geral')}</span>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; letter-spacing:0.05em;">OS em Andamento</span>
              <span style="font-size:13px; font-weight:800; color:${osCount > 0 ? 'var(--accent)' : 'var(--text-muted)'}; background:${osCount > 0 ? 'var(--accent-10)' : 'transparent'}; padding:${osCount > 0 ? '2px 8px' : '0'}; border-radius:12px;">${osCount}</span>
            </div>
          </div>
          
        </div>
      </div>
    `;
  }).join('');
}

// ── Render Convites ──
function renderConvites() {
  const tbody = document.getElementById('convites-tbody');
  if (!tbody) return;

  let entries = Object.entries(allConvites);

  if (filterConvite === 'pendentes') {
    entries = entries.filter(([token, c]) => !c.usado);
  } else if (filterConvite === 'utilizados') {
    entries = entries.filter(([token, c]) => c.usado);
  }

  if (searchConvite) {
    entries = entries.filter(([token, c]) => 
      (c.nome || '').toLowerCase().includes(searchConvite) ||
      (c.email || '').toLowerCase().includes(searchConvite)
    );
  }

  if (entries.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5">
      <div class="dash-empty" style="padding: 60px 20px;">
        <div class="dash-empty-icon">📧</div>
        <h4>Nenhum convite encontrado</h4>
        <p>${searchConvite || filterConvite !== 'todos' ? 'Não há convites com os filtros selecionados.' : 'Gere convites para adicionar novos usuários.'}</p>
        ${searchConvite ? `<button class="btn btn-sm mt-2" onclick="document.getElementById('search-convites').value='';document.getElementById('search-convites').dispatchEvent(new Event('input'))">Limpar busca</button>` : ''}
      </div>
    </td></tr>`;
    return;
  }

  const roleLabel = { admin: 'Administrador', tecnico: 'Técnico', usuario: 'Usuário' };
  const roleBadgeClass = { admin: 'role-admin', tecnico: 'role-tecnico', usuario: 'role-usuario' };

  tbody.innerHTML = entries.map(([token, c]) => {
    const isMassa = c.tipo === 'massa';
    const utils = c.utilizacoes || 0;
    const lim = c.limite || 1;
    const isEncerrado = c.usado;

    return `
      <tr style="transition:background 0.15s;" onmouseover="this.style.background='var(--surface-2)'" onmouseout="this.style.background='transparent'">
        <td style="padding-left:20px;">
          <div style="font-weight:600; color:var(--text); font-size:13.5px; margin-bottom:2px;">
            ${isMassa ? escapeHtml(c.nome || 'Convite em Massa') : escapeHtml(c.nome || '—')}
          </div>
          <div style="font-size:11.5px; color:var(--text-3); display:flex; align-items:center; gap:6px;">
            <span style="background:var(--bg-3); padding:2px 6px; border-radius:4px; font-weight:600; font-size:10px; color:var(--text-muted); text-transform:uppercase;">${isMassa ? 'Em Massa' : 'Individual'}</span>
            ${isMassa ? 'Várias contas' : escapeHtml(c.email || 'Sem e-mail pré-definido')}
          </div>
        </td>
        <td><span class="role-chip ${roleBadgeClass[c.role] || 'role-usuario'}">${roleLabel[c.role] || c.role}</span></td>
        <td class="hide-mobile">
          <div style="font-size:13px; font-weight:700; color:${isEncerrado ? 'var(--text-muted)' : 'var(--accent)'}; display:inline-flex; align-items:center; gap:4px; background:var(--bg-2); padding:4px 8px; border-radius:6px; border:1px solid var(--border);">
            ${isMassa ? `${utils} / ${lim}` : `${utils} / 1`}
          </div>
        </td>
        <td>
          <span style="display:inline-flex; align-items:center; gap:5px; font-size:12px; font-weight:600; color:${isEncerrado ? 'var(--text-muted)' : 'var(--success)'}; background:${isEncerrado ? 'var(--bg-3)' : 'var(--success-10)'}; padding:4px 8px; border-radius:12px;">
            <span style="width:6px; height:6px; border-radius:50%; background:${isEncerrado ? 'var(--text-muted)' : 'var(--success)'};"></span>
            ${isEncerrado ? 'Encerrado' : 'Ativo'}
          </span>
        </td>
        <td style="padding-right:20px; text-align:right;">
          <div class="table-actions" style="justify-content:flex-end;">
            ${!isEncerrado ? `
              <button class="btn btn-sm btn-ghost" onclick="window._copyInviteLink('${token}')" title="Copiar link" style="font-weight:500; color:var(--accent);">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" width="14" height="14" style="margin-right:4px;"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>
                Copiar
              </button>
            ` : '<span style="font-size:11px; color:var(--text-muted); font-weight:500; padding-right:12px;">Esgotado</span>'}
            
            <button class="btn btn-sm btn-ghost" onclick="window._deleteConvite('${token}')" title="Excluir convite" style="color:var(--danger); padding:0 8px;">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" width="14" height="14"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6"/></svg>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

// ── Populate Tech Selects ──
function renderTecSelect(selectId, includeTecId, emptyText) {
  const sel = document.getElementById(selectId);
  if (!sel) return;
  const s = sel.value;

  const vinculados = new Set(
    Object.values(allUsuarios).filter(u => u.tecId).map(u => u.tecId)
  );

  const disponiveis = Object.entries(allTecnicos).filter(([id, t]) => {
    if (t.status === 'inativo' || t.ativo === false) return false;
    if (id === includeTecId) return true;
    return !vinculados.has(id);
  });

  const opts = disponiveis.map(([id, t]) => {
    const tel = t.telefone || 'Sem telefone';
    const esp = t.especialidade || 'Geral';
    return `<option value="${id}">📱 ${escapeHtml(tel)} • ${escapeHtml(esp)} - ${escapeHtml(t.nome)}</option>`;
  }).join('');

  let emptyState = document.getElementById(selectId + '-empty');
  if (!emptyState) {
    emptyState = document.createElement('div');
    emptyState.id = selectId + '-empty';
    emptyState.innerHTML = `
      <div style="font-size:13px; color:var(--text-muted); margin-bottom:8px;">Nenhum técnico disponível para vinculação.</div>
      <button type="button" class="btn btn-sm btn-outline" style="width:100%;" onclick="document.querySelector('[data-tab=\\'tecnicos\\']').click(); document.getElementById('btn-novo-tecnico').click(); const d = document.querySelector('.drawer.open'); if(d){ d.classList.remove('open'); document.getElementById('drawer-overlay')?.classList.remove('open'); }">Cadastrar Técnico</button>
    `;
    sel.parentNode.insertBefore(emptyState, sel.nextSibling);
  }

  if (disponiveis.length === 0) {
    sel.style.display = 'none';
    emptyState.style.display = 'block';
    sel.innerHTML = `<option value="">${emptyText}</option>`;
  } else {
    sel.style.display = '';
    emptyState.style.display = 'none';
    sel.innerHTML = `<option value="">${emptyText}</option>${opts}`;
  }

  if (includeTecId) {
    sel.value = includeTecId;
  } else if (s && disponiveis.some(([id]) => id === s)) {
    sel.value = s;
  } else {
    sel.value = '';
  }
}

function populateTecSelects() {
  renderTecSelect('c-tecid', null, 'Selecionar técnico...');
}

// ── Convite Drawer ──
function setupConviteDrawer(user) {
  let conviteMode = 'individual';
  let generatedLinks = [];
  let isEmailManuallyEdited = false;

  const emailInput = document.getElementById('c-email');
  const manualCheckbox = document.getElementById('c-email-manual');

  const updateAutoEmail = () => {
    if (isEmailManuallyEdited || conviteMode !== 'individual') return;
    const nome = document.getElementById('c-nome').value.trim();
    if (!nome) {
      emailInput.value = '';
      return;
    }
    const role = document.getElementById('c-role').value;
    
    // Regra: Primeiro e Último nome (ignorando preposições)
    const ignoreList = ['de', 'da', 'do', 'das', 'dos', 'e'];
    let words = nome.split(/\s+/).filter(w => !ignoreList.includes(w.toLowerCase()));
    
    let baseName = '';
    if (words.length > 1) {
      baseName = `${words[0]} ${words[words.length - 1]}`;
    } else if (words.length === 1) {
      baseName = words[0];
    }
    
    // Normalização
    let normalized = baseName.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    normalized = normalized.toLowerCase();
    normalized = normalized.replace(/[^a-z0-9 ]/g, "");
    normalized = normalized.trim().replace(/\s+/g, ".");
    normalized = normalized.replace(/\.+/g, "."); // remove duplicate dots
    
    let prefix = '';
    if (role === 'admin') prefix = 'adm.';
    else if (role === 'tecnico') prefix = 'tec.';
    
    let proposedEmail = `${prefix}${normalized}@bomigroup.com`;
    
    // Validação de Duplicidade
    let counter = 1;
    while(true) {
      let isTaken = false;
      
      // Checa em Usuários Ativos
      for (let uid in allUsuarios) {
        if (allUsuarios[uid].email === proposedEmail) { isTaken = true; break; }
      }
      
      // Checa em Convites Pendentes
      if (!isTaken) {
        for (let token in allConvites) {
          if (allConvites[token].email === proposedEmail && !allConvites[token].usado) { isTaken = true; break; }
        }
      }
      
      if (!isTaken) break;
      
      counter++;
      proposedEmail = `${prefix}${normalized}${counter}@bomigroup.com`;
    }
    
    emailInput.value = proposedEmail;
  };

  manualCheckbox?.addEventListener('change', (e) => {
    isEmailManuallyEdited = e.target.checked;
    emailInput.disabled = !isEmailManuallyEdited;
    emailInput.style.backgroundColor = isEmailManuallyEdited ? 'var(--bg)' : 'var(--bg-2)';
    if (!isEmailManuallyEdited) {
      updateAutoEmail(); // Recalcula se desmarcar
    }
  });

  document.querySelectorAll('.tab-btn-convite').forEach(btn => {
    btn.addEventListener('click', () => {
      conviteMode = btn.dataset.mode;
      document.querySelectorAll('.tab-btn-convite').forEach(b => {
        const isActive = b.dataset.mode === conviteMode;
        b.style.borderBottomColor = isActive ? 'var(--accent)' : 'transparent';
        b.style.color = isActive ? 'var(--accent)' : 'var(--text-muted)';
        b.style.fontWeight = isActive ? '600' : '500';
      });
      document.getElementById('c-mode-individual').classList.toggle('hidden', conviteMode !== 'individual');
      document.getElementById('c-mode-massa').classList.toggle('hidden', conviteMode !== 'massa');
      
      // hide results on switch
      document.getElementById('c-link-result').classList.add('hidden');
      document.getElementById('c-mass-result').classList.add('hidden');
    });
  });

  document.getElementById('btn-novo-convite')?.addEventListener('click', () => {
    document.getElementById('c-nome').value = '';
    
    isEmailManuallyEdited = false;
    if (manualCheckbox) manualCheckbox.checked = false;
    if (emailInput) {
      emailInput.value = '';
      emailInput.disabled = true;
      emailInput.style.backgroundColor = 'var(--bg-2)';
    }

    document.getElementById('c-limite').value = '10';
    document.getElementById('c-massa-nome').value = '';
    document.getElementById('c-role').value = 'usuario';
    document.getElementById('c-link-result')?.classList.add('hidden');
    document.getElementById('c-mass-result')?.classList.add('hidden');
    document.getElementById('c-tec-group').style.display = 'none';
    generatedLinks = [];
    openDrawer('drawer-convite');
  });

  document.getElementById('drawer-convite-close')?.addEventListener('click', () => closeDrawer('drawer-convite'));
  document.getElementById('btn-cancelar-convite')?.addEventListener('click', () => closeDrawer('drawer-convite'));

  document.getElementById('c-nome')?.addEventListener('input', updateAutoEmail);

  document.getElementById('c-role')?.addEventListener('change', (e) => {
    document.getElementById('c-tec-group').style.display = e.target.value === 'tecnico' ? '' : 'none';
    updateAutoEmail();
  });

  document.getElementById('btn-gerar-convite')?.addEventListener('click', async () => {
    const role  = document.getElementById('c-role').value;
    const tecId = document.getElementById('c-tecid')?.value || null;
    const btn = document.getElementById('btn-gerar-convite');

    if (conviteMode === 'individual') {
      const nome  = document.getElementById('c-nome').value.trim();
      const email = document.getElementById('c-email').value.trim();
      
      if (!nome) { showToast('Informe o nome do usuário.', 'warning'); return; }
      if (role === 'tecnico' && !tecId) { showToast('Selecione o técnico vinculado.', 'warning'); return; }

      btn.disabled = true;
      btn.textContent = 'Gerando...';

      try {
        const token = await criarConvite({ nome, role, email: email || null, tecId });
        const link = `${location.origin}/cadastro.html?token=${token}`;

        document.getElementById('c-link-text').textContent = link;
        document.getElementById('c-link-result').classList.remove('hidden');
        showToast('Convite gerado! Compartilhe o link.', 'success');

        document.getElementById('btn-copy-link').onclick = async () => {
          await copyToClipboard(link);
          showToast('Link copiado!', 'success');
        };
      } catch (err) {
        showToast('Erro ao gerar convite.', 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Gerar Convite';
      }

    } else {
      // Mass Mode
      const nome = document.getElementById('c-massa-nome').value.trim() || 'Link em Massa';
      const limite = parseInt(document.getElementById('c-limite').value, 10);
      
      if (isNaN(limite) || limite < 2 || limite > 1000) { showToast('Informe um limite válido (2 a 1000).', 'warning'); return; }
      if (role === 'tecnico') { showToast('Para gerar convites de técnicos, use o modo individual para vincular cada técnico corretamente.', 'warning'); return; }

      btn.disabled = true;
      btn.textContent = 'Gerando...';

      try {
        const token = await criarConvite({ nome, role, email: null, tecId: null, tipo: 'massa', limite });
        const link = `${location.origin}/cadastro.html?token=${token}`;
        
        document.getElementById('c-link-text').textContent = link;
        document.getElementById('c-link-result').classList.remove('hidden');
        showToast(`Link em massa gerado (Limite: ${limite})!`, 'success');

        document.getElementById('btn-copy-link').onclick = async () => {
          await copyToClipboard(link);
          showToast('Link copiado!', 'success');
        };
      } catch (err) {
        showToast('Erro ao gerar convite em massa.', 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Gerar Convite';
      }
    }
  });
}

// ── Copy invite link ──
window._copyInviteLink = async (token) => {
  const link = `${location.origin}/cadastro.html?token=${token}`;
  await copyToClipboard(link);
  showToast('Link copiado!', 'success');
};

// ── Delete convite ──
window._deleteConvite = async (token) => {
  const ok = await confirmAction({
    title: 'Excluir Convite',
    message: 'O link ficará inválido. Confirma a exclusão?',
    confirm: 'Excluir', danger: true
  });
  if (!ok) return;
  try {
    await remove(ref(database, `convites/${token}`));
    showToast('Convite excluído.', 'success');
  } catch { showToast('Erro ao excluir convite.', 'error'); }
};

// ── Editar Usuário (modal) ──
window._editarUsuario = (uid) => {
  const u = allUsuarios[uid];
  if (!u) return;
  document.getElementById('edit-uid').value = uid;
  document.getElementById('edit-role').value = u.role || 'usuario';
  
  // Renderizar options do select edit-tecid incluindo o tecnico atual, e selecionar
  renderTecSelect('edit-tecid', u.tecId || null, 'Nenhum');
  
  // Lidar com setor (legado ou ID)
  const selSetor = document.getElementById('edit-setor');
  if (u.setor && !allSetores[u.setor] && ![...selSetor.options].some(o => o.value === u.setor)) {
    // Injetar opção legada se não existir
    const opt = document.createElement('option');
    opt.value = u.setor;
    opt.textContent = `${u.setor} (Legado)`;
    selSetor.appendChild(opt);
  }
  selSetor.value = u.setor || '';
  
  document.getElementById('edit-ativo').value = String(u.ativo !== false);
  document.getElementById('modal-editar-usuario').classList.remove('hidden');
  
  // Atualiza exibição do técnico
  document.getElementById('edit-tec-group').style.display = (u.role === 'tecnico') ? '' : 'none';
};

function setupEditModal() {
  const closeModal = () => document.getElementById('modal-editar-usuario').classList.add('hidden');
  document.getElementById('modal-editar-close')?.addEventListener('click', closeModal);
  document.getElementById('modal-editar-cancel')?.addEventListener('click', closeModal);
  document.getElementById('modal-editar-backdrop')?.addEventListener('click', (e) => {
    if (e.target === document.getElementById('modal-editar-backdrop')) closeModal();
  });

  document.getElementById('btn-delete-usuario')?.addEventListener('click', async () => {
    const uid = document.getElementById('edit-uid').value;
    if (!uid) return;

    if (uid === getUsuarioAtual()?.uid) {
      showToast('Você não pode excluir sua própria conta.', 'warning');
      return;
    }
    
    const userToDel = allUsuarios[uid];
    if (userToDel?.criadoAutomaticamente) {
      showToast('Não é permitido excluir o administrador principal da empresa.', 'error');
      return;
    }

    closeModal(); // fecha o modal de edição
    
    // Preparar o modal de exclusão
    const exModal = document.getElementById('modal-excluir-usuario');
    exModal.classList.remove('hidden');
    document.getElementById('check-confirm-exclusao').checked = false;
    document.getElementById('btn-confirmar-exclusao').disabled = true;
    
    // Verificar se possui OS
    try {
      const osList = await UserService.checkUserOS(uid);
      const reatribuirContainer = document.getElementById('excluir-reatribuir-container');
      const selectTec = document.getElementById('select-reatribuir-tec');
      
      if (osList.length > 0) {
        reatribuirContainer.classList.remove('hidden');
        // Popula o select excluindo o técnico atual
        renderTecSelect('select-reatribuir-tec', null, 'Selecione um técnico...');
        for (let i = 0; i < selectTec.options.length; i++) {
           if (selectTec.options[i].value === uid) { // Não reatribuir para si mesmo (que está sendo excluído)
             selectTec.options[i].disabled = true;
           }
        }
      } else {
        reatribuirContainer.classList.add('hidden');
        selectTec.innerHTML = '<option value="">Selecione um técnico...</option>'; // reset
      }
      
      // Armazena o uid sendo apagado globalmente ou em dataset para o botão de confirmação usar
      document.getElementById('btn-confirmar-exclusao').dataset.uid = uid;
      
    } catch(e) {
      console.error(e);
      showToast("Erro ao verificar OS do usuário.", "error");
    }
  });

  document.getElementById('btn-salvar-edicao')?.addEventListener('click', async () => {
    const uid   = document.getElementById('edit-uid').value;
    const role  = document.getElementById('edit-role').value;
    const tecId = document.getElementById('edit-tecid').value || null;
    const setor = document.getElementById('edit-setor').value || null;
    const ativo = document.getElementById('edit-ativo').value === 'true';

    if (!uid) return;
    const btn = document.getElementById('btn-salvar-edicao');
    btn.disabled = true;
    try {
      // Verifica se houve mudança de status de ativação para disparar o UserService
      const usuarioAnterior = allUsuarios[uid];
      if (usuarioAnterior && String(usuarioAnterior.ativo) !== String(ativo)) {
        if (ativo) {
          await UserService.reactivateUser(uid, "Reativado manualmente via painel");
        } else {
          await UserService.deactivateUser(uid, "Desativado manualmente via painel");
        }
      }
      
      // Salva os demais campos
      await update(ref(database, `usuarios/${uid}`), { role, tecId, setor, ativo });
      // Vincula o cadastro de técnico ao login, para a OS atribuída aparecer no painel dele
      if (tecId) await update(ref(database, `tecnicos/${tecId}`), { uid });
      closeModal();
      showToast('Usuário atualizado!', 'success');
    } catch { showToast('Erro ao atualizar usuário.', 'error'); }
    finally { btn.disabled = false; }
  });
}

// ── Exclusão Avançada (Danger Zone) ──
function setupExcluirModal() {
  const modal = document.getElementById('modal-excluir-usuario');
  const btnConfirm = document.getElementById('btn-confirmar-exclusao');
  const checkbox = document.getElementById('check-confirm-exclusao');
  const btnCancel = document.getElementById('modal-excluir-cancel');
  const btnClose = document.getElementById('modal-excluir-close');
  
  const closeExcluirModal = () => {
    modal.classList.add('hidden');
    delete btnConfirm.dataset.uid;
  };
  
  btnCancel?.addEventListener('click', closeExcluirModal);
  btnClose?.addEventListener('click', closeExcluirModal);
  document.getElementById('modal-excluir-backdrop')?.addEventListener('click', (e) => {
    if (e.target === document.getElementById('modal-excluir-backdrop')) closeExcluirModal();
  });
  
  checkbox?.addEventListener('change', (e) => {
    btnConfirm.disabled = !e.target.checked;
  });
  
  btnConfirm?.addEventListener('click', async () => {
    const uid = btnConfirm.dataset.uid;
    if (!uid) return;
    
    // Verificar se container de reatribuição está visível
    const reatribuirContainer = document.getElementById('excluir-reatribuir-container');
    let reassignToUid = null;
    let newTecNome = null;
    
    if (!reatribuirContainer.classList.contains('hidden')) {
      const selectTec = document.getElementById('select-reatribuir-tec');
      reassignToUid = selectTec.value;
      if (!reassignToUid) {
        showToast("Você deve selecionar um técnico para transferir as OS.", "warning");
        return;
      }
      newTecNome = selectTec.options[selectTec.selectedIndex].text;
    }
    
    btnConfirm.disabled = true;
    try {
      await UserService.hardDeleteUser(uid, reassignToUid, newTecNome);
      closeExcluirModal();
      showToast('Usuário excluído definitivamente.', 'success');
    } catch (e) {
      console.error(e);
      showToast(e.message || 'Erro ao excluir usuário.', 'error');
    } finally {
      btnConfirm.disabled = false;
    }
  });
}

// ── Técnico Drawer ──
function setupTecnicoDrawer() {
  document.getElementById('btn-novo-tecnico')?.addEventListener('click', () => {
    document.getElementById('tec-edit-id').value = '';
    document.getElementById('tec-nome').value = '';
    document.getElementById('tec-email').value = '';
    document.getElementById('tec-tel').value = '';
    document.getElementById('tec-especialidade').value = '';
    document.getElementById('tec-obs').value = '';
    document.getElementById('drawer-tec-title').textContent = 'Novo Técnico';
    document.getElementById('btn-delete-tec')?.classList.add('hidden');
    openDrawer('drawer-tecnico');
  });

  document.getElementById('drawer-tecnico-close')?.addEventListener('click', () => closeDrawer('drawer-tecnico'));
  document.getElementById('btn-cancelar-tec')?.addEventListener('click', () => closeDrawer('drawer-tecnico'));

  document.getElementById('btn-salvar-tec')?.addEventListener('click', async () => {
    const id  = document.getElementById('tec-edit-id').value;
    const nome = document.getElementById('tec-nome').value.trim();
    if (!nome) { showToast('Informe o nome do técnico.', 'warning'); return; }

    const data = {
      nome,
      email: document.getElementById('tec-email').value.trim() || null,
      telefone: document.getElementById('tec-tel').value.trim() || null,
      especialidade: document.getElementById('tec-especialidade').value.trim() || null,
      obs: document.getElementById('tec-obs').value.trim() || null,
      ativo: true
    };

    const btn = document.getElementById('btn-salvar-tec');
    btn.disabled = true;
    try {
      if (id) {
        await update(ref(database, `tecnicos/${id}`), data);
        showToast('Técnico atualizado!', 'success');
      } else {
        await push(ref(database, 'tecnicos'), data);
        showToast(`Técnico ${nome} cadastrado!`, 'success');
      }
      closeDrawer('drawer-tecnico');
    } catch { showToast('Erro ao salvar técnico.', 'error'); }
    finally { btn.disabled = false; }
  });

  document.getElementById('btn-delete-tec')?.addEventListener('click', async () => {
    const id = document.getElementById('tec-edit-id').value;
    if (!id) return;
    const ok = await confirmAction({
      title: 'Excluir Técnico',
      message: 'O técnico será removido. OS existentes não serão afetadas.',
      confirm: 'Excluir', danger: true
    });
    if (!ok) return;
    try {
      await remove(ref(database, `tecnicos/${id}`));
      closeDrawer('drawer-tecnico');
      showToast('Técnico excluído.', 'success');
    } catch { showToast('Erro ao excluir.', 'error'); }
  });
}

window._editarTecnico = (id) => {
  const t = allTecnicos[id];
  if (!t) return;
  document.getElementById('tec-edit-id').value = id;
  document.getElementById('tec-nome').value = t.nome || '';
  document.getElementById('tec-email').value = t.email || '';
  document.getElementById('tec-tel').value = t.telefone || '';
  document.getElementById('tec-especialidade').value = t.especialidade || '';
  document.getElementById('tec-obs').value = t.obs || '';
  document.getElementById('drawer-tec-title').textContent = 'Editar Técnico';
  document.getElementById('btn-delete-tec')?.classList.remove('hidden');
  openDrawer('drawer-tecnico');
};

// ── Setores ──
let allSetores = {};

function populateSetorSelects() {
  const selSetor = document.getElementById('edit-setor');
  if (!selSetor) return;
  const currentVal = selSetor.value;
  selSetor.innerHTML = '<option value="">Nenhum</option>';
  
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

function renderSetores() {
  const tbody = document.getElementById('setores-tbody');
  if (!tbody) return;

  let entries = Object.entries(allSetores);

  if (searchSetores) {
    entries = entries.filter(([id, s]) => 
      (s.nome || '').toLowerCase().includes(searchSetores) ||
      (s.sigla || '').toLowerCase().includes(searchSetores)
    );
  }

  if (entries.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4">
      <div class="dash-empty" style="padding: 60px 20px;">
        <div class="dash-empty-icon" style="font-size:32px;">🏢</div>
        <h4>Nenhum setor encontrado</h4>
        <p>Cadastre os setores oficiais da sua empresa.</p>
      </div>
    </td></tr>`;
    return;
  }

  tbody.innerHTML = entries.sort((a,b) => a[1].nome.localeCompare(b[1].nome)).map(([id, s]) => {
    const ativo = s.ativo !== false;
    return `
      <tr style="cursor:pointer; transition:background 0.15s;" onclick="window._editarSetor('${id}')" onmouseover="this.style.background='var(--surface-2)'" onmouseout="this.style.background='transparent'">
        <td style="padding-left:20px;">
          <div style="display:flex; align-items:center; gap:12px;">
            <div style="width:32px; height:32px; border-radius:8px; background:${s.cor}20; display:flex; align-items:center; justify-content:center; color:${s.cor}; font-weight:700; font-size:12px;">
              ${escapeHtml(s.sigla)}
            </div>
            <div style="font-weight:600; color:var(--text); font-size:13.5px;">${escapeHtml(s.nome)}</div>
          </div>
        </td>
        <td class="hide-mobile" style="color:var(--text-3); font-size:13px;">${escapeHtml(s.descricao || '—')}</td>
        <td>
          <span style="display:inline-flex; align-items:center; gap:5px; font-size:12px; font-weight:600; color:${ativo ? 'var(--success)' : 'var(--text-muted)'}; background:${ativo ? 'var(--success-10)' : 'var(--bg-3)'}; padding:4px 8px; border-radius:12px;">
            <span style="width:6px; height:6px; border-radius:50%; background:${ativo ? 'var(--success)' : 'var(--text-muted)'};"></span>
            ${ativo ? 'Ativo' : 'Inativo'}
          </span>
        </td>
        <td style="padding-right:20px; text-align:right;">
          <div class="table-actions" style="justify-content:flex-end;" onclick="event.stopPropagation()">
            <button class="btn btn-sm" onclick="window._editarSetor('${id}')" style="background:var(--surface); border:1px solid var(--border); box-shadow:var(--shadow-sm); font-weight:600;">
              Editar
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function setupSetorDrawer() {
  document.getElementById('btn-novo-setor')?.addEventListener('click', () => {
    document.getElementById('setor-edit-id').value = '';
    document.getElementById('setor-nome').value = '';
    document.getElementById('setor-sigla').value = '';
    document.getElementById('setor-cor').value = '#3b82f6';
    document.getElementById('setor-descricao').value = '';
    document.getElementById('setor-ativo').value = 'true';
    document.getElementById('drawer-setor-title').textContent = 'Novo Setor';
    document.getElementById('btn-delete-setor')?.classList.add('hidden');
    openDrawer('drawer-setor');
  });

  document.getElementById('drawer-setor-close')?.addEventListener('click', () => closeDrawer('drawer-setor'));
  document.getElementById('btn-cancelar-setor')?.addEventListener('click', () => closeDrawer('drawer-setor'));

  document.getElementById('btn-salvar-setor')?.addEventListener('click', async () => {
    const id = document.getElementById('setor-edit-id').value;
    const nome = document.getElementById('setor-nome').value.trim();
    const sigla = document.getElementById('setor-sigla').value.trim().toUpperCase();
    const cor = document.getElementById('setor-cor').value;
    const descricao = document.getElementById('setor-descricao').value.trim();
    const ativo = document.getElementById('setor-ativo').value === 'true';

    if (!nome || !sigla) {
      showToast('Nome e Sigla são obrigatórios.', 'warning');
      return;
    }

    const data = { nome, sigla, cor, descricao, ativo };

    const btn = document.getElementById('btn-salvar-setor');
    btn.disabled = true;
    try {
      if (id) {
        await update(ref(database, `setores/${id}`), data);
        showToast('Setor atualizado!', 'success');
      } else {
        await push(ref(database, 'setores'), data);
        showToast('Setor criado com sucesso!', 'success');
      }
      closeDrawer('drawer-setor');
    } catch { showToast('Erro ao salvar setor.', 'error'); }
    finally { btn.disabled = false; }
  });

  document.getElementById('btn-delete-setor')?.addEventListener('click', async () => {
    const id = document.getElementById('setor-edit-id').value;
    if (!id) return;
    
    const isInUseByUsuario = Object.values(allUsuarios || {}).some(u => u.setor === id);
    const isInUseByOS = Object.values(allOS || {}).some(o => o.setor === id);

    if (isInUseByUsuario || isInUseByOS) {
      showToast('Setor em uso por usuários ou OS. Desative-o em Status.', 'error');
      return;
    }

    const ok = await confirmAction({
      title: 'Excluir Setor',
      message: 'Esta ação não pode ser desfeita. Confirma a exclusão?',
      confirm: 'Excluir', danger: true
    });
    if (!ok) return;

    try {
      await remove(ref(database, `setores/${id}`));
      closeDrawer('drawer-setor');
      showToast('Setor excluído com sucesso.', 'success');
    } catch { showToast('Erro ao excluir setor.', 'error'); }
  });
}

window._editarSetor = (id) => {
  const s = allSetores[id];
  if (!s) return;
  document.getElementById('setor-edit-id').value = id;
  document.getElementById('setor-nome').value = s.nome || '';
  document.getElementById('setor-sigla').value = s.sigla || '';
  document.getElementById('setor-cor').value = s.cor || '#3b82f6';
  document.getElementById('setor-descricao').value = s.descricao || '';
  document.getElementById('setor-ativo').value = String(s.ativo !== false);
  document.getElementById('drawer-setor-title').textContent = 'Editar Setor';
  document.getElementById('btn-delete-setor')?.classList.remove('hidden');
  openDrawer('drawer-setor');
};
