export const ConsultView = {
  render(vm) {
    const container = document.getElementById('view-consult');
    if (!container) return;
    
    container.classList.remove('hidden');
    container.innerHTML = this.buildHTML(vm);
  },

  buildHTML(vm) {
    const exec = vm.execution;
    
    let html = `
      <div class="exec-card" style="margin-top: 16px; padding: 24px;">
        <h3 class="exec-section-title" style="margin-top: 0; border-bottom: 1px solid var(--exec-border); padding-bottom: 12px; margin-bottom: 24px;">Relatório de Serviço (Consulta)</h3>
    `;
    
    if (exec.diagnostico) {
      html += `
        <div style="margin-bottom:24px;">
          <div class="exec-question" style="font-size:14px; margin-bottom:8px;">Diagnóstico do Problema:</div>
          <div style="color:var(--text); font-size:15px; white-space:pre-wrap;">${this.escapeHTML(exec.diagnostico)}</div>
        </div>
      `;
    }
    
    if (exec.solucao) {
      html += `
        <div style="margin-bottom:24px;">
          <div class="exec-question" style="font-size:14px; margin-bottom:8px;">Solução Aplicada:</div>
          <div style="color:var(--text); font-size:15px; white-space:pre-wrap;">${this.escapeHTML(exec.solucao)}</div>
        </div>
      `;
    }
    
    if (exec.materiais) {
      html += `
        <div style="margin-bottom:24px;">
          <div class="exec-question" style="font-size:14px; margin-bottom:8px;">Materiais Utilizados:</div>
          <div style="color:var(--text); font-size:15px; white-space:pre-wrap;">${this.escapeHTML(exec.materiais)}</div>
        </div>
      `;
    }
    
    html += `</div>`;
    
    // Status das Assinaturas
    html += `<div style="margin-top: 24px; border-top: 2px dashed var(--exec-border); padding-top: 24px; margin-bottom: 40px;">`;
    
    if (vm.audit.tecAuthData || vm.audit.legacyTecSignatureData) {
      const tec = vm.audit.tecAuthData;
      html += `
        <div class="exec-receipt" style="margin-bottom: 16px;">
          <div class="exec-receipt-title">✔️ Execução Confirmada (Técnico)</div>
          <div style="font-size:13px; color:var(--text-2); margin-top:8px;">
            ${tec ? 'Autenticado digitalmente por ' + this.escapeHTML(tec.nome) + ' em ' + new Date(tec.timestamp).toLocaleString() : 'Assinatura legada presente.'}
          </div>
        </div>
      `;
    } else {
      html += `
        <div class="exec-receipt" style="margin-bottom: 16px; opacity: 0.6;">
          <div class="exec-receipt-title" style="color: var(--text-2);">⏳ Execução Pendente (Técnico)</div>
        </div>
      `;
    }

    if (vm.audit.reqAuthData) {
      const req = vm.audit.reqAuthData;
      html += `
        <div class="exec-receipt">
          <div class="exec-receipt-title">✔️ Recebimento Confirmado (Solicitante)</div>
          <div style="font-size:13px; color:var(--text-2); margin-top:8px;">
            Autenticado digitalmente por ${this.escapeHTML(req.nome)} em ${new Date(req.timestamp).toLocaleString()}
          </div>
        </div>
      `;
    } else {
      html += `
        <div class="exec-receipt" style="opacity: 0.6;">
          <div class="exec-receipt-title" style="color: var(--text-2);">⏳ Validação Pendente (Solicitante)</div>
        </div>
      `;
    }

    html += `</div>`;
    
    return html;
  },
  
  escapeHTML(str) {
    if (!str) return '';
    return str.replace(/[&<>'"]/g, 
      tag => ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          "'": '&#39;',
          '"': '&quot;'
        }[tag] || tag)
    );
  }
};
