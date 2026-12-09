import { DomainDictionary } from './DomainDictionary.js';

/**
 * EntityExtractor
 * Analisa a lista de candidatos e classifica aqueles que possuem peso semântico, 
 * criando Entidades e rastreando a Evidência (Evidence Layer).
 */
export const EntityExtractor = {
    extract(context) {
        if (!context || !context.candidates) return;

        // Estrutura temporária para contagem: { "termo_tipo": Entity }
        const map = new Map();

        context.candidates.forEach(candidate => {
            const term = candidate.term;
            let type = "UNKNOWN";

            // Classificação heurística via DomainDictionary
            if (DomainDictionary.categorias.map(c => c.toLowerCase()).includes(term)) {
                type = "CATEGORIA";
            } else if (DomainDictionary.resolveAlias(term) !== null) {
                type = "EQUIPAMENTO";
            } else {
                // Tenta descobrir se é sintoma verificando arrays de sintomas
                const allSintomas = Object.keys(DomainDictionary.sintomas);
                if (allSintomas.includes(term)) {
                    type = "SINTOMA";
                }
            }
            
            // Para "LOCAL", como não mapeamos exaustivamente no Dictionary, 
            // podemos olhar se o candidato bateu exatamente com a coluna local original do chamado.
            const record = context.records.find(r => r.id === candidate.recordId);
            if (record && record.normalized.local === term && type === "UNKNOWN") {
                type = "LOCAL";
            }

            // Ignoramos o que não conseguimos classificar
            if (type === "UNKNOWN") return;

            const mapKey = `${term}_${type}`;
            if (!map.has(mapKey)) {
                map.set(mapKey, {
                    id: `ent_${mapKey.replace(/\s+/g, '_')}`,
                    name: term,
                    type: type,
                    occurrences: 0,
                    evidence: []
                });
            }

            const entity = map.get(mapKey);
            entity.occurrences++;
            
            // EVIDENCE LAYER: Salvando o rastro exato de onde o termo veio
            if (record) {
                // Evitamos duplicar evidências se o mesmo termo vier duas vezes do mesmo record (ex: titulo e descricao)
                if (!entity.evidence.some(e => e.recordId === record.id)) {
                    entity.evidence.push({
                        recordId: record.id,
                        title: record.raw.titulo,
                        matchedTokens: [term]
                    });
                    
                    // Popula o EvidenceIndex do Contexto
                    if (!context.evidenceIndex[entity.id]) context.evidenceIndex[entity.id] = [];
                    if (!context.evidenceIndex[entity.id].includes(record.id)) {
                        context.evidenceIndex[entity.id].push(record.id);
                    }
                }
            }
        });

        // Repassa os valores para o contexto
        context.entities = Array.from(map.values());
    }
};
