import { database } from '../firebase.js';
import { ref, push, set } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js';

export const Logger = {
  initialized: false,
  currentUser: null,
  appVersion: '1.1.0',

  init(user) {
    if (this.initialized) return;
    this.currentUser = user;
    this.initialized = true;

    // Capturar erros globais síncronos
    window.onerror = (message, source, lineno, colno, error) => {
      this.log('error', 'GlobalJS', message, {
        source,
        lineno,
        colno,
        stack: error ? error.stack : null
      });
      return false;
    };

    // Capturar rejeições não tratadas (Promises)
    window.addEventListener('unhandledrejection', (event) => {
      this.log('error', 'PromiseRejection', event.reason?.message || 'Unhandled Promise', {
        stack: event.reason?.stack || null
      });
    });
  },

  async log(severidade, modulo, mensagem, extra = {}) {
    try {
      const tenantId = this.currentUser?.empresaId || this.currentUser?.tenantId || 'default';
      const uid = this.currentUser?.uid || 'anonymous';
      const role = this.currentUser?.role || 'unknown';
      
      const payload = {
        tenantId,
        uid,
        role,
        modulo,
        severidade,
        mensagem,
        timestamp: new Date().toISOString(),
        appVersion: this.appVersion,
        device: {
          userAgent: navigator.userAgent,
          platform: navigator.platform || '',
          language: navigator.language || ''
        },
        ...extra
      };

      const logRef = push(ref(database, 'observabilidade/logs'));
      await set(logRef, payload);
      
      if (severidade === 'error') {
        console.error(`[SYSTEM OS Logger] ${modulo}:`, mensagem, extra);
      }
    } catch (e) {
      console.warn("Falha crítica ao gravar log de observabilidade:", e);
    }
  },

  info(modulo, mensagem, extra) {
    return this.log('info', modulo, mensagem, extra);
  },
  
  warn(modulo, mensagem, extra) {
    return this.log('warn', modulo, mensagem, extra);
  },
  
  error(modulo, mensagem, extra) {
    return this.log('error', modulo, mensagem, extra);
  }
};
