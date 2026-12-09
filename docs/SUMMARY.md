# SYSTEM OS — Executive Summary

O SYSTEM OS é a solução web (mobile-first) de Gestão de Ordens de Serviço focado no conceito Zero Friction. Seu diferencial é possuir uma UX tão fluida quanto os melhores aplicativos B2C, desenhada inteiramente em Javascript Modular (ES6) + Firebase Realtime Database. 

## Pontos Chave para Novos Agentes / Desenvolvedores:
- Se você for implementar novas telas, **não use Tailwind** ou bibliotecas externas. Temos um Design System limpo em arquivos Vanilla CSS (`css/execution.css`, `css/os.css`).
- O sistema é dividido rigidamente pelas regras de **Perfis de Usuários** (Tenant isolado por empresa, restrito ao Auth Firebase + Admin/Tecnico/Usuario role rules).
- As Ordens de Serviço progridem em uma **Máquina de Estados Unidirecional** restrita.
- Se for mexer no Execution Mode (o Drawer de Execução), lembre-se que ele é orientado em 3 **Etapas** fechadas para focar no tamanho da tela de um smartphone.
- Todas as decisões cruciais de design e arquitetura encontram-se no `DECISIONS.md`. Leia antes de modificar `os.js` ou `executionMode.js`.
