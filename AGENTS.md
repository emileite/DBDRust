# AGENTS.md

Guia para agentes de IA e pessoas contribuindo com o **DBDRust**.

## O que é este projeto

Reescrita incremental do **DBDesigner Fork** (modelagem EER + exportação de SQL) em
**Rust + Tauri**, com frontend React. O objetivo não é "criar algo parecido", e sim
**reproduzir o comportamento do DBDesigner original**.

### Regra de ouro

> O comportamento-alvo é sempre o do repositório original:
> https://github.com/joaopauloschuler/dbdesigner-fork

- Em caso de dúvida, leia o código-fonte original antes de decidir.
- Não renomeie rótulos, opções, mensagens, formatos de SQL ou defaults sem justificar.
- Toda divergência consciente deve ser registrada em `PLANO-MVP.md` → seção
  "Backlog e desvios".

Arquivos de referência no original:

| Comportamento | Fonte |
|---|---|
| Modelo EER, geração de SQL | `src/EERModel.pas` |
| Diálogo Export SQL | `src/EERExportSQLScript.pas` |
| XML do modelo | `src/EERModel_XML.pas`, `src/EERModel.pas` |
| Tipos por SGBD | `bin/Data/DBDesignerFork_DatabaseInfo.ini` |
| Constantes (relação/índice/ações) | `src/EERModel.pas` (~linhas 1155–1165) |

Para consultar o original localmente:

```bash
git clone --depth 1 https://github.com/joaopauloschuler/dbdesigner-fork /tmp/dbdesigner-fork
```

## Layout do repositório

```
crates/dbd-core/     # domínio puro (modelo, XML, SQL) — SEM dependências de GUI/Tauri
src-tauri/           # shell Tauri (comandos IPC) — não faz parte do workspace raiz
src/                 # frontend React + TypeScript
PLANO-MVP.md         # plano e desvios
GAP-ANALYSIS.md      # lacunas vs. DBDesigner original (backlog priorizado)
DBDesigner_original/ # binário/docs/dados do original (referência; ver GAP-ANALYSIS.md)
```

`crates/dbd-core` **deve permanecer independente de Tauri/WebKit/GTK** para que os testes
rodem em qualquer ambiente sem as bibliotecas de sistema.

## Pré-requisitos

- Rust stable (edition 2021) e Cargo.
- Node.js 18+ e npm.
- Linux (para rodar o app Tauri): bibliotecas `webkit2gtk-4.1`, `gtk+-3.0`, `libsoup-3.0`,
  `javascriptcoregtk-4.1` e ferramentas de build (`build-essential`, `pkg-config`).
  No Ubuntu/Zorin: `sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file
  libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev`.
- macOS: Xcode Command Line Tools. Windows: WebView2 + Build Tools.

## Comandos de build e teste

```bash
# Núcleo Rust (não precisa de GUI):
cargo test -p dbd-core
cargo clippy -p dbd-core --all-targets -- -D warnings
cargo fmt

# Frontend:
npm install
npm run build        # tsc + vite build

# App desktop (precisa das libs de sistema):
npm run tauri dev
npm run tauri build
```

## Testes de paridade

Fixtures em `crates/dbd-core/tests/fixtures/` (copiadas do projeto original):

- `order.xml` — 14 tabelas, 58 colunas, 11 relações, 16 índices, 3 notas, 2 imagens,
  36 tipos de dados.
- `db-sql-create-test.xml` — 2 tabelas, 8 colunas, 1 relação, 4 índices.
- `bookshop.xml` — exemplo do original: 10 tabelas, 51 colunas, 12 relações, 22 índices,
  43 tipos (sem notas/imagens).

Os testes em `crates/dbd-core/tests/roundtrip.rs` verificam a contagem de objetos e o
round-trip XML sem perda. **Não altere as fixtures** sem uma razão documentada.

Referências adicionais no original: `test-base/oracle_exported.txt`,
`test-base/to_be_postgres_exported.txt`, `tests/TestSQLExport.pas`.

## Convenções

- Rust 2021, `snake_case`. TypeScript espelha os campos serde em `snake_case` — **não
  renomeie** campos do contrato sem mudar os dois lados.
- Banco-alvo padrão: **MySQL/MariaDB**. FireBird foi removido do escopo do MVP.
- Não adicione dependências de GUI ao `dbd-core`.
- Ícones da UI usam **lucide-react** (`lucide-react`); não adicione outra biblioteca de ícones.
- Textos da interface do aplicativo em **inglês (en-US)**; a documentação pode ficar em português.
- Sem segredos no repositório. Sem `console.log`/`dbg!` esquecidos.
- Só adicione comentários de código onde o comportamento não for óbvio (ex.: regras de SQL
  herdadas do original).

## Definição de "pronto"

Uma mudança só está pronta quando:

1. `cargo test -p dbd-core` e `cargo clippy -p dbd-core -- -D warnings` passam.
2. `npm run build` passa.
3. Quando aplicável, a saída/SQL é comparada com o original (fixtures de paridade).
4. `README.md`/`PLANO-MVP.md` atualizados se o comportamento ou o escopo mudar.

## Versionamento e releases

A cada conjunto de alterações:

1. Atualize a versão em `package.json`, `src-tauri/tauri.conf.json` e nos `Cargo.toml`.
2. Rode os testes/builds e faça **commit + push** para `origin main`.
3. Crie uma **nova tag anotada** `vX.Y.Z` e envie (`git push origin vX.Y.Z`).
4. Publique um **GitHub Release** com notas e artefatos (`.deb`, `.rpm`, `.AppImage`,
   `tar.gz` do pacman, `dbdrust` no Linux, e `.msi`/`.exe` no Windows) via `gh release create`
   ou pelo workflow `Release` (`.github/workflows/release.yml`, disparado por tag `v*`).

## Estado atual

- **Fases 0–4 implementadas**: scaffold Tauri/React, modelo + XML round-trip, geração de
  SQL, canvas de diagramas e edição de relações/índices.
- Geração de SQL em `crates/dbd-core/src/sql.rs` (`generate_sql`, `Dialect`,
  `ExportOptions`, `ScriptMode`), com testes em `crates/dbd-core/tests/sql.rs`.
- Layout estilo original: `MenuBar.tsx`, `ToolsPalette.tsx`, `ModelPalette.tsx`,
  `StatusBar.tsx`, `ExportSqlDialog.tsx`.
- Canvas em `src/components/DiagramCanvas.tsx` + `TableNode.tsx`/`NoteNode.tsx`/
  `ImageNode.tsx`/`RegionNode.tsx`; editores em `TableEditor.tsx`, `RelationEditor.tsx`,
  `NoteEditor.tsx`, `ImageEditor.tsx`, `RegionEditor.tsx`; helpers em `src/lib/modelOps.ts`.
- Desvios conscientes do original (registrados em `PLANO-MVP.md` §12): índices não-PK em
  SQLite/PostgreSQL saem como `CREATE INDEX` separado; Standard Inserts e triggers/generators
  ainda não implementados.
- **Persistência implementada:** `save_model` aceita o `Model` editado e reescreve apenas
  `TABLES`/`RELATIONS` no XML carregado (`crates/dbd-core/src/serialize.rs::apply_model`),
  preservando settings, datatypes, notas, imagens e plugins. Salvar sem editar é lossless.
  Após editar, atributos legados por tabela ainda não modelados (Standard Inserts, Table
  Options) não são preservados.
- **Empacotamento:** `npm run tauri build` gera `.deb`, `.rpm` e `.AppImage` em
  `src-tauri/target/release/bundle/`. O núcleo do MVP está completo.
- **Backlog (ver `GAP-ANALYSIS.md`)**: P1 em andamento — feitos: opções de exibição
  (nível de coluna/índices/nomes), Standard Inserts + Table Type, undo/redo, atalhos,
  e notas/imagens/regiões no canvas (render/mover/editar/adicionar/substituir/excluir/persistir),
  notação (EER/EER [1,n]/Traditional/Crow's Foot), paleta/editor de datatypes, Navigator/Info e
  ferramentas de relação (1:1/1:n/n:m). **P1 concluído.**
  P2: engenharia reversa/query/sync SQLite e MySQL (validados em MySQL 8 no CI), BLOB
  viewer/save/edit, query builder, gerenciador de conexões e ODBC (não validado, sem driver)
  feitos; faltam alterações de colunas no sync e validação ODBC com driver.
  P3 concluído no escopo definido (exportação PNG/PDF/impressão, Oracle/SQL Server, plugins
  HTML Report/DataImporter/SimpleWebFront, multi-documentos, Add/Link Model, Save in DB).
  **Fora do escopo:** plugin Demo e internacionalização.
