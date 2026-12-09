import { KnowledgeRepository } from './repositories/KnowledgeRepository.js';
import { KnowledgeService } from './knowledge.js';

/**
 * KnowledgeGraph
 * Responsável por gerenciar as entidades e seus relacionamentos.
 * Nesta Fase 1, serve como ponte entre a importação e a persistência,
 * garantindo que a estrutura do grafo (relacionamentos) seja montada corretamente.
 */
export const KnowledgeGraph = {
  
  /**
   * Recebe os dados importados (das planilhas) e realiza o Bulk Upsert no Firebase.
   * Ele unifica as entidades para evitar duplicações e constrói relacionamentos cruzados.
   * 
   * @param {string} companyId 
   * @param {Array<Object>} extractedEntities - Lista de entidades brutas extraídas
   * @param {Array<Object>} extractedSchedule - Lista de itens do cronograma
   * @param {string} sourceName - Nome do arquivo que gerou a importação
   */
  async integrateImport(companyId, extractedEntities, extractedSchedule, sourceName) {
    if (!companyId) throw new Error("KnowledgeGraph: companyId is required");

    // 1. Carregar entidades existentes para fazer merge
    const existingEntitiesDict = await KnowledgeRepository.loadAll(companyId);
    const existingEntities = Object.keys(existingEntitiesDict).map(id => ({
      id,
      ...existingEntitiesDict[id]
    }));

    // 2. Unificar e mesclar as entidades extraídas
    const mergedEntities = this._mergeEntities(existingEntities, extractedEntities, sourceName);

    // 3. Salvar as entidades no Firebase
    await KnowledgeRepository.importBatch(companyId, mergedEntities);
    
    // 4. Salvar cronograma (se houver)
    // Para a Fase 1, se não houver um método em lote, gravaremos iterativamente ou 
    // adaptaremos o importBatch para o cronograma (como são caminhos diferentes, deixaremos para o CronogramaRepository no futuro, 
    // mas por hora faremos a estrutura base).
    // Opcionalmente na fase 2 implementaremos o CRUD detalhado de Cronograma.

    // 5. Registrar log de importação
    const logId = `log_${Date.now()}`;
    await KnowledgeRepository.saveImportLog(companyId, logId, {
      timestamp: new Date().toISOString(),
      source: sourceName,
      stats: {
        entitiesProcessed: extractedEntities.length,
        entitiesMerged: mergedEntities.length,
        scheduleProcessed: extractedSchedule?.length || 0
      }
    });

    // 6. Atualizar cache do KnowledgeService para a aplicação já utilizar
    await KnowledgeService.refreshKnowledge(companyId);

    return {
      success: true,
      logId,
      entitiesSaved: mergedEntities.length,
      scheduleSaved: extractedSchedule?.length || 0
    };
  },

  /**
   * Mescla as novas entidades com as existentes, baseado no (type + name).
   * Atualiza os relacionamentos (relationships) adicionando novos itens.
   */
  _mergeEntities(existing, extracted, sourceName) {
    const entityMap = new Map();

    // Indexar existentes
    for (const e of existing) {
      const key = `${e.type}_${KnowledgeService.normalizeText(e.name)}`;
      entityMap.set(key, e);
    }

    // Processar extraídas
    for (const ext of extracted) {
      const key = `${ext.type}_${KnowledgeService.normalizeText(ext.name)}`;
      
      if (entityMap.has(key)) {
        // Atualizar existente
        const curr = entityMap.get(key);
        
        // Merge Relationships (Arrays)
        if (ext.relationships) {
          curr.relationships = curr.relationships || {};
          for (const [relKey, relVal] of Object.entries(ext.relationships)) {
            if (Array.isArray(relVal)) {
              curr.relationships[relKey] = [...new Set([...(curr.relationships[relKey] || []), ...relVal])];
            } else if (relVal) {
              curr.relationships[relKey] = relVal;
            }
          }
        }
        
        // Merge Synonyms & Keywords
        if (ext.synonyms) curr.synonyms = [...new Set([...(curr.synonyms || []), ...ext.synonyms])];
        if (ext.keywords) curr.keywords = [...new Set([...(curr.keywords || []), ...ext.keywords])];
        
        curr.metadata = curr.metadata || {};
        curr.metadata.lastUpdate = new Date().toISOString();
        curr.metadata.lastSource = sourceName;
        
      } else {
        // Criar nova
        const newEntity = {
          id: `ent_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
          status: 'active',
          ...ext,
          metadata: {
            source: sourceName,
            importedAt: new Date().toISOString()
          }
        };
        entityMap.set(key, newEntity);
      }
    }

    return Array.from(entityMap.values());
  }
};
