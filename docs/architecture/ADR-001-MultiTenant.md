# ADR-001: Arquitetura Multi-Tenant Baseada em Hierarquia no Firebase RTDB

## Data
2026-07-24

## Status
Aceito

## Contexto
O Sistema OS evoluiu para um produto comercial que será utilizado por múltiplas empresas. Atualmente, os nós raízes do Firebase Realtime Database (`ordensServico`, `usuarios`, `tecnicos`) armazenam todos os registros de forma plana (flat). Para suportar a operação simultânea de diversas empresas de forma isolada, precisamos introduzir o conceito de "Empresa" (`empresaId`) sem comprometer a segurança ou a escalabilidade.

## Problema
O Firebase Realtime Database (RTDB) possui o princípio de que "Rules are not filters". Isso significa que não podemos permitir que um técnico faça a leitura do nó raiz `ordensServico` inteiro e então filtrar os dados no cliente. Se usarmos regras do tipo `query.orderByChild('empresaId')`, forçaremos um acoplamento complexo nas permissões de leitura, o que é frágil e sujeito a vazamentos acidentais de dados. 

## Alternativas Avaliadas

### Opção A: Nós globais com atributo `empresaId`
- **Descrição:** Manter a estrutura atual e apenas adicionar `empresaId` em cada documento.
- **Vantagem:** Evita a migração física de dados.
- **Desvantagem:** Exige índices `.indexOn` pesados, regras baseadas em query muito difíceis de manter de forma granular (ex: como bloquear exclusões mantendo a listagem ativa) e forçará o carregamento em memória do Firebase a indexar dados de clientes globalmente.

### Opção B: Nós hierárquicos isolados (Recomendada)
- **Descrição:** Agrupar todos os dados pertencentes a uma empresa sob um nó raiz segregado: `empresas/{empresaId}/ordensServico`, `empresas/{empresaId}/usuarios`.
- **Vantagem:** Isolamento garantido por design. A regra de segurança raiz `empresas/$empresaId` pode validar a posse e bloquear 100% de acessos indevidos transversalmente. A paginação e a filtragem escalarão independentemente do número de clientes totais da plataforma.
- **Desvantagem:** Exige uma operação sensível de migração dos nós legados para dentro de `empresas/default/...`.

## Decisão Adotada
**Aprovada a adoção da Opção B (Estrutura Hierárquica Multi-Tenant).**

## Consequências (Impactos)
1. **Migração Crítica:** Será necessário desenvolver um orquestrador de migração (`MigrationEngine`) com mecanismos de Lock, Dry Run, Backup Pré-Migração e Checksum.
2. **Refatoração da Camada de Dados:** Nenhuma UI poderá chamar o Firebase diretamente. Introduziremos um Padrão de Repositório (`orderRepository`, `userRepository`) onde o `empresaId` será implicitamente injetado em todas as chamadas.
3. **Rollback Controlado:** A estrutura original não será deletada durante o cutover, permitindo rollback zero-loss caso ocorram anomalias nas primeiras 48h de produção.

## Plano de Evolução
1. Criação do `MigrationEngine` (Sprint 4.2.1).
2. Refatoração para Repository Pattern (Sprint 4.2.2).
3. Cutover do Frontend (Sprint 4.2.6).
