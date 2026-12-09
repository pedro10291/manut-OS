import { STATUS } from '../../status.js';

export const TechnicianView = {
  render(vm) {
    const container = document.getElementById('view-technician');
    if (!container) return;
    
    container.classList.remove('hidden');

    const step1 = document.getElementById('exec-step-1');
    const step2 = document.getElementById('exec-step-2');
    const step3 = document.getElementById('exec-step-3');
    
    step1.classList.add('hidden');
    step2.classList.add('hidden');
    step3.classList.add('hidden');

    this.bindData(vm.execution);

    const status = vm.header.status;
    const isPreparacao = [STATUS.CRIADA, STATUS.ABERTA, STATUS.ATRIBUIDA].includes(status);
    const isAndamento = status === STATUS.ANDAMENTO;
    const isAguardando = status === STATUS.AGUARDANDO_ASSINATURA;
    const isFinalizada = status === STATUS.FINALIZADA;

    if (isPreparacao) {
      step1.classList.remove('hidden');
      document.getElementById('exec-btn-start').disabled = !vm.permissions.canStart;
      this.unlockStep1();
    } 
    else if (isAndamento) {
      step2.classList.remove('hidden');
      
      const swContainer = document.getElementById('exec-stopwatch-container');
      if (swContainer) swContainer.classList.remove('hidden');
      
      this.lockStep1();
      this.unlockStep2();
      document.getElementById('exec-btn-advance-step3').disabled = !vm.permissions.canFinish;
    } 
    else if (isAguardando || isFinalizada) {
      step3.classList.remove('hidden');
      this.lockStep1();
      this.lockStep2();
      this.lockStep3();
      
      if (isAguardando) {
        document.getElementById('exec-banner-finished')?.classList.remove('hidden');
      } else {
        document.getElementById('exec-banner-finished')?.classList.add('hidden');
      }
      
      // Assinatura do técnico
      if (vm.audit.tecAuthData || vm.audit.legacyTecSignatureData) {
        document.getElementById('exec-chk-tec-auth').checked = true;
        document.getElementById('exec-chk-tec-auth').disabled = true;
        const info = document.getElementById('exec-tec-auth-info');
        if (info && vm.audit.tecAuthData) {
          info.textContent = `Autenticado digitalmente por ${vm.audit.tecAuthData.nome} em ${new Date(vm.audit.tecAuthData.timestamp).toLocaleString()}`;
          info.classList.remove('hidden');
        }
      }
    }
  },

  bindData(execucao) {
    const setRadio = (name, val) => {
      if (val === undefined || val === null) return;
      const el = document.querySelector(`#view-technician input[name="${name}"][value="${val}"]`);
      if (el) {
        el.checked = true;
        // trigger change
        el.dispatchEvent(new Event('change'));
      }
    };

    setRadio('chegou', execucao.chegou);
    setRadio('acessoLiberado', execucao.acessoLiberado);
    setRadio('seguro', execucao.seguro);
    setRadio('desligou', execucao.desligou);
    setRadio('epi', execucao.epi);
    setRadio('executou', execucao.executou);
    setRadio('resolvido', execucao.resolvido);

    const motivoFld = document.getElementById('exec-in-motivoAcesso');
    if(motivoFld) motivoFld.value = execucao.motivoAcesso || '';

    const diag = document.getElementById('exec-in-diagnostico');
    if(diag) diag.value = execucao.diagnostico || '';
    
    const sol = document.getElementById('exec-in-solucao');
    if(sol) sol.value = execucao.solucao || '';
    
    const mat = document.getElementById('exec-in-materiais');
    if(mat) mat.value = execucao.materiais || '';
  },

  lockStep1() {
    document.querySelectorAll('#exec-step-1 input, #exec-step-1 textarea').forEach(el => el.disabled = true);
  },
  unlockStep1() {
    document.querySelectorAll('#exec-step-1 input, #exec-step-1 textarea').forEach(el => el.disabled = false);
  },
  lockStep2() {
    document.querySelectorAll('#exec-step-2 input, #exec-step-2 textarea').forEach(el => el.disabled = true);
  },
  unlockStep2() {
    document.querySelectorAll('#exec-step-2 input, #exec-step-2 textarea').forEach(el => el.disabled = false);
  },
  lockStep3() {
    document.querySelectorAll('#exec-step-3 input, #exec-step-3 textarea').forEach(el => el.disabled = true);
    if(document.getElementById('exec-btn-finish')) document.getElementById('exec-btn-finish').style.display = 'none';
  }
};
