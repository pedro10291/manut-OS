/**
 * TextNormalizer
 * Camada de pré-processamento de texto antes da consulta ao Knowledge Graph.
 */
export const TextNormalizer = {
  /**
   * Normaliza o texto aplicando regras de ortografia, remoção de acentos e padronização.
   * @param {string} text 
   * @returns {string} texto normalizado
   */
  normalize(text) {
    if (!text) return '';
    
    let normalized = text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "") // remove acentos
      .toLowerCase()
      .replace(/[^\w\s]/gi, ' ')       // remove caracteres especiais
      .replace(/\s+/g, ' ')            // remove espaços duplicados
      .trim();
      
    normalized = this.applyCorrections(normalized);
    return normalized;
  },

  /**
   * Corrige erros ortográficos frequentes e gírias operacionais.
   */
  applyCorrections(text) {
    const corrections = {
      // Abreviações e gírias comuns
      '\\bta\\b': 'está',
      '\\bnao\\b': 'não',
      '\\bpingano\\b': 'pingando',
      '\\bqueimada\\b': 'queimou', // uniformiza verbo/adjetivo para busca mais simples
      '\\bfaiscano\\b': 'faiscando',
      '\\bfaisca\\b': 'faiscando',
      '\\btravo\\b': 'travada',
      '\\btravou\\b': 'travada',
      
      // Erros ortográficos de equipamentos
      '\\bempilhadera\\b': 'empilhadeira',
      '\\bar condicionado\\b': 'ar-condicionado',
      '\\bar\\b': 'ar-condicionado',
      '\\blampada\\b': 'lâmpada'
    };

    let corrected = text;
    for (const [pattern, replacement] of Object.entries(corrections)) {
      const regex = new RegExp(pattern, 'g');
      // No replacement não queremos reinserir acentos se a busca (findMatches) for accent-insensitive,
      // mas como findMatches também normaliza, podemos usar acentos na correção.
      corrected = corrected.replace(regex, replacement);
    }
    
    // Passa novamente pelo removedor de acentos e hífens do findMatches se necessário,
    // garantindo que "ar-condicionado" vire "ar condicionado", "lâmpada" vire "lampada".
    return corrected
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/-/g, ' ')
      .trim();
  }
};
