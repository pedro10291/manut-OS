import { DomainDictionary } from './DomainDictionary.js';

/**
 * ConfidenceEngine
 * Implementa o Dual Confidence Model: Statistical e Semantic.
 */
export const ConfidenceEngine = {
    calculate(context) {
        if (!context) return;

        const totalRecords = context.records ? context.records.length : 1;

        // 1. Confiança para Entidades Resolvidas
        if (context.resolvedEntities) {
            context.resolvedEntities.forEach(ent => {
                ent.confidence = {
                    statistical: 0,
                    semantic: 0
                };

                // Statistical: Frequência relativa e absoluta
                // Se a entidade aparece em 5% ou mais dos chamados, é alta. 
                const relativeFreq = (ent.occurrences / totalRecords) * 100;
                let statConf = Math.min(100, Math.round(relativeFreq * 5)); // Multiplicador arbitrário para inflar o peso
                if (ent.occurrences > 1) statConf += 20; // Bônus de recorrência
                if (ent.occurrences > 5) statConf += 30; // Bônus de alta recorrência
                
                ent.confidence.statistical = Math.min(100, statConf);

                // Semantic: Pertence ao dicionário? Consolida bem os aliases?
                let semConf = 50; // Base neutra
                const official = DomainDictionary.resolveAlias(ent.name) || DomainDictionary.categorias.includes(ent.name);
                if (official) semConf += 30;
                if (ent.aliases && ent.aliases.length > 0) semConf += 20; // Bônus se aglutinou sujeira

                ent.confidence.semantic = Math.min(100, semConf);
            });
        }

        // 2. Confiança para Clusters
        if (context.knowledgeClusters) {
            context.knowledgeClusters.forEach(cluster => {
                cluster.confidence = {
                    statistical: 0,
                    semantic: 0
                };

                // Statistical: Volume total de chamados englobados pelo cluster
                const relativeFreq = (cluster.frequency / totalRecords) * 100;
                let statConf = Math.min(100, Math.round(relativeFreq * 3));
                if (cluster.relationships.length > 0) statConf += 40; // Se tem relacionamentos, existe um padrão real
                
                cluster.confidence.statistical = Math.min(100, statConf);

                // Semantic: Densidade das entidades
                cluster.confidence.semantic = cluster.entities.length > 1 ? 95 : 60; 
            });
        }
    }
};
