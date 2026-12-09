import { requireAuth } from './auth.js';
import { initUI, showToast, renderSidebarUser, hideLoader } from './ui.js';
import { KnowledgeService } from './knowledge.js';

// Init
initUI();
let currentUser = null;
let currentCompanyId = 'default'; // Fallback se não houver multi-tenant real ainda
let currentType = 'Categoria';
let allEntities = [];
let editingId = null;

// Tags state
let currentSynonyms = [];
let currentKeywords = [];

requireAuth(['admin'], async (user) => {
  currentUser = user;
  if (user.empresaId) currentCompanyId = user.empresaId;
  
  renderSidebarUser(user);
  
  try {
    await KnowledgeService.loadKnowledge(currentCompanyId);
    setupPage();
  } catch (error) {
    console.error(error);
    showToast('Erro ao carregar conhecimentos.', 'danger');
  } finally {
    hideLoader();
  }
});

function setupPage() {
  // Sidebar Tabs
  document.querySelectorAll('.k-nav-item').forEach(item => {
    item.addEventListener('click', (e) => {
      document.querySelectorAll('.k-nav-item').forEach(n => n.classList.remove('active'));
      e.currentTarget.classList.add('active');
      currentType = e.currentTarget.dataset.type;
      
      const titleEl = document.getElementById('table-title');
      const btnText = document.getElementById('btn-nova-text');
      const explainBlock = document.getElementById('explain-block');
      
      if(titleEl) {
        if(currentType === 'Categoria') {
          titleEl.textContent = 'Categorias';
          if(btnText) btnText.textContent = 'Nova Categoria';
          if(explainBlock) explainBlock.innerHTML = `<div class="k-explain-title"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" width="16" height="16"><path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg> Como a IA utiliza Categorias</div><div class="k-explain-text">A IA classifica os serviços automaticamente identificando sintomas e tipos de problemas descritos pelos usuários.</div>`;
        }
        if(currentType === 'Local') {
          titleEl.textContent = 'Locais & Áreas';
          if(btnText) btnText.textContent = 'Novo Local';
          if(explainBlock) explainBlock.innerHTML = `<div class="k-explain-title"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" width="16" height="16"><path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg> Como a IA utiliza Locais</div><div class="k-explain-text">A IA infere o local correto mesmo quando o usuário usa termos informais (ex: "luz da recepção principal apagada").</div>`;
        }
        if(currentType === 'Equipamento') {
          titleEl.textContent = 'Equipamentos';
          if(btnText) btnText.textContent = 'Novo Equipamento';
          if(explainBlock) explainBlock.innerHTML = `<div class="k-explain-title"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" width="16" height="16"><path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg> Como a IA utiliza Equipamentos</div><div class="k-explain-text">A IA cruza o relato com a sua base de ativos para deduzir qual máquina específica apresentou falha.</div>`;
        }
        if(currentType === 'Prioridade') {
          titleEl.textContent = 'Prioridades';
          if(btnText) btnText.textContent = 'Nova Prioridade';
          if(explainBlock) explainBlock.innerHTML = `<div class="k-explain-title"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" width="16" height="16"><path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg> Como a IA utiliza Prioridades</div><div class="k-explain-text">A IA eleva a prioridade de chamados criticamente urgentes baseada no sentimento e palavras-chave de risco.</div>`;
        }
      }
      
      renderTable();
    });
  });

  // Buttons
  document.getElementById('btn-nova-entidade')?.addEventListener('click', openDrawerNew);
  document.getElementById('btn-ensinar-manual')?.addEventListener('click', openDrawerNew);
  document.getElementById('btn-empty-manual')?.addEventListener('click', openDrawerNew);
  
  document.getElementById('drawer-entity-close')?.addEventListener('click', closeDrawerEntity);
  document.getElementById('btn-cancel-entity')?.addEventListener('click', closeDrawerEntity);
  document.getElementById('btn-save-entity')?.addEventListener('click', saveEntity);
  document.getElementById('btn-test')?.addEventListener('click', testEntity);

  // Search
  document.getElementById('search-entities')?.addEventListener('input', renderTable);

  // Tags Inputs
  setupTagsInput('synonyms-input', currentSynonyms, 'synonyms-container');
  setupTagsInput('keywords-input', currentKeywords, 'keywords-container');

  // Selectors
  document.querySelectorAll('.color-opt').forEach(opt => {
    opt.addEventListener('click', (e) => {
      document.querySelectorAll('.color-opt').forEach(o => o.classList.remove('active'));
      e.currentTarget.classList.add('active');
    });
  });
  
  document.querySelectorAll('.icon-opt').forEach(opt => {
    opt.addEventListener('click', (e) => {
      document.querySelectorAll('.icon-opt').forEach(o => o.classList.remove('active'));
      e.currentTarget.classList.add('active');
    });
  });

  renderTable();
}

function renderTable() {
  allEntities = KnowledgeService.getEntities(currentType);
  const search = (document.getElementById('search-entities')?.value || '').toLowerCase();
  
  // Dashboard & Badges Update
  const allInSystem = KnowledgeService.getEntities(); // Get everything
  const catCount = allInSystem.filter(e => e.type === 'Categoria').length;
  const eqCount = allInSystem.filter(e => e.type === 'Equipamento').length;
  const locCount = allInSystem.filter(e => e.type === 'Local').length;
  const priCount = allInSystem.filter(e => e.type === 'Prioridade').length;
  const totalCount = allInSystem.length;

  if(document.getElementById('dash-total')) document.getElementById('dash-total').textContent = totalCount;
  if(document.getElementById('dash-cat')) document.getElementById('dash-cat').textContent = catCount;
  if(document.getElementById('dash-eq')) document.getElementById('dash-eq').textContent = eqCount;
  if(document.getElementById('dash-loc')) document.getElementById('dash-loc').textContent = locCount;
  if(document.getElementById('dash-pri')) document.getElementById('dash-pri').textContent = priCount;
  
  let coverage = 0;
  if (catCount > 2) coverage += 25; else if (catCount > 0) coverage += 10;
  if (eqCount > 2) coverage += 25; else if (eqCount > 0) coverage += 10;
  if (locCount > 2) coverage += 25; else if (locCount > 0) coverage += 10;
  if (priCount > 2) coverage += 25; else if (priCount > 0) coverage += 10;
  if(document.getElementById('dash-cobertura')) document.getElementById('dash-cobertura').textContent = coverage + '%';

  if(document.getElementById('badge-cat')) document.getElementById('badge-cat').textContent = catCount;
  if(document.getElementById('badge-loc')) document.getElementById('badge-loc').textContent = locCount;
  if(document.getElementById('badge-eq')) document.getElementById('badge-eq').textContent = eqCount;
  if(document.getElementById('badge-pri')) document.getElementById('badge-pri').textContent = priCount;

  let filtered = allEntities;
  if(search) {
    filtered = allEntities.filter(e => 
      e.name.toLowerCase().includes(search) || 
      (e.synonyms && e.synonyms.some(s => s.toLowerCase().includes(search))) ||
      (e.keywords && e.keywords.some(k => k.toLowerCase().includes(search)))
    );
  }

  const tbody = document.getElementById('entities-tbody');
  if(!tbody) return;
  tbody.innerHTML = '';
  
  const subtitleEl = document.getElementById('table-subtitle');
  if(subtitleEl) {
    subtitleEl.textContent = `${filtered.length} entidades cadastradas`;
  }

  const tableContainer = document.getElementById('table-container');
  const emptyState = document.getElementById('empty-state-container');

  if (filtered.length === 0) {
    if (search) {
      if(tableContainer) tableContainer.style.display = 'block';
      if(emptyState) emptyState.style.display = 'none';
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-muted); padding:32px;">Nenhuma entidade encontrada na busca.</td></tr>`;
    } else {
      if(tableContainer) tableContainer.style.display = 'none';
      if(emptyState) emptyState.style.display = 'flex';
      const typeLabel = currentType === 'Local' ? 'um Local' : (currentType === 'Equipamento' ? 'um Equipamento' : 'uma ' + currentType);
      const btnManual = document.getElementById('btn-empty-manual');
      if (btnManual) btnManual.textContent = `Ensinar ${typeLabel} Manualmente`;
    }
    return;
  }

  if(tableContainer) tableContainer.style.display = 'block';
  if(emptyState) emptyState.style.display = 'none';

  filtered.forEach(entity => {
    const statusBadge = entity.status === 'active' 
      ? `<span class="badge" style="background:var(--success-10); color:var(--success-dark);">Ativo</span>`
      : `<span class="badge" style="background:var(--bg-3); color:var(--text-muted);">Inativo</span>`;
      
    const keysCount = (entity.keywords || []).length;
    const color = (entity.metadata && entity.metadata.color) ? entity.metadata.color : 'transparent';
    
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>
        <div style="display:flex; align-items:center; gap:8px;">
          <div style="width:12px; height:12px; border-radius:50%; background:${color}; flex-shrink:0;"></div>
          <span style="font-weight:600; color:var(--text);">${escapeHtml(entity.name)}</span>
        </div>
      </td>
      <td style="color:var(--text-2); max-width:200px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(entity.description || '-')}</td>
      <td>
        <div style="display:flex; gap:4px; flex-wrap:wrap;">
          <span class="badge" style="background:var(--bg-3);">${keysCount} palavras</span>
        </div>
      </td>
      <td>${statusBadge}</td>
      <td>
        <button class="btn btn-sm btn-edit" data-id="${entity.id}">Editar</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
  
  document.querySelectorAll('.btn-edit').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const id = e.currentTarget.dataset.id;
      const entity = allEntities.find(en => en.id === id);
      if(entity) openDrawerEdit(entity);
    });
  });
}

function openDrawerNew() {
  editingId = null;
  document.getElementById('drawer-entity-title').textContent = `Novo ${currentType}`;
  
  document.getElementById('f-id').value = '';
  document.getElementById('f-name').value = '';
  document.getElementById('f-desc').value = '';
  document.getElementById('f-status').value = 'active';
  
  currentSynonyms = [];
  currentKeywords = [];
  renderTags('synonyms-container', currentSynonyms);
  renderTags('keywords-container', currentKeywords);
  
  // Reset selects
  document.querySelectorAll('.color-opt').forEach(o => o.classList.remove('active'));
  document.querySelector('.color-opt[data-color="#6b7280"]')?.classList.add('active');
  
  document.querySelectorAll('.icon-opt').forEach(o => o.classList.remove('active'));
  document.querySelector('.icon-opt[data-icon="zap"]')?.classList.add('active');
  
  document.getElementById('test-result').innerHTML = '';
  document.getElementById('test-input').value = '';
  
  document.getElementById('drawer-entity').classList.add('open');
  document.getElementById('overlay').classList.add('active');
}

function openDrawerEdit(entity) {
  editingId = entity.id;
  document.getElementById('drawer-entity-title').textContent = `Editar ${currentType}`;
  
  document.getElementById('f-id').value = entity.id;
  document.getElementById('f-name').value = entity.name;
  document.getElementById('f-desc').value = entity.description || '';
  document.getElementById('f-status').value = entity.status;
  
  currentSynonyms = [...(entity.synonyms || [])];
  currentKeywords = [...(entity.keywords || [])];
  renderTags('synonyms-container', currentSynonyms);
  renderTags('keywords-container', currentKeywords);
  
  const color = entity.metadata?.color || '#6b7280';
  document.querySelectorAll('.color-opt').forEach(o => o.classList.remove('active'));
  document.querySelector(`.color-opt[data-color="${color}"]`)?.classList.add('active');
  
  const icon = entity.metadata?.icon || 'zap';
  document.querySelectorAll('.icon-opt').forEach(o => o.classList.remove('active'));
  document.querySelector(`.icon-opt[data-icon="${icon}"]`)?.classList.add('active');
  
  document.getElementById('test-result').innerHTML = '';
  document.getElementById('test-input').value = '';
  
  document.getElementById('drawer-entity').classList.add('open');
  document.getElementById('overlay').classList.add('active');
}

function closeDrawerEntity() {
  document.getElementById('drawer-entity').classList.remove('open');
  document.getElementById('overlay').classList.remove('active');
}

async function saveEntity() {
  const name = document.getElementById('f-name').value.trim();
  const desc = document.getElementById('f-desc').value.trim();
  const status = document.getElementById('f-status').value;
  
  const colorNode = document.querySelector('.color-opt.active');
  const color = colorNode ? colorNode.dataset.color : null;
  
  const iconNode = document.querySelector('.icon-opt.active');
  const icon = iconNode ? iconNode.dataset.icon : null;
  
  if (!name) {
    showToast('Nome é obrigatório.', 'warning');
    return;
  }
  
  // Limpar os arrays tirando vazios e usando a normalização exata de UI não do engine
  const cleanArray = (arr) => arr.map(t => t.trim()).filter(t => t);
  
  const id = editingId || crypto.randomUUID();
  const entityData = {
    type: currentType,
    name: name,
    description: desc,
    status: status,
    synonyms: cleanArray(currentSynonyms),
    keywords: cleanArray(currentKeywords),
    metadata: {
      color: color,
      icon: icon
    }
  };
  
  const btn = document.getElementById('btn-save-entity');
  const originalText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Salvando...';
  
  try {
    await KnowledgeService.saveEntity(currentCompanyId, id, entityData);
    
    showToast('Entidade salva com sucesso!', 'success');
    closeDrawerEntity();
    renderTable();
  } catch (error) {
    console.error(error);
    showToast('Erro ao salvar entidade.', 'danger');
  } finally {
    btn.disabled = false;
    btn.textContent = originalText;
  }
}

function testEntity() {
  const text = document.getElementById('test-input').value.trim();
  const resultDiv = document.getElementById('test-result');
  if(!text) {
    resultDiv.innerHTML = '<span style="color:var(--warning-dark);">Digite um texto para testar.</span>';
    return;
  }
  
  // Simulamos a entidade atual no cache para testar em tempo real mesmo sem salvar
  const tempEntity = {
    name: document.getElementById('f-name').value.trim(),
    synonyms: currentSynonyms,
    keywords: currentKeywords
  };
  
  const normText = KnowledgeService.normalizeText(text);
  const words = normText.split(' ');
  
  let score = 0;
  const matchedBy = [];
  const matchedTerms = [];
  
  const normName = KnowledgeService.normalizeText(tempEntity.name);
  if (normName && normText.includes(normName)) {
    score += 50;
    matchedBy.push('name');
    matchedTerms.push(tempEntity.name);
  }
  
  for (const syn of tempEntity.synonyms) {
    const normSyn = KnowledgeService.normalizeText(syn);
    if (normText.includes(normSyn)) {
      score += 40;
      if (!matchedBy.includes('synonym')) matchedBy.push('synonym');
      matchedTerms.push(syn);
    }
  }
  
  for (const kw of tempEntity.keywords) {
    const normKw = KnowledgeService.normalizeText(kw);
    if (words.includes(normKw)) { 
      score += 15;
      if (!matchedBy.includes('keyword')) matchedBy.push('keyword');
      matchedTerms.push(kw);
    }
  }
  
  if(score > 0) {
    resultDiv.innerHTML = `
      <div style="background:var(--success-10); color:var(--success-dark); padding:8px; border-radius:6px; border:1px solid var(--success);">
        <strong>Match com sucesso!</strong> (${score} pts)<br>
        <span style="font-size:11px; opacity:0.8;">via: ${matchedBy.join(', ')} [${matchedTerms.join(', ')}]</span>
      </div>
    `;
  } else {
    resultDiv.innerHTML = `
      <div style="background:var(--danger-10); color:var(--danger-dark); padding:8px; border-radius:6px; border:1px solid var(--danger);">
        Nenhum match encontrado. Adicione sinônimos ou palavras-chave.
      </div>
    `;
  }
}

// ── TAGS COMPONENT LOGIC ──
function setupTagsInput(inputId, arrRef, containerId) {
  const input = document.getElementById(inputId);
  if(!input) return;
  
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      const val = input.value.trim().replace(',', '');
      if (val && !arrRef.includes(val)) {
        arrRef.push(val);
        renderTags(containerId, arrRef);
        input.value = '';
      }
    }
  });
}

function renderTags(containerId, arrRef) {
  const container = document.getElementById(containerId);
  if(!container) return;
  
  // keep the input element
  const input = container.querySelector('input');
  container.innerHTML = '';
  
  arrRef.forEach((tag, index) => {
    const pill = document.createElement('div');
    pill.className = 'tag-pill';
    pill.innerHTML = `
      ${escapeHtml(tag)}
      <span class="tag-remove" data-index="${index}">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" width="14" height="14"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </span>
    `;
    container.appendChild(pill);
  });
  
  container.appendChild(input);
  
  // Attach remove events
  container.querySelectorAll('.tag-remove').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const idx = parseInt(e.currentTarget.dataset.index);
      arrRef.splice(idx, 1);
      renderTags(containerId, arrRef);
    });
  });
}

// Utils
function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/[&<>'"]/g, 
    tag => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      "'": '&#39;',
      '"': '&quot;'
    }[tag])
  );
}
