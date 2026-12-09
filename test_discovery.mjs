import { BootstrapEngine } from './js/core/bootstrap/BootstrapEngine.js';
import { KnowledgeEvaluationEngine } from './js/core/bootstrap/KnowledgeEvaluationEngine.js';

// Usaremos um mock focado em gerar padrões para ver os clusters e a consolidação de alias atuando.
const csv = `Título,Descrição,Categoria,Local
"PC não liga","O PC da recepção está com tela preta e sem energia","TI","Recepção"
"Computador quebrado","O Desktop do RH parou, sem energia","Infraestrutura","RH"
"Laptop sem internet","Notebook de diretor sem rede","TI","Diretoria"
"Ar parou","O split não gela","Climatizacao","Financeiro"
"Ar condicionado quente","Ar condicionado pingando vazando água","Climatizacao","TI"
"Zebra falhando","Impressora zebra imprimindo etiqueta borrada","TI","Logística"
"Etiquetadora","Etiquetadora com papel preso","TI","Almoxarifado"
"Switch parou","Switch cisco sem internet","TI","CPD"`;

async function run() {
    console.log("=== EXECUTANDO SPRINT 4.2.2.2 & 4.2.2.2.1 ===");
    console.log("Mock CSV:\n", csv);
    console.log("Processando Pipeline Completo...");
    
    const context = await BootstrapEngine.processCsvText(csv);
    
    // Roda a Avaliação
    context.diagnostics.evaluation = "RUNNING";
    try {
        KnowledgeEvaluationEngine.evaluate(context);
    } catch(e) {
        context.diagnostics.evaluation = "FAILED";
        console.error("Evaluation error", e);
    }

    console.log("\n=== RELATÓRIO EXECUTIVO (EVALUATION LAYER) ===");
    console.log(JSON.stringify(context.evaluation, null, 2));

    console.log("\n=== SUGESTÕES (EVIDENCE LAYER & DUAL CONFIDENCE) ===");
    context.suggestions.clusters.forEach(c => {
        console.log(`\n[CLUSTER]: ${c.name} (Freq: ${c.frequency}, Stat: ${c.confidence.statistical}%, Sem: ${c.confidence.semantic}%)`);
        console.log(` Entidades: ${c.entities.join(', ')}`);
        console.log(` Evidências:`);
        c.evidence.forEach(ev => console.log(`   - "${ev}"`));
    });

    console.log("\n[ENTIDADES DESTACADAS (Top 3 por Confiança Semântica)]:");
    const topEnts = context.suggestions.entities.sort((a,b) => b.confidence.semantic - a.confidence.semantic).slice(0, 3);
    topEnts.forEach(ent => {
        console.log(`\n - Nome: ${ent.name} (Tipo: ${ent.type})`);
        console.log(`   Aliases consolidados: [${ent.aliases.join(', ')}]`);
        console.log(`   Confiança: STAT ${ent.confidence.statistical}% | SEM ${ent.confidence.semantic}%`);
        console.log(`   Relacionamentos diretos: [${ent.relationships.join(', ')}]`);
        console.log(`   Amostra de Evidência: "${ent.evidence[0].title}" [Tokens matches: ${ent.evidence[0].matchedTokens.join(',')}]`);
    });
}

run();
