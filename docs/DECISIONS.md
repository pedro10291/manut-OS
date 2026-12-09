# SYSTEM OS — Architectural Decisions (ADRs)

Este documento guarda o contexto histórico das decisões fundamentais do projeto. Se você não entende porque algo é assim, a resposta está aqui.

## ADR-001: Sem Frameworks React/Vue/Angular
**Data:** Início do projeto.
**Decisão:** Utilizar HTML5 Puro, ES6 Modules (Vanilla JS) e Firebase SDK Web.
**Motivação:** Manter zero setup/build time (`npm run build`). Arquivos limpos que um dev iniciante pode ler e entender, focando em velocidade nativa sem overhead de dom virtual (para rodar super leve em celulares antigos de técnicos).

## ADR-002: Vanilla CSS sobre Tailwind
**Decisão:** Não usar TailwindCSS.
**Motivação:** As telas e OS precisam ser ultra-customizadas e as tags HTML precisam permanecer limpas e semânticas. Classes utilitárias poluem o HTML e quebram a consistência visual quando desenvolvidas rapidamente por diferentes IAs/humanos. Adotamos o padrão semântico de blocos (`.exec-card`, `.exec-btn`).

## ADR-003: UI Orientada a Etapas e Zero Fades
**Data:** Durante a Sprint RC1.3.
**Decisão:** O Drawer de Execução foi redesenhado de um scroll longo (Formulário Administrativo) para 3 passos distintos onde as divs "piscam" instantaneamente sem fade de opacidade (Troca imediata de classe CSS). Elementos como blocos de resumo somem na execução para maximizar o uso da tela do celular.
**Motivação:** Técnicos de campo reclamavam de carga cognitiva e navegação difícil. Menos informações = Mais rapidez. O Fade-in/out trazia uma demora passiva ("Aguardar animação"). O trabalho de campo não permite esperas estéticas. 

## ADR-004: Modo Consulta Universal
**Decisão:** Ordens em "aguardando_assinatura" ou "concluídas" inserem classe `.exec-mode-consulta` no drawer, removendo os bloqueios visuais das etapas. Exceções criadas apenas para check de validação (`#exec-chk-validate`, `#exec-btn-sign`).
**Motivação:** Permitir auditoria e leitura em bloco único do que foi preenchido, sem transformar a "Aprovação" em mais um wizard doloroso.

## ADR-005: Timeline com Event Sourcing Paralelo
**Decisão:** O histórico de ações não é gravado em um array na própria Ordem de Serviço, e sim no nó paralelo `/timeline/$osId`.
**Motivação:** Evita que chamadas `onValue` ou `get()` pro Firebase em `ordensServico` tragam megabytes de histórico de eventos. O sistema só carrega o histórico quando a timeline for estritamente necessária ou aberta.
