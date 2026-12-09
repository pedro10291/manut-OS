/**
 * Sistema de Cache para as respostas do LLM.
 * Evita chamadas repetidas para relatos que a IA já decifrou.
 * Chave baseada em CompanyId + Texto Normalizado.
 */
export const InterpretationCache = {
  
  _store: new Map(), // Map<key, { data, expiresAt }>
  
  _buildKey(companyId, normalizedText) {
    return `${companyId}_${normalizedText}`;
  },

  get(companyId, normalizedText) {
    const key = this._buildKey(companyId, normalizedText);
    const entry = this._store.get(key);
    
    if (entry) {
      if (Date.now() < entry.expiresAt) {
        return entry.data; // Cache Hit
      } else {
        this._store.delete(key); // Expired
      }
    }
    return null; // Cache Miss
  },
  
  set(companyId, normalizedText, data, ttlMs) {
    const key = this._buildKey(companyId, normalizedText);
    this._store.set(key, {
      data,
      expiresAt: Date.now() + ttlMs
    });
  },
  
  /**
   * Invalida o cache de uma empresa específica.
   * Deve ser chamado sempre que o Knowledge Graph for atualizado
   * (pois as aliases ou categorias podem mudar).
   */
  invalidateForCompany(companyId) {
    const prefix = `${companyId}_`;
    for (const key of this._store.keys()) {
      if (key.startsWith(prefix)) {
        this._store.delete(key);
      }
    }
  }
};
