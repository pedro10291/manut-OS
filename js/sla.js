import { STATUS } from './status.js';
﻿/**
 * SLAEngine — js/sla.js
 * Sprint 4.0: SLA Inteligente
 *
 * Responsabilidades:
 *  - Calcular prazo, vencimento, progresso e status do SLA de cada OS.
 *  - Fornecer indicadores para Dashboard e Timeline.
 *  - Centralizar toda configuracao de SLA do sistema.
 *
 * NAO modifica Firebase. NAO acessa outros modulos.
 * Camada independente e pura de calculo.
 */

// SLA Config — tempo maximo por prioridade (em horas)
// Futuramente sera administravel pelo painel Admin.
export const SLA_CONFIG = {
  critica:  4,   // alias: 'critical'
  alta:     8,   // alias: 'high'
  media:    24,  // alias: 'medium'
  baixa:    72,  // alias: 'low'
  // Aliases em ingles para compatibilidade
  critical: 4,
  high:     8,
  medium:   24,
  low:      72,
};

// Status do SLA
export const SLA_STATUS = {
  ON_TRACK:  'ON_TRACK',
  WARNING:   'WARNING',
  OVERDUE:   'OVERDUE',
  COMPLETED: 'COMPLETED',
};

// Visual config por status
const SLA_VISUAL = {
  ON_TRACK:  { color: 'var(--success)',       colorDark: 'var(--success-dark)',  emoji: '🟢', label: 'Dentro do Prazo'  },
  WARNING:   { color: 'var(--warning)',        colorDark: 'var(--warning-dark)',  emoji: '🟡', label: 'Aten\u00e7\u00e3o'          },
  OVERDUE:   { color: 'var(--danger)',         colorDark: 'var(--danger)',        emoji: '🔴', label: 'Prazo Vencido'   },
  COMPLETED: { color: 'var(--success)',        colorDark: 'var(--success-dark)',  emoji: '✅', label: 'Conclu\u00edda'        },
};

export const SLAEngine = {

  /**
   * Calcula o bloco SLA completo de uma OS.
   * @param {object} os - Objeto da Ordem de Servico
   * @returns {object} Bloco SLA padronizado
   */
  calculate(os) {
    const priority = os.prioridade || 'media';
    const limitHours = SLA_CONFIG[priority] || SLA_CONFIG.media;

    const createdAt = os.criadoEm ? new Date(os.criadoEm) : new Date();
    const now = new Date();

    // OS encerrada: usar data de finalizacao como referencia
    const isCompleted = os.status === STATUS.FINALIZADA || os.status === STATUS.FECHADA || os.status === STATUS.CANCELADA;
    const referenceDate = isCompleted && os.finalizadoEm ? new Date(os.finalizadoEm) : now;

    // Data de vencimento calculada a partir da data de criacao
    const dueAt = new Date(createdAt.getTime() + limitHours * 3_600_000);

    // Horas decorridas (ate agora ou ate o encerramento)
    const elapsedMs = referenceDate.getTime() - createdAt.getTime();
    const elapsedHours = Math.max(0, elapsedMs / 3_600_000);

    // Horas restantes (negativo = atrasado)
    const remainingMs = dueAt.getTime() - now.getTime();
    const remainingHours = remainingMs / 3_600_000;

    // Progresso em % (pode passar de 100 se estiver atrasado)
    const progress = Math.min(100, Math.max(0, (elapsedHours / limitHours) * 100));

    // Determinar status
    let status;
    if (isCompleted) {
      status = SLA_STATUS.COMPLETED;
    } else if (remainingHours < 0) {
      status = SLA_STATUS.OVERDUE;
    } else if (progress >= 80) {
      status = SLA_STATUS.WARNING;
    } else {
      status = SLA_STATUS.ON_TRACK;
    }

    return {
      priority,
      limitHours,
      dueAt:          dueAt.toISOString(),
      elapsedHours:   Math.round(elapsedHours * 10) / 10,
      remainingHours: Math.round(remainingHours * 10) / 10,
      progress:       Math.round(progress),
      status,
    };
  },

  /**
   * Retorna os dados visuais para um status de SLA.
   * @param {string} status - Chave de SLA_STATUS
   * @returns {{ color, colorDark, emoji, label }}
   */
  getVisual(status) {
    return SLA_VISUAL[status] || SLA_VISUAL.ON_TRACK;
  },

  /**
   * Formata o tempo restante ou atrasado em texto legivel.
   * Ex: "3h 20min", "Vencido ha 2h", "Dentro do prazo"
   * @param {object} sla - Bloco SLA calculado
   * @returns {string}
   */
  formatRemainingLabel(sla) {
    if (sla.status === SLA_STATUS.COMPLETED) return 'Concluida';

    var h = sla.remainingHours;

    if (sla.status === SLA_STATUS.OVERDUE) {
      var abs = Math.abs(h);
      return 'Vencido ha ' + this._formatHours(abs);
    }

    return 'Restam ' + this._formatHours(h);
  },

  /**
   * Formata horas em "Xh Ymin" de forma legivel.
   * @param {number} hours
   * @returns {string}
   */
  _formatHours(hours) {
    if (hours < 0) hours = Math.abs(hours);
    var h = Math.floor(hours);
    var m = Math.round((hours - h) * 60);
    if (h === 0) return m + 'min';
    if (m === 0) return h + 'h';
    return h + 'h ' + m + 'min';
  },

  /**
   * Retorna o badge HTML para exibir na coluna SLA da tabela.
   * @param {object} os
   * @returns {string} HTML string
   */
  renderTableBadge(os) {
    var sla = this.calculate(os);

    if (sla.status === SLA_STATUS.COMPLETED) {
      return '<span class="sla-tag is-none">—</span>';
    }

    var cls = sla.status === SLA_STATUS.OVERDUE ? 'is-overdue' : (sla.status === SLA_STATUS.WARNING ? 'is-warning' : 'is-ok');
    var label = sla.status === SLA_STATUS.OVERDUE
      ? 'Atrasada ' + this._formatShort(Math.abs(sla.remainingHours))
      : 'Restam ' + this._formatShort(sla.remainingHours);
    return '<span class="sla-tag ' + cls + '" title="' + this.getVisual(sla.status).label + '">' + label + '</span>';
  },

  /** Formato curto para tabelas: 45min, 7h, 3d 4h */
  _formatShort(hours) {
    hours = Math.abs(hours);
    if (hours < 1) return Math.max(1, Math.round(hours * 60)) + 'min';
    if (hours < 48) return Math.round(hours) + 'h';
    var d = Math.floor(hours / 24), h = Math.round(hours - d * 24);
    return d + 'd' + (h ? ' ' + h + 'h' : '');
  },

  /**
   * Renderiza o Card Premium de SLA para o drawer da OS.
   * @param {object} os
   * @returns {string} HTML string
   */
  renderCard(os) {
    var sla = this.calculate(os);
    var visual = this.getVisual(sla.status);
    var label = this.formatRemainingLabel(sla);

    // Cor da barra de progresso
    var barColor = visual.color;

    // Largura da barra (cap 100%)
    var barWidth = sla.status === SLA_STATUS.OVERDUE ? 100 : sla.progress;

    return (
      '<div style="margin-top:16px; padding:16px; background:var(--surface-2); border:1px solid var(--border); border-radius:8px; box-shadow:var(--shadow-sm);">' +
        '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">' +
          '<span style="font-size:12px; font-weight:700; text-transform:uppercase; letter-spacing:0.05em; color:var(--text-muted);">SLA</span>' +
          '<span style="font-size:12px; font-weight:600; color:' + visual.colorDark + '; display:flex; align-items:center; gap:5px;">' +
            '<span style="width:7px; height:7px; border-radius:50%; background:' + visual.color + '; display:inline-block;"></span>' +
            visual.label +
          '</span>' +
        '</div>' +
        '<div style="height:6px; background:var(--bg-2); border-radius:3px; overflow:hidden; margin-bottom:10px;">' +
          '<div style="height:100%; width:' + barWidth + '%; background:' + barColor + '; border-radius:3px; transition:width 0.5s ease;"></div>' +
        '</div>' +
        '<div style="display:flex; justify-content:space-between; align-items:center;">' +
          '<span style="font-size:12px; color:var(--text-2);">' + sla.progress + '% consumido</span>' +
          '<span style="font-size:12px; font-weight:600; color:' + visual.colorDark + ';">' + label + '</span>' +
        '</div>' +
        '<div style="margin-top:8px; font-size:11px; color:var(--text-muted);">' +
          'Limite: ' + sla.limitHours + 'h para ' + this._priorityLabel(sla.priority) +
        '</div>' +
      '</div>'
    );
  },

  _priorityLabel(p) {
    var map = { critica: 'Cr\u00edtica', alta: 'Alta', media: 'M\u00e9dia', baixa: 'Baixa', critical: 'Cr\u00edtica', high: 'Alta', medium: 'M\u00e9dia', low: 'Baixa' };
    return map[p] || p;
  },

  // ── Indicadores para Dashboard ────────────────────────────────────────────

  /**
   * Retorna indicadores agregados de SLA para um conjunto de OS.
   * @param {Array} ordens
   * @returns {{ onTrack, warning, overdue, completed, complianceRate }}
   */
  getIndicators(ordens) {
    var counts = { ON_TRACK: 0, WARNING: 0, OVERDUE: 0, COMPLETED: 0 };

    ordens.forEach(function(os) {
      var sla = SLAEngine.calculate(os);
      counts[sla.status] = (counts[sla.status] || 0) + 1;
    });

    var total = ordens.length;
    var compliant = counts.ON_TRACK + counts.WARNING + counts.COMPLETED;
    var complianceRate = total > 0 ? Math.round((compliant / total) * 100) : 100;

    return {
      onTrack:        counts.ON_TRACK,
      warning:        counts.WARNING,
      overdue:        counts.OVERDUE,
      completed:      counts.COMPLETED,
      total:          total,
      complianceRate: complianceRate,
    };
  },

  // ── Integracao com Timeline ───────────────────────────────────────────────

  /**
   * Cria o evento de Timeline adequado ao encerrar uma OS.
   * A insercao no Firebase e delegada ao os.js.
   * @param {object} os - OS antes de ser encerrada
   * @param {string} userNome
   * @returns {object|null} Evento de Timeline ou null se nao aplicavel
   */
  buildTimelineEvent(os, userNome) {
    var sla = this.calculate(os);

    if (sla.status === SLA_STATUS.OVERDUE) {
      return {
        type: 'sla_violated',
        description: 'SLA violado. OS encerrada com ' + this._formatHours(Math.abs(sla.remainingHours)) + ' de atraso por ' + userNome + '.',
        origin: 'system',
        author: 'Sistema',
        metadata: {
          slaStatus: sla.status,
          limitHours: sla.limitHours,
          elapsedHours: sla.elapsedHours,
          priority: sla.priority
        }
      };
    }

    return {
      type: 'sla_completed',
      description: 'SLA cumprido. OS encerrada dentro do prazo por ' + userNome + '. ' + this._formatHours(sla.remainingHours) + ' restantes no encerramento.',
      origin: 'system',
      author: 'Sistema',
      metadata: {
        slaStatus: sla.status,
        limitHours: sla.limitHours,
        elapsedHours: sla.elapsedHours,
        remainingHours: sla.remainingHours,
        priority: sla.priority
      }
    };
  },

  /**
   * Ordena OS priorizando SLA mais critico:
   * 1. Vencidas  2. Em alerta  3. Dentro do prazo  4. Concluidas
   * @param {Array} ordens
   * @returns {Array}
   */
  sortBySLA(ordens) {
    var order = { OVERDUE: 0, WARNING: 1, ON_TRACK: 2, COMPLETED: 3 };
    return ordens.slice().sort(function(a, b) {
      var slaA = SLAEngine.calculate(a);
      var slaB = SLAEngine.calculate(b);
      var orderA = order[slaA.status] !== undefined ? order[slaA.status] : 3;
      var orderB = order[slaB.status] !== undefined ? order[slaB.status] : 3;
      if (orderA !== orderB) return orderA - orderB;
      // Desempate: menor tempo restante primeiro
      return slaA.remainingHours - slaB.remainingHours;
    });
  },
};

// Registrar tipos de eventos de SLA no TimelineEngine (extensao)
// Os tipos sla_completed e sla_violated serao tratados automaticamente pelo render
export const SLA_EVENT_TYPES = {
  sla_completed: { icon: 'check-circle', color: 'var(--success)', label: 'SLA Cumprido'  },
  sla_violated:  { icon: 'alert-triangle', color: 'var(--danger)', label: 'SLA Violado'  },
};

export default SLAEngine;
