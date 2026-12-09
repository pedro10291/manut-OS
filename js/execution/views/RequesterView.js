import { STATUS } from '../../status.js';

export const RequesterView = {
  render(vm) {
    const container = document.getElementById('view-requester');
    if (!container) return;
    
    container.classList.remove('hidden');
    container.innerHTML = this.buildHTML(vm);
    
    // Bind eventos
    const chkValidate = document.getElementById('req-chk-validate');
    const chkAuth = document.getElementById('req-chk-auth');
    const btnSign = document.getElementById('req-btn-sign');
    const signatureBlock = document.getElementById('req-signature-block');
    
    if (chkValidate) {
      chkValidate.addEventListener('change', (e) => {
        if (e.target.checked) signatureBlock.classList.remove('hidden');
        else signatureBlock.classList.add('hidden');
      });
    }
    
    if (chkAuth) {
      chkAuth.addEventListener('change', (e) => {
        if (btnSign) btnSign.disabled = !e.target.checked;
      });
    }
  },

  buildHTML(vm) {
    const exec = vm.execution;
    const isFinalizada = vm.header.status === STATUS.FINALIZADA;
    
    let html = `
      <div class="exec-card" style="margin-top: 16px; padding: 24px;">
        <h3 class="exec-section-title" style="margin-top: 0; border-bottom: 1px solid var(--exec-border); padding-bottom: 12px; margin-bottom: 24px;">Relatório de Serviço</h3>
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
    
    html += `</div>`; // Fechar Relatório
    
    // Bloco de Assinatura
    if (isFinalizada) {
      const auth = vm.audit.reqAuthData;
      html += `
        <div id="exec-banner-completed" style="margin-top: 24px; padding: 20px; background-color: var(--primary-light); color: var(--primary-dark); border-radius: 12px; text-align: center; border: 1px solid var(--primary);">
          <h3 style="margin-bottom: 8px;">OS concluída</h3>
          <p>Serviço validado e finalizado permanentemente.</p>
        </div>
        
        <div style="margin-top: 24px; border-top: 1px solid var(--exec-border); padding-top: 24px; margin-bottom: 40px;">
          <div class="exec-receipt">
            <div class="exec-receipt-title"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" width="16" height="16" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg> Validação do solicitante</div>
            
            <label class="checkbox-container" style="display: flex; align-items: center; gap: 12px; margin: 16px 0; background: rgba(255,255,255,0.7); padding: 16px; border-radius: 8px; border: 1px solid #BBF7D0;">
              <input type="checkbox" checked disabled style="width: 24px; height: 24px;">
              <span style="font-size: 15px; font-weight: 500; color: #166534;">Confirmo que o serviço foi executado corretamente.</span>
            </label>

            <label class="checkbox-container" style="display: flex; align-items: center; gap: 12px; margin: 12px 0 24px 0; background: #f0fff4; padding: 16px; border-radius: 8px; border: 1px solid #cce8d6;">
              <input type="checkbox" checked disabled style="width: 24px; height: 24px;">
              <span style="font-size: 15px; font-weight: 500; color: #1e5a32;">Confirmo que recebi este serviço.</span>
            </label>
            <div style="font-size:12px; color:var(--text-2); margin-top:-12px; margin-bottom:24px; margin-left:8px;">
              ${auth ? 'Autenticado digitalmente por ' + this.escapeHTML(auth.nome) + ' em ' + new Date(auth.timestamp).toLocaleString() : ''}
            </div>
          </div>
        </div>
      `;
    } else if (vm.permissions.canSign) {
      html += `
        <div style="margin-top: 24px; border-top: 1px solid var(--exec-border); padding-top: 24px; margin-bottom: 40px;">
          <div class="exec-receipt">
            <div class="exec-receipt-title"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" width="16" height="16" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg> Validação do solicitante</div>
            
            <label class="checkbox-container" style="display: flex; align-items: center; gap: 12px; margin: 16px 0; background: rgba(255,255,255,0.7); padding: 16px; border-radius: 8px; border: 1px solid #BBF7D0; cursor: pointer;">
              <input type="checkbox" id="req-chk-validate" style="width: 24px; height: 24px; cursor: pointer;">
              <span style="font-size: 15px; font-weight: 500; color: #166534; cursor: pointer;">Confirmo que o serviço foi executado corretamente.</span>
            </label>

            <div id="req-signature-block" class="hidden">
              <label class="checkbox-container" style="display: flex; align-items: center; gap: 12px; margin: 12px 0 24px 0; background: #f0fff4; padding: 16px; border-radius: 8px; border: 1px solid #cce8d6; cursor: pointer;">
                <input type="checkbox" id="req-chk-auth" style="width: 24px; height: 24px; cursor: pointer;">
                <span style="font-size: 15px; font-weight: 500; color: #1e5a32; cursor: pointer;">Confirmo que recebi este serviço.</span>
              </label>

              <button class="exec-btn" id="req-btn-sign" style="width: 100%; padding: 16px; background-color: var(--success); color: white; border: none; border-radius: 8px; font-size: 16px; font-weight: 600; cursor: pointer;" disabled>Confirmar Recebimento</button>
            </div>
          </div>
        </div>
      `;
    }
    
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
