import { createResult } from './types.js';

export class TextPreprocessor {
    constructor(config = {}) {
        this.config = {
            removeHtml: config.removeHtml !== false,
            removeEmails: config.removeEmails !== false,
            removeUrls: config.removeUrls !== false,
            removeSignatures: config.removeSignatures !== false
        };
    }

    /**
     * Limpa uma string com base nas configurações
     */
    cleanString(str) {
        if (!str) return '';
        let cleaned = str;

        if (this.config.removeHtml) {
            cleaned = cleaned.replace(/<[^>]*>?/gm, ' '); // Strip HTML tags
        }
        
        if (this.config.removeUrls) {
            cleaned = cleaned.replace(/https?:\/\/[^\s]+/g, ''); // Strip URLs
        }

        if (this.config.removeEmails) {
            cleaned = cleaned.replace(/[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,6}/g, ''); // Strip emails
        }

        if (this.config.removeSignatures) {
            // Heurística básica: remover tudo após "Atenciosamente", "Regards", "Enviado de"
            const signatureRegex = /(atenciosamente|regards|enviado de|obrigado,).*/is;
            cleaned = cleaned.replace(signatureRegex, '');
        }

        // Remover caracteres invisíveis e quebras múltiplas
        cleaned = cleaned.replace(/[\r\n\t]+/g, ' ');
        // Remover espaços múltiplos
        cleaned = cleaned.replace(/\s{2,}/g, ' ');

        return cleaned.trim();
    }

    /**
     * Processa o array de records e popula a propriedade "clean"
     * @param {Array} records 
     */
    process(records) {
        const warnings = [];
        const errors = [];
        
        try {
            if (!Array.isArray(records)) {
                errors.push('TextPreprocessor.process espera um array de records.');
                return createResult(false, null, warnings, errors);
            }

            records.forEach(record => {
                const cleanTitulo = this.cleanString(record.raw.titulo);
                const cleanDescricao = this.cleanString(record.raw.descricao);
                
                record.clean.titulo = cleanTitulo;
                record.clean.descricao = cleanDescricao;
                record.clean.texto = `${cleanTitulo} ${cleanDescricao}`.trim();
            });

            return createResult(true, records, warnings, errors);
        } catch (error) {
            errors.push(`Erro inesperado no TextPreprocessor: ${error.message}`);
            return createResult(false, null, warnings, errors);
        }
    }
}
