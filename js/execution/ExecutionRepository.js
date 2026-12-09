import { database } from '../firebase.js';
import { ref, update } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js';

/**
 * ExecutionRepository
 * Única camada autorizada a falar diretamente com a infraestrutura de banco de dados
 * para o módulo de execução.
 */
export const ExecutionRepository = {
  /**
   * Executa uma atualização em lote no banco de dados.
   * @param {Object} updates - Dicionário de caminhos e valores.
   */
  async updateBatch(updates) {
    if (!updates || Object.keys(updates).length === 0) return;
    await update(ref(database), updates);
  }
};
