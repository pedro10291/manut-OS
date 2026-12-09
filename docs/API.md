# SYSTEM OS — Internal API & Services

Nossa estrutura não usa um framework de backend (Node/Go/Python) padrão entre a View e o Database, uma vez que acessamos o Firebase Realtime Database e Firebase Auth diretamente através dos SDKs web (v9).

## Módulos Principais

### `os.js`
- O controller mestre do dashboard.
- Responsável por montar a UI principal (`renderOS()`), capturar listagem do Firebase via `onValue`, e lidar com `signOut()`.

### `executionMode.js`
- Focado puramente na lógica da Ordem de Serviço em Andamento ou Consulta.
- **Funções vitais:**
  - `open(osId, osData, currentUser)`: Analisa o perfil de quem está abrindo (isTecnico, isSolicitante) e define permissões ou adiciona `exec-mode-consulta`.
  - `startExecution()` / `finishExecution()` / `signRequester()`: Controladores do ciclo de vida.
  - Interage com `TimelineEngine` disparando eventos antes do push unificado ao Firebase.

### `TimelineEngine.js`
- `createEvent(type, title, source, userName)`: Gera um nó de timeline padronizado (com Push ID fake ou data) pronto pra ser inserido no batch de updates.

### `knowledge.js` & `KnowledgeRepository.js`
- Inicializam junto com `os.js` (em modo RAG), varrem o nó `empresas/{tenantId}/knowledge` para a memória RAM (Cache array).
- O motor não efetua query no momento da busca, ele realiza matching local (`entities.filter/map`) em cima das chaves em cache para garantir 0 ms de atraso, devolvendo sugestões pro Drawer de Zero Friction ou Execution.

### Logger / Observabilidade (`Logger.js`)
- Singleton `Logger` interage salvando em `observabilidade/logs/` com formato unificado (Timestamp + Stack + Meta).
