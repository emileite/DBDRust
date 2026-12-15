# DBDRust

Reescrita em **Rust + Tauri** do [DBDesigner Fork](https://github.com/joaopauloschuler/dbdesigner-fork),
uma ferramenta visual de modelagem de banco de dados (diagramas EER) que gera scripts SQL.
O objetivo é reproduzir o comportamento do DBDesigner original, com um núcleo de domínio em
Rust testável e independente de GUI.

Este projeto é **inspirado no excelente software de desenho de banco de dados
[DBDesigner 4](https://www.fabforce.net/dbdesigner4/)** e tem como base o projeto aberto
[DBDesigner Fork](https://github.com/joaopauloschuler/dbdesigner-fork), como uma forma de
**manter vivo o legado** do DBDesigner original.

> **Status: MVP em evolução.** P1 e P2 implementados e validados (modelagem, SQL para
> MySQL/MariaDB, SQLite, PostgreSQL, Oracle e SQL Server; conexões SQLite/MySQL/ODBC;
> reverse engineering; query mode; sincronização; BLOB; imagens). P3 implementado em grande
> parte: exportação PNG/PDF/impressão, dialetos Oracle/SQL Server, plugins HTML Report/
> DataImporter/SimpleWebFront, multi-documentos (abas), Add/Link Model e Save/Open in Database
> (SQLite). **P3 concluído no escopo definido.** Fora do escopo: plugin Demo e
> internacionalização (UI em en-US). Pendência residual do P2: alterações de colunas/tipos no
> sync. Detalhes em `GAP-ANALYSIS.md`.

---

## Entendendo o projeto

O **DBDesigner** é um editor visual de modelos de banco de dados. Você desenha **tabelas**
(com suas colunas) e **relações** entre elas (1:1, 1:n, n:m) num canvas; a partir desse
desenho o programa **gera o SQL** (`CREATE TABLE`, chaves estrangeiras, índices) ou faz o
caminho inverso (engenharia reversa).

Este repositório reimplementa esse fluxo em Rust. A meta do MVP é:

1. Abrir/salvar o **modelo do DBDesigner** (arquivo `.xml`).
2. Editar o diagrama num canvas (fase futura).
3. Gerar e **copiar/exportar o SQL** pelo diálogo *Export SQL Script* (fase futura),
   como no original.

O comportamento de referência é sempre o do repositório original — detalhes e arquivos-fonte
consultados estão em [`AGENTS.md`](AGENTS.md) e no plano em [`PLANO-MVP.md`](PLANO-MVP.md).

### Como o DBDesigner guarda o modelo

O modelo é um XML `<DBMODEL Version="4.0">`:

```
DBMODEL
├─ SETTINGS
│  ├─ GLOBALSETTINGS (... ModelName, DatabaseType, DBQuoteCharacter ...)
│  └─ DATATYPES (definições de tipos de dados)
└─ METADATA
   ├─ TABLES/TABLE (Tablename, XPos, YPos)
   │  ├─ COLUMNS/COLUMN (ColName, idDatatype, PrimaryKey, NotNull, AutoInc, ...)
   │  └─ INDICES/INDEX (IndexName, IndexKind, colunas)
   ├─ RELATIONS/RELATION (Kind, SrcTable, DestTable, FKFields, RefDef)
   ├─ NOTES e IMAGES
   └─ REGIONS
```

O `crates/dbd-core` lê esse XML e o transforma num modelo tipado em Rust, e consegue
serializá-lo de volta sem perda.

---

## O que já funciona

- **Núcleo de domínio** (`crates/dbd-core`) que lê o XML `<DBMODEL Version="4.0">` do
  DBDesigner e reconstrói um modelo tipado (tabelas, colunas, índices, relações, tipos).
- **Round-trip XML sem perda**: carregar e salvar o modelo mantendo atributos e ordem,
  incluindo os escapes próprios do DBDesigner (`\n`, `\a`, `\k`, `\NNN`, ...).
- **Geração de SQL** (`crates/dbd-core/src/sql.rs`) fiel ao original: `CREATE TABLE`,
  colunas (PK, NOT NULL, default, auto-increment por SGBD), índices, chaves estrangeiras
  com `ON DELETE/UPDATE`, comentários (MySQL), engine, e `DROP TABLE` com ordenação por
  dependência de FK. Dialetos: **MySQL/MariaDB**, **SQLite**, **PostgreSQL**, **Oracle** e
  **SQL Server** (básico). Modos:
  Creates / Drops / Optimize / Repair.
- **App Tauri + React** com layout próximo do original: **menu bar**
  (File/Edit/Display/Database/Plugins/Options/Windows/Help), **barra de ferramentas lateral**
  com ícones (**lucide-react**), paleta **DB Model**, **barra de status** e o diálogo
  **Export SQL Script** (copiar/salvar).
- **Canvas de diagramas** (React Flow): tabelas como nós (com colunas; badges `PK` em
  amarelo e `FK` em azul), relações como
  arestas com cardinalidade, pan/zoom/minimap. A ferramenta **New Table** (e nota/região/
  imagem) entra em modo de posicionamento: um preview ("mini canvas") segue o cursor e o
  objeto é criado no clique. Criar, mover e excluir tabelas; editar e
  adicionar/remover colunas (nome, tipo, PK, NOT NULL, auto-increment, default, comentário).
- **Relações**: escolher a ferramenta (**1:1**, **1:n**, **n:m**), clicar na tabela origem e
  depois na tabela destino (também é possível arrastar entre os pontos das bordas). A 1:N gera
  uma coluna **FK** (não PK) na tabela destino, seguindo o original; a linha pode sair
  e entrar em qualquer um dos **4 lados** da tabela e escolhe automaticamente o lado mais
  próximo da outra tabela, inclusive durante o arrasto. Ao criar, a coluna FK é gerada
  automaticamente na tabela de destino seguindo o original (`TableNameInRefs`,
  `FKPrefix`/`FKPostfix`, sufixo `_2` em auto-relacionamento e PK para relações
  identificadoras), e o índice `Tabela_FKIndexN` é criado/atualizado quando a RefDef e
  `CreateFKRefDefIndex` estão ativos. Editar nome,
  cardinalidade, campos da FK, `Matching`, optional start/end, `ON DELETE`/`ON UPDATE`,
  gerar-FK, comentários e excluir. A aresta é selecionável no canvas.
- **Índices**: adicionar/editar/remover índices por tabela (INDEX/UNIQUE/FULLTEXT) e marcar
  as colunas que os compõem. Novos índices são nomeados como no original
  (`Tabela_index<id>`); o `PRIMARY` é derivado das colunas PK e os índices de FK são
  recalculados ao alterar a relação.
- **Standard Inserts**, **Table Type** (MyISAM/InnoDB/MEMORY/MERGE), **Table Prefix**,
  **is n:m** e **Table Options** (MySQL) no editor de tabela. Overrides de tipo/prefixo por
  região são aplicados no SQL.
- **Opções de exibição** no canvas: nível de coluna (Entidade/PK/Atributos/Físico), mostrar
  índices, nomes de relação, **grelha de páginas** e **notação** (EER, EER [1,n],
  Traditional/Crow's Foot). Navegação: **zoom in/out** e **fit view**; painel **Navigator/Info**.
- **Desfazer/Refazer** (histórico) e atalhos: `Ctrl+S/O`, `Ctrl+Z`, `Ctrl+Shift+Z`/`Ctrl+Y`,
  `Ctrl+C/X/V` (copiar/cortar/colar objetos), `Ctrl+A` (selecionar tudo) e `Delete`.
  Multi-seleção com Shift/Ctrl+clique no canvas.
- **Notas, imagens e regiões** no canvas: render, mover, editar (texto/tamanho/cor/comentário),
  adicionar/substituir imagem por arquivo, excluir e persistir no XML.
- **Engenharia reversa SQLite**: *Database → Reverse Engineering...* lê tabelas, colunas, PK,
  FKs, índices e defaults de um arquivo `.sqlite` e monta o modelo.
- **ODBC** (*Database → Connect ODBC...* / *Reverse Engineering (ODBC)...*): engenharia reversa
  via `INFORMATION_SCHEMA` e Query mode ODBC. **Validado no CI** com o driver ODBC do
  PostgreSQL (tabelas/colunas/query; FKs dependem do driver). No Linux, requer `unixODBC` em
  runtime.
- **Gerenciador de conexões** (*Database → Manage Connections...*): salva conexões SQLite/MySQL
  em `connections.json` e permite reutilizá-las em reverse engineering, query e sync.
- **MySQL** (*Database → Connect to MySQL...* / *Reverse Engineering (MySQL)...*): conexão por
  URL, engenharia reversa via `information_schema`, Query mode e sincronização. **Validado com
  MySQL 8** no teste de integração (`DBDRUST_MYSQL_URL` no CI).
- **Query mode**: *Display → Query Mode* (`Ctrl+Tab`); fonte **SQLite** (arquivo) ou **MySQL**
  (conexão). Escolha a fonte, edite/execute SQL (`F9`), grid de resultados, DML,
  comandos/histórico (persistidos no XML), **query builder** (arraste tabelas para gerar
  `SELECT`/`JOIN`) e **BLOB viewer/save/edit** (edição no SQLite via `rowid`).
- **Exportar imagem**: *File → Save Model as Image...* exporta o canvas atual em PNG.
- **PDF/impressão**: *File → Export PDF...* gera um PDF A4; *File → Print...* imprime o canvas.
- **Plugin HTML Report**: *Plugins → HTML Report* gera um HTML com tabelas, colunas, índices e
  relações do modelo.
- **Plugin DataImporter**: *Plugins → DataImporter* importa um CSV para os **Standard Inserts**
  de uma tabela (cabeçalho do CSV casado com as colunas).
- **Plugin SimpleWebFront**: *Plugins → SimpleWebFront* gera um `index.php` que lista e exibe
  as tabelas do modelo (MySQLi).
- **Multi-documentos**: abrir vários modelos cria **abas**; alternar/fechar por aba. Undo/redo é
  por aba ativa (o histórico reinicia ao trocar de documento).
- **Add / Link Model**: *File → Add / Link Model* mescla outro modelo no atual (novos IDs,
  nomes únicos e deslocamento).
- **Save/Open in Database (SQLite)**: *File → Save in Database...* / *Open from Database...*
  guarda e carrega modelos na tabela `dbd_models` de um arquivo SQLite.
- **Sincronização SQLite/MySQL** (*Database → Database Synchronisation...* / *Synchronise
  MySQL...*): cria tabelas/colunas ausentes; opções **drop extra tables** removem tabelas fora
  do modelo (com confirmação). *MySQL não validado em servidor real.*
- **Paleta Datatypes**: listar, criar, editar (nome, tipo físico, parâmetros, opções) e excluir
  tipos; as edições são persistidas no XML e usadas pelo Table Editor e pela geração SQL.
- O SQL é regenerado a cada alteração.

> **Persistência:** *Salvar modelo* grava as edições — o backend regrava as seções `TABLES`,
> `RELATIONS`, `NOTES`, `IMAGES` e `REGIONS` no XML carregado e preserva `SETTINGS`/datatypes
> e dados de plugins. Salvar **sem** editar é lossless (round-trip). Após editar, atributos
> por tabela/relação que o modelo tipado ainda não representa podem não ser preservados.

Validado com fixtures do projeto original:

| Fixture | Tabelas | Colunas | Relações | Índices |
|---|---|---|---|---|
| `order.xml` | 14 | 58 | 11 | 16 |
| `db-sql-create-test.xml` | 2 | 8 | 1 | 4 |

---

## Arquitetura

```
┌────────────────────────────── Tauri WebView ──────────────────────────────┐
│  React + TypeScript (src/)                                                 │
│    App / UI ──► IPC invoke("load_model", "save_model") ──┐                │
└───────────────────────────────────────────────────────────┼──────────────┘
                                                             ▼
┌──────────────────────────── src-tauri (Rust) ────────────────────────────┐
│  commands.rs ──► dbd-core (crates/dbd-core)                               │
│                    xml.rs   (parse/serialize do XML)                      │
│                    model.rs (modelo tipado + contagens)                   │
└───────────────────────────────────────────────────────────────────────────┘
```

```
crates/dbd-core/   domínio puro (Rust): modelo + XML; sem GUI
src-tauri/         shell Tauri (comandos IPC load_model / save_model)
src/               frontend React + TypeScript
tests/fixtures/    modelos do projeto original usados nos testes de paridade
```

O `dbd-core` **não depende de Tauri, WebKit ou GTK** — por isso `cargo test -p dbd-core`
roda em qualquer ambiente, sem as bibliotecas de sistema.

---

## Pré-requisitos

- **Rust stable** (edition 2021) e Cargo.
- **Node.js 18+** e npm.
- **Linux (para o app desktop):** `webkit2gtk-4.1`, `gtk+-3.0`, `libsoup-3.0`,
  `javascriptcoregtk-4.1` e ferramentas de build.
- **macOS:** Xcode Command Line Tools. **Windows:** WebView2 + Build Tools.

O comando completo de instalação das dependências no Linux está em
[`INSTALL-DEPS.txt`](INSTALL-DEPS.txt). Resumo (Ubuntu/Zorin/Debian):

```bash
sudo apt update
sudo apt install -y libwebkit2gtk-4.1-dev libjavascriptcoregtk-4.1-dev \
  libsoup-3.0-dev libgtk-3-dev build-essential curl wget file libxdo-dev \
  libssl-dev libayatana-appindicator3-dev librsvg2-dev pkg-config
```

Se ainda não tiver Rust:

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal
source "$HOME/.cargo/env"
```

---

## Começando (do zero)

```bash
# 1. Instale as dependências de sistema (ver INSTALL-DEPS.txt) e o Rust/Node.

# 2. Instale as dependências do frontend:
npm install

# 3. Rode os testes do núcleo Rust (não precisa das libs de GUI):
cargo test -p dbd-core

# 4. Abra o app em modo desenvolvimento:
npm run tauri dev
```

Na primeira execução, o Tauri compila o backend Rust — pode demorar alguns minutos.
Para apenas validar o frontend: `npm run build`. Para gerar instaladores:
`npm run tauri build`.

---

## Como compilar e testar

```bash
# Núcleo Rust:
cargo test -p dbd-core
cargo clippy -p dbd-core --all-targets -- -D warnings
cargo fmt

# Frontend:
npm install
npm run build        # tsc + vite build

# App desktop (precisa das libs de sistema):
npm run tauri dev
npm run tauri build            # gera os bundles (deb, rpm, AppImage no Linux)
npm run tauri build -- --bundles deb,appimage   # só alguns formatos
```

> **Binário standalone (sem servidor Vite):** compile com a feature `custom-protocol`,
> senão o app tenta `localhost:1420` e mostra "Connection refused":
>
> ```bash
> npm run build   # gera dist/
> cargo build --release --manifest-path src-tauri/Cargo.toml --features custom-protocol
> ./src-tauri/target/release/dbdrust
> ```
>
> Alternativamente, `npm run tauri build` já ativa essa feature automaticamente.

## Empacotamento

`npm run tauri build` compila em release e gera instaladores em
`src-tauri/target/release/bundle/`:

| Formato | Caminho (Linux) |
|---|---|
| Debian/Ubuntu | `bundle/deb/DBDRust_0.1.0_amd64.deb` |
| Red Hat/Fedora | `bundle/rpm/DBDRust-0.1.0-1.x86_64.rpm` |
| AppImage | `bundle/appimage/DBDRust_0.1.0_amd64.AppImage` |

```bash
sudo apt install "./src-tauri/target/release/bundle/deb/DBDRust_0.1.0_amd64.deb"
# ou
chmod +x "src-tauri/target/release/bundle/appimage/DBDRust_0.1.0_amd64.AppImage"
"src-tauri/target/release/bundle/appimage/DBDRust_0.1.0_amd64.AppImage"
```

O binário standalone fica em `src-tauri/target/release/dbdrust`.

---

## Uso

A interface segue o DBDesigner original: **menu bar** (File/Edit/Display/Database/Plugins/
Options/Windows/Help), **barra de ferramentas lateral**, paleta **DB Model** à direita e
**barra de status** embaixo.

1. `npm run tauri dev`.
2. **File → Open...** (`Ctrl+O`) e selecione um `.xml` do DBDesigner
   (ex.: `crates/dbd-core/tests/fixtures/order.xml`).
3. Na barra lateral, use **Tab** (nova tabela), **Reg** (região) e **Nota**. Arraste os
   objetos no canvas; clique numa tabela para editar colunas/índices, numa aresta para editar
   a relação.
4. Crie relações arrastando da borda direita de uma tabela até outra.
5. **Display → Columns / Table Indices / Display Relation Names** controlam o que aparece.
6. **File → Export → SQL Create Script...** (ou Drop/Optimize/Repair) abre o diálogo
   *Export SQL Script* com as opções e os botões **Copiar SQL** / **Salvar .sql**.
7. **File → Save** (`Ctrl+S`) grava no XML: sem edições é round-trip lossless; com edições,
   reescreve tabelas/relações preservando o restante do documento.
8. **Edit → Undo/Redo** (`Ctrl+Z` / `Ctrl+Shift+Z`); **Delete** remove o objeto selecionado.

---

## API do núcleo e IPC

Comandos expostos ao frontend (`src-tauri/src/commands.rs`):

| Comando | Entrada | Saída |
|---|---|---|
| `load_model` | `{ path }` | `{ summary, model, xml }` |
| `save_model` | `{ path, xml, model? }` | aplica edições (se `model`) e grava; retorna o XML |
| `generate_sql` | `{ model, options }` | script SQL |
| `save_text` | `{ path, contents }` | grava `.sql` |

Uso direto do `dbd-core` em Rust:

```rust
use dbd_core::{generate_sql, Dialect, Document, ExportOptions, Model, ModelSummary};

let xml = std::fs::read_to_string("order.xml")?;
let doc = Document::parse(&xml)?;
let model = Model::from_document(&doc);
let summary = ModelSummary::from_model(&model, &doc);

// Salvar de volta (round-trip):
let out = doc.to_xml_string();

// Gerar SQL (MySQL/MariaDB por padrão; também Dialect::Sqlite / Dialect::Postgres):
let opts = ExportOptions { dialect: Dialect::MySql, ..Default::default() };
let sql = generate_sql(&model, &opts);
```

---

## Lacunas vs. original

O inventário de funcionalidades do DBDesigner original (em `DBDesigner_original/`, com
manual, dados e exemplos) e a comparação com este port estão em
[`GAP-ANALYSIS.md`](GAP-ANALYSIS.md) — inclui backlog priorizado (regiões/notas/imagens,
opções de exibição, Standard Inserts/Table Options, undo/redo, conexões/engenharia
reversa, Query mode, plugins).

## Roteiro

- **Fase 0** — scaffold Tauri + React. ✅
- **Fase 1** — modelo de domínio + XML round-trip. ✅
- **Fase 2** — geração de SQL (MySQL/MariaDB, SQLite, PostgreSQL). ✅
- **Fase 3** — canvas de diagramas (tabelas, colunas, relações, índices). ✅
- **Fase 4** — edição de relações/índices. ✅
- **Fase 5** — refinar o diálogo *Export SQL Script* (mensagens/opções restantes).
- **Fase 6** — persistência das edições no XML + empacotamento (.deb/.rpm/AppImage). ✅

Escopo e detalhes em [`PLANO-MVP.md`](PLANO-MVP.md).

---

## Solução de problemas

- **`webkit2gtk-4.1` não encontrado / erro ao compilar o Tauri** — instale as libs do
  passo de pré-requisitos. Verifique com:
  `pkg-config --exists webkit2gtk-4.1 && echo OK`.
- **`cargo: não encontrado`** — instale o Rust (rustup) e rode `source "$HOME/.cargo/env"`.
- **Erro de linker / `cc` ausente** — instale `build-essential`.
- **`npm run tauri dev` falha no backend mas `npm run build` funciona** — faltam as
  bibliotecas de sistema (WebKit/GTK); o frontend não depende delas.
- **Testes do núcleo** (`cargo test -p dbd-core`) **não precisam de GUI** — se falharem,
  é problema de Rust/fixtures, não de GTK.

---

## Licença

GNU General Public License v3.0 (`GPL-3.0-only`). Veja [`LICENSE`](LICENSE).

As fixtures em `crates/dbd-core/tests/fixtures/` são provenientes do DBDesigner Fork
(GPLv2) e mantêm a licença do projeto original; ao redistribuir, verifique a compatibilidade
entre essas fixtures (GPLv2) e a licença GPL-3.0 do projeto.

## Créditos

- DBDesigner 4 original: fabFORCE (Mike).
- DBDesigner Fork e port Lazarus/FPC: João Paulo Schuler e colaboradores.
- Este port Rust/Tauri é uma reescrita independente guiada pelo comportamento do original.
