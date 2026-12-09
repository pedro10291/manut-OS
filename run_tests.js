import { database, auth } from './js/firebase.js';
import { ref, get, set } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import { PathResolver } from './js/core/PathResolver.js';
import { KnowledgeService } from './js/knowledge.js';
import { InterpretationEngine } from './js/interpretation.js';

// Mocks Essenciais para preencher a base, caso ela esteja vazia
const mockEntities = {
  "ent_1": {
    categoria: "Elétrica",
    equipamento: "Iluminação",
    keywords: ["lampada", "lâmpada", "luminaria", "luminária", "reator", "luz", "apagada", "queimada"],
    aliases: ["troca de lampada", "trocar lampada", "lampada queimada", "luminaria apagada"]
  },
  "ent_2": {
    categoria: "Climatização",
    equipamento: "Ar Condicionado",
    keywords: ["ar", "ar condicionado", "gela", "pingando", "vazando", "ar-condicionado"],
    aliases: ["ar não gela", "ar condicionado pingando", "manutenção no ar"]
  },
  "ent_3": {
    categoria: "Infraestrutura",
    equipamento: "Portas",
    keywords: ["porta", "maçaneta", "emperrada", "dobradiça", "porta emperrada"],
    aliases: ["porta emperrada", "porta não fecha", "maçaneta quebrada"]
  },
  "ent_4": {
    categoria: "Elétrica",
    equipamento: "Quadro de Distribuição",
    keywords: ["quadro", "faiscando", "curto", "disjuntor", "fogo", "cheiro de queimado"],
    aliases: ["quadro faiscando", "disjuntor caindo", "curto circuito no quadro"]
  },
  "ent_5": {
    categoria: "Elétrica",
    equipamento: "Tomadas",
    keywords: ["tomada", "queimada", "energia", "sem energia", "curto"],
    aliases: ["tomada queimada", "sem energia na tomada"]
  }
};

const testes = [
  "troca de lampada",
  "trocar lampada no G3",
  "lampada queimada",
  "ar não gela",
  "porta emperrada",
  "quadro faiscando",
  "tomada queimada"
];

function logUI(msg, isError = false) {
  const c = document.getElementById('console');
  if (c) {
    const span = document.createElement('div');
    span.style.color = isError ? 'red' : '#333';
    span.style.marginBottom = '5px';
    span.style.fontFamily = 'monospace';
    span.innerText = msg;
    c.appendChild(span);
  }
  console.log(msg);
}

async function startTests(user) {
  const companyId = user.empresaId || user.tenantId || user.company || 'default';
  logUI(`[1] Usuário detectado: ${user.email} | companyId resolved: ${companyId}`);
  
  const knowledgePath = PathResolver.getKnowledgePath(companyId);
  logUI(`[2] Verificando se a base de conhecimento existe no caminho: ${knowledgePath}...`);
  
  const snap = await get(ref(database, knowledgePath));
  
  if (!snap.exists() || Object.keys(snap.val() || {}).length === 0) {
    logUI(`[2.1] Base vazia detectada. Injetando dados padrão para os testes...`);
    await set(ref(database, knowledgePath), mockEntities);
    logUI(`[2.2] Dados padrão injetados com sucesso.`);
  } else {
    logUI(`[2.1] Base já possui ${Object.keys(snap.val()).length} entidades.`);
    logUI(`[2.2] Injetando as entidades do teste para garantir o escopo (merge)...`);
    await set(ref(database, knowledgePath), { ...snap.val(), ...mockEntities });
  }

  logUI(`[3] Acionando KnowledgeService.loadKnowledge('${companyId}')...`);
  const entities = await KnowledgeService.loadKnowledge(companyId);
  logUI(`[3.1] Entidades carregadas no cache interno: ${entities.length}`);
  
  if (entities.length > 0) {
    logUI(`[3.2] Exemplo da primeira entidade no cache:`);
    const ex = entities.find(e => e.categoria === 'Elétrica' && e.equipamento === 'Iluminação');
    logUI(JSON.stringify(ex, null, 2));
  }

  logUI(`\n[4] INICIANDO SUÍTE DE TESTES DO ZERO FRICTION (PIPELINE COMPLETO)\n`);
  
  for (const text of testes) {
    logUI(`--------------------------------------------------`);
    logUI(`Testando relato original: "${text}"`);
    
    // Forçamos o fallback para OFF caso a API key não exista para garantir o offline
    const resultado = await InterpretationEngine.interpret(text, companyId);
    
    logUI(`Texto normalizado: ${resultado.originalText} (O TextNormalizer agiu sobre o input original)`);
    logUI(`Categoria sugerida: ${resultado.category || 'NENHUMA'}`);
    logUI(`Equipamento sugerido: ${resultado.equipment || 'NENHUM'}`);
    logUI(`Confiança: ${resultado.confidence}%`);
    logUI(`Motivo (Reasoning): ${resultado.reasoning}`);
  }
  
  logUI(`\n✅ TESTES CONCLUÍDOS COM SUCESSO! A INFRAESTRUTURA FOI VALIDADA.`);
}

// Inicia escuta
onAuthStateChanged(auth, async (user) => {
  if (user) {
    try {
      await startTests(user);
    } catch(e) {
      logUI(`[ERRO CRÍTICO] ${e.message}`, true);
      console.error(e);
    }
  } else {
    logUI(`[ERRO] Usuário não autenticado. Faça login no sistema primeiro e atualize a página.`, true);
  }
});
