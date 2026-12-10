# {{TITULO}} — como retomar

Quando o usuário pedir para retomar esta feature, comece por [status.md](status.md), que mostra apenas o estado atual (onde paramos, o próximo passo e o que ainda o bloqueia). Siga os links necessários à tarefa, sem reler toda a investigação.

- [status.md](status.md): estado atual da entrega (último avanço verificado, próxima ação e bloqueios).
- [history.md](history.md): histórico para a posteridade do que já foi concluído e verificado anteriormente.
- [feature.md](feature.md): objetivo, requisitos e limites.
- [plan.md](plan.md): como implementar e verificar cada fatia.
- [problems.md](problems.md): índice das questões abertas ou resolvidas e links para os arquivos `qNN.md` com a discussão.
- `q01.md`, `q02.md`, …, `q09.md`, `q10.md`, …, `q99.md`: arquivos individuais das questões (sempre com dois dígitos na máscara `qNN.md`). **Regra de permanência:** uma vez criada, uma questão **sempre permanece no diretório** — pode ser atualizada quando evoluir ou for resolvida, mas **nunca é apagada**.
- [research/](research/): investigações e referências.
- [bugs/](bugs/): defeitos e evidências; a presença aqui não os inclui automaticamente no escopo.
- [screenshots/](screenshots/): capturas de telas relevantes, usadas como referência visual nas decisões.

## Manutenção

Durante o trabalho nesta feature, ao concluir e verificar uma fatia, mova o avanço anterior já concluído de [status.md](status.md) para [history.md](history.md) e atualize [status.md](status.md) (e os arquivos impactados) automaticamente — mantendo em `status.md` apenas o estado atual, sem esperar pedido explícito. Após compactação de contexto, releia [status.md](status.md) e a fatia atual em [plan.md](plan.md) antes de continuar.
