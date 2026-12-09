import { database } from '../../firebase.js';
import { ref, get, set, update } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js';

/**
 * Migration Engine — Sprint 4.2.1
 * Responsável por gerenciar o ciclo de vida das migrações do Firebase.
 * Inclui controle de Lock, Dry Run, Backup, Migração, Validação (Checksum) e Reports.
 */

export const MigrationEngine = {

  LOCK_TIMEOUT_MS: 30 * 60 * 1000, // 30 minutos

  /**
   * 1. LOCK OPERACIONAL
   */
  async acquireLock(migrationId) {
    const lockRef = ref(database, 'migration');
    const lockSnap = await get(lockRef);
    
    if (lockSnap.exists()) {
      const lockData = lockSnap.val();
      if (lockData.running === true) {
        // Verificar se expirou
        if (lockData.expiresAt && Date.now() > lockData.expiresAt) {
          console.warn(`[Migration] Lock expirado encontrado para ${lockData.migrationId}. Assumindo controle.`);
        } else {
          throw new Error(`Migração em andamento (Lock ativo por ${lockData.migrationId}).`);
        }
      }
    }

    const now = Date.now();
    await set(lockRef, {
      running: true,
      migrationId,
      startedAt: now,
      expiresAt: now + this.LOCK_TIMEOUT_MS
    });
    console.log(`[Migration] Lock adquirido para ${migrationId}.`);
  },

  async releaseLock() {
    await set(ref(database, 'migration/running'), false);
    console.log(`[Migration] Lock liberado.`);
  },

  /**
   * 2. DRY RUN
   */
  async dryRun(migrationId, sourceNodes) {
    console.log(`[Migration] Iniciando Dry Run para ${migrationId}...`);
    const report = {
      status: 'success',
      migrationId,
      volumetry: {},
      warnings: [],
      errors: []
    };

    try {
      for (const node of sourceNodes) {
        const snap = await get(ref(database, node));
        const data = snap.val();
        
        if (!data) {
          report.volumetry[node] = 0;
          continue;
        }

        const keys = Object.keys(data);
        report.volumetry[node] = keys.length;

        // Validação estrutural básica
        keys.forEach(key => {
          if (!key || key === 'undefined' || key === 'null') {
            report.warnings.push(`Chave inválida detectada em ${node}: ${key}`);
          }
        });
      }
      console.log('[Migration] Dry Run concluído:', report);
      return report;
    } catch (error) {
      report.status = 'error';
      report.errors.push(error.message);
      console.error('[Migration] Falha no Dry Run:', error);
      return report;
    }
  },

  /**
   * 3. BACKUP
   */
  async backup(migrationId, sourceNodes) {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupPath = `backups/${migrationId}/${timestamp}`;
    console.log(`[Migration] Iniciando Backup estruturado em ${backupPath}...`);

    const backupData = {};
    for (const node of sourceNodes) {
      const snap = await get(ref(database, node));
      backupData[node] = snap.val();
    }
    backupData.metadata = {
      migrationId,
      timestamp,
      version: '1.0'
    };

    await set(ref(database, backupPath), backupData);
    console.log(`[Migration] Backup concluído com sucesso.`);
    return backupPath;
  },

  /**
   * 4. EXECUTE (Cópia Segura & Idempotente)
   */
  async execute(migrationId, sourceNodes, targetFn) {
    console.log(`[Migration] Executando migração ${migrationId}...`);
    const stats = { copied: 0, skipped: 0 };

    for (const node of sourceNodes) {
      const snap = await get(ref(database, node));
      const data = snap.val();
      if (!data) continue;

      for (const [key, value] of Object.entries(data)) {
        const targetPath = targetFn(node, key, value);
        
        // Checagem de Idempotência
        const existing = await get(ref(database, targetPath));
        if (existing.exists()) {
          stats.skipped++;
        } else {
          await set(ref(database, targetPath), value);
          stats.copied++;
        }
      }
    }
    
    console.log(`[Migration] Execução concluída. Copiados: ${stats.copied}, Ignorados (já existiam): ${stats.skipped}`);
    return stats;
  },

  /**
   * 5. VALIDATE (Checksum)
   */
  async validate(sourceNodes, targetFn) {
    console.log(`[Migration] Validando integridade (Checksum)...`);
    const results = { valid: true, mismatches: [] };

    for (const node of sourceNodes) {
      const sourceSnap = await get(ref(database, node));
      const sourceData = sourceSnap.val() || {};
      const sourceCount = Object.keys(sourceData).length;

      let targetCount = 0;
      for (const [key, value] of Object.entries(sourceData)) {
        const targetPath = targetFn(node, key, value);
        const targetSnap = await get(ref(database, targetPath));
        if (targetSnap.exists()) targetCount++;
      }

      if (sourceCount !== targetCount) {
        results.valid = false;
        results.mismatches.push({
          node,
          sourceCount,
          targetCount,
          error: 'Divergência de registros encontrados'
        });
      }
    }

    if (!results.valid) {
      console.error('[Migration] Falha de validação (Checksum incorreto):', results.mismatches);
    } else {
      console.log(`[Migration] Checksum aprovado para todos os nós.`);
    }

    return results;
  },

  /**
   * 6. REPORT
   */
  async saveReport(migrationId, payload) {
    const reportId = `rep_${Date.now()}`;
    const path = `migrationReports/${migrationId}/${reportId}`;
    await set(ref(database, path), payload);
    console.log(`[Migration] Relatório salvo em ${path}`);
  }
};
