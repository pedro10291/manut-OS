# SYSTEM OS — Security & Auth

## Autenticação
Baseada inteiramente no **Firebase Authentication**. Toda chamada de leitura/escrita no Realtime Database verifica o token ativo do usuário (`auth != null`).

## Autorização (Roles)
Roles são persistidas no nó `/usuarios/$uid/role`.
- **`admin`**: Tem leitura e escrita total em qualquer OS (`.read: ... role === 'admin'`). Pode alterar e acessar todas as empresas.
- **`tecnico`**: Pode acessar APENAS a OS atribuída a ele (`data.child('tecUid').val() === auth.uid`).
- **`usuario` (Solicitante)**: Pode ver e atualizar OS onde ele for o autor (`data.child('solicitanteUid').val() === auth.uid`).

## Isolamento de Tenant (Empresas)
O sistema suporta múltiplas empresas.
O nó `/empresas/$empresaId` garante que os dados da empresa X não cruzem com a empresa Y. Somente Admins têm permissão de gravação global ali, e os dados específicos (como RAG `knowledge`) são lidos através da identificação do `empresaId` que o usuário possui no momento do login.

## Regras de Firebase (database.rules.json)
Para evitar falhas na UI (`PERMISSION_DENIED`), toda alteração de regra de leitura/escrita deve primeiro ser atualizada no arquivo local e então realizado o deploy para a nuvem.
Nós confidenciais, como `/observabilidade/logs`, apenas aceitam gravação livre para captação de erros, mas leitura estritamente administrativa.

## Permissões de UI
O JavaScript (como em `executionMode.js`) reforça a segurança ocultando botões para quem não tem permissão (`isTecnico`, `isSolicitante`). Porém, a verdadeira segurança é back-end via Firebase Rules (uma vez que esconder botões via CSS não blinda a requisição de API).
