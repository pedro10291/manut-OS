/**
 * RelationshipEngine
 * Descobre relacionamentos entre as entidades resolvidas (coocorrência no mesmo chamado).
 * Popula a Evidence Layer dos relacionamentos.
 */
export const RelationshipEngine = {
    discover(context) {
        if (!context || !context.resolvedEntities || !context.records) return;

        const relMap = new Map();

        // Para cada registro original (já validado)
        context.records.forEach(record => {
            
            // Encontra quais Entidades Consolidadas aparecem neste registro específico
            const entitiesInRecord = context.resolvedEntities.filter(ent => {
                return context.evidenceIndex[ent.id] && context.evidenceIndex[ent.id].includes(record.id);
            });

            // Cria arestas entre todas as entidades que co-ocorrem (n^2 simplificado para n pequeno)
            for (let i = 0; i < entitiesInRecord.length; i++) {
                for (let j = i + 1; j < entitiesInRecord.length; j++) {
                    const src = entitiesInRecord[i];
                    const tgt = entitiesInRecord[j];
                    
                    // Ordenamos alfabeticamente para evitar arestas duplicadas invertidas A-B / B-A
                    const sorted = [src, tgt].sort((a, b) => a.id.localeCompare(b.id));
                    const edgeId = `rel_${sorted[0].id}_TO_${sorted[1].id}`;

                    if (!relMap.has(edgeId)) {
                        relMap.set(edgeId, {
                            id: edgeId,
                            source: sorted[0].name,
                            target: sorted[1].name,
                            occurrences: 0,
                            evidence: [] // Evidence Layer
                        });
                    }

                    const rel = relMap.get(edgeId);
                    rel.occurrences++;
                    
                    // Adiciona a evidência do relacionamento
                    if (!rel.evidence.includes(record.id)) {
                        rel.evidence.push(record.id);
                    }
                }
            }
        });

        context.relationships = Array.from(relMap.values());
    }
};
