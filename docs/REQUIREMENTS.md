# SYSTEM OS — Requirements

## Funcionais
1. **Autenticação:** O sistema deve suportar 3 níveis de acesso: `admin`, `tecnico`, `usuario`.
2. **Ordens de Serviço:** Deve permitir abertura, visualização em Dashboard, atribuição a técnicos, registro de andamento e conclusão com assinatura digital.
3. **Execution Mode (Modo Execução):** Técnicos devem ser guiados por um drawer/modal em Etapas (Preparação, Execução, Finalização), contendo checklist, relatórios de fotos e timer ativo.
4. **Knowledge Engine (RAG):** O sistema deve buscar histórico inteligente de OS semelhantes no `KnowledgeRepository`.
5. **Timeline e Auditoria:** Cada mudança de status ou comentário de OS gera um registro na Timeline local. Erros são gravados no nó `/observabilidade/logs`.
6. **PDF Generation:** Toda OS concluída precisa gerar um documento corporativo formatado para impressão ou RAG.

## Não Funcionais
1. **Performance e Transições:** Eliminar delays de carregamento. Utilizar transições instantâneas (Zero Fades longos) para um sentimento de agilidade, trocando apenas classes CSS.
2. **Arquitetura Firebase:** Firebase Realtime Database para os dados. O backend é Serverless/NoSQL. Regras de Database restritas.
3. **Compatibilidade Multi-Tenant:** A raiz de dados é segregada por empresas (ex: `empresas/default/`).
4. **Stack Visual:** HTML e Vanilla CSS modularizado. Sem TailwindCSS. Estilos elegantes com cores pastel (`--primary`, `--success`, etc), hierarquia visual e micro-interações.
5. **Segurança:** O solicitante só pode ver/assinar suas OS. O técnico só executa as dele. O Admin vê tudo.
