import { STATUS } from './status.js';

// Remove acentos, espaços extras e caixa: "Elétrica " -> "eletrica"
const norm = (v) => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

export const AssignmentEngine = {

  /**
   * Escolhe o técnico LIVRE da especialidade da OS.
   *
   * Critério de "livre":
   *  1. Só técnicos ativos cuja especialidade (lista separada por vírgula) bate com a categoria,
   *     ignorando acentos e maiúsculas.
   *  2. Prioriza quem NÃO tem nenhuma OS em andamento.
   *  3. Depois, quem tem menos OS pendentes (aberta, atribuída ou em andamento).
   *  4. Desempate: quem recebeu a última OS há mais tempo.
   * Se ninguém estiver livre, vai para o menos carregado.
   *
   * O id retornado é o login (Auth UID) do técnico, que é o que o painel dele filtra (tecUid).
   *
   * @param {string} categoryName - Categoria da OS
   * @param {Object} allTecnicos - Dicionário /tecnicos
   * @param {Array} allOrdens - Lista de OS carregadas
   */
  findBestTechnician(categoryName, allTecnicos, allOrdens) {
    if (!categoryName) return null;
    const cat = norm(categoryName);
    const pendentes = [STATUS.ABERTA, STATUS.ATRIBUIDA, STATUS.ANDAMENTO];

    const candidates = [];
    for (const [key, t] of Object.entries(allTecnicos || {})) {
      if (t.ativo === false) continue;
      const espList = String(t.especialidade || '').split(',').map(norm).filter(Boolean);
      if (espList.includes(cat)) candidates.push({ id: t.uid || t.id || key, t });
    }

    if (candidates.length === 0) {
      return {
        technician: null,
        reason: 'Nenhum técnico ativo com essa especialidade.',
        workload: 0,
        confidence: 'baixa'
      };
    }

    const stats = candidates.map(c => {
      const minhas = (allOrdens || []).filter(o => o.tecUid === c.id);
      const emAndamento = minhas.filter(o => o.status === STATUS.ANDAMENTO).length;
      const load = minhas.filter(o => pendentes.includes(o.status)).length;
      const lastAssigned = minhas.length
        ? Math.max(...minhas.map(o => new Date(o.criadoEm || 0).getTime()))
        : 0;
      return { ...c, emAndamento, load, lastAssigned };
    });

    stats.sort((a, b) => {
      const livreA = a.emAndamento === 0 ? 0 : 1;
      const livreB = b.emAndamento === 0 ? 0 : 1;
      if (livreA !== livreB) return livreA - livreB;
      if (a.load !== b.load) return a.load - b.load;
      return a.lastAssigned - b.lastAssigned;
    });

    const best = stats[0];
    return {
      technician: { id: best.id, nome: best.t.nome },
      reason: best.emAndamento === 0
        ? 'Técnico livre da especialidade, com menos OS pendentes.'
        : 'Nenhum técnico livre; escolhido o de menor carga.',
      workload: best.load,
      confidence: 'alta'
    };
  },

  /**
   * Formata a exibição amigável do timestamp da última atribuição.
   */
  formatLastAssignedText(timestamp) {
    if (!timestamp) return "Nunca atribuído";
    const d = new Date(timestamp);
    const today = new Date();
    if (d.toDateString() === today.toDateString()) {
      return `Hoje às ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
    }
    return `${d.toLocaleDateString('pt-BR')} às ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
  }
};
