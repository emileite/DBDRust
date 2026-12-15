# Análise de Lacunas — DBDesigner original vs. port Rust

Comparação entre o **DBDesigner original** (em `DBDesigner_original/`, binário Windows +
documentação + dados + exemplos) e o port **DBDRust** deste repositório.

> Fontes usadas: `DBDesigner_original/Doc/*.html` (manual oficial), `Data/*.ini`
> (tipos, settings, traduções), `Examples/*.xml` (modelos) e o código-fonte do
> DBDesigner Fork (https://github.com/joaopauloschuler/dbdesigner-fork).
> As lacunas abaixo servem de backlog priorizado.

---

## 1. Inventário de funcionalidades do original

### Interface e modos
- Menus principais: **File, Edit, Display, Database, Plugins, Options, Windows, Help**.
- Paletas: Toolbar, Tools, Navigator & Info, Datatypes, DB-Model, Statusbar.
- **Modos**: Design e Query (`Ctrl+Tab`).
- Multi-documentos (várias janelas de modelo), cascata/lado a lado.
- Estilos de janela, paletas dock/undock, posições, marcadores de posição.
- Zoom (trackbar, atalhos, status bar), grelha de posição, grelha de páginas.

### Design (modelagem)
- Criar/mover/selecionar/excluir tabelas com posicionamento por clique e preview no cursor;
  nome `table_XX`; editor de tabela.
- Colunas: nome, datatype (arrastar da paleta), parâmetros, NOT NULL, opções do tipo,
  auto-increment, default, comentário, reordenar.
- PK (ícone de chave; PRIMARY automático e não removível).
- Índices: adicionar/remover, tipo (INDEX/UNIQUE/FULLTEXT), colunas por drag'n'drop.
- Relações: 1:1, 1:n, 1:n non-identifying, n:m (identifying/non-identifying/subtipo),
  editor de relação (kind, FK fields, RefDef, optional ends, invisível, comentários).
- Regiões (cores, sobreposição de settings das tabelas), Notas, Imagens (PNG/BMP).
- Tabela: Table Prefix (MySQL db), Table Type (MyISAM/InnoDB/...), is n:m, Table Options,
  Advanced Table Options, Standard Inserts, comentários.
- Datatype palette: comuns/todos, tipo definido pelo usuário, editor de datatype,
  "Replace Datatypes in Tables", "Reinitialise Datatypes", substituição por SGBD.
- Undo/Redo (limite configurável), Copiar/Cortar/Colar (XML no clipboard), Select All,
  Delete, Add/Link Model.

### Exibição (Display)
- Notação: EER, EER [1,n], Traditional (Erwin).
- Colunas: Entity / Primary Key / Attribute / Physical Schema; mostrar FKs.
- Mostrar índices, nomes de relações, grelha de páginas.

### Exportação SQL (File → Export)
- Create script, Drop script, Optimize, Repair (MySQL).
- Opções: selecionar tabelas, ordem por FK, PK, índices, FK, table options, standard
  inserts, comentários, NULL (MySQL), índices portáveis (MySQL), esconder NO ACTION,
  GO (SQL Server), commit (Oracle/PostgreSQL), índice de FK (Oracle), DEFAULT antes de
  NOT NULL, generators/sequences, last change/last delete.
- Bancos: MySQL, Oracle, PostgreSQL, SQL Server, SQLite, FireBird (no fork).
- Salvar script em arquivo; copiar para clipboard.

### Banco de dados
- Gerenciador de conexões (hosts, bancos, drivers MySQL/Oracle/ODBC/SQLite/MSSQL).
- Criar/apagar banco; conectar como usuário.
- **Sincronização** modelo ↔ banco (options: ignorar tabelas, standard inserts, comparação).
- **Engenharia reversa** (selecionar tabelas, layout em grelha, criar relações automáticas,
  substituição de datatypes, criar standard inserts).
- Salvar/abrir modelo no próprio banco.

### Query mode
- Query builder por drag'n'drop (SELECT/JOIN/WHERE/GROUP BY/HAVING/ORDER BY/SET/FROM).
- SQL Command Editor, histórico/persistência de comandos, execução (F9).
- Data grid editável, Apply Changes (INSERT/UPDATE/DELETE), BLOB editor.
- Exportar registros / imprimir para PDF; copiar SQL formatado para ASP/Delphi/PHP.

### Plugins e extras
- Plugins: HTML Report, DataImporter (CSV), SimpleWebFront (PHP), Demo.
- Exportar modelo como imagem (PNG/JPEG/BMP), copiar como imagem.
- Impressão, Page & Printer Setup, exportação PDF embutida.
- Internacionalização via arquivos de tradução.
- Recent files, settings, posições de janela, dicas de inicialização.

---

## 2. Estado atual do port Rust

| Área | Estado | Observação |
|---|---|---|
| Modelo XML (load/save, round-trip) | OK | Preserva settings/datatypes/notas/imagens/plugins; `bookshop.xml` e `order.xml` cobertos por testes |
| Persistência de edições | OK | `apply_model` reescreve só `TABLES`/`RELATIONS` |
| Canvas: tabelas/colunas | OK | criar/mover/excluir, tipos, PK/NN/AI/default/comentário |
| Relações | OK | criar por arrasto, kind, FK fields, matching, optional start/end, ações, comentários, invisível, excluir |
| Índices | OK | INDEX/UNIQUE/FULLTEXT + colunas |
| Geração de SQL | OK | MySQL/MariaDB, SQLite, PostgreSQL; Creates/Drops/Optimize/Repair; opções principais; ordernar por FK; copiar/salvar |
| Empacotamento | OK | `.deb`, `.rpm`, `.AppImage` |
| Opções de exibição | OK | níveis de coluna, índices, nomes, grelha de páginas e notação (EER, EER [1,n], Traditional/Crow's Foot) |
| Mostrar índices/nomes de relações no canvas | OK | toggles no canvas |
| Notas / Imagens no canvas | OK | render, mover, editar, adicionar/substituir imagem por arquivo, excluir e persistir |
| Regiões no canvas | OK | render/mover/editar/excluir/persistir; overwrite de TableType/Prefix aplicado na geração SQL |
| Standard Inserts / Table Type | OK | editor + opção de SQL (parse/serialize/export) |
| Table Prefix / is n:m | OK | editor + prefixo aplicado no SQL (com override de região) |
| Table Options / Advanced | OK | textarea Key=Value + mapeamento MySQL no SQL |
| Undo/Redo, atalhos, excluir | OK | Ctrl+Z/Shift+Z/Y, Ctrl+S/O, Delete |
| Copiar/cortar/colar | OK | objeto único ou múltiplo (seleção) via clipboard JSON (Ctrl+C/X/V) |
| Ferramentas de relação na toolbar | OK | 1:1, 1:n, n:m definem o tipo da nova relação |
| Multi-seleção / Select All | OK | Shift/Ctrl+clique no canvas; Ctrl+A |
| Paleta DB Model / Datatypes | OK | listar/criar/editar/excluir datatypes; paleta DB Model |
| Paleta Navigator / Info | OK | painel de info (contagens/seleção) + minimap/zoom no canvas |
| Engenharia reversa SQLite | OK | via PRAGMA (tabelas, colunas, PK, FK, índices) |
| Sincronização SQLite | Parcial | cria tabelas/colunas e opção de dropar tabelas extras; sem alterar colunas/tipos |
| Engenharia reversa MySQL | OK (validado) | via information_schema; teste de integração MySQL 8 no CI |
| Query mode MySQL | OK (validado) | conexão por URL, execução e grid (teste de integração) |
| Sync MySQL | OK (validado) | aditivo + drop opcional via information_schema |
| Gerenciador de conexões | OK | salvas em connections.json (SQLite/MySQL); usar/excluir |
| ODBC | OK (validado em CI) | reverse (tabelas/colunas) + query via PostgreSQL ODBC; FKs best-effort conforme driver |
| Query mode (SQLite/MySQL) | OK | editor, execução, grid, DML, comandos/histórico, builder, BLOB viewer/save/edit (SQLite via rowid); validado em SQLite e MySQL 8 |
| Exportar imagem (PNG) | OK | File → Save Model as Image... (view atual) |
| Export PDF / Print | OK | PNG em PDF A4; Print via window.print |
| Plugin HTML Report | OK | gera relatório HTML (tabelas/colunas/índices/relações) |
| Plugin DataImporter | OK | CSV → Standard Inserts |
| Plugin SimpleWebFront | OK | gera front-end PHP simples |
| Plugin Demo | Fora do escopo | não será implementado |
| Multi-documentos (abas) | OK | abrir vários modelos, alternar/fechar abas |
| Add/Link Model | OK | mescla modelo com novos IDs e offset |
| Save in DB (SQLite) | OK | File → Open/Save in Database (tabela dbd_models) |
| Dialetos Oracle / SQL Server | OK (básico) | CREATE TABLE, PK, FK, índices separados, identity; sem triggers/sequences |
| FireBird | Fora do escopo | removido do MVP |

Testes atuais: 38 (roundtrip, sql, serialize, reverse, query, sync, html_report, data_import, simple_web_front, db_storage, mysql e odbc em CI) cobrindo `order.xml` (14/58/11/16/3/2/36),
`db-sql-create-test.xml` (2/8/1/4) e `bookshop.xml` (10/51/12/22/0/0/43).

---

## 3. Lacunas priorizadas (sugestão de roadmap)

### P1 — completar o núcleo de modelagem
1. **Notas, imagens e regiões no canvas** (feito: render/mover/editar/excluir/persistir,
   inclusive adicionar/substituir imagem por arquivo).
2. **Opções de exibição**: níveis de coluna, índices/nomes, grelha de páginas e notação
   (EER, EER [1,n], Traditional/Crow's Foot) feitos.
3. **Table Editor completo**: Standard Inserts, Table Type, Table Prefix, is n:m, override de
   região no SQL e Table Options/Advanced feitos; aberto por **duplo clique** em modal, com
   navegação por teclado (`Enter`, setas, `Page Down`, `Esc`) e **autocomplete de tipo**
   (busca, mouse/teclado, parâmetros `INT(10)`/`VARCHAR(250)` automáticos).
4. **Undo/redo**, atalhos, copiar/cortar/colar e multi-seleção/Select All feitos.
5. **Atalhos** principais: `Ctrl+S/O`, `Ctrl+Z`, `Ctrl+Shift+Z`/`Ctrl+Y`, `Delete` (feito).

**P1 concluído.**

### P2 — banco de dados
6. **Engenharia reversa SQLite e MySQL** (validada), **gerenciador de conexões** e **ODBC**
   (reverse/query validados em CI via PostgreSQL ODBC) feitos.
7. **Sincronização SQLite e MySQL** (aditiva + drop opcional, validada) feitas; faltam
   alterações de colunas/tipos.
8. **Query mode SQLite/MySQL** (editor + grid + DML + comandos/histórico + builder + BLOB
   viewer/save/edit) feitos e validados.

### P3 — extras

**P3 concluído no escopo definido** (Demo e i18n removidos do escopo).
9. Plugins HTML Report, DataImporter e SimpleWebFront feitos. (Plugin Demo fora do escopo.)
10. Exportar modelo como imagem (PNG) e PDF/impressão feitos.
11. Multi-documentos (abas), Add/Link Model e Save in DB (SQLite) feitos.
12. Dialetos Oracle/SQL Server (básico) feitos. (Internacionalização fora do escopo; UI em en-US.)

---

## 4. Podemos usar o REA para analisar o original?

**Sim, é possível — com ressalvas e provavelmente não é necessário para a maior parte.**

O [REA (Reverse Engineer Anything)](https://github.com/morluto/rea) conecta um agente a
ferramentas de engenharia reversa (desmontagem/decompilação de binários, apps JS/Electron,
.NET, Android, sites) via MCP/CLI. Para o `DBDesigner4.exe` (PE32, Delphi/CLX + Qt):

- **Requisitos**: `npx rea-agents setup` (integração com o agente), um provedor de
  análise nativa — Ghidra (grátis), IDA Pro, Hopper ou Kuna — e autorização de uso sobre o
  software. Em Linux, Ghidra é a opção viável; o alvo é 32-bit Windows PE.
- **O que o REA ajuda**: comportamentos que **não estão** na documentação/fonte, por
  exemplo layout exato de menus, granularidade do undo, algoritmo de auto-layout na
  engenharia reversa, curvas das relações, detalhes de sincronização.
- **Por que não é o melhor caminho aqui**: o **código-fonte completo** do DBDesigner Fork
  está público (Delphi/FPC) e o manual oficial está em `DBDesigner_original/Doc`. Isso é
  muito mais rápido e confiável para paridade de comportamento do que decompilar o
  binário. O REA seria um complemento para casos pontuais "só no binário".

**Recomendação:** fazer o backlog acima baseado em **fonte + documentação** (sem REA). Se
surgir uma dúvida específica que só o binário responde, então configurar o REA com Ghidra
e investigar aquele ponto. Observação legal: REA deve ser usado apenas em software que você
possui/tem autorização para analisar.

### Se decidir usar o REA
1. Instalar Node.js (já temos) e rodar `npx rea-agents setup` em uma pasta fora do projeto.
2. Registrar o MCP no agente (opencode suporta MCP; o instalador tem agentes suportados —
   pode ser necessário registro manual).
3. Configurar o provedor nativo (Ghidra) e apontar para `DBDesigner_original/DBDesigner4.exe`.
4. Investigar uma pergunta por vez (ex.: "como a sincronização decide ALTER vs CREATE?").

---

## 5. Próximos passos concretos

- Fixture `bookshop.xml` adicionada e coberta por teste (feito).
- Atacar **P1.1 (regiões/notas/imagens)** ou **P1.3 (Standard Inserts/Table Options)**,
  que são as lacunas mais visíveis para paridade de modelagem.
- Manter `PLANO-MVP.md` §12 atualizado a cada divergência.
