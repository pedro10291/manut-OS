import { createRecord, createResult } from './types.js';
import { HeaderMapper } from './HeaderMapper.js';

/**
 * CsvParser
 * Responsabilidade: Interpretar o conteúdo do CSV (string).
 * Suporta vírgula e ponto-e-vírgula. Retorna Array<Object>.
 */
export const CsvParser = {
    parse(csvText, contextStatistics = null) {
        const warnings = [];
        const errors = [];
        
        let emptyRows = 0;
        let validRows = 0;
        let invalidRows = 0;
        let totalRows = 0;
        let parserWarnings = 0;

        if (!csvText || typeof csvText !== 'string' || csvText.trim() === '') {
            errors.push('O arquivo CSV está vazio ou é inválido.');
            return createResult(false, null, warnings, errors);
        }

        try {
            // Separa linhas, ignorando vazias do final, mas mantendo o controle total para métricas
            const rawLines = csvText.split(/\r?\n/);
            totalRows = rawLines.length;

            const lines = rawLines.filter(line => line.trim() !== '');
            emptyRows = totalRows - lines.length;

            if (lines.length < 2) {
                errors.push('O arquivo CSV deve conter pelo menos uma linha de cabeçalho e uma de dados.');
                return createResult(false, null, warnings, errors);
            }

            const headerLine = lines[0];
            const delimiter = headerLine.includes(';') ? ';' : ',';
            
            // Regex básico para split ignorando aspas
            const splitRegex = new RegExp(`${delimiter}(?=(?:(?:[^"]*"){2})*[^"]*$)`);
            const headers = headerLine.split(splitRegex).map(h => h.trim().replace(/^"|"$/g, '').toLowerCase());
            
            // Delega o mapeamento para o HeaderMapper
            const colMap = HeaderMapper.mapHeaders(headers);

            if (colMap.titulo === -1 && colMap.descricao === -1) {
                warnings.push('Cabeçalhos de Título ou Descrição não encontrados. As colunas 1 e 2 serão assumidas como Título e Descrição.');
                parserWarnings++;
            }

            const records = [];
            for (let i = 1; i < lines.length; i++) {
                const rowStr = lines[i];
                if (!rowStr.trim()) {
                    emptyRows++;
                    continue;
                }

                const values = rowStr.split(splitRegex).map(v => v.trim().replace(/^"|"$/g, ''));
                
                // Extrai valores com fallback para índices padrão caso heurística falhe
                const titulo = colMap.titulo !== -1 ? (values[colMap.titulo] || '') : (values[0] || '');
                const descricao = colMap.descricao !== -1 ? (values[colMap.descricao] || '') : (values[1] || '');
                const categoria = colMap.categoria !== -1 ? (values[colMap.categoria] || '') : (values[2] || '');
                const local = colMap.local !== -1 ? (values[colMap.local] || '') : (values[3] || '');

                if (!titulo && !descricao) {
                    invalidRows++;
                    warnings.push(`Linha ${i + 1} ignorada: sem título e sem descrição.`);
                    parserWarnings++;
                    continue;
                }

                const record = createRecord({
                    titulo,
                    descricao,
                    categoria,
                    local,
                    row: i
                });
                
                records.push(record);
                validRows++;
            }

            if (contextStatistics) {
                contextStatistics.totalRows = totalRows;
                contextStatistics.emptyRows = emptyRows;
                contextStatistics.validRows = validRows;
                contextStatistics.invalidRows = invalidRows;
                contextStatistics.parserWarnings += parserWarnings;
            }

            return createResult(true, records, warnings, errors);

        } catch (error) {
            errors.push(`Erro inesperado ao parsear o CSV: ${error.message}`);
            return createResult(false, null, warnings, errors);
        }
    }
};
