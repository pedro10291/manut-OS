import { auth, database as db } from '../firebase.js';
import { ref, push, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js";

/**
 * Registra métricas de chamadas à IA para futuros dashboards administrativos
 */
export const AITelemetry = {
  
  async logCall(companyId, metrics) {
    if (!companyId) return;
    try {
      const telemetryRef = ref(db, `empresas/${companyId}/telemetry/llm`);
      await push(telemetryRef, {
        provider: metrics.provider || 'unknown',
        latencyMs: metrics.latencyMs || 0,
        tokensUsed: metrics.tokensUsed || 0,
        cacheHit: metrics.cacheHit || false,
        fallbackUsed: metrics.fallbackUsed || true,
        success: metrics.success !== false,
        error: metrics.error || null,
        timestamp: serverTimestamp()
      });
    } catch (e) {
      console.warn("Falha ao registrar telemetria de IA:", e);
    }
  }
};
