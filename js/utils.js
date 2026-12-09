/* =======================================================
   SISTEMA OS v2 — Utils Module
   SLA, Date/Time formatting, Excel export, PDF, Debounce
   ======================================================= */

// ── Date Formatting ──
export function formatDate(value) {
  if (!value) return '—';
  const d = value instanceof Date ? value : new Date(value);
  if (isNaN(d)) return '—';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function formatDateTime(value) {
  if (!value) return '—';
  const d = value instanceof Date ? value : new Date(value);
  if (isNaN(d)) return '—';
  return d.toLocaleDateString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
}

export function formatTime(value) {
  if (!value) return '—';
  const d = value instanceof Date ? value : new Date(value);
  if (isNaN(d)) return '—';
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export function formatRelativeTime(value) {
  if (!value) return '—';
  const d = value instanceof Date ? value : new Date(value);
  if (isNaN(d)) return '—';
  const diff = Date.now() - d.getTime();
  const abs = Math.abs(diff);

  if (abs < 60_000)       return 'agora há pouco';
  if (abs < 3_600_000)    return `há ${Math.floor(abs / 60_000)} min`;
  if (abs < 86_400_000)   return `há ${Math.floor(abs / 3_600_000)}h`;
  if (abs < 2_592_000_000) return `há ${Math.floor(abs / 86_400_000)} dias`;
  return formatDate(d);
}

export function formatMonth(date) {
  const d = date instanceof Date ? date : new Date(date);
  return d.toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' });
}

// ── Number formatting ──
export function formatarNumeroOS(n) {
  return String(n).padStart(5, '0');
}

export function formatDuration(minutes) {
  if (!minutes || minutes <= 0) return '—';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}min`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}min`;
}



// ── Status Helpers ──
import { STATUS, STATUS_META, normalizeStatus } from './status.js';

export function getStatusConfig(status) {
  status = normalizeStatus({ status }).status;
  if (STATUS_META[status]) {
    return STATUS_META[status];
  }
  console.error(`[STATUS_ERROR] Status desconhecido recebido: "${status}". Verifique a persistência da OS.`);
  return { label: 'Desconhecido', class: 'badge-cancelada', color: '#000000' };
}

export function renderStatusBadge(status) {
  const c = getStatusConfig(status);
  return `<span class="badge ${c.class}">${c.label}</span>`;
}

// ── Priority Helpers ──
const PRIORITY_CONFIG = {
  alta:  { label: 'Alta',  class: 'priority-alta'  },
  media: { label: 'Média', class: 'priority-media' },
  baixa: { label: 'Baixa', class: 'priority-baixa' }
};

export function renderPriorityBadge(priority) {
  const c = PRIORITY_CONFIG[priority] || PRIORITY_CONFIG['media'];
  return `<span class="priority ${c.class}">${c.label}</span>`;
}

// ── Avatar color ──
const AVATAR_COLORS = [
  'avatar-blue', 'avatar-green', 'avatar-purple',
  'avatar-orange', 'avatar-cyan', 'avatar-pink'
];
export function getAvatarColor(str) {
  let hash = 0;
  for (let i = 0; i < (str||'').length; i++) hash += str.charCodeAt(i);
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function getInitials(name = '') {
  return name.split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
}

// ── Debounce ──
export function debounce(fn, delay = 300) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), delay); };
}

// ── HTML Sanitize ──
export function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ── Copy to Clipboard ──
export async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const el = document.createElement('textarea');
    el.value = text; el.style.position = 'fixed'; el.style.opacity = '0';
    document.body.appendChild(el); el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
    return true;
  }
}

// ── Excel Export (SheetJS via CDN) ──
export async function exportarExcel(dados, filename = 'ordens_servico') {
  // Dynamically load SheetJS if not already loaded
  if (typeof XLSX === 'undefined') {
    await loadScript('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js');
  }
  const ws = XLSX.utils.json_to_sheet(dados);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'OS');
  XLSX.writeFile(wb, `${filename}_${new Date().toISOString().slice(0,10)}.xlsx`);
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) { resolve(); return; }
    const s = document.createElement('script');
    s.src = src; s.onload = resolve; s.onerror = reject;
    document.head.appendChild(s);
  });
}

// ── PDF Generator (jsPDF via CDN) ──
export async function gerarPDF(os, historico = []) {
  if (typeof window.jspdf === 'undefined') {
    await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
  }
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });

  // ── Paleta de Cores Corporativa ──
  const cPrimary = [15, 23, 42];  // Slate-900 (mais sóbrio que azul)
  const cDark    = [31, 41, 55];  // Gray-800
  const cGray    = [107, 114, 128]; // Gray-500
  const cLight   = [248, 250, 252]; // Slate-50
  const cBorder  = [226, 232, 240]; // Slate-200
  const cBlue    = [37, 99, 235]; // Blue-600 (para destaques)

  // ── Helper functions ──
  const safeStr = (v) => v ? String(v) : 'Não informado';
  
  let y = 0;
  
  function checkPageBreak(neededSpace = 20) {
    if (y + neededSpace > 275) {
      doc.addPage();
      y = 20;
    }
  }

  function addSectionTitle(title, posY) {
    doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.setTextColor(...cBlue);
    doc.text(title.toUpperCase(), 14, posY);
    doc.setDrawColor(...cBorder);
    doc.line(14, posY + 2, 196, posY + 2);
  }

  // ── 1. Cabeçalho (Corporate style) ──
  doc.setFillColor(...cPrimary);
  doc.rect(0, 0, 210, 24, 'F');
  
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('DOCUMENTO OFICIAL DE ORDEM DE SERVIÇO', 14, 15);
  
  doc.setFontSize(14);
  doc.text(`OS N° ${String(os.numero || '').padStart(5,'0')}`, 196, 15, { align: 'right' });

  y = 32;

  // ── 2. Bloco de Status e Datas (Destaque) ──
  doc.setFillColor(...cLight);
  doc.setDrawColor(...cBorder);
  doc.roundedRect(14, y, 182, 20, 1.5, 1.5, 'FD');
  
  doc.setFontSize(7.5); doc.setFont('helvetica', 'bold'); doc.setTextColor(...cGray);
  doc.text('STATUS', 18, y + 7);
  doc.text('PRIORIDADE', 65, y + 7);
  doc.text('DATA DE ABERTURA', 112, y + 7);
  doc.text('PRAZO / SLA', 159, y + 7);

  doc.setFontSize(10); doc.setFont('helvetica', 'bold'); doc.setTextColor(...cDark);
  doc.text(getStatusConfig(os.status)?.label.toUpperCase() || os.status.toUpperCase(), 18, y + 13);
  doc.setFont('helvetica', 'normal');
  doc.text(os.prioridade ? os.prioridade.toUpperCase() : 'NÃO INFORMADA', 65, y + 13);
  doc.text(formatDate(os.criadoEm) || 'Não informada', 112, y + 13);
  doc.text(formatDate(os.prazo) || 'Não informado', 159, y + 13);

  y += 28;

  // ── 3. Informações da Solicitação ──
  addSectionTitle('Informações da Solicitação', y);
  y += 9;

  doc.setFontSize(8); doc.setFont('helvetica', 'bold'); doc.setTextColor(...cGray);
  doc.text('SOLICITANTE:', 14, y);
  doc.text('SETOR:', 105, y);
  doc.setFontSize(10); doc.setFont('helvetica', 'normal'); doc.setTextColor(...cDark);
  doc.text(safeStr(os.solicitante), 38, y);
  doc.text(safeStr(os.setor), 120, y);
  
  y += 7;
  doc.setFontSize(8); doc.setFont('helvetica', 'bold'); doc.setTextColor(...cGray);
  doc.text('LOCAL / ÁREA:', 14, y);
  doc.text('CATEGORIA:', 105, y);
  doc.setFontSize(10); doc.setFont('helvetica', 'normal'); doc.setTextColor(...cDark);
  doc.text(safeStr(os.local), 38, y);
  doc.text(safeStr(os.categoria), 125, y);

  y += 7;
  doc.setFontSize(8); doc.setFont('helvetica', 'bold'); doc.setTextColor(...cGray);
  doc.text('EQUIPAMENTO:', 14, y);
  doc.text('TAG:', 105, y);
  doc.setFontSize(10); doc.setFont('helvetica', 'normal'); doc.setTextColor(...cDark);
  // Estes campos podem não existir na base atual, mas são preparados caso sejam adicionados
  doc.text(safeStr(os.equipamento), 38, y);
  doc.text(safeStr(os.tag), 115, y);

  y += 12;

  // ── 4. Descrição da Solicitação ──
  addSectionTitle('Descrição da Solicitação', y);
  y += 9;
  
  doc.setFontSize(11); doc.setFont('helvetica', 'bold'); doc.setTextColor(...cDark);
  const titleLines = doc.splitTextToSize(safeStr(os.titulo), 182);
  doc.text(titleLines, 14, y);
  y += (titleLines.length * 5) + 2;

  doc.setFontSize(10); doc.setFont('helvetica', 'normal'); doc.setTextColor(...cDark);
  const descLines = doc.splitTextToSize(safeStr(os.descricao), 182);
  checkPageBreak(descLines.length * 5 + 10);
  doc.text(descLines, 14, y);
  y += (descLines.length * 5) + 8;

  // ── 5. Atribuição ──
  checkPageBreak(25);
  addSectionTitle('Atribuição e Responsabilidade', y);
  y += 9;
  doc.setFontSize(8); doc.setFont('helvetica', 'bold'); doc.setTextColor(...cGray);
  doc.text('TÉCNICO RESPONSÁVEL:', 14, y);
  doc.setFontSize(10); doc.setFont('helvetica', 'normal'); doc.setTextColor(...cDark);
  doc.text(safeStr(os.tecNome), 54, y);
  y += 12;

  // ── 6. Serviço Executado (Solução) ──
  if (os.status === STATUS.FINALIZADA || os.status === STATUS.FECHADA) {
    checkPageBreak(30);
    addSectionTitle('Serviço Executado / Solução Aplicada', y);
    y += 9;
    doc.setFontSize(10); doc.setFont('helvetica', 'normal'); doc.setTextColor(...cDark);
    const solLines = doc.splitTextToSize(safeStr(os.solucao), 182);
    checkPageBreak(solLines.length * 5 + 10);
    doc.text(solLines, 14, y);
    y += (solLines.length * 5) + 10;
  }

  // ── 7. Observações ──
  if (os.observacoes) {
    checkPageBreak(30);
    addSectionTitle('Observações Adicionais', y);
    y += 9;
    doc.setFontSize(10); doc.setFont('helvetica', 'normal'); doc.setTextColor(...cDark);
    const obsLines = doc.splitTextToSize(safeStr(os.observacoes), 182);
    checkPageBreak(obsLines.length * 5 + 10);
    doc.text(obsLines, 14, y);
    y += (obsLines.length * 5) + 10;
  }

  // ── 8. Linha do Tempo (Histórico) ──
  if (historico && historico.length > 0) {
    checkPageBreak(40);
    addSectionTitle('Linha do Tempo da OS', y);
    y += 9;
    
    // Sort historico oldest to newest
    const sortedH = [...historico].sort((a,b) => new Date(a.em) - new Date(b.em));
    
    sortedH.forEach(h => {
      checkPageBreak(12);
      doc.setFontSize(8.5); doc.setFont('helvetica', 'bold'); doc.setTextColor(...cGray);
      doc.text(formatDateTime(h.em), 14, y);
      doc.setFontSize(9); doc.setFont('helvetica', 'normal'); doc.setTextColor(...cDark);
      const hLines = doc.splitTextToSize(h.descricao, 140);
      doc.text(hLines, 45, y);
      y += (hLines.length * 4) + 3;
    });
    y += 5;
  }

  // ── 9. Assinaturas ──
  const tecAuth = os.execucao?.tecAuthData;
  const reqAuth = os.execucao?.reqAuthData;
  
  if (tecAuth || reqAuth) {
    y = Math.max(y + 10, 210);
    checkPageBreak(50);
    
    doc.setFontSize(7.5); doc.setFont('helvetica', 'italic'); doc.setTextColor(...cGray);
    const disclaimer = "Este documento poderá ser validado através do Código de Auditoria no SYSTEM OS. Cada autenticação registra de forma inalterável data, hora e metadados técnicos.";
    const disclaimerLines = doc.splitTextToSize(disclaimer, 182);
    doc.text(disclaimerLines, 14, y);
    y += (disclaimerLines.length * 3) + 8;
  } else {
    y = Math.max(y + 15, 230);
    checkPageBreak(45);
  }
  
  if (y < 230 && doc.internal.getNumberOfPages() === 1) y = 230;

  // Box 1 (Técnico)
  if (tecAuth) {
    doc.setDrawColor(...cBorder);
    doc.setFillColor(...cLight);
    doc.roundedRect(14, y - 10, 86, 42, 2, 2, 'FD');
    doc.setFontSize(8); doc.setFont('helvetica', 'bold'); doc.setTextColor(...cBlue);
    doc.text('CONFIRMAÇÃO DO TÉCNICO', 57, y - 5, { align: 'center' });
    
    doc.setFontSize(7.5); doc.setFont('helvetica', 'normal'); doc.setTextColor(...cDark);
    doc.text('[X] Confirmo que executei este serviço.', 57, y, { align: 'center' });
    
    doc.setFontSize(7.5); doc.setFont('helvetica', 'bold'); doc.setTextColor(...cGray);
    doc.text('Autenticado digitalmente por:', 57, y + 8, { align: 'center' });
    
    doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.setTextColor(...cDark);
    doc.text(safeStr(tecAuth.nome), 57, y + 13, { align: 'center' });
    
    doc.setFontSize(7.5); doc.setFont('helvetica', 'normal'); doc.setTextColor(...cGray);
    const ts = new Date(tecAuth.timestamp);
    doc.text(`${ts.toLocaleDateString('pt-BR')} às ${ts.toLocaleTimeString('pt-BR')}`, 57, y + 18, { align: 'center' });
    doc.text(`Código de Auditoria: ${tecAuth.auditId || '-'}`, 57, y + 23, { align: 'center' });
  } else {
    doc.setDrawColor(...cGray);
    doc.line(24, y + 5, 94, y + 5);
    doc.setFontSize(8); doc.setFont('helvetica', 'normal'); doc.setTextColor(...cGray);
    doc.text('Técnico Responsável', 59, y + 10, { align: 'center' });
    doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.setTextColor(...cDark);
    doc.text(safeStr(os.tecNome), 59, y + 15, { align: 'center' });
  }

  // Box 2 (Solicitante)
  if (reqAuth) {
    doc.setDrawColor(...cBorder);
    doc.setFillColor(...cLight);
    doc.roundedRect(110, y - 10, 86, 42, 2, 2, 'FD');
    doc.setFontSize(8); doc.setFont('helvetica', 'bold'); doc.setTextColor(...cBlue);
    doc.text('VALIDAÇÃO DO SOLICITANTE', 153, y - 5, { align: 'center' });
    
    doc.setFontSize(7.5); doc.setFont('helvetica', 'normal'); doc.setTextColor(...cDark);
    doc.text('[X] Confirmo que o serviço foi executado.', 153, y, { align: 'center' });
    doc.text('[X] Confirmo que recebi este serviço.', 153, y + 4, { align: 'center' });
    
    doc.setFontSize(7.5); doc.setFont('helvetica', 'bold'); doc.setTextColor(...cGray);
    doc.text('Autenticado digitalmente por:', 153, y + 10, { align: 'center' });
    
    doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.setTextColor(...cDark);
    doc.text(safeStr(reqAuth.nome), 153, y + 15, { align: 'center' });
    
    doc.setFontSize(7.5); doc.setFont('helvetica', 'normal'); doc.setTextColor(...cGray);
    const tsReq = new Date(reqAuth.timestamp);
    doc.text(`${tsReq.toLocaleDateString('pt-BR')} às ${tsReq.toLocaleTimeString('pt-BR')}`, 153, y + 20, { align: 'center' });
    doc.text(`Código de Auditoria: ${reqAuth.auditId || '-'}`, 153, y + 25, { align: 'center' });
  } else {
    doc.setDrawColor(...cGray);
    doc.line(116, y + 5, 186, y + 5);
    doc.setFontSize(8); doc.setFont('helvetica', 'normal'); doc.setTextColor(...cGray);
    doc.text('Cliente / Solicitante', 151, y + 10, { align: 'center' });
    doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.setTextColor(...cDark);
    doc.text(safeStr(os.solicitante), 151, y + 15, { align: 'center' });
  }

  // ── 10. Footer ──
  const totalPages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFillColor(...cLight);
    doc.rect(0, 285, 210, 12, 'F');
    doc.setFontSize(7.5); doc.setTextColor(...cGray);
    doc.setFont('helvetica', 'normal');
    doc.text(`Sistema OS v2 — Documento gerado em ${formatDateTime(new Date())}`, 14, 292);
    doc.text(`Página ${i} de ${totalPages} — OS N° ${String(os.numero||'').padStart(5,'0')}`, 196, 292, { align: 'right' });
  }

  // ── Return blob ──
  const filename = `OS_${String(os.numero||'0').padStart(5,'0')}.pdf`;
  const blob = doc.output('blob');
  const url  = URL.createObjectURL(blob);
  return { url, filename };
}

// ── Prepare data for Excel export ──
export function prepararDadosExcel(ordens, tecnicos = {}) {
  return ordens.map(os => ({
    'N° OS':          os.numero,
    'Título':         os.titulo || '',
    'Descrição':      os.descricao || '',
    'Categoria':      os.categoria || '',
    'Setor':          os.setor || '',
    'Local':          os.local || '',
    'Solicitante':    os.solicitante || '',
    'Técnico':        os.tecNome || tecnicos[os.tecId]?.nome || '',
    'Status':         getStatusConfig(os.status)?.label || '',
    'Prioridade':     os.prioridade || '',
    'Abertura':       formatDate(os.criadoEm),
    'Prazo SLA':      formatDate(os.prazo),
    'Finalização':    formatDate(os.finalizadoEm),
    'Solução':        os.solucao || '',
  }));
}

// ── Group OS by month ──
export function agruparPorMes(ordens, months = 6) {
  const now = new Date();
  const result = {};

  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
    result[key] = { label: formatMonth(d), abertas: 0, finalizadas: 0, total: 0 };
  }

  ordens.forEach(os => {
    const d = new Date(os.criadoEm);
    if (isNaN(d)) return;
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
    if (result[key]) {
      result[key].total++;
      if (os.status === STATUS.FINALIZADA || os.status === STATUS.FECHADA) result[key].finalizadas++;
      else result[key].abertas++;
    }
  });

  return Object.values(result);
}

// ── Calculate average resolution time ──
export function calcularTempoMedio(ordens) {
  const finalizadas = ordens.filter(os =>
    os.finalizadoEm && os.criadoEm &&
    (os.status === STATUS.FINALIZADA || os.status === STATUS.FECHADA)
  );
  if (finalizadas.length === 0) return null;

  const total = finalizadas.reduce((sum, os) => {
    const ms = new Date(os.finalizadoEm) - new Date(os.criadoEm);
    return sum + ms;
  }, 0);

  const avgMs = total / finalizadas.length;
  const avgHours = Math.round(avgMs / 3_600_000);
  return { horas: avgHours, label: formatDuration(avgHours * 60) };
}

// ── Today's OS ──
export function isToday(dateValue) {
  if (!dateValue) return false;
  const d = new Date(dateValue);
  const today = new Date();
  return d.getDate() === today.getDate() &&
         d.getMonth() === today.getMonth() &&
         d.getFullYear() === today.getFullYear();
}

// ── Calcular SLA (prazo de atendimento) ──
// Retorna um objeto com status do SLA para uma OS.
// { status: 'ok'|'risco'|'vencido'|'sem_prazo', label, horasRestantes }
export function calcularSLA(os) {
  if (!os.previsao) return { status: 'sem_prazo', label: 'Sem prazo', horasRestantes: null };
  if (os.status === STATUS.FINALIZADA || os.status === STATUS.FECHADA || os.status === STATUS.CANCELADA) {
    return { status: 'ok', label: 'Concluída no prazo', horasRestantes: null };
  }

  const agora = Date.now();
  const prazo = new Date(os.previsao).getTime();
  const diffMs = prazo - agora;
  const diffHoras = Math.round(diffMs / 3_600_000);

  if (diffMs < 0) {
    return { status: 'vencido', label: `Vencido há ${Math.abs(diffHoras)}h`, horasRestantes: diffHoras };
  }
  if (diffHoras <= 24) {
    return { status: 'risco', label: `Vence em ${diffHoras}h`, horasRestantes: diffHoras };
  }
  return { status: 'ok', label: `${diffHoras}h restantes`, horasRestantes: diffHoras };
}