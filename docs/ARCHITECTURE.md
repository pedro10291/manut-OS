# SYSTEM OS — Architecture

## Arquitetura Geral
- **Front-end:** Vanilla JavaScript (ES6 Modules) + HTML + Vanilla CSS. 
- **Back-end:** Firebase Serverless (Realtime Database, Authentication).
- **Abordagem:** Single Page Application (SPA) orientada a eventos.

## Módulos Principais

### 1. Dashboard (`os.js`)
- Renderização dinâmica da lista de OS.
- Filtros automáticos por perfil (Admin vê todas, Técnico vê atribuídas, Solicitante vê criadas).
- Abre painéis modais (`Drawers`) a partir de interações.

### 2. Execution Mode (`executionMode.js`)
A "joia da coroa" do técnico. A UI é um modal que se divide lógicamente (não em páginas HTML) através de 3 Etapas isoladas.
- **Etapa 1:** Resumo e Checklist de Segurança.
- **Etapa 2:** Cronômetro (Stopwatch ativo) e Insumos (Diagnóstico, Solução, Materiais, Fotos).
- **Etapa 3:** Assinatura digital do Técnico e Confirmação de Encerramento.
- **Modo Consulta:** Para uma OS 'aguardando_assinatura' ou 'concluída', as etapas abrem simultaneamente como um documento único (`.exec-mode-consulta`).

### 3. Timeline Engine (`TimelineEngine.js`)
Toda ação é registrada de forma imutável (Event Sourcing simplificado) em `/timeline/$osId`. Histórico que permite auditoria em tempo real sem afetar o tamanho do nó principal da OS.

### 4. Knowledge Graph / RAG (`knowledge.js`)
Motor de pesquisa heurística via `KnowledgeRepository`. Carrega base de conhecimento da empresa em memória no start, intercepta problemas informados na OS e sugere resoluções pregressas (Acelerando o tempo do técnico e reduzindo atrito, conceito Zero Friction).

### 5. Assignment Engine (`assignment.js`)
Regras de alocação de técnicos (se a OS não possuir técnico, pode atribuir o próprio Admin ou acionar lógicas de round-robin futuro).

### 6. Geração de PDF (`pdfService.js` ou equivalente)
Responsável por formatar os dados visuais (Timeline, Checklist, Assinaturas) em um documento PDF corporativo e oficial, anexando a OS.

## Máquina de Estados (Fluxo Unidirecional)
O status da OS guia o que é desenhado no Front-end:
`criada` -> `aberta` -> `atribuida` -> `andamento` -> `aguardando_assinatura` -> `concluida` (ou `cancelada`).

## Padrões de Código
- Arquivos pequenos por domínio.
- Nomes explicativos de classes CSS (ex: `.exec-btn-primary`, `.exec-step-container`).
- Evitar acoplamento forte entre View e Firebase. As funções de Update/Set preferem construir um objeto `updates = {}` e commitar de forma atômica no database.
