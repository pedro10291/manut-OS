import { TechnicianView } from './views/TechnicianView.js';
import { RequesterView } from './views/RequesterView.js';
import { ConsultView } from './views/ConsultView.js';
import { renderStatusBadge } from '../utils.js';

export const ExecutionRenderer = {
  render(viewModel) {
    if (!viewModel || !viewModel.permissions) return;
    
    // 1. Oculta todas as views de conteúdo
    document.getElementById('view-technician')?.classList.add('hidden');
    document.getElementById('view-requester')?.classList.add('hidden');
    document.getElementById('view-consult')?.classList.add('hidden');
    
    // 2. Renderiza os blocos comuns (Header e Summary)
    this.renderHeader(viewModel);
    this.renderSummary(viewModel);
    
    // 3. Roteia para a View correta
    const mode = viewModel.permissions.viewMode;
    switch(mode) {
      case 'technician':
        TechnicianView.render(viewModel);
        break;
      case 'requester':
        RequesterView.render(viewModel);
        break;
      case 'consult':
      case 'readonly':
      default:
        ConsultView.render(viewModel);
        break;
    }
  },

  renderHeader(vm) {
    const title = document.getElementById('exec-lbl-title');
    const osNum = document.getElementById('exec-lbl-os');
    const loc = document.getElementById('exec-lbl-loc');
    const cat = document.getElementById('exec-lbl-cat');
    const pri = document.getElementById('exec-lbl-pri');
    const spanPri = document.getElementById('exec-span-pri');
    
    if(title) title.textContent = vm.header.titulo;
    if(osNum) osNum.textContent = `#${String(vm.numero).padStart(5,'0')}`;
    const st = document.getElementById('exec-lbl-status');
    if(st) st.innerHTML = renderStatusBadge(vm.header.status);
    if(loc) loc.textContent = vm.header.local;
    if(cat) cat.textContent = vm.header.categoria;
    if(pri) pri.textContent = ({ alta: 'alta', media: 'média', baixa: 'baixa' })[vm.header.prioridade] || vm.header.prioridade;

    if(spanPri) {
       if (vm.permissions.viewMode === 'requester') {
         spanPri.style.display = 'none';
       } else {
         spanPri.style.display = 'inline';
       }
    }
    
    const btnAdminEdit = document.getElementById('exec-btn-admin-edit');
    if(btnAdminEdit) {
      if(vm.permissions.canEdit) {
        btnAdminEdit.style.display = 'flex';
      } else {
        btnAdminEdit.style.display = 'none';
      }
    }
  },

  renderSummary(vm) {
    const sumLoc = document.getElementById('exec-sum-loc');
    const sumCat = document.getElementById('exec-sum-cat');
    const sumTec = document.getElementById('exec-sum-tec');
    
    if(sumLoc) sumLoc.textContent = vm.summary.local;
    if(sumCat) sumCat.textContent = vm.summary.categoria;
    if(sumTec) sumTec.textContent = vm.summary.tecnicoNome;
    
    const summaryContainer = document.getElementById('exec-summary');
    if (summaryContainer) {
      // Regra de visibilidade do summary
      if (vm.permissions.viewMode === 'requester') {
        document.getElementById('exec-sum-cat-container').style.display = 'none';
      } else {
        document.getElementById('exec-sum-cat-container').style.display = 'flex';
      }
      summaryContainer.classList.remove('hidden');
    }
  }
};
