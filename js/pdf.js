import { fmtDate, toast } from "./utils.js";

export function gerarPDF(os, tecnicosData) {
  if (!window.jspdf || !window.jspdf.jsPDF) { 
    alert('A biblioteca de PDF ainda está carregando. Aguarde.'); 
    return; 
  }
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, M = 12, cw = W - M * 2;

  function cell(x, y, w, h, text, opts = {}) {
    if (opts.fill) doc.setFillColor(...opts.fill);
    doc.setDrawColor(180, 180, 180);
    doc.setLineWidth(0.2);
    doc.rect(x, y, w, h, opts.fill ? 'FD' : 'S');
    if (!text) return;

    doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
    doc.setFontSize(opts.fs || 8);
    doc.setTextColor(...(opts.tc || [30, 30, 30]));

    const align = opts.align || 'left';
    let tx = x + 2;
    if (align === 'center') tx = x + w / 2;
    if (align === 'right') tx = x + w - 2;

    const dim = doc.getTextDimensions(String(text));
    const ty = y + (h + dim.h) / 2 - 0.25;
    doc.text(String(text), tx, ty, { align, maxWidth: w - 4 });
  }

  function hdr(x, y, w, h, text) { cell(x, y, w, h, text, { fill: [26,68,128], tc: [255,255,255], bold: true, align: 'center' }); }
  function lbl(x, y, w, h, text) { cell(x, y, w, h, text, { fill: [235, 240, 248], tc: [26, 68, 128], bold: true, fs: 7.5 }); }
  function val(x, y, w, h, text) { cell(x, y, w, h, text, { fs: 8 }); }

  let y = M;
  hdr(M, y, cw, 8, 'ORDEM DE SERVIÇO — SYSTEM OS'); y += 8;

  lbl(M, y, 30, 6, 'N° OS'); val(M + 30, y, 35, 6, os.numero ? String(os.numero).padStart(5,'0') : '—');
  lbl(M + 65, y, 30, 6, 'Status'); val(M + 95, y, cw - 95, 6, String(os.status).toUpperCase()); y += 6;

  lbl(M, y, 30, 6, 'Abertura'); val(M + 30, y, 35, 6, fmtDate(os.criadoEm) || '—');
  lbl(M + 65, y, 30, 6, 'Prioridade'); val(M + 95, y, cw - 95, 6, os.prioridade ? String(os.prioridade).toUpperCase() : '—'); y += 6;

  lbl(M, y, 30, 6, 'Solicitante'); val(M + 30, y, cw - 30, 6, os.solicitanteNome || os.solicitante || '—'); y += 6;
  lbl(M, y, 30, 6, 'Local'); val(M + 30, y, cw - 30, 6, os.local || '—'); y += 6;
  
  const tecNome = os.tecNome || (os.tecUid && tecnicosData[os.tecUid] ? tecnicosData[os.tecUid].nome : '—');
  lbl(M, y, 30, 6, 'Técnico'); val(M + 30, y, cw - 30, 6, tecNome); y += 8;

  hdr(M, y, cw, 6, 'Detalhes / Relato Inicial'); y += 6;
  lbl(M, y, 30, 6, 'Categoria'); val(M + 30, y, cw - 30, 6, os.categoria || '—'); y += 6;
  const relatoLines = doc.splitTextToSize(os.descricao || os.relato || os.titulo || '—', cw - 4);
  const relatoH = Math.max(8, relatoLines.length * 4 + 4); cell(M, y, cw, relatoH, '');
  doc.text(relatoLines, M + 2, y + 4); y += relatoH + 2;

  const ex = os.execucao;
  if (ex) {
    hdr(M, y, cw, 6, 'Checklist de Execução (Preenchido pelo Técnico)'); y += 6;
    
    const checkItem = (label, valText) => {
      lbl(M, y, cw - 40, 5.5, label);
      let v = valText;
      if (v === 'yes') v = 'SIM';
      if (v === 'no') v = 'NÃO';
      cell(M + cw - 40, y, 40, 5.5, v || '—', { fs: 7.5, align: 'center', bold: true });
      y += 5.5;
    };

    checkItem('1. Chegou ao local?', ex.chegou);
    checkItem('2. Acesso foi liberado?', ex.acessoLiberado);
    if (ex.acessoLiberado === 'no' && ex.motivoAcesso) {
      lbl(M, y, cw, 5, `   Motivo do impedimento: ${ex.motivoAcesso}`); y += 5;
    }
    checkItem('3. Local seguro?', ex.seguro);
    checkItem('4. Desligou energia/sistemas?', ex.desligou);
    checkItem('5. EPIs utilizados?', ex.epi);
    checkItem('6. Serviço executado?', ex.executou);
    checkItem('7. Problema resolvido?', ex.resolvido);
    y += 2;

    hdr(M, y, cw, 6, 'Detalhes da Execução'); y += 6;
    
    if (ex.diagnostico || ex.solucao) {
      lbl(M, y, cw, 5, 'Diagnóstico:'); y += 5;
      const dLines = doc.splitTextToSize(ex.diagnostico || '—', cw - 4);
      const dH = Math.max(8, dLines.length * 4 + 4); cell(M, y, cw, dH, '');
      doc.text(dLines, M + 2, y + 4); y += dH + 2;

      lbl(M, y, cw, 5, 'Solução Aplicada:'); y += 5;
      const sLines = doc.splitTextToSize(ex.solucao || '—', cw - 4);
      const sH = Math.max(8, sLines.length * 4 + 4); cell(M, y, cw, sH, '');
      doc.text(sLines, M + 2, y + 4); y += sH + 2;
    } else {
      lbl(M, y, cw, 5, 'Observações (Legado):'); y += 5;
      const obsLines = doc.splitTextToSize(ex.observacoes || 'Nenhuma.', cw - 4);
      const obsH = Math.max(8, obsLines.length * 4 + 4); cell(M, y, cw, obsH, '');
      doc.text(obsLines, M + 2, y + 4); y += obsH + 2;
    }

    lbl(M, y, cw, 5, 'Materiais Utilizados:'); y += 5;
    const matLines = doc.splitTextToSize(ex.materiais || 'Nenhum.', cw - 4);
    const matH = Math.max(8, matLines.length * 4 + 4); cell(M, y, cw, matH, '');
    doc.text(matLines, M + 2, y + 4); y += matH + 4;
  }

  // Assinaturas Visuais
  hdr(M, y, cw, 5.5, 'Confirmação Digital / Assinaturas'); y += 5.5;
  const sw = cw / 2;
  lbl(M, y, sw, 5, 'Técnico Executante'); lbl(M + sw, y, sw, 5, 'Solicitante da Área'); y += 5;
  cell(M, y, sw, 28, ''); cell(M + sw, y, sw, 28, '');
  
  if (ex && ex.tecAuthData) {
    doc.setFontSize(7);
    doc.text(`Executado por: ${ex.tecAuthData.nome}`, M + 2, y + 6);
    doc.text(`Perfil: Técnico`, M + 2, y + 11);
    doc.text(`Data/Hora: ${fmtDate(ex.tecAuthData.timestamp)}`, M + 2, y + 16);
    doc.setFontSize(6);
    doc.text(`Autenticado através de usuário logado no SYSTEM OS.`, M + 2, y + 25);
  } else if (ex && ex.tecSignatureData) {
    try { doc.addImage(ex.tecSignatureData, 'PNG', M + 2, y + 2, sw - 4, 20); } catch(e){}
    doc.setFontSize(6); doc.text(`Assinado em: ${fmtDate(ex.fim)}`, M + 2, y + 26);
  }
  
  if (ex && ex.reqAuthData) {
    doc.setFontSize(7);
    doc.text(`Validado por: ${ex.reqAuthData.nome}`, M + sw + 2, y + 6);
    doc.text(`Perfil: Solicitante`, M + sw + 2, y + 11);
    doc.text(`Data/Hora: ${fmtDate(ex.reqAuthData.timestamp)}`, M + sw + 2, y + 16);
    doc.setFontSize(6);
    doc.text(`Autenticado através de usuário logado no SYSTEM OS.`, M + sw + 2, y + 25);
  } else if (ex && ex.reqSignatureData) {
    try { doc.addImage(ex.reqSignatureData, 'PNG', M + sw + 2, y + 2, sw - 4, 20); } catch(e){}
    doc.setFontSize(6); doc.text(`Validado em: ${fmtDate(ex.dataAssinaturaReq)}`, M + sw + 2, y + 26);
  }
  y += 32;

  doc.setFontSize(7); doc.setTextColor(140, 140, 140);
  doc.text('Gerado pelo SYSTEM OS', M, y);
  
  doc.save(`OS_${String(os.numero||'').padStart(5,'0')}.pdf`);
  if (window.showToast) window.showToast('PDF Gerado com Sucesso', 'success');
}