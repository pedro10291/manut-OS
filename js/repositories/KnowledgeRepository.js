import { database } from '../firebase.js';
import { ref, get, set, remove } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js';
import { PathResolver } from '../core/PathResolver.js';

/**
 * KnowledgeRepository
 * Camada responsável por orquestrar leitura e gravação no Firebase para o módulo de Conhecimento.
 * Desacoplado de regras de negócio.
 */
export const KnowledgeRepository = {

  /**
   * Carrega todas as entidades de conhecimento de uma empresa.
   * @param {string} companyId 
   * @returns {Promise<Object>} Um dicionário contendo as entidades.
   */
  async loadAll(companyId) {
    const path = PathResolver.getKnowledgePath(companyId);
    
    // Obtém o usuário atual pelo Firebase Auth nativo
    const { getAuth } = await import('https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js');
    const { app } = await import('../firebase.js');
    const authInstance = getAuth(app);
    const uid = authInstance.currentUser ? authInstance.currentUser.uid : 'NAO_AUTENTICADO';
    
    console.log(`[Auditoria Permissão]\nUID autenticado: ${uid}\nCaminho completo consultado: ${path}\nTipo de banco: Realtime Database\nMétodo utilizado: get(ref(...))`);
    
    try {
      const snap = await get(ref(database, path));
      const rawData = snap.val();
      return rawData || {};
    } catch (e) {
      console.log(`[Auditoria Permissão] ERRO: ${e.message}`);
      throw e;
    }
  },

  /**
   * Salva ou atualiza uma entidade de conhecimento.
   * @param {string} companyId 
   * @param {string} entityId 
   * @param {Object} entityData 
   */
  async saveEntity(companyId, entityId, entityData) {
    const path = PathResolver.getKnowledgeEntityPath(companyId, entityId);
    await set(ref(database, path), entityData);
  },

  /**
   * Exclui uma entidade de conhecimento.
   * @param {string} companyId 
   * @param {string} entityId 
   */
  async deleteEntity(companyId, entityId) {
    const path = PathResolver.getKnowledgeEntityPath(companyId, entityId);
    await remove(ref(database, path));
  },

  /**
   * Salva múltiplas entidades de conhecimento em lote (Bulk Upsert).
   * @param {string} companyId 
   * @param {Array<Object>} entities 
   */
  async importBatch(companyId, entities) {
    // Para realizar updates parciais simultâneos no Firebase,
    // construímos um objeto de updates a partir do caminho raiz
    const updates = {};
    const basePath = PathResolver.getKnowledgePath(companyId);

    for (const entity of entities) {
      if (entity.id) {
        updates[`${basePath}/${entity.id}`] = entity;
      }
    }
    
    // update() falha se estiver vazio, então validamos antes
    if (Object.keys(updates).length > 0) {
      // Como o objeto updates possui caminhos absolutos baseados no root, 
      // precisamos passar o root do DB
      const { update } = await import('https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js');
      await update(ref(database), updates);
    }
  },

  /**
   * Salva um log de importação.
   * @param {string} companyId 
   * @param {string} logId 
   * @param {Object} logData 
   */
  async saveImportLog(companyId, logId, logData) {
    const path = `${PathResolver.getImportLogPath(companyId)}/${logId}`;
    await set(ref(database, path), logData);
  }
};
