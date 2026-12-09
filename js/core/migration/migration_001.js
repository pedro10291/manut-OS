import { database } from '../../firebase.js';
import { ref, set } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js';
import { MigrationEngine } from './migrationEngine.js';

/**
 * Migration 001 - Sprint 4.2.1
 * Move os nós raízes legados para o formato Multi-Tenant (empresas/default/...)
 */
export async function runMigration001() {
  const MIGRATION_ID = 'migration_001';
  const TARGET_COMPANY = 'default';
  const SOURCE_NODES = ['usuarios', 'tecnicos', 'ordensServico', 'categorias', 'setores'];
  
  const startTime = Date.now();
  let finalStatus = 'pending';
  let reportPayload = {
    company: TARGET_COMPANY,
    oldVersion: 0,
    newVersion: 1,
    warnings: [],
    errors: [],
    copied: 0,
    skipped: 0,
    failed: 0
  };

  try {
    // 1. Lock
    await MigrationEngine.acquireLock(MIGRATION_ID);

    // 2. Dry Run
    const dryRunResult = await MigrationEngine.dryRun(MIGRATION_ID, SOURCE_NODES);
    reportPayload.warnings.push(...dryRunResult.warnings);
    
    if (dryRunResult.status === 'error' || dryRunResult.errors.length > 0) {
      throw new Error(`Dry Run falhou com erros: ${dryRunResult.errors.join(' | ')}`);
    }

    // 3. Interromper se inconsistências críticas no Dry Run
    // (Por exemplo, se a volumetria de ordensServico for absurdamente baixa em um BD esperado grande, ou chaves null)
    if (reportPayload.warnings.some(w => w.includes('inválida'))) {
      throw new Error(`Inconsistências críticas detectadas (chaves inválidas) durante o Dry Run. Abortando.`);
    }

    // 4. Backup Estruturado
    const backupPath = await MigrationEngine.backup(MIGRATION_ID, SOURCE_NODES);
    console.log(`[Migration_001] Backup garantido em: ${backupPath}`);

    // 5. Executar Migração
    // Política de Idempotência: Se existir no destino, "ignorar" (skipped).
    const targetFn = (node, key, value) => `empresas/${TARGET_COMPANY}/${node}/${key}`;
    const execStats = await MigrationEngine.execute(MIGRATION_ID, SOURCE_NODES, targetFn);
    
    reportPayload.copied = execStats.copied;
    reportPayload.skipped = execStats.skipped;

    // 6. Validar Integridade (Checksum)
    const validation = await MigrationEngine.validate(SOURCE_NODES, targetFn);
    if (!validation.valid) {
      reportPayload.failed = validation.mismatches.length;
      throw new Error(`Checksum falhou. Diferenças encontradas: ${JSON.stringify(validation.mismatches)}`);
    }

    // Atualiza metadados estruturais
    const metadataUpdate = {
      schemaVersion: 1,
      migrationStatus: 'completed',
      migratedAt: Date.now(),
      migratedBy: 'system', // or current user ID if injected
      migrationId: MIGRATION_ID,
      migrationEngineVersion: '1.0'
    };
    await set(ref(database, `empresas/${TARGET_COMPANY}/metadata`), metadataUpdate);
    
    finalStatus = 'success';
    console.log(`[Migration_001] Migração concluída com SUCESSO!`);
    
  } catch (error) {
    console.error(`[Migration_001] Erro fatal durante a migração:`, error);
    reportPayload.errors.push(error.message);
    finalStatus = 'failed';
  } finally {
    // 7. Gerar Report
    reportPayload.status = finalStatus;
    reportPayload.startedAt = startTime;
    reportPayload.finishedAt = Date.now();
    reportPayload.durationMs = reportPayload.finishedAt - startTime;

    await MigrationEngine.saveReport(MIGRATION_ID, reportPayload);

    // 8. Liberar Lock
    try {
      await MigrationEngine.releaseLock();
    } catch (lockError) {
      console.error(`[Migration_001] Falha ao liberar o lock:`, lockError);
    }
  }

  return finalStatus === 'success';
}
