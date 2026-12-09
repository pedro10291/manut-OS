/**
 * SuggestionEngine
 * Formata as descobertas para a UI, filtrando lixo (baixa confiança) e mantendo
 * rastreabilidade completa (Evidence Layer).
 */
export const SuggestionEngine = {
    generate(context) {
        if (!context) return;

        // Limpa coleções
        context.suggestions = {
            entities: [],
            clusters: []
        };

        // 1. Sugestões de Entidades
        if (context.resolvedEntities) {
            context.resolvedEntities.forEach(ent => {
                // Filtramos ruído: se a confiança estatística for 0 e semântica for baixa, joga fora.
                if (ent.confidence.statistical < 10 && ent.confidence.semantic < 30) return;

                // Busca relacionamentos que essa entidade participa
                const related = context.relationships
                    .filter(rel => rel.source === ent.name || rel.target === ent.name)
                    .map(rel => rel.source === ent.name ? rel.target : rel.source);

                context.suggestions.entities.push({
                    id: ent.id,
                    name: ent.name,
                    type: ent.type,
                    frequency: ent.occurrences,
                    aliases: ent.aliases,
                    confidence: ent.confidence, // Dual Confidence
                    relationships: [...new Set(related)],
                    evidence: ent.evidence // Evidence Layer completa
                });
            });
        }

        // 2. Sugestões de Clusters
        if (context.knowledgeClusters) {
            context.knowledgeClusters.forEach(cluster => {
                if (cluster.frequency === 0) return;

                context.suggestions.clusters.push({
                    id: cluster.id,
                    name: cluster.name,
                    frequency: cluster.frequency,
                    confidence: cluster.confidence, // Dual Confidence
                    entities: cluster.entities,
                    evidence: cluster.evidence // Evidence Layer (textos originais representativos)
                });
            });
        }
    }
};
