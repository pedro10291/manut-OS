# SYSTEM OS — UX Guidelines

A experiência de usuário é um dos maiores assets deste sistema. Trate cada clique como ouro e não force o usuário a pensar.

## Princípios Básicos
- **Mobile First:** Técnicos usam o aplicativo no celular. Nenhuma tabela enorme ou modal largo (sem limite de responsividade) deve entrar em produção.
- **Uma Etapa = Uma Ação:** Evite páginas longas com múltiplos blocos de ação independentes.
- **Evitar Scroll Infinito:** Tudo o que o usuário precisa preencher em um determinado momento deve estar visível com pouca ou nenhuma rolagem. O que não é daquela etapa, fica escondido (vide RC1.3 do Execution Mode).
- **Redução da Carga Cognitiva:** Usar ícones com textos. Perguntas simples e diretas. Segmented Controls (`Sim/Não` em botões grandes) ao invés de Radio Buttons microscópicos de HTML.

## Feedback Visual
- **Transições Instantâneas:** Nada de fades de CSS que levam 0.5s ou 1.0s. Troque o display de Elementos na hora. A sensação de velocidade e produtividade não pode ser quebrada.
- **Overlays Transientes:** Feedback temporário de 1 segundo (ex: *"✔️ Atendimento iniciado"*) deve cobrir a tela e sumir rápido levando o usuário pro próximo passo.

## Sem Formulários Secos
Não desenhe "formulários CRUD" vazios. Use cartões, sombras, divisórias (`<hr>`) com cores suaves e agrupe a informação para passar contexto, simulando relatórios visuais limpos.
