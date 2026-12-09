import { DomainDictionary } from './DomainDictionary.js';

/**
 * KnowledgeClusterEngine
 * Agrupa relacionamentos e entidades num Cluster Temático usando heurísticas determinísticas.
 */
export const KnowledgeClusterEngine = {
    clusterize(context) {
        if (!context || !context.resolvedEntities) return;

        const clusterMap = new Map();

        // 1. Iteramos sobre cada Entidade Resolvida para tentar encontrar seu Cluster
        context.resolvedEntities.forEach(ent => {
            const clusterName = DomainDictionary.resolveCluster(ent.name);
            if (clusterName === "Geral") return; // Ignora termos sem forte aderência

            if (!clusterMap.has(clusterName)) {
                clusterMap.set(clusterName, {
                    id: `cluster_${clusterName.replace(/\s+/g, '_')}`,
                    name: clusterName,
                    entities: [],
                    relationships: [],
                    frequency: 0,
                    evidence: []
                });
            }

            const cluster = clusterMap.get(clusterName);
            
            // Adiciona a entidade
            if (!cluster.entities.includes(ent.name)) {
                cluster.entities.push(ent.name);
            }
            
            // Soma a frequência (ocorrências conjuntas do cluster)
            cluster.frequency += ent.occurrences;

            // Busca as evidências e agrega no cluster
            ent.evidence.forEach(ev => {
                if (!cluster.evidence.some(e => e === ev.title)) {
                    cluster.evidence.push(ev.title); // Como pedido: Evidence layer armazena títulos originais como representação
                }
            });
        });

        // 2. Mapeia os Relacionamentos que pertencem a esse cluster
        context.relationships.forEach(rel => {
            for (const cluster of clusterMap.values()) {
                if (cluster.entities.includes(rel.source) || cluster.entities.includes(rel.target)) {
                    if (!cluster.relationships.some(r => r.id === rel.id)) {
                        cluster.relationships.push(rel);
                    }
                }
            }
        });

        context.knowledgeClusters = Array.from(clusterMap.values());
    }
};
