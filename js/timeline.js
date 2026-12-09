import { STATUS } from './status.js';
/**
 * TimelineEngine — js/timeline.js
 * Sprint 3.5: Timeline Inteligente da Ordem de Servico
 *
 * Responsabilidades:
 *  - Criar eventos padronizados (automaticos e manuais).
 *  - Construir a Timeline inicial a partir do WorkOrderContext.
 *  - Formatar e renderizar eventos na UI.
 *  - Preparar a persistencia no Firebase.
 *
 * NAO acessa Firebase diretamente. A persistencia e delegada ao os.js.
 */

// Event Type Registry
const EVENT_TYPES = {
  os_created:          { icon: 'plus-circle',    color: 'var(--primary)',  label: 'OS Criada'                        },
  report_received:     { icon: 'message',        color: 'var(--primary)',  label: 'Relato Recebido'                  },
  category_detected:   { icon: 'tag',            color: 'var(--success)',  label: 'Categoria Identificada'           },
  location_detected:   { icon: 'map-pin',        color: 'var(--success)',  label: 'Local Identificado'               },
  equipment_detected:  { icon: 'tool',           color: 'var(--success)',  label: 'Equipamento Identificado'         },
  priority_detected:   { icon: 'alert-triangle', color: 'var(--warning)',  label: 'Prioridade Identificada'          },
  technician_assigned: { icon: 'user-check',     color: 'var(--success)',  label: 'Tecnico Atribuido Automaticamente'},
  comment:             { icon: 'message-square', color: 'var(--text-2)',   label: 'Comentario'                       },
  status_changed:      { icon: 'refresh-cw',     color: 'var(--warning)',  label: 'Status Alterado'                  },
  reassigned:          { icon: 'user',           color: 'var(--warning)',  label: 'Reatribuido'                      },
  cancelled:           { icon: 'x-circle',       color: 'var(--danger)',   label: 'Cancelada'                        },
  reopened:            { icon: 'rotate-ccw',     color: 'var(--primary)',  label: 'Reaberta'                         },
  closed:              { icon: 'check-circle',   color: 'var(--success)',  label: 'Finalizada'                       },
  updated:             { icon: 'edit-3',         color: 'var(--text-2)',   label: 'Atualizada'                       },
  // Sprint 4.0 — SLA
  sla_completed:       { icon: 'check-circle',   color: 'var(--success)',  label: 'SLA Cumprido'                     },
  sla_violated:        { icon: 'alert-triangle', color: 'var(--danger)',   label: 'SLA Violado'                      },
  // Sprint P0 - Fluxo Operacional
  OS_CREATED:          { icon: 'plus-circle',    color: 'var(--primary)',  label: 'OS Criada'                        },
  AI_CLASSIFIED:       { icon: 'tag',            color: 'var(--success)',  label: 'Classificada via IA'              },
  TECHNICIAN_ASSIGNED: { icon: 'user-check',     color: 'var(--success)',  label: 'Técnico Atribuído'                },
  SERVICE_STARTED:     { icon: 'tool',           color: 'var(--warning)',  label: 'Serviço Iniciado'                 },
  TECHNICIAN_SIGNED:   { icon: 'edit-3',         color: 'var(--success)',  label: 'Técnico Assinou'                  },
  SERVICE_FINISHED:    { icon: 'check-circle',   color: 'var(--primary)',  label: 'Serviço Finalizado'               },
  REQUESTER_NOTIFIED:  { icon: 'message',        color: 'var(--text-2)',   label: 'Solicitante Notificado'           },
  WAITING_REQUESTER_SIGNATURE: { icon: 'refresh-cw', color: 'var(--warning)',  label: 'Aguardando Assinatura do Solicitante' },
  REQUESTER_SIGNED:    { icon: 'edit-3',         color: 'var(--success)',  label: 'Solicitante Assinou'              },
  OS_COMPLETED:        { icon: 'check-circle',   color: 'var(--success)',  label: 'OS Concluída'                     },
  OS_CANCELED:         { icon: 'x-circle',       color: 'var(--danger)',   label: 'OS Cancelada'                     }
};

const ICONS = {
  'plus-circle':    `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>`,
  'message':        `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>`,
  'tag':            `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>`,
  'map-pin':        `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/></svg>`,
  'tool':           `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z"/></svg>`,
  'alert-triangle': `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
  'user-check':     `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M16 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="8.5" cy="7" r="4"/><polyline points="17 11 19 13 23 9"/></svg>`,
  'message-square': `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>`,
  'refresh-cw':     `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path stroke-linecap="round" stroke-linejoin="round" d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/></svg>`,
  'user':           `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  'x-circle':       `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`,
  'rotate-ccw':     `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><polyline points="1 4 1 10 7 10"/><path stroke-linecap="round" stroke-linejoin="round" d="M3.51 15a9 9 0 102.13-9.36L1 10"/></svg>`,
  'check-circle':   `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M22 11.08V12a10 10 0 11-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`,
  'edit-3':         `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 20h9"/><path stroke-linecap="round" stroke-linejoin="round" d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>`,
};

export const TimelineEngine = {

  createEvent(type, description, origin = 'system', author = 'Sistema', metadata = {}) {
    return {
      id: `evt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      type,
      origin,
      author,
      description,
      createdAt: new Date().toISOString(),
      metadata,
    };
  },

  /**
   * Traduz eventos estruturados novos para texto legível
   */
  translateEvent(evt) {
    if (evt.description) return evt.description; // Evento legado/texto livre
    
    if (evt.event === 'OS_REASSIGNED') {
      const reasonText = evt.reason === 'USER_DELETED' ? 'Exclusão do técnico anterior' : (evt.reason || 'Não informado');
      return `OS reatribuída automaticamente.\nMotivo: ${reasonText}`;
    }
    
    return 'Evento não especificado.';
  },

  buildInitialTimeline(context, userNome) {
    const events = [];

    // 1. Relato recebido
    events.push(this.createEvent(
      'report_received',
      `Relato recebido: "${context.metadata.originalText.substring(0, 120)}${context.metadata.originalText.length > 120 ? '...' : ''}"`,
      'user',
      userNome,
      { confidence: context.ui.confidence }
    ));

    // 2. Categoria identificada automaticamente
    if (context.interpretation && context.interpretation.category) {
      events.push(this.createEvent(
        'AI_CLASSIFIED',
        `Classificada via IA: ${context.interpretation.category.entity.name} (confianca ${context.interpretation.category.score}%).`,
        'system', 'Sistema',
        { categoryScore: context.interpretation.category.score }
      ));
    }

    // 3. Local identificado
    if (context.interpretation && context.interpretation.location) {
      events.push(this.createEvent(
        'location_detected',
        `Local identificado automaticamente: ${context.interpretation.location.entity.name}.`,
        'system', 'Sistema',
        { locationScore: context.interpretation.location.score }
      ));
    }

    // 4. Equipamento identificado
    if (context.interpretation && context.interpretation.equipment) {
      events.push(this.createEvent(
        'equipment_detected',
        `Equipamento identificado automaticamente: ${context.interpretation.equipment.entity.name}.`,
        'system', 'Sistema',
        { equipmentScore: context.interpretation.equipment.score }
      ));
    }

    // 5. Prioridade identificada
    if (context.interpretation && context.interpretation.priority) {
      events.push(this.createEvent(
        'priority_detected',
        `Prioridade identificada automaticamente: ${context.interpretation.priority.entity.name}.`,
        'system', 'Sistema'
      ));
    }

    // 6. Tecnico atribuido
    if (context.assignment && context.assignment.technician) {
      events.push(this.createEvent(
        'TECHNICIAN_ASSIGNED',
        `Tecnico atribuido automaticamente: ${context.assignment.technician.nome}. ${context.assignment.reason}`,
        'system', 'Sistema',
        {
          technicianId: context.assignment.technician.id,
          technicianNome: context.assignment.technician.nome,
          workload: context.assignment.workload,
          assignmentConfidence: context.assignment.confidence,
          reason: context.assignment.reason
        }
      ));
    }

    // 7. OS criada
    events.push(this.createEvent(
      'OS_CREATED',
      `Ordem de Servico aberta por ${userNome}.`,
      'user', userNome,
      { interpretationConfidence: context.ui.confidence }
    ));

    return events;
  },

  buildManualCreationTimeline(userNome, status) {
    return [
      this.createEvent(
        'OS_CREATED',
        `Ordem de Servico aberta manualmente por ${userNome}.`,
        'user', userNome,
        { status: status || 'criada' }
      )
    ];
  },

  createUpdateEvent(userNome, novoStatus, oldStatus) {
    if (novoStatus === STATUS.FINALIZADA || novoStatus === STATUS.FECHADA) {
      return this.createEvent('closed', `OS finalizada por ${userNome}.`, 'user', userNome, { status: novoStatus });
    }
    if (novoStatus === STATUS.CANCELADA) {
      return this.createEvent('cancelled', `OS cancelada por ${userNome}.`, 'user', userNome, { status: novoStatus });
    }
    if (oldStatus && oldStatus !== novoStatus) {
      return this.createEvent(
        'status_changed',
        `Status alterado de "${oldStatus}" para "${novoStatus}" por ${userNome}.`,
        'user', userNome,
        { from: oldStatus, to: novoStatus }
      );
    }
    return this.createEvent('updated', `OS atualizada por ${userNome}.`, 'user', userNome, { status: novoStatus });
  },

  toFirebasePayload(events) {
    return events.reduce(function(acc, evt) {
      acc[evt.id] = evt;
      return acc;
    }, {});
  },

  formatTime(isoString) {
    try {
      var d = new Date(isoString);
      return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    } catch(e) { return ''; }
  },

  formatDate(isoString) {
    try {
      var d = new Date(isoString);
      var today = new Date();
      var yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      if (d.toDateString() === today.toDateString()) return 'Hoje';
      if (d.toDateString() === yesterday.toDateString()) return 'Ontem';
      return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch(e) { return ''; }
  },

  getEventMeta(type) {
    return EVENT_TYPES[type] || EVENT_TYPES['updated'];
  },

  render(events, container) {
    if (!container) return;

    if (!events || events.length === 0) {
      container.innerHTML = `
        <div style="padding:40px 0; text-align:center; color:var(--text-muted);">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5" width="32" height="32" style="margin:0 auto 12px; display:block; opacity:0.4;">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6l4 2m6-2a10 10 0 11-20 0 10 10 0 0120 0z"/>
          </svg>
          <div style="font-size:13px;">Nenhum evento registrado.</div>
        </div>`;
      return;
    }

    var self = this;
    var groups = {};
    events.forEach(function(evt) {
      var dateKey = self.formatDate(evt.createdAt);
      if (!groups[dateKey]) groups[dateKey] = [];
      groups[dateKey].push(evt);
    });

    var html = '';
    var dateKeys = Object.keys(groups);
    dateKeys.forEach(function(dateLabel, groupIdx) {
      var evts = groups[dateLabel];
      html += `<div class="tl-date-separator"><span class="tl-date-label">${dateLabel}</span></div>`;

      evts.forEach(function(evt, idx) {
        var type = evt.type || evt.event || 'updated';
        var meta = self.getEventMeta(type);
        var iconSvg = ICONS[meta.icon] || ICONS['edit-3'];
        var isLastOfLastGroup = (groupIdx === dateKeys.length - 1) && (idx === evts.length - 1);
        
        var origin = evt.origin || (evt.actorNome ? 'user' : 'system');
        var author = evt.author || evt.actorNome || 'Sistema';
        var createdAt = evt.createdAt || evt.timestamp || new Date().toISOString();
        var desc = self.translateEvent(evt);

        var originBadge = origin === 'system'
          ? `<span class="tl-origin tl-origin-system">Sistema</span>`
          : `<span class="tl-origin tl-origin-user">${self._escapeHtml(author)}</span>`;

        html += `
          <div class="tl-item">
            <div class="tl-left">
              <div class="tl-time">${self.formatTime(createdAt)}</div>
              ${!isLastOfLastGroup ? '<div class="tl-line"></div>' : ''}
            </div>
            <div class="tl-icon-wrap" style="--evt-color: ${meta.color};">${iconSvg}</div>
            <div class="tl-body">
              <div class="tl-header-row">
                <span class="tl-label">${meta.label || type}</span>
                ${originBadge}
              </div>
              <div class="tl-desc">${self._escapeHtml(desc)}</div>
            </div>
          </div>`;
      });
    });

    container.innerHTML = html;
  },

  _escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
};

export default TimelineEngine;
