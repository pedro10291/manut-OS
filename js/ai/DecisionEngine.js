/**
 * Avalia os resultados parciais gerados pelo Knowledge Graph para decidir
 * se a IA (LLM) precisa ser acionada.
 */
export const DecisionEngine = {
  
  shouldCallLLM(graphResult, settings, rawText) {
    console.log("[DecisionEngine] 1. Objeto recebido (graphResult):", {
      category: graphResult.category?.entity.name,
      equipment: graphResult.equipment?.entity.name,
      confidence: graphResult.confidence,
      conflicts: graphResult.conflicts
    });
    console.log("[DecisionEngine] 2. Configurações recebidas (settings):", settings);

    if (!settings.enableLLM || !settings.apiKey) {
      console.log("[DecisionEngine] RESULTADO: false. Motivo: LLM desabilitado ou sem API Key configurada no Firebase.");
      return false;
    }
    
    const wordsCount = rawText.trim().split(/\s+/).length;
    console.log(`[DecisionEngine] 3. Regra 1 (Relato curto): palavras=${wordsCount}, equipment=${!!graphResult.equipment}`);
    if (wordsCount <= 2 && !graphResult.equipment) {
      console.log("[DecisionEngine] RESULTADO: true. Motivo: Relato curto (<= 2 palavras) sem equipamento identificado.");
      return true;
    }

    console.log(`[DecisionEngine] 4. Regra 2 (Falta categoria): category=${!!graphResult.category}`);
    if (!graphResult.category) {
      console.log("[DecisionEngine] RESULTADO: true. Motivo: Nenhuma categoria identificada pelo Grafo.");
      return true;
    }

    console.log(`[DecisionEngine] 5. Regra 3 (Conflitos): conflicts=${graphResult.conflicts?.length}`);
    if (graphResult.conflicts && graphResult.conflicts.length > 0) {
      console.log("[DecisionEngine] RESULTADO: true. Motivo: Ambiguidade ou conflitos detectados.");
      return true;
    }

    console.log(`[DecisionEngine] 6. Regra 4 (Confiança): confidence=${graphResult.confidence}, threshold=${settings.confidenceThreshold}`);
    if (graphResult.confidence < settings.confidenceThreshold) {
      console.log(`[DecisionEngine] RESULTADO: true. Motivo: Confiança (${graphResult.confidence}%) abaixo do limite configurado (${settings.confidenceThreshold}%).`);
      return true;
    }

    console.log("[DecisionEngine] RESULTADO: false. Motivo: Knowledge Graph resolveu com sucesso (alta confiança, sem conflitos).");
    return false;
  }
};
