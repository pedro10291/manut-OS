import { createResult } from './types.js';

export const EntityNormalizer = {
    
    // Stop-words básicas para pt-BR
    stopWords: new Set([
        'o', 'a', 'os', 'as', 'um', 'uma', 'uns', 'umas',
        'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas',
        'por', 'para', 'com', 'sem', 'como', 'sobre',
        'e', 'ou', 'mas', 'porém', 'todavia', 'se',
        'que', 'qual', 'quais', 'quem',
        'me', 'te', 'se', 'nos', 'vos', 'lhe', 'lhes'
    ]),

    /**
     * Remove acentos de uma string
     */
    removeAccents(str) {
        return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    },

    /**
     * Remove pontuação
     */
    removePunctuation(str) {
        return str.replace(/[.,;:'"!?[\](){}\\/]/g, ' ');
    },

    /**
     * Normaliza uma string de acordo com as regras definidas
     */
    normalizeString(text, language = 'pt-BR') {
        if (!text) return { normalized: '', tokens: [] };

        let norm = text.toLowerCase();
        norm = this.removeAccents(norm);
        norm = this.removePunctuation(norm);
        
        // Remove caracteres especiais exceto hífens entre palavras
        norm = norm.replace(/[^a-z0-9 -]/g, '');
        // Consolida hífens separados ou espaços
        norm = norm.replace(/-/g, ' ');
        norm = norm.replace(/\s{2,}/g, ' ').trim();

        // Tokenização e remoção de stop words
        const tokens = norm.split(' ')
            .filter(t => t.length > 1) // ignora letras soltas se sobrarem
            .filter(t => !this.stopWords.has(t)); // aplica stop-words pt-BR (padrão)

        return {
            normalized: norm,
            tokens
        };
    },

    /**
     * Processa o array de records e popula a propriedade "normalized"
     */
    normalize(records, options = { language: 'pt-BR' }) {
        const warnings = [];
        const errors = [];
        
        try {
            if (!Array.isArray(records)) {
                errors.push('EntityNormalizer.normalize espera um array de records.');
                return createResult(false, null, warnings, errors);
            }

            records.forEach(record => {
                const titleResult = this.normalizeString(record.clean.titulo, options.language);
                const descResult = this.normalizeString(record.clean.descricao, options.language);
                const textResult = this.normalizeString(record.clean.texto, options.language);
                
                record.normalized.titulo = titleResult.normalized;
                record.normalized.descricao = descResult.normalized;
                record.normalized.texto = textResult.normalized;
                
                // Consolida tokens únicos
                record.normalized.tokens = [...new Set([...titleResult.tokens, ...descResult.tokens])];
            });

            return createResult(true, records, warnings, errors);
        } catch (error) {
            errors.push(`Erro inesperado no EntityNormalizer: ${error.message}`);
            return createResult(false, null, warnings, errors);
        }
    }
};
