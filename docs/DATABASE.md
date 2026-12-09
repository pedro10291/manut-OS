# SYSTEM OS — Database (Firebase Realtime Database)

## Padrão de Coleções (Nós Principais)

### `/ordensServico`
Nó central contendo todas as OSs.
- **Campos Principais:** `numero`, `titulo`, `relato`, `local`, `categoria`, `prioridade`, `status`, `criadoEm`, `atualizadoEm`, `solicitanteUid`, `tecUid`, `empresaId`.
- **Objeto Aninhado:** `execucao` (Contém início, fim, respostas de checklist, diagnóstico, solução, assinatura digital do técnico, assinatura digital do cliente).

### `/timeline`
Histórico detalhado da OS (`/timeline/$osId/$eventId`).
- Evita carregar dados pesados junto ao nó da OS (Event Sourcing simplificado).
- **Campos:** `id`, `type`, `title`, `source`, `userName`, `timestamp`.

### `/usuarios` e `/tecnicos`
Cadastro central de perfis.
- Perfil e Claims gravados aqui e gerenciados via Auth para manter os acessos (`role: 'admin'`, `role: 'usuario'`).

### `/empresas/$empresaId`
Silo de dados para Multi-Tenancy.
- Possui filhos como `knowledge` (Base de RAG).

### Outros Nós Auxiliares
- `/categorias` e `/setores` (Listas de opções do sistema).
- `/auditoria` e `/observabilidade/logs` (Para registro da ação de sistema e trackeamento de bugs de UI/Auth).

## Convenções
- Usamos UUIDs seguros para UIDs de usuários.
- Push IDs dinâmicos para chaves de registros no Realtime Database (`push().key`).
- Todo registro possui Data formato ISO-8601 (`new Date().toISOString()`).

## Regras de Acesso e Índices
As regras completas residem em `database.rules.json`.
**Índices:** `.indexOn: ["tecUid"]` no nó `ordensServico` para garantir velocidade na query do painel do técnico.
