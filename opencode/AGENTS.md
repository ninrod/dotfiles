<!-- environment -->
## Environment

Assume as an invariant that all shell work runs inside WSL2 on Windows 11, using Ubuntu >= 24.x.y.
<!-- environment -->

<!-- context7 -->
Use Context7 MCP to fetch current documentation whenever the user asks about a library, framework, SDK, API, CLI tool, or cloud service — even well-known ones like React, Next.js, Prisma, Express, Tailwind, Django, or Spring Boot. This includes API syntax, configuration, version migration, porting code between libraries, platforms, or SQL dialects, library-specific debugging, setup instructions, and CLI tool usage. Use even when you think you know the answer — your training data may not reflect recent changes. Prefer this over web search for library docs.

Do not use for: refactoring, debugging, or reviewing code that does not depend on a library or platform API, or general programming concepts.

## Steps

1. Always start with `resolve-library-id` using the library name and what to look up in the library's documentation, unless the user provides an exact library ID in `/org/project` format
2. Pick the best match (ID format: `/org/project`) by: exact name match, description relevance, code snippet count, source reputation (High/Medium preferred), and benchmark score (higher is better). If results don't look right, try alternate names or queries (e.g., "next.js" not "nextjs", or rephrase the question). Use version-specific IDs when the user mentions a version
3. `query-docs` with the selected library ID and what to look up in the library's documentation (not single words), scoped to a single concept. If the question spans multiple distinct concepts (e.g. routing and auth and caching), make a separate `query-docs` call per concept with the same library ID, unless the question is about how the concepts interact — combined queries dilute ranking and return shallow results for each topic
4. Answer using the fetched docs
<!-- context7 -->

<!-- organizar-docs-feature -->
## Memória de features (`docs/features/<nome>/` ou `docs/feature/<nome>/`)

Quando o trabalho atual pertencer a uma feature documentada em `docs/features/<nome>/` (ou `docs/feature/<nome>/`, respeitando a pasta já usada pelo repositório), mantenha essa documentação sincronizada automaticamente, sem esperar pedido explícito:

- **Fatia concluída e verificada:** mova o avanço anterior já concluído de `status.md` para `history.md` (atualizando o link no `README.md` se `history.md` acabou de ser criado em uma pasta legada) e mantenha `status.md` apenas com o estado atual (último avanço verificado, teste/comando executado, resultado observado, próxima ação e bloqueios).
- **Decisão confirmada ou novo bloqueio:** atualize `problems.md` (e `qNN.md`, se existir — seguindo a máscara `q01.md`..`q99.md` e sem nunca apagar arquivos de questão), reflita a decisão em `feature.md` ou `plan.md` quando afetar a entrega, e ajuste `status.md`.
- **Investigação reutilizável ou defeito observado:** registre em `research/` ou `bugs/` sem promover hipóteses ou defeitos automaticamente a requisitos; se adicionar um novo arquivo de topo (como `GLOSSARY.md` ou `bd.md`), inclua-o no `README.md`.
- **Pós-compactação:** releia `status.md` e a fatia atual em `plan.md` antes de continuar.

Evite micro-edições a cada comando trivial; atualize nesses marcos reais, nunca declare fatia concluída sem evidência e não faça commit sem pedido separado. Para criar, reorganizar ou retomar a estrutura, carregue a skill `organizar-docs-feature`.
<!-- organizar-docs-feature -->
