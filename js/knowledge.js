import { KnowledgeRepository } from './repositories/KnowledgeRepository.js';
import { TextNormalizer } from './core/TextNormalizer.js';
import { InterpretationCache } from './ai/InterpretationCache.js';

let knowledgeCache = {
  entities: [],
  loadedAt: null,
  version: null
};

export const KnowledgeService = {
  
  /**
   * Normalizes text for comparison by removing accents, special chars, 
   * collapsing spaces and converting to lowercase.
   * Utiliza a nova camada de TextNormalizer para correção ortográfica.
   */
  normalizeText(text) {
    return TextNormalizer.normalize(text);
  },

  /**
   * Adapta o contrato legado da Base de Conhecimento para o contrato
   * consumido pelo motor de busca. Entidades já no contrato atual passam
   * sem alteração.
   */
  adaptEntity(id, entityData) {
    if (entityData.type && entityData.name) {
      return [{ id, ...entityData }];
    }

    const synonyms = Array.isArray(entityData.aliases) ? entityData.aliases : [];
    const keywords = Array.isArray(entityData.keywords) ? entityData.keywords : [];
    const commonData = {
      status: entityData.status || 'active',
      synonyms,
      keywords,
      sourceEntityId: id
    };
    const entities = [];

    if (entityData.categoria) {
      entities.push({
        id: `${id}_categoria`,
        type: 'Categoria',
        name: entityData.categoria,
        ...commonData
      });
    }

    if (entityData.equipamento) {
      entities.push({
        id: `${id}_equipamento`,
        type: 'Equipamento',
        name: entityData.equipamento,
        ...commonData
      });
    }

    return entities;
  },
  
  /**
   * Loads the knowledge base from Firebase for a specific company into local cache.
   */
  async loadKnowledge(companyId) {
    if (!companyId) throw new Error('Company ID is required to load knowledge');
    
    // Evita carregar novamente se já estiver na memória para a mesma empresa
    if (knowledgeCache.companyId === companyId && knowledgeCache.entities.length > 0 && !knowledgeCache._forceRefresh) {
      console.log(`[KnowledgeService] Cache reutilizado para empresa ${companyId}. Entidades: ${knowledgeCache.entities.length}`);
      return knowledgeCache.entities;
    }
    
    console.log(`[KnowledgeService] Iniciando carregamento da Base de Conhecimento para a empresa ${companyId}...`);
    
    const data = await KnowledgeRepository.loadAll(companyId);
    
    const dbCount = Object.keys(data).length;
    
    knowledgeCache.entities = Object.keys(data).flatMap(id => {
      const entityData = data[id];
      if (!entityData) {
        console.log(`Documento descartado:\nid: ${id}\nMotivo: dados ausentes`);
        return [];
      }
      return this.adaptEntity(id, entityData);
    });
    
    const transformedCount = knowledgeCache.entities.length;
    
    knowledgeCache.loadedAt = new Date().toISOString();
    knowledgeCache.version = Date.now();
    knowledgeCache.companyId = companyId;
    knowledgeCache._forceRefresh = false;
    
    const storedCount = knowledgeCache.entities.length;
    
    console.log(`[KnowledgeService]\nQuantidade retornada pelo Firebase: ${dbCount}\n↓\nQuantidade após transformação: ${transformedCount}\n↓\nQuantidade armazenada em entities: ${storedCount}`);
    
    console.log("[KnowledgeService] Cache final:", knowledgeCache.entities);
    console.log("[KnowledgeService] Total:", knowledgeCache.entities.length);
    
    return knowledgeCache.entities;
  },
  
  /**
   * Forces a refresh of the local cache.
   */
  refreshKnowledge(companyId) {
    InterpretationCache.invalidateForCompany(companyId);
    knowledgeCache._forceRefresh = true;
    return this.loadKnowledge(companyId);
  },
  
  /**
   * Salva uma entidade usando o Repositório e atualiza o cache local
   */
  async saveEntity(companyId, entityId, entityData) {
    await KnowledgeRepository.saveEntity(companyId, entityId, entityData);
    await this.refreshKnowledge(companyId);
  },
  
  /**
   * Returns all active entities, optionally filtered by type.
   */
  getEntities(type) {
    const active = knowledgeCache.entities.filter(e => e.status !== 'inactive');
    if (!type) return active;
    return active.filter(e => e.type === type);
  },
  
  /**
   * Analyzes the text and finds matching entities based on name, synonyms, and keywords.
   * Returns an array of matches sorted by confidence score.
   */
  findMatches(text, type = null) {
    const normalizedText = this.normalizeText(text);
    const words = normalizedText.split(' ');
    
    const candidates = type ? this.getEntities(type) : this.getEntities();
    const results = [];
    
    for (const entity of candidates) {
      let score = 0;
      const matchedBy = [];
      const matchedTerms = [];
      
      // 1. Match by exact name (highest confidence)
      const normName = this.normalizeText(entity.name);
      if (normalizedText.includes(normName)) {
        score += 50;
        if (!matchedBy.includes('name')) matchedBy.push('name');
        matchedTerms.push(entity.name);
      }
      
      // 2. Match by synonyms (high confidence)
      if (entity.synonyms && Array.isArray(entity.synonyms)) {
        for (const syn of entity.synonyms) {
          const normSyn = this.normalizeText(syn);
          if (normalizedText.includes(normSyn)) {
            score += 40;
            if (!matchedBy.includes('synonym')) matchedBy.push('synonym');
            matchedTerms.push(syn);
          }
        }
      }
      
      // 3. Match by individual keywords (medium confidence)
      if (entity.keywords && Array.isArray(entity.keywords)) {
        for (const kw of entity.keywords) {
          const normKw = this.normalizeText(kw);
          // For keywords, we check if the exact word exists in the tokenized text to avoid partial matches
          if (words.includes(normKw)) { 
            score += 15;
            if (!matchedBy.includes('keyword')) matchedBy.push('keyword');
            matchedTerms.push(kw);
          }
        }
      }
      
      if (score > 0) {
        results.push({
          entity,
          score,
          matchedBy,
          matchedTerms
        });
      }
    }
    
    // Sort descending by score
    return results.sort((a, b) => b.score - a.score);
  }
};
