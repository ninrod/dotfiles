---
name: organizar-docs-feature
description: Cria, organiza, retoma e mantém atualizada a documentação de uma feature em docs/features/<nome-da-feature> (ou docs/feature/<nome-da-feature>, quando o repositório já usar essa pasta), separando requisitos, plano de implementação, status atual, histórico, questões de decisão, investigação e bugs. Usar quando o usuário pedir esse scaffold, pedir para organizar a memória de uma feature, indicar uma feature documentada que quer retomar ou estiver trabalhando em uma feature já documentada. Não usar em tarefas de código não relacionadas.
---

# Organizar a documentação de uma feature

## Escopo e destino

1. Identifique a raiz do projeto indicado pelo usuário. Em Git, use a raiz do checkout/worktree ativo, não a raiz de outro repositório, e respeite as instruções locais. Sem Git, use a raiz do projeto indicada ou identificada com segurança; pergunte se houver ambiguidade.
2. Use o nome de diretório escolhido pelo usuário. Se ele não o informou, pergunte; se forneceu só um título que precisa de normalização, proponha um nome curto em kebab-case e confirme. O nome é um segmento de caminho, não um caminho absoluto ou aninhado: rejeite separadores e componentes como `.` e `..`. Confirme que o destino permanece dentro da raiz e não sai dela por links simbólicos.
3. Crie ou atualize somente `<raiz-do-projeto>/docs/features/<nome-da-feature>/` — ou `<raiz-do-projeto>/docs/feature/<nome-da-feature>/` caso o repositório já utilize `docs/feature/`, reutilizando sempre a pasta existente sem criar uma segunda. Se a pasta da feature existir, leia o que há antes de editar. Preserve trabalho do usuário, decisões e links; não duplique o scaffold nem sobrescreva documentos existentes com templates. Em migrações solicitadas, atualize referências relativas de entrada e saída.
4. Quando acionada apenas para criar, reorganizar ou diagnosticar a retomada da documentação, não implemente código. Durante a execução contínua de uma feature retomada, mantenha a documentação sincronizada automaticamente nos gatilhos abaixo. Em ambos os casos, não altere instruções globais do projeto e não faça commit sem um pedido separado.

## Estrutura

```text
docs/features/<nome-da-feature>/   # ou docs/feature/<nome-da-feature>/, se já existir no repo
├── README.md
├── feature.md
├── status.md
├── history.md        # histórico do que já foi concluído; criar já no scaffold inicial
├── problems.md
├── plan.md
├── q01.md, q02.md, ...  # máscara qNN.md (q01..q09, q10..q99); uma vez criadas, nunca são apagadas
├── bugs/
├── research/
└── screenshots/
```

Use os arquivos em `templates/`, relativos a este `SKILL.md`, como ponto de partida. Substitua `{{TITULO}}` pelo título da feature e preencha com o que já tiver sido confirmado na conversa ou documentado no projeto. Sem uma informação, registre que ela não foi definida ou remova a seção inútil; não invente requisitos, respostas, testes executados ou progresso. Crie `bugs/`, `research/` e `screenshots/`; se ficarem vazios em Git, use `.gitkeep` para que a estrutura possa ser versionada. Reconheça `readme.md` existente como entrada, sem criar um segundo README.

## Uma responsabilidade por arquivo

- **`README.md` — por onde retomar?** Mapa curto e completo dos arquivos da feature. Quando o usuário pedir para retomar esta feature, ler primeiro `status.md` e seguir apenas os links necessários. Deve sempre listar todos os arquivos padronizados da pasta (`status.md`, `history.md`, `feature.md`, `plan.md`, `problems.md`, a convenção `q01.md`..`q99.md`, `research/`, `bugs/`, `screenshots/`), eventuais arquivos de topo específicos da feature (como `GLOSSARY.md` ou `bd.md`) e a seção `## Manutenção`, mantendo links apenas para arquivos que existem no diretório. Deve estabelecer explicitamente a regra de permanência e nomenclatura das questões: arquivos de questão seguem a máscara `qNN.md` (`q01.md`–`q09.md`, `q10.md`–`q99.md`) e, uma vez criados, **sempre permanecem no diretório** (podem ser atualizados, nunca apagados). Não copiar status ou decisões para cá.
- **`feature.md` — o que deve ser entregue?** Objetivo, requisitos, comportamento esperado, limites e invariantes de produto. Evitar histórico de discussão e detalhes transitórios do checkout.
- **`status.md` — onde paramos agora?** Somente o estado atual: último avanço verificado, próxima ação, pendências abertas e bloqueios específicos da próxima fatia. Referenciar as questões pertinentes sem repetir o índice. Se houve implementação, indicar teste/comando e resultado observado. Não declarar uma fatia concluída sem evidência, e não acumular diário cronológico aqui: o que já foi concluído anteriormente vai para `history.md`.
- **`history.md` — o que já foi feito até aqui?** Registro histórico, para a posteridade, das fatias, entregas, verificações e eventos já concluídos e superados pelo estado atual em `status.md`. Preserva commits, comandos verificados e contexto relevante sem poluir a retomada rápida.
- **`problems.md` — o que ainda precisa de decisão?** Índice das questões por ID estável (`Q1`, `Q2`, …). Use um título `## Q1` para gerar a âncora `#q1`, seguido de status, resumo breve, decisão final somente se confirmada e link para o `qNN.md` correspondente quando existir. Distinguir `Em aberto`, `Bloqueadora`, `Lacuna de evidência` e `Resolvida`. Não criar perguntas de preenchimento nem converter uma recomendação em aprovação.
- **`plan.md` — como implementar e verificar?** Fatias executáveis com pré-requisitos, regras a preservar, integrações afetadas e resultados observáveis. Expresse decisões vigentes como regras operacionais; para dependências abertas, aponte para `problems.md`. Não mantenha uma segunda lista de questões, um diário de status ou a investigação do legado no plano.
- **`qNN.md` — por que esta questão existe e como foi decidida?** Discussão, alternativas, evidências, justificativa e decisão confirmada, se houver. Use `templates/questao.md` quando uma questão real exigir registro detalhado (por exemplo, uma rodada com `grill-me`); substitua `{{NUMERO}}` e `{{PERGUNTA}}` e grave seguindo **obrigatoriamente** a máscara de dois dígitos `qNN.md` (`q01.md`, `q02.md`, …, `q09.md`, `q10.md`, …, `q99.md` — nunca `q1.md`..`q9.md`). Use o número seguinte ao maior ID já usado, buscando no índice e nos arquivos. **Permanência obrigatória:** uma vez criado, um arquivo `qNN.md` **sempre permanece no diretório** e **nunca pode ser apagado** — mesmo após a questão ser resolvida, superada ou descartada, o arquivo deve apenas ser atualizado para refletir o novo estado, preservando o histórico. Se for apenas um resumo no índice, não crie um arquivo vazio.
- **`research/` — o que sabemos e como apuramos?** Consultas, catálogos, desenhos, rastreamento do legado e evidências reutilizáveis. Identifique limites da evidência, ambiente e versão quando fizerem diferença. Uma hipótese em pesquisa não é uma regra aprovada.
- **`bugs/` — que defeitos foram observados?** Reprodução, ambiente, observado versus esperado e evidências. Um defeito documentado não passa automaticamente a fazer parte do escopo de implementação.
- **`screenshots/` — como as telas são ou devem ficar?** Capturas de tela relevantes para as decisões. Referencie-as no `qNN.md` ou no plano que as usar; uma captura não é, por si só, um requisito aprovado. A investigação textual de UX fica em `research/`, não aqui.

## Criar, consolidar ou retomar

- **Criar:** prepare o esqueleto completo usando `templates/` (incluindo `history.md` já no scaffold inicial, para que os links em `README.md` e `status.md` nasçam válidos) e anote somente os fatos e decisões disponíveis. `problems.md` pode começar sem questões; `plan.md` pode dizer que as fatias ainda não foram definidas.
- **Consolidar:** quando uma decisão for confirmada, atualize o resumo em `problems.md` e o histórico no `qNN.md`, se houver (nunca apague um `qNN.md` existente). Se a decisão afetar a entrega, reflita-a em `feature.md` ou `plan.md` conforme a responsabilidade, e atualize `status.md` se ela mudar a próxima ação ou o bloqueio. Quando um novo avanço concluído substituir o anterior em `status.md`, mova o registro anterior já concluído para `history.md`. Sempre que adicionar um arquivo de topo novo na pasta (como `history.md` em pastas legadas, `GLOSSARY.md` ou `bd.md`), atualize o mapa em `README.md`. Faça essas atualizações juntas para evitar contradições.
- **Retomar:** só faça a leitura de retomada para a feature pedida pelo usuário. Leia README → `status.md`; consulte as fatias do plano e as questões referenciadas apenas conforme a tarefa (só leia `history.md` se o usuário pedir histórico ou a tarefa exigir contexto passado). Se pedirem somente um diagnóstico da retomada, responda onde parou, o que vem a seguir e por quê, sem começar a implementar.
- **Verificar:** confira caminhos e âncoras de links locais, cobertura no `README.md` de todos os arquivos padrão e arquivos de topo existentes na pasta (além da seção `## Manutenção`), correspondência entre IDs e arquivos `qNN.md` (máscara de dois dígitos `q01.md`..`q99.md`), permanência de todos os `qNN.md` já existentes, ausência de placeholders não resolvidos, e coerência entre estado atual, questões e plano. Em Git, rode `git diff --check` e preserve o staging. Informe o destino e o que foi criado ou ajustado.

## Manutenção contínua (gatilhos automáticos)

Durante o trabalho em uma feature já documentada, mantenha `docs/features/<nome-da-feature>/` (ou `docs/feature/<nome-da-feature>/`) atualizado automaticamente nos marcos abaixo, sem esperar pedido explícito do usuário — evitando micro-edições a cada comando trivial:

- **Fatia concluída e verificada:** mova o avanço anterior já concluído de `status.md` para `history.md` (em pastas legadas sem `history.md`, crie-o com `templates/history.md` e atualize o link em `README.md`) e atualize `status.md` no mesmo turno apenas com o estado atual (último avanço verificado, teste ou comando executado, resultado observado, nova próxima ação e bloqueios).
- **Decisão confirmada na conversa:** consolide `problems.md` (e o `qNN.md` correspondente, se existir — atualizando-o sem nunca apagá-lo) e reflita a regra operacional em `feature.md` ou `plan.md` antes de seguir implementando com base nela.
- **Bloqueio, nova questão ou mudança de plano:** atualize `status.md` e abra a questão em `problems.md` (ou ajuste `plan.md`) assim que o impedimento ou desvio for identificado.
- **Descoberta reutilizável ou defeito observado:** salve investigações relevantes em `research/` e defeitos observados em `bugs/` em vez de deixá-los apenas no histórico do chat.
- **Pós-compactação:** se a sessão compactar durante uma feature ativa, releia `status.md` e a fatia corrente em `plan.md` antes de continuar.

Preserve o rigor epistêmico mesmo no modo automático: só promova algo a requisito, decisão resolvida ou fatia concluída com confirmação explícita ou evidência verificada, e não faça commit sem pedido separado.
