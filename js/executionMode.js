// js/executionMode.js
import { ExecutionPermissions } from './execution/ExecutionPermissions.js';
import { ExecutionViewModel } from './execution/ExecutionViewModel.js';
import { ExecutionRenderer } from './execution/ExecutionRenderer.js';
import { ExecutionService } from './execution/ExecutionService.js';

export const ExecutionMode = {
  osId: null,
  osData: null,
  currentUser: null,
  
  _initialized: false,

  init() {
    // init() é chamado a cada abertura de OS: registra os eventos só uma vez
    if (this._initialized) return;
    this._initialized = true;

    // Controller binds events and delegates to Service
    document.getElementById('exec-btn-start')?.addEventListener('click', () => this.startExecution());
    document.getElementById('exec-btn-finish')?.addEventListener('click', () => this.finishExecution());
    // O botão de assinatura (#req-btn-sign) é recriado pelo RequesterView a cada render: usa delegação
    document.getElementById('view-requester')?.addEventListener('click', (e) => {
      const btn = e.target.closest('#req-btn-sign');
      if (btn && !btn.disabled) this.signRequester();
    });
    document.getElementById('exec-btn-close-drawer')?.addEventListener('click', () => this.close());
    
    document.getElementById('overlay')?.addEventListener('click', (e) => {
      const drawerOs = document.getElementById('drawer-os');
      if (drawerOs && drawerOs.classList.contains('open')) return;
      const drawerExec = document.getElementById('drawer-execution');
      if (drawerExec && drawerExec.classList.contains('open')) this.close();
    });
    
    document.getElementById('exec-btn-admin-edit')?.addEventListener('click', () => {
      if (window._editOS && this.osId) window._editOS(this.osId);
    });
    
    document.getElementById('exec-btn-advance-step3')?.addEventListener('click', () => {
      document.getElementById('modal-concluir-execucao').classList.remove('hidden');
    });
    document.getElementById('btn-fechar-modal-concluir')?.addEventListener('click', () => {
      document.getElementById('modal-concluir-execucao').classList.add('hidden');
    });
    document.getElementById('btn-confirmar-concluir')?.addEventListener('click', () => {
      document.getElementById('modal-concluir-execucao').classList.add('hidden');
      this.advanceToFinalization();
    });

    // Checkbox Tec Auth
    const chkTecAuth = document.getElementById('exec-chk-tec-auth');
    if (chkTecAuth) {
      chkTecAuth.addEventListener('change', (e) => {
        const btn = document.getElementById('exec-btn-finish');
        if (btn) btn.disabled = !e.target.checked;
      });
    }

    // Toggle motive for acessoLiberado
    document.querySelectorAll('#tech-checklist-group input[name="acessoLiberado"]').forEach(r => {
      r.addEventListener('change', (e) => {
        const fld = document.getElementById('exec-fld-motivoAcesso');
        if (e.target.value === 'no') {
          fld.classList.add('visible');
        } else {
          fld.classList.remove('visible');
          document.getElementById('exec-in-motivoAcesso').value = '';
        }
      });
    });
  },

  async open(osId, osData, currentUser) {
    this.osId = osId;
    this.osData = osData;
    this.currentUser = currentUser;

    const permissions = ExecutionPermissions.resolve(osData, currentUser);
    const viewModel = ExecutionViewModel.build(osId, osData, permissions);
    
    this.resetUI();
    
    // Delegate to Renderer
    ExecutionRenderer.render(viewModel);

    const drawer = document.getElementById('drawer-execution');
    drawer.classList.add('open');
    document.getElementById('overlay').classList.add('open');

    // Timer is a UI detail, handled by the controller/view.
    // I'll manage the stopwatch here or in the Renderer.
    // For simplicity, manage it here since it requires interval state.
    if (viewModel.execution.inicio && !viewModel.execution.fim) {
      this.startStopwatch(viewModel.execution.inicio);
    } else if (viewModel.execution.inicio && viewModel.execution.fim) {
      this.renderStopwatchFinal(viewModel.execution);
    }
  },

  close() {
    this.stopStopwatch();
    document.getElementById('drawer-execution').classList.remove('open');
    document.getElementById('overlay').classList.remove('open');
  },

  resetUI() {
    this.stopStopwatch();
    // Limpar campos
    document.querySelectorAll('#drawer-execution input:not([type="file"]), #drawer-execution textarea').forEach(el => {
      el.disabled = false;
      if (el.type === 'radio' || el.type === 'checkbox') el.checked = false;
      else el.value = '';
    });
    const fld = document.getElementById('exec-fld-motivoAcesso');
    if(fld) fld.classList.remove('visible');

    const btnStart = document.getElementById('exec-btn-start');
    if (btnStart) {
      btnStart.disabled = false;
      btnStart.textContent = '▶ Iniciar Serviço';
    }

    const btnFinish = document.getElementById('exec-btn-finish');
    if(btnFinish) {
      btnFinish.disabled = true;
      btnFinish.textContent = 'Confirmar Execução';
      btnFinish.style.display = 'block';
    }
  },

  advanceToFinalization() {
    // Local state change for step-3
    document.getElementById('exec-step-2')?.classList.add('hidden');
    document.getElementById('exec-step-3')?.classList.remove('hidden');
    document.getElementById('drawer-execution')?.scrollTo({ top: 0, behavior: 'instant' });
  },

  async startExecution() {
    const getRadio = (name) => document.querySelector(`#view-technician input[name="${name}"]:checked`)?.value;
    const requiredChecks = ['chegou', 'acessoLiberado', 'seguro', 'desligou', 'epi'];
    
    for (const check of requiredChecks) {
      if (!getRadio(check)) {
        alert("Por favor, responda a todas as perguntas da Etapa de Preparação antes de iniciar o serviço.");
        return;
      }
    }
    
    if (getRadio('acessoLiberado') === 'no') {
      const motivo = document.getElementById('exec-in-motivoAcesso').value.trim();
      if (!motivo) {
        alert("Por favor, informe o motivo do impedimento de acesso.");
        return;
      }
    }

    const formData = {
      chegou: getRadio('chegou'),
      acessoLiberado: getRadio('acessoLiberado'),
      motivoAcesso: document.getElementById('exec-in-motivoAcesso').value.trim(),
      seguro: getRadio('seguro'),
      desligou: getRadio('desligou'),
      epi: getRadio('epi')
    };

    const btnStart = document.getElementById('exec-btn-start');
    btnStart.disabled = true;
    btnStart.textContent = 'Iniciando...';

    try {
      await ExecutionService.startExecution(this.osId, this.osData, this.currentUser, formData);
      
      const overlay = document.getElementById('exec-feedback-overlay');
      if (overlay) overlay.classList.remove('hidden');
      
      setTimeout(() => {
        if (overlay) overlay.classList.add('hidden');
        if(window.carregarOS) window.carregarOS();
        // Recarregar os dados será feito via listener do Firebase, mas chamamos para forçar a UI global se necessário.
        this.close(); 
        // No sistema atual carregarOS atualiza os detalhes, a gente pode fechar o drawer e reabrir ou deixar o listener reagir.
        // O original mantinha aberto, mas avançava a tela.
      }, 1000);
      
    } catch(e) {
      alert("Erro ao iniciar serviço: " + e.message);
      btnStart.disabled = false;
      btnStart.textContent = '▶ Iniciar Serviço';
    }
  },

  async finishExecution() {
    const getRadio = (name) => document.querySelector(`#view-technician input[name="${name}"]:checked`)?.value;
    
    const formData = {
      chegou: getRadio('chegou'),
      acessoLiberado: getRadio('acessoLiberado'),
      motivoAcesso: document.getElementById('exec-in-motivoAcesso').value.trim(),
      seguro: getRadio('seguro'),
      desligou: getRadio('desligou'),
      epi: getRadio('epi'),
      executou: getRadio('executou'),
      resolvido: getRadio('resolvido'),
      diagnostico: document.getElementById('exec-in-diagnostico').value.trim(),
      solucao: document.getElementById('exec-in-solucao').value.trim(),
      materiais: document.getElementById('exec-in-materiais').value.trim()
    };

    const btnFinish = document.getElementById('exec-btn-finish');
    btnFinish.disabled = true;
    btnFinish.textContent = 'Salvando e Finalizando...';

    try {
      await ExecutionService.finishExecution(this.osId, this.osData, this.currentUser, formData);
      this.close();
      if(window.carregarOS) window.carregarOS();
    } catch(e) {
      alert("Erro ao finalizar serviço: " + e.message);
      btnFinish.disabled = false;
      btnFinish.textContent = 'Confirmar Execução';
    }
  },

  async signRequester() {
    const btnSign = document.getElementById('req-btn-sign');
    if (btnSign) {
      btnSign.disabled = true;
      btnSign.textContent = 'Confirmando...';
    }

    try {
      await ExecutionService.signRequester(this.osId, this.osData, this.currentUser);
      this.close();
      if(window.carregarOS) window.carregarOS();
    } catch(e) {
      alert("Erro ao confirmar: " + e.message);
      if (btnSign) {
        btnSign.disabled = false;
        btnSign.textContent = 'Confirmar Recebimento';
      }
    }
  },

  // ── Cronômetro ──
  timerInterval: null,
  
  startStopwatch(inicioString) {
    this.stopStopwatch();
    const swContainer = document.getElementById('exec-stopwatch-container');
    const startMs = new Date(inicioString).getTime();
    if (!startMs || !swContainer) return;

    this.timerInterval = setInterval(() => {
      const diffMs = Date.now() - startMs;
      swContainer.textContent = this.formatDuration(diffMs);
      const over = document.getElementById('exec-overlay-stopwatch');
      if (over) over.textContent = swContainer.textContent;
    }, 1000);
  },

  stopStopwatch() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  },

  renderStopwatchFinal(execData) {
    this.stopStopwatch();
    const swContainer = document.getElementById('exec-stopwatch-container');
    if (execData && execData.inicio && execData.fim && swContainer) {
      swContainer.classList.remove('hidden');
      const diffMs = new Date(execData.fim).getTime() - new Date(execData.inicio).getTime();
      swContainer.textContent = this.formatDuration(diffMs);
    }
  },

  formatDuration(ms) {
    if (ms < 0) ms = 0;
    const totalSec = Math.floor(ms / 1000);
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
  }
};
