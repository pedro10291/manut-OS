import { BootstrapEngine } from './js/core/bootstrap/BootstrapEngine.js';

const mockCsv = `Título,Descrição,Categoria,Local,Status
"Ar-condicionado vazando","O ar condicionado da recepção está pingando água no chão.","Climatização","Recepção","Aberto"
"Computador não liga","O PC não dá vídeo, tela preta, led pisca","TI","RH","Aberto"
"Lâmpada queimada","Trocar a lâmpada do banheiro masculino. <br> Atenciosamente, João","Infraestrutura","Banheiro","Fechado"`;

console.log("=== INICIANDO SPRINT 4.2.2.1: PIPELINE FOUNDATION ===");
console.log("Processando CSV Mockado...");

const context = BootstrapEngine.processCsvText(mockCsv);

console.log("\n=== BOOTSTRAP CONTEXT ===");
console.log("Total Processado:", context.statistics.totalProcessed);
console.log("Avisos:", context.warnings);
console.log("Erros:", context.errors);

console.log("\n=== EXTRATO DO PRIMEIRO REGISTRO ===");
if (context.records.length > 0) {
    const first = context.records[0];
    console.log("RAW:", first.raw);
    console.log("CLEAN:", first.clean);
    console.log("NORMALIZED:", first.normalized);
    console.log("METADATA:", first.metadata);
}

console.log("\n=== EXTRATO DO TERCEIRO REGISTRO (HTML e Assinatura) ===");
if (context.records.length > 2) {
    const third = context.records[2];
    console.log("RAW DESC:", third.raw.descricao);
    console.log("CLEAN DESC:", third.clean.descricao);
    console.log("TOKENS:", third.normalized.tokens);
}
