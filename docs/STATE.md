# SYSTEM OS — Current State

## Versão Atual: RC1.3

O sistema se encontra em um estado de maturação funcional muito avançado. O front-end e o back-end estão interligados via Firebase Realtime Database.

**Funcionalidades validadas:**
- **Autenticação:** Ativa (Email/Senha e Auth provider no `os.js`). Regras de Auth limitando o Tenant.
- **Execution Mode:** Migração concluída com sucesso para a arquitetura em 3 Etapas isoladas. Botões travados, validação de checklist de segurança em funcionamento, gravação da data de início para o Cronômetro de campo arrumada. "Modo Consulta" funcional.
- **Assinatura do Solicitante:** Funcional na tela do cliente quando a OS entra em "aguardando_assinatura", graças à exceção de `.exec-btn:not(#exec-btn-sign)` adicionada ao Modo Consulta.
- **Auditoria / Logger:** Classes prontas, gerando logs.

## Problemas Conhecidos (Known Issues)
- `FIREBASE WARNING: set at /observabilidade/logs/... failed: permission_denied`: Este log aparece frequentemente no Console porque o cliente de auditoria front-end tenta salvar o histórico de logs local, mas as Regras de Firebase (embora configuradas localmente no `.json`) não foram enviadas (deploy) pro Google Firebase. **Resolução:** Rodar `firebase deploy --only database` na máquina de produção.
- Erros inócuos de "message channel closed" (OAuth extension related) às vezes aparecem pelo ambiente localhost/127.0.0.1, mas não afetam o software.
