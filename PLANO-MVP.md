# Plano de Implementação — MVP do DBDRust (DBDesigner em Rust + Tauri)

> Reescrita do núcleo do **DBDesigner Fork** em **Rust** com interface **Tauri**.
> Este MVP cobre o **modo Design** (canvas EER) e o diálogo **Export SQL Script**
> com geração/cópia do SQL — reproduzindo o comportamento do DBDesigner original.

---

## 0. Fonte de verdade comportamental (regra do projeto)

O comportamento-alvo é **sempre** o do repositório de referência:

> https://github.com/joaopauloschuler/dbdesigner-fork

Regras de trabalho:

1. **Quando houver dúvida de comportamento, copiar o original** — não "melhorar" UX nem
   mudar rótulos, ordem de opções, mensagens ou formato do SQL sem registrar a decisão.
2. Toda divergência consciente deve ser anotada na seção [Backlog/Desvios](#12-backlog-e-desvios).
3. Cada funcionalidade só é considerada pronta quando reproduz a saída do original para os
   mesmos inputs (ver [Testes de conformidade](#10-testes-de-conformidade)).

### Arquivos de referência no repositório original

| Comportamento | Arquivo-fonte no repo original |
|---|---|
| Modelo EER (tabelas, colunas, índices, relações) | `src/EERModel.pas` |
| Geração de `CREATE TABLE` / colunas / FK / índices | `src/EERModel.pas` (`TEERTable.GetSQLCreateCode`, `GetSQLColumnCreateDefCode`, `GetSQLDropCode`) |
| Diálogo Export SQL (modos, bancos, opções, Copiar/Exportar) | `src/EERExportSQLScript.pas` |
| Carregar/salvar modelo XML | `src/EERModel.pas`, `src/EERModel_XML.pas` |
| Tipos de dados por SGBD (parâmetros, opções, sinônimos) | `bin/Data/DBDesignerFork_DatabaseInfo.ini` |
| Canvas / editores (tabela, relação, região, nota, imagem) | `src/EER.pas`, `src/EditorTable.pas`, `src/EditorRelation.pas` |
| Constantes de domínio (tipos de relação, índice, RefDef) | `src/EERModel.pas` linhas ~1155–1165 |

### Fixtures de paridade (usar nos testes)

| Fixture | Uso |
|---|---|
| `bin/Examples/order.xml` | Modelo de exemplo completo (14 tabelas, 58 colunas, 11 relações) — carregar e comparar SQL |
| `test-base/db-sql-create-test.xml` | Modelo simples com índices/FKs/comentários |
| `test-base/oracle_exported.txt` | Saída Oracle esperada (referência de formato) |
| `test-base/to_be_postgres_exported.txt` | Saída PostgreSQL esperada |
| `tests/TestSQLExport.pas` | Como o original carrega o modelo e imprime o SQL |
| `test-base/mysql-roundtrip.sh`, `tests/sqlite-roundtrip.sh` | Validação do SQL em bancos reais |

---

## 1. Objetivo

Aplicativo desktop (Linux/Windows/macOS) onde o usuário:

1. Desenha um diagrama EER (tabelas, colunas, relações, índices) num canvas.
2. Abre **Database → Export SQL Script** (equivalente ao original).
3. Escolhe **modo** (Creates/Drops/Optimize/Repair), **banco-alvo** e **opções**.
4. **Copia** o SQL para o clipboard ou **exporta** para arquivo.
5. Salva/abre o modelo em **XML no formato do DBDesigner** (compatibilidade).

---

## 2. Escopo do MVP

### Incluído (fiel ao original)

- **Modo Design** (sem Query mode).
- Canvas com pan/zoom, criar/mover/selecionar **tabelas**; colunas editáveis no nó.
- **Relações** com os 6 tipos do original (`rk_11`, `rk_1n`, `rk_1nNonId`, `rk_nm`,
  `rk_11Sub`, `rk_11NonId`) e `RefDef` (Matching/OnDelete/OnUpdate).
- **Índices** (PRIMARY, INDEX, UNIQUE, FULLTEXT) por tabela.
- **Diálogo Export SQL Script** com:
  - modos Creates / Drops / Optimize / Repair;
  - lista de bancos: `MySQL/MariaDB`, `Oracle`, `PostgreSQL`, `SQL Server`, `SQLite`
    (default **MySQL/MariaDB**);
  - checkboxes de opções (PK, índices, FK, opções de tabela, inserts padrão, comentários,
    NULL, índices portáveis, esconder NO ACTION, GO, commit, índice de FK, default antes de
    NOT NULL, auto-incremento, last change/delete);
  - botões **Copy** (clipboard) e **Export** (arquivo), com as mesmas mensagens de status.
- Geração de SQL **MySQL**, **SQLite** e **PostgreSQL** (os demais aparecem na lista, porém
  marcados como não suportados no MVP).
- Carregar/salvar modelo em **XML do DBDesigner**.

### Fora do escopo do MVP

- Engenharia reversa, conexão/execução em bancos, sincronização, Query mode.
- Regiões, notas e imagens no canvas (existem no original; ficam para depois).
- Plugins (HTML Report, WebFront, DataImporter), PDF/impressão, import ERwin.
- Geração plena para Oracle e SQL Server (ver backlog). FireBird foi removido do escopo.
- Undo/redo completo e multi-seleção avançada.

---

## 3. Stack tecnológica

| Camada | Escolha | Justificativa |
|---|---|---|
| Shell desktop | **Tauri 2.x** | Requisito do projeto; binário leve |
| Backend | **Rust** (edition 2021+) | Domínio + geração de SQL + XML |
| Frontend | **React + TypeScript** | Ecossistema para o canvas |
| Canvas | **React Flow (`@xyflow/react`)** | Tabelas = nós, relações = arestas |
| Estado UI | **Zustand** | Estado do diagrama simples e previsível |
| Serialização | `serde` + `quick-xml` | Ler/gravar o XML original; JSON interno opcional |
| Diálogos de arquivo | `tauri-plugin-dialog` | Export/Open/Save nativos |
| Clipboard | `tauri-plugin-clipboard-manager` | Botão **Copy** do original |

Alternativa ao React Flow: Svelte Flow. Recomendado React Flow pelo ecossistema de nós
customizados (tabela com colunas e handles).

---

## 4. Arquitetura

```
┌──────────────────────────────────────────────────────────┐
│                    Tauri WebView (React)                  │
│  Canvas (React Flow) │ Toolbar │ Export SQL Dialog        │
│            │              │            │                   │
│            └──── Zustand (modelo) ─────┘                   │
│                          │ invoke()                        │
└──────────────────────────┼─────────────────────────────────┘
                           ▼
┌──────────────────────────────────────────────────────────┐
│                    Backend Rust (Tauri)                    │
│  commands.rs ─► model.rs (domínio)                         │
│       │        ├─► xml.rs        (load/save formato original)│
│       │        ├─► datatypes.rs  (ini de tipos por SGBD)    │
│       │        └─► sql/{mysql,sqlite,postgres}.rs           │
└──────────────────────────────────────────────────────────┘
```

**Fonte da verdade** do modelo: Rust. A UI mantém uma cópia de trabalho (Zustand) e chama o
Rust para gerar SQL e persistir. Os tipos são espelhados Rust ↔ TS (idealmente gerados com
`ts-rs`).

---

## 5. Modelo de dados (compatível com o XML original)

O modelo interno espelha os elementos/atributos do `<DBMODEL Version="4.0">` do original,
para permitir **carregar `order.xml`** sem perda. Campos em JSON interno, mas mapeados 1:1.

### Constantes de domínio (copiadas do original, `EERModel.pas`)

```rust
// Tipos de relação
pub const RK_11: i32 = 0;         // 1:1
pub const RK_1N: i32 = 1;         // 1:n
pub const RK_1N_NONID: i32 = 2;   // 1:n não-identificadora
pub const RK_NM: i32 = 3;         // n:m
pub const RK_11_SUB: i32 = 4;     // 1:1 subtipo
pub const RK_11_NONID: i32 = 5;   // 1:1 não-identificadora

// Tipos de índice
pub const IK_PRIMARY: i32 = 0;
pub const IK_INDEX: i32 = 1;
pub const IK_UNIQUE: i32 = 2;
pub const IK_FULLTEXT: i32 = 3;

// RefDef OnDelete/OnUpdate
pub const ACTION_RESTRICT: i32 = 0;
pub const ACTION_CASCADE: i32 = 1;
pub const ACTION_SET_NULL: i32 = 2;
pub const ACTION_NO_ACTION: i32 = 3;
pub const ACTION_SET_DEFAULT: i32 = 4;
```

### Structs

```rust
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Model {
    pub settings: GlobalSettings,      // <SETTINGS><GLOBALSETTINGS .../>
    pub datatypes: Vec<Datatype>,      // <DATATYPES>
    pub tables: Vec<Table>,            // <TABLE>
    pub relations: Vec<Relation>,      // <RELATION>
    pub indices: Vec<Index>,           // <INDEX>
    // notes/images/regions: pós-MVP (preservar ao carregar/salvar)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GlobalSettings {
    pub model_name: String,
    pub database_type: String,         // "MySQL", "SQLite"...
    pub db_quote_character: String,    // default '`'
    pub zoom_factor: f64,
    pub x_pos: f64,
    pub y_pos: f64,
    pub canvas_width: i32,             // 4096
    pub canvas_height: i32,            // 2842
    pub create_sql_for_linked_objects: bool,
    // ... demais atributos preservados (round-trip)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Table {
    pub id: i32,
    pub tablename: String,
    pub x_pos: f64,
    pub y_pos: f64,
    pub table_type: i32,
    pub temporary: bool,
    pub comments: String,
    pub collapsed: bool,
    pub is_linked_object: bool,
    pub columns: Vec<Column>,
    pub indices: Vec<IndexRef>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Column {
    pub id: i32,
    pub colname: String,
    pub pos: i32,
    pub id_datatype: i32,              // referência a <DATATYPE ID>
    pub datatype_params: String,       // ex.: "(10,2)"
    pub width: i32,
    pub prec: i32,
    pub primary_key: bool,
    pub not_null: bool,
    pub auto_inc: bool,
    pub is_foreign_key: bool,
    pub default_value: String,
    pub comments: String,
    pub option_selected: Vec<bool>,    // ex.: [UNSIGNED, ZEROFILL]
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Relation {
    pub id: i32,
    pub relation_name: String,
    pub kind: i32,                     // RK_*
    pub src_table: i32,                // tabela de origem (referenciada)
    pub dest_table: i32,               // tabela de destino (FK)
    pub fk_fields: Vec<(String, String)>, // Src=Dest
    pub create_ref_def: bool,
    pub matching: i32,
    pub on_delete: i32,
    pub on_update: i32,
    pub invisible: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Index {
    pub id: i32,
    pub index_name: String,
    pub index_kind: i32,               // IK_*
    pub columns: Vec<IndexColumn>,     // idColumn + LengthParam
    pub fk_ref_def_obj_id: i32,
}
```

### Tipos de dados

- Origem: definições `<DATATYPE>` do próprio modelo XML **e/ou** o ini
  `DBDesignerFork_DatabaseInfo.ini` (grupos por SGBD, `ParamCount`, `OptionCount`,
  `SynonymGroup`, `PhysicalTypeName`).
- Para o SQL, vale o `PhysicalTypeName` (se houver) senão `TypeName`; parâmetros vêm de
  `DatatypeParams`; opções (`UNSIGNED`, `ZEROFILL`) só para MySQL.
- MVP: embarcar uma cópia convertida do ini e ler também os `<DATATYPE>` do modelo carregado.

---

## 6. Funcionalidades detalhadas (comportamento do original)

### 6.1 Canvas (modo Design)

- `ReactFlow` com `Background`, `Controls`, pan/zoom nativos.
- Nó `TableNode`: cabeçalho com `Tablename` (edição inline) e linhas de coluna com nome,
  tipo e marcadores (PK, FK, NN, AI).
- Ferramenta "New Table" entra em modo de posicionamento: preview no cursor e criação no
  ponto clicado (canto superior esquerdo), nome único.
- `onNodeDragStop` grava `XPos/YPos` no modelo.
- Relações exibidas como arestas com cardinalidade (1/N), criadas arrastando de uma coluna
  para outra tabela.

### 6.2 Tabelas e colunas (como o Table Editor)

- Incluir/remover/reordenar colunas; editar `ColName`, tipo (`idDatatype` + parâmetros),
  `PrimaryKey`, `NotNull`, `AutoInc`, `DefaultValue`, `Comments`, opções do tipo.
- **Duplo clique** na tabela abre o Table Editor em modal (abas Columns/Indices/Options),
  movível pela barra de título dentro da janela, mantendo o fluxo do original. Teclado: `Enter` no nome da tabela foca a primeira coluna;
  `Enter`/setas percorrem as colunas; `Enter` no nome pula para o `Type` da linha;
  `Page Down` adiciona coluna; `Esc` fecha. O tipo é
  um autocomplete (mouse/teclado) que ao ser escolhido abre `TIPO()` para tipos com
  parâmetros; `Enter` confirma e avança para a próxima coluna (na última, adiciona uma nova
  coluna já com o nome selecionado).
- Painel de propriedades para a tabela: `TableType`, `Temporary`, `Comments`.
- Regras herdadas do original:
  - `AutoInc` + MySQL → `AUTO_INCREMENT`; SQL Server → `IDENTITY`; PostgreSQL → `SERIAL`;
    SQLite → só em PK `INTEGER` de coluna única (`INTEGER PRIMARY KEY AUTOINCREMENT`).
  - Comentários de coluna → `COMMENT '...'` (MySQL) / `COMMENT ON COLUMN` (Oracle/Postgres).

### 6.3 Relações

- Escolher a ferramenta de relação, clicar na tabela origem e depois na tabela destino
  (além do arrasto pelas alças); escolher `Kind` e preencher `FKFields` (Src=Dest). A 1:N da
  toolbar é não-identificadora (FK, não PK). A coluna FK de
  destino é criada automaticamente como no original (`TableNameInRefs`, `FKPrefix`,
  `FKPostfix`, `_2` para auto-relacionamento, PK em relações identificadoras); o índice
  `Tabela_FKIndexN` é criado/atualizado conforme `CreateRefDef`/`CreateFKRefDefIndex`.
- `RefDef` editável: `Matching`, `OnDelete`, `OnUpdate` (mapa 0=RESTRICT … 4=SET DEFAULT).
- `CreateRefDef` liga/desliga a emissão da FK no SQL.
- `n:m` (RK_NM): criar tabela de junção com as duas FKs (como o original em
  `NewRelation`), ou representar pelas duas relações 1:n — decidir na Fase 3 mantendo o
  resultado SQL equivalente.

### 6.4 Diálogo "Export SQL Script" (requisito central)

Reproduz `EERExportSQLScript.pas`:

**Modos (`ScriptMode`)**
- `0` Creates → `CREATE TABLE` (+ DROP antes, se marcado)
- `1` Drops → `DROP TABLE` (ordem reversa)
- `2` Optimize → `OPTIMIZE TABLE nome;` (MySQL)
- `3` Repair → `REPAIR TABLE nome;` (MySQL)

**Banco-alvo (`CBTargetDataBase`)**, lista do MVP (FireBird removido):
`MySQL/MariaDB`, `Oracle`, `PostgreSQL`, `SQL Server`, `SQLite` — default `MySQL/MariaDB`.
No MVP, MySQL/MariaDB, SQLite e PostgreSQL geram; Oracle e SQL Server ficam visíveis e
desabilitados com aviso (no original o rótulo era "My SQL"; internamente o identificador
continua `My SQL`/`MySQL`).

**Opções (checkboxes, como no original)**
- PK, índices, FK, opções de tabela, inserts padrão, comentários, NULL (MySQL),
  índices portáveis (MySQL), esconder `ON DELETE/UPDATE NO ACTION`, `GO` (SQL Server),
  `commit;` (Oracle/PostgreSQL), índice de FK (Oracle), `DEFAULT` antes de
  `NOT NULL` (Oracle/PostgreSQL), auto-incremento (generator/sequence), last change,
  last delete.

**Montagem do script (ordem idêntica)**
1. Tabelas obtidas (todas ou por região — MVP: todas).
2. Remove objetos linkados se `CreateSQLforLinkedObjects` desligado.
3. Ordena **alfabeticamente**; se "físico" marcado, reordena por dependência de FK.
4. Se Drops, **inverte** a lista.
5. Emite DROP (se marcado), depois CREATE por tabela.
6. MySQL: `DropIfExists = true`; demais: `false`.
7. Quebras de linha CRLF por padrão; opção "Linux style" (LF).

**Botões**
- **Copy** → `Clipboard.AsText := GetSQLScript`, com a mesma mensagem de status
  ("SQL Creates copied to Clipboard.", etc.).
- **Export** → diálogo de salvar + gravação do arquivo, com a mensagem de status
  correspondente.

No Rust, `generate_sql(model, options) -> String` é puro e testável; o botão Copy é o
comando Tauri `copy_sql` (ou `navigator.clipboard` no frontend).

### 6.5 Regras de geração de SQL (portadas de `GetSQLColumnCreateDefCode` / `GetSQLCreateCode`)

- **Aspas**: se `EncloseNames`, envolver nomes com `DBQuoteCharacter` (default `` ` ``).
- **Coluna**: `nome tipo[params] [opções MySQL] [DEFAULT ...] [NOT NULL|NULL] [auto-inc] [COMMENT]`,
  respeitando `DefaultBeforeNotNull`.
- **`NULL`**: emitido salvo em MySQL quando "NULL" desmarcado (ou `HideNullField`).
- **FK**: `FOREIGN KEY rel(...) REFERENCES tabela(...)` + `ON DELETE/UPDATE <ação>`
  (mapa 0–4). SQLite usa `CONSTRAINT "rel" FOREIGN KEY(...)`. Nome pode ser omitido
  (`DoNotUseRelNameInRefDef`).
- **Índices**: `CREATE [UNIQUE|FULLTEXT] INDEX ...`; PRIMARY via `PRIMARY KEY(...)`;
  versão "portável" e índice de FK conforme opções.
- **Comentários de tabela**: bloco `-- ----` antes do CREATE; de coluna conforme SGBD.
- **Tabela**: `CREATE [TEMPORARY] TABLE ...` + opções de engine (MySQL).
- **Drop**: `DROP TABLE [IF EXISTS] nome;` (IF EXISTS só MySQL).

### 6.6 Persistência

- **Abrir/Salvar `.xml`** no formato `<DBMODEL Version="4.0">` (mesmos elementos/atributos).
- Preservar atributos não editados (round-trip sem perda), inclusive de notas/imagens/etc.
- JSON interno é detalhe de implementação; o formato de intercâmbio é o XML do original.

---

## 7. Estrutura de diretórios

```
DBDRust/
├── PLANO-MVP.md
├── package.json
├── src/                      # React
│   ├── main.tsx
│   ├── types/model.ts        # espelho dos structs Rust
│   ├── state/useModelStore.ts
│   ├── lib/tauri.ts
│   └── components/
│       ├── Toolbar.tsx
│       ├── Canvas.tsx
│       ├── TableNode.tsx
│       ├── RelationEdge.tsx
│       ├── TableProperties.tsx
│       ├── RelationProperties.tsx
│       └── ExportSqlDialog.tsx   # reproduz EERExportSQLScript
└── src-tauri/
    ├── Cargo.toml
    ├── tauri.conf.json
    └── src/
        ├── main.rs
        ├── commands.rs
        ├── model.rs
        ├── xml.rs               # load/save <DBMODEL>
        ├── datatypes.rs         # ini de tipos
        └── sql/
            ├── mod.rs           # GetSQLScript equivalente
            ├── mysql.rs
            ├── sqlite.rs
            └── postgres.rs
```

---

## 8. Comandos Tauri (API IPC)

| Comando | Entrada | Saída | Equivalente original |
|---|---|---|---|
| `generate_sql` | `{ model, options }` | `String` | `TEERExportSQLScriptFrom.GetSQLScript` |
| `copy_sql` | `{ sql }` | `Result<()>` | `CopyBtnClick` |
| `export_sql` | `{ path, sql }` | `Result<()>` | `ExportBtnClick` |
| `load_model` | `{ path }` | `Model` | carregar XML |
| `save_model` | `{ path, model }` | `Result<()>` | salvar XML |

---

## 9. Fases / marcos

### Fase 0 — Scaffolding (2–3 dias) ✅
- `create-tauri-app` (React+TS), plugins `dialog` e `clipboard-manager`.
- **Aceite:** app abre e executa comando Rust.

### Fase 1 — Domínio + leitura/gravação XML (1,5–2 semanas) ✅
- `model.rs` + `xml.rs` lendo `bin/Examples/order.xml` e `test-base/db-sql-create-test.xml`.
- Round-trip XML sem perda de atributos conhecidos.
- **Aceite:** carregar `order.xml` (14 tabelas, 58 colunas, 11 relações, 16 índices) e salvar
  XML equivalente (round-trip sem perda).

### Fase 2 — Geração de SQL fiel (1,5–2 semanas) ✅
- `GetSQLCreateCode`/`GetSQLColumnCreateDefCode`/`GetSQLDropCode` em Rust para MySQL,
  SQLite e PostgreSQL; modos Creates/Drops.
- Comparar com `oracle_exported.txt`/`to_be_postgres_exported.txt` (formato) e validar com
  `mysql-roundtrip.sh`/`sqlite-roundtrip.sh`.
- **Aceite:** `generate_sql(order.xml, Creates/MySQL)` gera SQL que carrega no MySQL 8.

### Fase 3 — Canvas tabelas/colunas (1,5–2 semanas) ✅
- React Flow, `TableNode`, store Zustand, criar/mover/editar/remover.
- **Aceite:** montar 2 tabelas/colunas e o SQL refletir o canvas.

### Fase 4 — Relações e índices (1–1,5 semana) ✅
- 6 tipos de `Kind`, `RefDef`, `FKFields`, índices; arestas e painéis.
- **Aceite:** FK/índices aparecem corretamente no SQL.

### Fase 5 — Diálogo Export SQL + Copy/Export (1 semana) ✅
- Reproduzir modos, lista de bancos, checkboxes, ordenação, mensagens de status.
- **Aceite:** copiar SQL e colar em cliente MySQL/SQLite sem erro.

### Fase 6 — Persistência + empacotamento (3–5 dias) ✅
- Abrir/Salvar `.xml`, atalhos (Ctrl+S, Ctrl+C), `tauri build`.
- **Aceite:** fechar/reabrir mantém o diagrama; instalador roda em máquina limpa.

**Total estimado (1 dev): ~7–9 semanas.**

---

## 10. Testes de conformidade

- **Paridade XML**: carregar `order.xml` e `db-sql-create-test.xml`; salvar e recarregar sem
  perda; comparar contagens e atributos.
- **Paridade SQL**: para cada fixture e conjunto de opções, comparar o SQL gerado pelo Rust
  com a referência do original (`oracle_exported.txt`, `to_be_postgres_exported.txt` e, para
  MySQL/SQLite, com a saída do binário original compilado no Lazarus).
- **Round-trip real**: `mysql-roundtrip.sh` (MySQL 8) e `sqlite-roundtrip.sh` (SQLite 3).
- **Frontend**: Vitest para o store (criar tabela/coluna/relação/índice).
- **E2E (opcional)**: Playwright via `tauri-driver` no fluxo "criar tabela → Export → Copy".

---

## 11. Riscos e mitigação

| Risco | Impacto | Mitigação |
|---|---|---|
| Divergir do SQL do original | Alto | Fixtures de paridade + testes por SGBD |
| XML com atributos desconhecidos | Médio | Preservar `serde(flatten)`/mapa de extras no round-trip |
| Escopo inflar (reverse, Query mode) | Alto | Congelar escopo do MVP |
| Canvas subestimado (relações/índices) | Alto | React Flow desde o início; n:m via tabela de junção |
| 6 SGBDs no diálogo | Médio | MVP gera 3; demais desabilitados e documentados |
| Tipos Rust ↔ TS divergirem | Médio | Fonte única + geração (`ts-rs`) |

---

## 12. Backlog e desvios

**Backlog pós-MVP (ordem sugerida)**
1. Geração Oracle e SQL Server (com triggers/sequences do original).
2. Regiões, notas, imagens no canvas (preservadas no XML desde a Fase 1).
3. Engenharia reversa SQLite/MySQL; Query mode + result grid.
4. Undo/redo e multi-seleção.
5. Import ERwin, exportação PDF/imagem, plugins.

**Desvios conscientes (registrar aqui cada um)**
- **Plugin Demo** removido do escopo (não será implementado).
- **Internacionalização** removida do escopo; a interface é apenas **en-US**.
- **Export SQL como painel, não diálogo modal:** o original abre um formulário; aqui é um
  painel com as mesmas opções/modos/bancos e botões Copiar/Salvar.
- **Persistência (implementada):** salvar aplica o `Model` editado reescrevendo apenas
  `TABLES`/`RELATIONS` no XML carregado (preserva settings, datatypes, notas, imagens e
  plugins). Salvar sem editar é lossless. Após editar, atributos legados por tabela ainda não
  modelados (Standard Inserts, Table Options) não são preservados.
- **FireBird removido** do escopo; lista de bancos do MVP: MySQL/MariaDB (default), Oracle,
  PostgreSQL, SQL Server, SQLite. Oracle/SQL Server só na UI, sem geração no MVP.
- **Índices não-PK em SQLite/PostgreSQL** saem como `CREATE INDEX` separado. O original
  emite `INDEX ...` inline dentro do `CREATE TABLE`, o que é inválido nesses SGBDs.
- **Standard Inserts** (`Output Standard Inserts`) ainda não implementados.
- **Table prefixes, regiões e comentários não-MySQL** (Oracle/Postgres `COMMENT ON`) não
  implementados no MVP.
- **Triggers/generators** de auto-incremento, last change/last delete e `IndiceFK`
  (índice de FK para Oracle) ficam para o backlog.
- `Shift` de normalização: saída com espaçamento próprio (válida), não byte-a-byte igual
  ao original; a paridade é avaliada por estrutura/SQL válido nas fixtures.

---

## 13. Próximos passos

1. Aprovar stack (React Flow).
2. Fase 0: scaffold Tauri + React.
3. Fase 1: carregar `order.xml` e salvar de volta (paridade XML) — entregável verificável
   antes de qualquer UI.
4. Fase 2: `generate_sql` com paridade contra as fixtures do repositório original.
