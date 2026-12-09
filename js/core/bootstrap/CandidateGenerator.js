/**
 * CandidateGenerator
 * Varre os tokens normalizados para identificar termos relevantes e unificar pequenos N-grams.
 */
export const CandidateGenerator = {
    generate(context) {
        if (!context || !context.records) return;

        context.records.forEach(record => {
            if (!record.normalized.tokens || record.normalized.tokens.length === 0) return;

            const tokens = record.normalized.tokens;
            
            // Heurística básica:
            // 1. Cada token é um candidato potencial.
            // 2. Combinamos n-grams de tamanho 2 e 3 para buscar expressões (ex: "tela preta", "ar condicionado").
            const candidates = new Set();
            
            for (let i = 0; i < tokens.length; i++) {
                // 1-gram
                candidates.add(tokens[i]);
                
                // 2-gram
                if (i < tokens.length - 1) {
                    candidates.add(`${tokens[i]} ${tokens[i+1]}`);
                }
                
                // 3-gram
                if (i < tokens.length - 2) {
                    candidates.add(`${tokens[i]} ${tokens[i+1]} ${tokens[i+2]}`);
                }
            }
            
            // Adicionamos os valores de categoria e local como candidatos também, 
            // já que muitas vezes a informação útil está lá
            if (record.clean.categoria) candidates.add(record.normalized.categoria || record.clean.categoria.toLowerCase());
            if (record.clean.local) candidates.add(record.normalized.local || record.clean.local.toLowerCase());

            // Filtramos candidatos vazios ou menores que 2 letras
            const validCandidates = Array.from(candidates).filter(c => c && c.length >= 2);

            validCandidates.forEach(term => {
                context.candidates.push({
                    term,
                    recordId: record.id
                });
            });
        });
    }
};
