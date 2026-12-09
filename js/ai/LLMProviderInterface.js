/**
 * Interface padronizada para os provedores de LLM.
 * Todos os provedores (Gemini, OpenAI) devem implementar este contrato.
 */
export class LLMProviderInterface {
  
  /**
   * @param {Object} context Contexto gerado pelo Knowledge Graph
   * @param {string} prompt Mensagem de sistema / instruções
   * @param {string} apiKey Chave de API
   * @returns {Promise<Object>} Resultado JSON { category, equipment, location, priority, fallbackUsed }
   */
  async interpret(context, prompt, apiKey) {
    throw new Error("Method 'interpret' must be implemented.");
  }
}
