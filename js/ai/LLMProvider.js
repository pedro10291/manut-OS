import { GeminiProvider } from './GeminiProvider.js';
import { AITelemetry } from './AITelemetry.js';

/**
 * Transport/Factory para abstrair a chamada do LLM.
 * Decide qual provider instanciar baseado na configuração da empresa.
 */
export const LLMProvider = {
  
  async interpretWithFallback(companyId, settings, context, prompt) {
    let providerInstance;
    
    // Suporte futuro para outros provedores via config
    if (settings.provider === 'gemini') {
      providerInstance = new GeminiProvider();
    } else {
      providerInstance = new GeminiProvider(); // Fallback default
    }

    const startTime = Date.now();
    let result = null;
    let error = null;
    
    try {
      result = await providerInstance.interpret(context, prompt, settings.apiKey);
    } catch (e) {
      error = e.message;
      throw e;
    } finally {
      const latencyMs = Date.now() - startTime;
      
      // Telemetria (Fire-and-forget)
      AITelemetry.logCall(companyId, {
        provider: result ? result._metadata.provider : settings.provider,
        latencyMs,
        tokensUsed: result ? result._metadata.tokensUsed : 0,
        cacheHit: false, // Esta função só é chamada no Miss
        fallbackUsed: true,
        success: !error,
        error
      });
    }

    return result;
  }
};
