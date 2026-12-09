// js/execution/ExecutionViewModel.js
import { STATUS } from '../status.js';

export const ExecutionViewModel = {
  build(osId, osData, permissions) {
    if (!osData) return null;

    const execucao = osData.execucao || {};

    return {
      osId: osId,
      numero: osData.numero || osId,
      header: {
        titulo: osData.relato || osData.titulo || 'Sem título',
        local: osData.local || 'Não informado',
        categoria: osData.categoria || 'Não informada',
        prioridade: osData.prioridade || 'Normal',
        status: osData.status || STATUS.CRIADA
      },
      summary: {
        local: osData.local || 'Não informado',
        categoria: osData.categoria || 'Não informada',
        tecnicoNome: osData.tecNome || 'Não atribuído'
      },
      execution: {
        inicio: execucao.inicio || null,
        fim: execucao.fim || null,
        chegou: execucao.chegou || null,
        acessoLiberado: execucao.acessoLiberado || null,
        motivoAcesso: execucao.motivoAcesso || '',
        seguro: execucao.seguro || null,
        desligou: execucao.desligou || null,
        epi: execucao.epi || null,
        executou: execucao.executou || null,
        resolvido: execucao.resolvido || null,
        diagnostico: execucao.diagnostico || '',
        solucao: execucao.solucao || '',
        materiais: execucao.materiais || '',
        fotos: execucao.fotos || []
      },
      audit: {
        tecAuthData: execucao.tecAuthData || null,
        reqAuthData: execucao.reqAuthData || null,
        legacyTecSignatureData: execucao.tecSignatureData || null
      },
      permissions: permissions
    };
  }
};
