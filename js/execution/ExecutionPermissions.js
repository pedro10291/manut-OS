import { STATUS } from '../status.js';

export const ExecutionPermissions = {
  resolve(osData, currentUser) {
    if (!osData || !currentUser) return this.defaultReadOnly();

    const role = currentUser.role;
    const isTecnico = currentUser.uid === osData.tecUid;
    const isSolicitante = currentUser.uid === osData.solicitanteUid;
    const status = osData.status;

    let viewMode = 'readonly';
    if (role === 'admin') viewMode = 'consult';
    else if (isTecnico) viewMode = 'technician';
    else if (isSolicitante) viewMode = 'requester';
    else viewMode = 'consult'; // readonly is also a consult view

    const isPreparacao = [STATUS.CRIADA, STATUS.ABERTA, STATUS.ATRIBUIDA].includes(status);
    const isAndamento = status === STATUS.ANDAMENTO;
    const isAguardandoAssinatura = status === STATUS.AGUARDANDO_ASSINATURA;
    const isFinalizada = status === STATUS.FINALIZADA;

    const canEdit = (role === 'admin' || role === 'gestor');
    const canStart = isTecnico && isPreparacao;
    const canFinish = isTecnico && isAndamento;
    const canSign = isSolicitante && isAguardandoAssinatura;
    const canGeneratePdf = true; // Permissão genérica para gerar PDF, sujeito a regras posteriores
    const canAudit = role === 'admin';
    const isReadonly = (!canStart && !canFinish && !canSign);

    return {
      viewMode,
      canEdit,
      canStart,
      canFinish,
      canSign,
      canGeneratePdf,
      canAudit,
      isReadonly
    };
  },

  defaultReadOnly() {
    return {
      viewMode: 'consult',
      canEdit: false,
      canStart: false,
      canFinish: false,
      canSign: false,
      canGeneratePdf: false,
      canAudit: false,
      isReadonly: true
    };
  }
};
