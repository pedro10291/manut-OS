import { KnowledgeService } from './knowledge.js';
import { TextNormalizer } from './core/TextNormalizer.js';
import { DecisionEngine } from './ai/DecisionEngine.js';
import { InterpretationCache } from './ai/InterpretationCache.js';
import { AISettings } from './ai/AISettings.js';
import { LLMProvider } from './ai/LLMProvider.js';
import { AITelemetry } from './ai/AITelemetry.js';

export const InterpretationEngine = {
  
  /**
   * Recebe o relato e retorna o objeto padronizado com as deduções
   */
  async interpret(text, companyId) {
    console.log("[Pipeline] 1. Recebido relato:", text);
    if (!text) return this._emptyResult();
    
    // 1. TextNormalizer (Pré-processamento)
    const normText = TextNormalizer.normalize(text);
    console.log("[Pipeline] 2. Texto Normalizado:", normText);
    
    // 2. Knowledge Graph First
    let graphResult = this._runGraphMatch(normText, text);
    const loadedEntities = KnowledgeService.getEntities().length;
    console.log("[Pipeline] 3. Resultado Knowledge Graph:", {
      entidadesCarregadas: loadedEntities,
      category: graphResult.category?.entity.name,
      equipment: graphResult.equipment?.entity.name,
      confidence: graphResult.confidence
    });
    
    // ==========================================
    // ISOLAMENTO SOLICITADO PARA AUDITORIA (BLOCO TEMPORÁRIO)
    // ==========================================
    console.log("[Pipeline] -> MODO ISOLADO: Retornando apenas o resultado bruto do Knowledge Graph. Restante da arquitetura ignorada.");
    return graphResult;
    // ==========================================
    // ==========================================
    // 4. Cache
    const cached = InterpretationCache.get(companyId, normText);
    if (cached) {
      console.log("[Pipeline] 6. Cache Hit encontrado para o relato!");
      AITelemetry.logCall(companyId, { cacheHit: true, success: true });
      return cached;
    }
    console.log("[Pipeline] 6. Cache Miss. Avançando para LLM.");
    
    // 5. Fallback LLM (Gemini)
    if (!settings.apiKey) {
      console.warn("[Pipeline] 7. ABORTOU LLM: Nenhuma API Key configurada no Firebase.");
      return graphResult; // Graceful degradation
    }
    
    const prompt = this._buildSystemPrompt();
    let llmResult;
    try {
      console.log("[Pipeline] 7. Iniciando chamada ao LLMProvider...");
      llmResult = await LLMProvider.interpretWithFallback(companyId, settings, graphResult, prompt);
      console.log("[Pipeline] 8. Retorno do LLMProvider:", llmResult);
    } catch(e) {
      console.error("[Pipeline] 8. ERRO CATASTRÓFICO NO LLM:", e);
      return graphResult;
    }
    
    // 6. Entity Binding (Revalida a saída do LLM no Grafo)
    console.log("[Pipeline] 9. Iniciando Entity Binding com o Knowledge Graph...");
    const finalResult = this._bindToGraph(llmResult, graphResult);
    console.log("[Pipeline] 10. Entity Binding finalizado:", {
      category: finalResult.category?.entity.name,
      equipment: finalResult.equipment?.entity.name
    });
    
    // 7. Salva no Cache
    InterpretationCache.set(companyId, normText, finalResult, settings.cacheTTL);
    console.log("[Pipeline] 11. Resultado salvo no cache e Pipeline concluído.");
    
    return finalResult;
  },
  
  _runGraphMatch(normText, originalText) {
    const catMatches = KnowledgeService.findMatches(normText, 'Categoria');
    const locMatches = KnowledgeService.findMatches(normText, 'Local');
    const eqMatches = KnowledgeService.findMatches(normText, 'Equipamento');
    const priMatches = KnowledgeService.findMatches(normText, 'Prioridade');
    
    const category = this._resolveBest(catMatches);
    const location = this._resolveBest(locMatches);
    const equipment = this._resolveBest(eqMatches);
    const priority = this._resolveBest(priMatches);
    
    const conflicts = this._findConflicts({ catMatches, locMatches, eqMatches, priMatches, category, location, equipment, priority });
    const missing = this._calculateMissing(category, location, equipment, priority);
    const confidence = this._calculateConfidence({ category, location, equipment, priority, conflicts });
    
    const allMatches = [...catMatches, ...locMatches, ...eqMatches, ...priMatches];
    // Pegar apenas as palavras exatas (keywords/synonyms) que deram match
    const matchedKeywords = allMatches.flatMap(m => m.matchedTerms || []);
    
    return {
      text: originalText,
      normalizedText: normText,
      category,
      location,
      equipment,
      priority,
      matches: allMatches,
      matchedKeywords,
      confidence,
      conflicts,
      missing,
      source: 'KnowledgeGraph'
    };
  },
  
  _bindToGraph(llmResult, graphResult) {
    // Tenta amarrar a string retornada pelo LLM às entidades reais
    const boundCategory = llmResult.category ? this._resolveBest(KnowledgeService.findMatches(llmResult.category, 'Categoria')) : graphResult.category;
    const boundEquipment = llmResult.equipment ? this._resolveBest(KnowledgeService.findMatches(llmResult.equipment, 'Equipamento')) : graphResult.equipment;
    const boundLocation = llmResult.location ? this._resolveBest(KnowledgeService.findMatches(llmResult.location, 'Local')) : graphResult.location;
    const boundPriority = llmResult.priority ? { entity: { name: llmResult.priority }, score: 100 } : graphResult.priority;
    
    const conflicts = this._findConflicts({ 
      catMatches: boundCategory ? [boundCategory] : [], 
      locMatches: boundLocation ? [boundLocation] : [], 
      eqMatches: boundEquipment ? [boundEquipment] : [], 
      priMatches: boundPriority ? [boundPriority] : [], 
      category: boundCategory, location: boundLocation, equipment: boundEquipment, priority: boundPriority 
    });
    
    const missing = this._calculateMissing(boundCategory, boundLocation, boundEquipment, boundPriority);
    
    return {
      text: graphResult.text,
      normalizedText: graphResult.normalizedText,
      category: boundCategory,
      location: boundLocation,
      equipment: boundEquipment,
      priority: boundPriority,
      matches: graphResult.matches,
      matchedKeywords: graphResult.matchedKeywords,
      confidence: llmResult.confidence || 90, // Confiança ditada pela IA
      conflicts,
      missing,
      source: 'LLM',
      aiJustification: llmResult.justification
    };
  },
  
  _buildSystemPrompt() {
    return `Você é o Interpretation Engine do Sistema OS. Sua função é interpretar relatos de manutenção da empresa e corrigir as informações faltantes que o sistema base não conseguiu extrair.
Esta empresa trabalha apenas com as categorias: Elétrica, Predial, Refrigeração, Tracionário. Nunca invente novas.
Sempre privilegie a intenção do usuário sobre a escrita literal (ex: "ar tá pingando" = Refrigeração / Ar-condicionado).
Classifique a prioridade como Alta apenas se houver evidência de risco (fogo, choque, equipamento crítico parado).
Retorne a categoria, equipamento e local corrigidos.`;
  },
  
  _emptyResult() {
    return {
      category: null, location: null, equipment: null, priority: null,
      matches: [], confidence: 0, conflicts: [], missing: ['Categoria', 'Local', 'Equipamento', 'Prioridade'],
      source: 'KnowledgeGraph'
    };
  },
  
  _resolveBest(matches) {
    if (!matches || matches.length === 0) return null;
    return matches[0];
  },
  
  _findConflicts(context) {
    const conflicts = [];
    if (context.catMatches.length >= 2) {
      const top = context.catMatches[0];
      const sec = context.catMatches[1];
      if (top.score - sec.score < 15) {
        conflicts.push(`Ambiguidade entre as categorias "${top.entity.name}" e "${sec.entity.name}".`);
      }
    }
    return conflicts;
  },
  
  _calculateMissing(category, location, equipment, priority) {
    const missing = [];
    if (!category) missing.push('Categoria');
    if (!location) missing.push('Local');
    if (!equipment) missing.push('Equipamento');
    if (!priority) missing.push('Prioridade');
    return missing;
  },
  
  _calculateConfidence(ctx) {
    let entityScoreTotal = 0;
    let factors = 0;
    if (ctx.category) { entityScoreTotal += Math.min(ctx.category.score, 100); factors++; }
    if (ctx.location) { entityScoreTotal += Math.min(ctx.location.score, 100); factors++; }
    if (ctx.equipment) { entityScoreTotal += Math.min(ctx.equipment.score, 100); factors++; }
    if (ctx.priority) { entityScoreTotal += Math.min(ctx.priority.score, 100); factors++; }
    
    let baseConfidence = factors > 0 ? (entityScoreTotal / factors) : 0;
    if (ctx.category && ctx.location) baseConfidence += 15;
    if (ctx.equipment) baseConfidence += 10;
    if (ctx.priority) baseConfidence += 5;
    
    baseConfidence -= (ctx.conflicts.length * 25);
    return Math.max(0, Math.min(100, Math.round(baseConfidence)));
  }
};
