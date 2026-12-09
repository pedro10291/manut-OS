import { BootstrapEngine } from './js/core/bootstrap/BootstrapEngine.js';

function generateCsv(rowCount) {
    const lines = ["Title,Description,Category,Location"];
    const cats = ["Infraestrutura", "TI", "Climatização", "Elétrica"];
    const locs = ["Recepção", "RH", "Financeiro", "Almoxarifado"];
    
    for (let i = 0; i < rowCount; i++) {
        const c = cats[i % cats.length];
        const l = locs[i % locs.length];
        lines.push(`"Problema na ${c}","Equipamento no setor ${l} parou de funcionar e precisa de manutenção urgente.","${c}","${l}"`);
    }
    // Adiciona algumas linhas vazias e inválidas para testar a robustez
    lines.push(`,,,`);
    lines.push(``);
    lines.push(`"Sem categoria", "E sem local"`);

    return lines.join('\n');
}

async function runLoadTest(sizes) {
    console.log("=== INICIANDO SPRINT 4.2.2.1.1: LOAD TESTING ===");
    for (const size of sizes) {
        console.log(`\nGerando CSV com ~${size} registros...`);
        const csv = generateCsv(size);
        
        console.log(`Processando...`);
        const context = await BootstrapEngine.processCsvText(csv);
        
        console.log(`[TESTE ${size}] RESULTADOS:`);
        console.log(` - Tempo: ${context.statistics.processingTime} ms`);
        console.log(` - Total Lidas: ${context.statistics.totalRows}`);
        console.log(` - Válidas: ${context.statistics.validRows}`);
        console.log(` - Vazias/Inválidas: ${context.statistics.emptyRows} / ${context.statistics.invalidRows}`);
        console.log(` - Diagnósticos:`, context.diagnostics);
        console.log(` - Exemplo ID (Último Record):`, context.records[context.records.length - 1].id);
        if (context.errors.length > 0) console.log(" - ERROS ENCONTRADOS:", context.errors);
    }
}

runLoadTest([100, 500, 1000, 5000]);
