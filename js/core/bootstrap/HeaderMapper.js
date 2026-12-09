/**
 * HeaderMapper
 * Responsabilidade: Mapear automaticamente diferentes nomes de colunas
 * exportadas (GLPI, planilhas) para as chaves internas do sistema.
 */
export const HeaderMapper = {
    // Dicionário de heurísticas
    dictionary: {
        titulo: ['titulo', 'title', 'assunto', 'nome', 'resumo'],
        descricao: ['descricao', 'description', 'conteudo', 'texto', 'detalhes'],
        categoria: ['categoria', 'category', 'tipo', 'classificacao'],
        local: ['local', 'location', 'setor', 'ambiente', 'departamento']
    },

    /**
     * Mapeia os cabeçalhos extraídos do CSV para os índices corretos.
     * @param {Array<string>} headers Cabeçalhos normalizados (lowercase, sem espaços extras)
     * @returns {Object} Mapa de { [campoInterno]: index }
     */
    mapHeaders(headers) {
        const colMap = {
            titulo: -1,
            descricao: -1,
            categoria: -1,
            local: -1
        };

        if (!Array.isArray(headers)) return colMap;

        headers.forEach((header, index) => {
            const h = header.trim().toLowerCase();
            
            for (const [key, aliases] of Object.entries(this.dictionary)) {
                if (colMap[key] === -1 && aliases.some(alias => h.includes(alias))) {
                    colMap[key] = index;
                    break;
                }
            }
        });

        return colMap;
    }
};
