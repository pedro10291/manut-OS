import { STATUS } from '../status.js';
import { TimelineEngine } from '../timeline.js';
import { ExecutionRepository } from './ExecutionRepository.js';

export const ExecutionService = {
  buildAuthObject(osId, osData, user, roleType) {
    const num = String(osData?.numero || osId).padStart(5, '0');
    return {
      authenticated: true,
      auditId: `AUTH-${num}-${roleType}`,
      uid: user.uid,
      nome: user.nome || user.email,
      role: user.role || 'usuario',
      timestamp: new Date().toISOString(),
      appVersion: '1.1.0',
      device: {
        userAgent: navigator.userAgent,
        platform: navigator.platform || '',
        language: navigator.language || ''
      }
    };
  },

  async startExecution(osId, osData, currentUser, formData) {
    const now = new Date().toISOString();
    const updates = {};
    
    updates[`ordensServico/${osId}/status`] = STATUS.ANDAMENTO;
    updates[`ordensServico/${osId}/atualizadoEm`] = now;
    
    updates[`ordensServico/${osId}/execucao/inicio`] = now;
    updates[`ordensServico/${osId}/execucao/chegou`] = formData.chegou || null;
    updates[`ordensServico/${osId}/execucao/acessoLiberado`] = formData.acessoLiberado || null;
    updates[`ordensServico/${osId}/execucao/motivoAcesso`] = formData.motivoAcesso || '';
    updates[`ordensServico/${osId}/execucao/seguro`] = formData.seguro || null;
    updates[`ordensServico/${osId}/execucao/desligou`] = formData.desligou || null;
    updates[`ordensServico/${osId}/execucao/epi`] = formData.epi || null;
    
    const evt = TimelineEngine.createEvent('SERVICE_STARTED', 'Serviço iniciado pelo técnico', 'app', currentUser.nome);
    updates[`timeline/${osId}/${evt.id}`] = evt;

    await ExecutionRepository.updateBatch(updates);
  },

  async finishExecution(osId, osData, currentUser, formData) {
    const now = new Date().toISOString();
    const authData = this.buildAuthObject(osId, osData, currentUser, 'TEC');

    const execData = {
      inicio: osData.execucao?.inicio || null,
      fim: now,
      chegou: formData.chegou || null,
      acessoLiberado: formData.acessoLiberado || null,
      motivoAcesso: formData.motivoAcesso || '',
      seguro: formData.seguro || null,
      desligou: formData.desligou || null,
      epi: formData.epi || null,
      executou: formData.executou || null,
      resolvido: formData.resolvido || null,
      diagnostico: formData.diagnostico || '',
      solucao: formData.solucao || '',
      materiais: formData.materiais || '',
      tecAuthData: authData
    };

    const updates = {};
    updates[`ordensServico/${osId}/status`] = STATUS.AGUARDANDO_ASSINATURA;
    updates[`ordensServico/${osId}/atualizadoEm`] = now;
    updates[`ordensServico/${osId}/execucao`] = execData;
    
    updates[`auditoria/${authData.auditId}`] = {
      ...authData,
      osId: osId,
      osNumero: osData?.numero || osId,
      tipo: 'Técnico'
    };

    const evt1 = TimelineEngine.createEvent('SERVICE_FINISHED', 'Checklist concluído e serviço finalizado. Assinatura registrada.', 'app', currentUser.nome);
    updates[`timeline/${osId}/${evt1.id}`] = evt1;

    const evt2 = TimelineEngine.createEvent('REQUESTER_NOTIFIED', 'Solicitante notificado para assinatura', 'system', 'Sistema', {
      channel: 'in-app',
      timestamp: now
    });
    updates[`timeline/${osId}/${evt2.id}`] = evt2;

    const evt3 = TimelineEngine.createEvent('WAITING_REQUESTER_SIGNATURE', 'Aguardando assinatura do solicitante', 'system', 'Sistema');
    updates[`timeline/${osId}/${evt3.id}`] = evt3;

    await ExecutionRepository.updateBatch(updates);
  },

  async signRequester(osId, osData, currentUser) {
    const now = new Date().toISOString();
    const reqAuthData = this.buildAuthObject(osId, osData, currentUser, 'REQ');
    
    const updates = {};
    updates[`ordensServico/${osId}/status`] = STATUS.FINALIZADA;
    updates[`ordensServico/${osId}/atualizadoEm`] = now;
    updates[`ordensServico/${osId}/finalizadoEm`] = now;
    updates[`ordensServico/${osId}/execucao/reqAuthData`] = reqAuthData;
    updates[`ordensServico/${osId}/execucao/dataAssinaturaReq`] = now;
    
    updates[`auditoria/${reqAuthData.auditId}`] = {
      ...reqAuthData,
      osId: osId,
      osNumero: osData?.numero || osId,
      tipo: 'Solicitante'
    };

    const evt1 = TimelineEngine.createEvent('REQUESTER_SIGNED', 'Solicitante validou o recebimento.', 'app', currentUser.nome);
    updates[`timeline/${osId}/${evt1.id}`] = evt1;

    const evt2 = TimelineEngine.createEvent('OS_COMPLETED', 'Ordem de serviço concluída com sucesso.', 'system', 'Sistema');
    updates[`timeline/${osId}/${evt2.id}`] = evt2;

    await ExecutionRepository.updateBatch(updates);
  }
};
