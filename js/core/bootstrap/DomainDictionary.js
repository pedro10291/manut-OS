/**
 * DomainDictionary
 * Serve como Ontology base para classificação de entidades e agrupamento em Clusters.
 */
export const DomainDictionary = {
    // Equipamentos com seus aliases comuns
    equipamentos: {
        "Computador": ["pc", "desktop", "maquina", "computador", "cpu"],
        "Notebook": ["notebook", "laptop"],
        "Impressora": ["impressora", "impressora zebra", "zebra", "etiquetadora", "multifuncional", "laser"],
        "Monitor": ["monitor", "tela"],
        "Ar Condicionado": ["ar", "split", "climatizador", "ar condicionado", "ac", "evaporadora", "condensadora"],
        "Porta": ["porta", "fechadura"],
        "Rede": ["switch", "roteador", "wifi", "wi-fi", "internet", "cisco", "hp"]
    },

    // Sintomas conhecidos mapeados para seus Equipamentos
    sintomas: {
        "nao liga": ["Computador", "Notebook", "Monitor", "Impressora"],
        "tela preta": ["Computador", "Notebook", "Monitor"],
        "sem energia": ["Computador", "Notebook", "Ar Condicionado"],
        "nao gela": ["Ar Condicionado"],
        "vazando": ["Ar Condicionado"],
        "etiqueta borrada": ["Impressora"],
        "falha na impressao": ["Impressora"],
        "sem internet": ["Rede", "Computador", "Notebook"]
    },

    // Categorias Oficiais
    categorias: [
        "TI", 
        "Infraestrutura", 
        "Climatizacao", 
        "Manutencao Predial",
        "Eletrica"
    ],

    // Mapeamento de Cluster (Nome Genérico para Agrupamentos)
    clusters: {
        "Falha de Inicializacao": ["nao liga", "tela preta", "sem energia"],
        "Problemas de Climatizacao": ["nao gela", "vazando", "sem refrigeracao", "ar", "split"],
        "Problemas de Impressao": ["etiqueta borrada", "falha na impressao", "atolamento", "papel preso", "impressora"],
        "Falhas de Rede": ["sem internet", "cabo rompido", "lento", "wi-fi", "switch"]
    },
    
    /**
     * Tenta encontrar o nome oficial da entidade a partir de um alias
     */
    resolveAlias(alias) {
        if (!alias) return null;
        const search = alias.toLowerCase();
        
        for (const [officialName, aliases] of Object.entries(this.equipamentos)) {
            if (aliases.includes(search)) return officialName;
        }
        
        // Pode expandir para locais, sintomas, etc
        return null;
    },

    /**
     * Tenta encontrar o cluster oficial baseado em um sintoma ou equipamento
     */
    resolveCluster(term) {
        if (!term) return "Geral";
        const search = term.toLowerCase();
        for (const [clusterName, triggers] of Object.entries(this.clusters)) {
            if (triggers.includes(search)) return clusterName;
        }
        return "Geral";
    }
};
