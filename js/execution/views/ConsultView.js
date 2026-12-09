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
        <h3 class="exec-section-title" style="margin-top: 0; border-bottom: 1px solid var(--exec-border); padding-bottom: 12px; margin-bottom: 24px;">Relatório de serviço</h3>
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
    
    if (!exec.diagnostico && !exec.solucao && !exec.materiais) {
      html += `<div style="font-size:13px; color:var(--text-3);">O técnico ainda não registrou diagnóstico, solução ou materiais.</div>`;
    }

    html += `</div>`;
    
    // Status das Assinaturas
    html += `<div style="margin-top: 24px; border-top: 1px solid var(--exec-border); padding-top: 24px; margin-bottom: 40px;">`;
    
    if (vm.audit.tecAuthData || vm.audit.legacyTecSignatureData) {
      const tec = vm.audit.tecAuthData;
      html += `
        <div class="exec-receipt" style="margin-bottom: 16px;">
          <div class="exec-receipt-title"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" width="16" height="16" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg> Execução confirmada pelo técnico</div>
          <div style="font-size:13px; color:var(--text-2); margin-top:8px;">
            ${tec ? 'Autenticado digitalmente por ' + this.escapeHTML(tec.nome) + ' em ' + new Date(tec.timestamp).toLocaleString() : 'Assinatura legada presente.'}
          </div>
        </div>
      `;
    } else {
      html += `
        <div class="exec-receipt is-pending" style="margin-bottom: 16px;">
          <div class="exec-receipt-title"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg> Execução pendente (técnico)</div>
        </div>
      `;
    }

    if (vm.audit.reqAuthData) {
      const req = vm.audit.reqAuthData;
      html += `
        <div class="exec-receipt">
          <div class="exec-receipt-title"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" width="16" height="16" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg> Recebimento confirmado pelo solicitante</div>
          <div style="font-size:13px; color:var(--text-2); margin-top:8px;">
            Autenticado digitalmente por ${this.escapeHTML(req.nome)} em ${new Date(req.timestamp).toLocaleString()}
          </div>
        </div>
      `;
    } else {
      html += `
        <div class="exec-receipt is-pending">
          <div class="exec-receipt-title"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg> Validação pendente (solicitante)</div>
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
