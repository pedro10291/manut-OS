import { database as db } from '../firebase.js';
import { ref, get } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js";

/**
 * Gerencia as configurações de Inteligência Artificial por empresa.
 */
export const AISettings = {
  
  _defaultSettings: {
    enableLLM: true,
    confidenceThreshold: 65, // Se o Grafo der < 65, aciona LLM
    cacheTTL: 1000 * 60 * 60 * 24 * 7, // 7 dias em ms
    provider: 'gemini',
    apiKey: null
  },
  
  async getSettings(companyId) {
    if (!companyId) return this._defaultSettings;
    try {
      const snap = await get(ref(db, `empresas/${companyId}/settings/ai`));
      if (snap.exists()) {
        return { ...this._defaultSettings, ...snap.val() };
      }
    } catch (e) {
      console.warn("Falha ao carregar configurações de IA, usando padrões.");
    }
    return this._defaultSettings;
  }
};
