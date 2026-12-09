import { DomainDictionary } from './DomainDictionary.js';

/**
 * EntityResolver
 * Consolida entidades semanticamente equivalentes (Aliases -> Official Name).
 * Aglutina Frequências e Evidências.
 */
export const EntityResolver = {
    resolve(context) {
        if (!context || !context.entities) return;

        const resolvedMap = new Map();

        context.entities.forEach(entity => {
            // Tenta achar um nome oficial, senão mantém o próprio nome
            let officialName = DomainDictionary.resolveAlias(entity.name) || entity.name;
            // Padroniza a primeira letra pra ficar bonito
            officialName = officialName.charAt(0).toUpperCase() + officialName.slice(1);
            
            const mapKey = `${officialName}_${entity.type}`;

            if (!resolvedMap.has(mapKey)) {
                resolvedMap.set(mapKey, {
                    id: `res_${mapKey.replace(/\s+/g, '_')}`,
                    name: officialName,
                    type: entity.type,
                    occurrences: 0,
                    evidence: [],
                    aliases: []
                });
            }

            const resolved = resolvedMap.get(mapKey);
            
            // Consolida a frequência
            resolved.occurrences += entity.occurrences;
            
            // Consolida as evidências (cuidado com duplicações)
            entity.evidence.forEach(ev => {
                if (!resolved.evidence.some(e => e.recordId === ev.recordId)) {
                    resolved.evidence.push(ev);
                }
            });

            // Registra os aliases encontrados
            if (entity.name !== officialName.toLowerCase() && !resolved.aliases.includes(entity.name)) {
                resolved.aliases.push(entity.name);
            }

            // Atualiza o EvidenceIndex para apontar pro ID consolidado também
            if (!context.evidenceIndex[resolved.id]) context.evidenceIndex[resolved.id] = [];
            entity.evidence.forEach(ev => {
                if (!context.evidenceIndex[resolved.id].includes(ev.recordId)) {
                    context.evidenceIndex[resolved.id].push(ev.recordId);
                }
            });
        });

        context.resolvedEntities = Array.from(resolvedMap.values());
    }
};
