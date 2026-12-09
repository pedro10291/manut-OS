/**
 * KnowledgeEvaluationEngine
 * Analisa o BootstrapContext pós-Discovery e produz o Relatório de Qualidade.
 */
export const KnowledgeEvaluationEngine = {
    evaluate(context) {
        if (!context || !context.evaluation) return;

        const metrics = context.evaluation.metrics;
        
        // 1. Descoberta
        metrics.totalProcessed = context.statistics ? context.statistics.totalRows : 0;
        metrics.totalEntities = context.resolvedEntities ? context.resolvedEntities.length : 0;
        
        metrics.totalAliases = 0;
        if (context.resolvedEntities) {
            context.resolvedEntities.forEach(ent => {
                metrics.totalAliases += ent.aliases ? ent.aliases.length : 0;
            });
        }

        metrics.totalRelationships = context.relationships ? context.relationships.length : 0;
        metrics.totalClusters = context.knowledgeClusters ? context.knowledgeClusters.length : 0;

        // 2. Ruído
        metrics.discardedEntities = context.resolvedEntities 
            ? context.resolvedEntities.length - context.suggestions.entities.length
            : 0;
            
        metrics.discardedClusters = context.knowledgeClusters
            ? context.knowledgeClusters.length - context.suggestions.clusters.length
            : 0;

        // 3. Distribuição de Confiança (Semantic)
        metrics.avgSemanticConfidence = 0;
        let sumSem = 0;
        if (context.suggestions.entities.length > 0) {
            context.suggestions.entities.forEach(ent => {
                sumSem += ent.confidence.semantic;
            });
            metrics.avgSemanticConfidence = Math.round(sumSem / context.suggestions.entities.length);
        }

        // 4. Performance (Reutilizando a existente e extrapolando eps)
        metrics.totalTimeMs = context.statistics ? context.statistics.processingTime : 0;
        metrics.entitiesPerSecond = metrics.totalTimeMs > 0 
            ? Math.round((metrics.totalEntities / metrics.totalTimeMs) * 1000) 
            : 0;

        // Recomendações
        if (metrics.discardedEntities > metrics.totalEntities * 0.5) {
            context.evaluation.warnings.push("Alta taxa de descarte de Entidades. Verifique se o CandidateGenerator está trazendo muito ruído.");
        }
        
        if (metrics.avgSemanticConfidence < 50) {
            context.evaluation.recommendations.push("A Confiança Semântica média está baixa. Recomendamos alimentar o DomainDictionary com os termos frequentes desta empresa.");
        }

        context.diagnostics.evaluation = "OK";
    }
};
