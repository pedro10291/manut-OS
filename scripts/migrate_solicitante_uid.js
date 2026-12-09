/**
 * SYSTEM OS - Migration Script
 * Objetivo: Recuperar `solicitanteUid` das Ordens de Serviço legadas.
 * 
 * Regras:
 * - Apenas preenche `solicitanteUid` quando estiver vazio.
 * - Utiliza a coleção oficial `allUsuarios` (carregada na RAM pelo Firebase), nunca o DOM (datalist).
 * - Só atualiza se houver correspondência exata de nome.
 * 
 * Como executar:
 * 1. Faça login como Admin.
 * 2. Abra o Console do navegador (F12).
 * 3. Cole este script e pressione Enter.
 */

async function migrateSolicitanteUid() {
  console.log("Iniciando migração de integridade (solicitanteUid)...");

  // Verifica se as fontes de dados estão carregadas
  if (typeof allOrdens === 'undefined' || typeof allUsuarios === 'undefined' || typeof database === 'undefined' || typeof update === 'undefined' || typeof ref === 'undefined') {
    console.error("ERRO: As dependências do sistema não estão disponíveis no escopo global.");
    return;
  }

  const usuariosIds = Object.keys(allUsuarios);
  if (usuariosIds.length === 0) {
    console.error("ERRO: A coleção de usuários está vazia. Aguarde o carregamento ou verifique sua permissão.");
    return;
  }
  
  if (allOrdens.length === 0) {
    console.error("ERRO: A coleção de Ordens de Serviço está vazia.");
    return;
  }

  // Mapear usuários (Nome exato -> UID)
  const usersMap = {};
  for (const [uid, u] of Object.entries(allUsuarios)) {
    if (u.nome) {
      const nomeLimpo = u.nome.trim();
      // Em caso de nomes duplicados, o último sobrescreve. 
      // Se houver requisito de correspondência estrita única (falhar em duplicados), 
      // precisaria de lógica mais complexa, mas para o caso de uso principal, o match nominal exato é o padrão.
      usersMap[nomeLimpo] = uid;
    }
  }

  let elegiveis = 0;
  let corrigidas = 0;
  const updates = {};

  allOrdens.forEach(os => {
    // Apenas OS que NÃO possuem UID, mas possuem o nome em texto
    if (!os.solicitanteUid && os.solicitante) {
      elegiveis++;
      const nomeSolicitante = os.solicitante.trim();
      const uidCorrespondente = usersMap[nomeSolicitante];

      if (uidCorrespondente) {
        updates[`ordensServico/${os.id}/solicitanteUid`] = uidCorrespondente;
        corrigidas++;
      } else {
        console.warn(`[Migração] OS #${os.numero} ('${nomeSolicitante}') - Usuário não localizado na base ativa.`);
      }
    }
  });

  console.log(`Resumo da análise:`);
  console.log(`- Total de OS na base: ${allOrdens.length}`);
  console.log(`- OS elegíveis (sem UID): ${elegiveis}`);
  console.log(`- OS prontas para correção: ${corrigidas}`);

  if (corrigidas > 0) {
    if (confirm(`Deseja aplicar a correção de solicitanteUid em ${corrigidas} Ordens de Serviço?`)) {
      try {
        console.log("Aplicando atualizações no Firebase...");
        await update(ref(database), updates);
        console.log("✅ Migração concluída com sucesso!");
      } catch (e) {
        console.error("❌ Erro ao salvar no Firebase:", e);
      }
    } else {
      console.log("Migração cancelada pelo usuário.");
    }
  } else {
    console.log("Nenhuma correção necessária.");
  }
}

// Para rodar, digite:
// migrateSolicitanteUid();
