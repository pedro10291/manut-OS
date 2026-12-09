// ── Fonte Única de Verdade para Status da Ordem de Serviço ──

/**
 * Constantes oficiais de Status.
 * Nenhuma string literal de status deve ser usada fora deste arquivo.
 */
export const STATUS = {
  ABERTA: 'aberta',
  ATRIBUIDA: 'atribuida', // Para técnicos designados que ainda não iniciaram
  ANDAMENTO: 'andamento',
  AGUARDANDO_ASSINATURA: 'aguardando_assinatura',
  FINALIZADA: 'finalizada',
  FECHADA: 'fechada', // Conferida administrativamente
  CANCELADA: 'cancelada'
};

/**
 * Status antigos (gravados por versões anteriores) -> status atuais.
 * Aplicado na leitura; a próxima gravação da OS já salva o valor novo.
 */
export const LEGACY_STATUS = {
  concluida: 'finalizada',
  em_andamento: 'andamento',
  aguardando: 'aguardando_assinatura'
};

export function normalizeStatus(os) {
  if (!os) return os;
  let st = LEGACY_STATUS[os.status] || os.status;
  if (st === 'criada') st = os.tecUid ? 'atribuida' : 'aberta';
  return st === os.status ? os : { ...os, status: st };
}

/**
 * Metadados visuais de apresentação de cada Status.
 */
export const STATUS_META = {
  [STATUS.ABERTA]:                { label: 'Aberta',     class: 'badge-aberta',     color: '#06b6d4' },
  [STATUS.ATRIBUIDA]:             { label: 'Atribuída',  class: 'badge-aguardando', color: '#8b5cf6' },
  [STATUS.ANDAMENTO]:             { label: 'Andamento',  class: 'badge-andamento',  color: '#f59e0b' },
  [STATUS.AGUARDANDO_ASSINATURA]: { label: 'Aguard. Assinatura', class: 'badge-aguardando', color: '#a855f7' },
  [STATUS.FINALIZADA]:            { label: 'Finalizada', class: 'badge-finalizada', color: '#22c55e' },
  [STATUS.FECHADA]:               { label: 'Fechada',    class: 'badge-fechada',    color: '#64748b' },
  [STATUS.CANCELADA]:             { label: 'Cancelada',  class: 'badge-cancelada',  color: '#ef4444' }
};

/**
 * Matriz de transições permitidas (Máquina de Estados).
 * STATUS_FLOW[status_atual] retorna um array de status permitidos para o próximo passo.
 */
export const STATUS_FLOW = {
  [STATUS.ABERTA]:                [STATUS.ATRIBUIDA, STATUS.CANCELADA],
  [STATUS.ATRIBUIDA]:             [STATUS.ANDAMENTO, STATUS.CANCELADA],
  [STATUS.ANDAMENTO]:             [STATUS.AGUARDANDO_ASSINATURA, STATUS.CANCELADA],
  [STATUS.AGUARDANDO_ASSINATURA]: [STATUS.FINALIZADA, STATUS.CANCELADA],
  [STATUS.FINALIZADA]:            [STATUS.FECHADA],
  [STATUS.FECHADA]:               [],
  [STATUS.CANCELADA]:             []
};
