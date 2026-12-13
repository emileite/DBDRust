import type {
  Column,
  Datatype,
  Index,
  Model,
  ModelImage,
  ModelSummary,
  Note,
  QueryCommand,
  Region,
  Relation,
  Table,
} from "../types/model";

function clone(model: Model): Model {
  return structuredClone(model);
}

export function nextId(model: Model): number {
  let max = 0;
  for (const t of model.tables) {
    max = Math.max(max, t.id);
    for (const c of t.columns) max = Math.max(max, c.id);
    for (const i of t.indices) max = Math.max(max, i.id);
  }
  for (const r of model.relations) max = Math.max(max, r.id);
  for (const d of model.datatypes) max = Math.max(max, d.id);
  for (const n of model.notes ?? []) max = Math.max(max, n.id);
  for (const i of model.images ?? []) max = Math.max(max, i.id);
  for (const r of model.regions ?? []) max = Math.max(max, r.id);
  return max + 1;
}

function integerDatatypeId(model: Model): number {
  const preferred = ["INTEGER", "INT", "BIGINT", "MEDIUMINT", "SMALLINT"];
  for (const name of preferred) {
    const dt = model.datatypes.find(
      (d) => (d.physical_type_name || d.type_name).toUpperCase() === name,
    );
    if (dt) return dt.id;
  }
  return model.datatypes[0]?.id ?? 0;
}

function uniqueTableName(model: Model): string {
  const used = new Set(model.tables.map((t) => t.name.toLowerCase()));
  let n = 1;
  while (used.has(`table_${n}`)) n += 1;
  return `Table_${n}`;
}

/** Rebuilds the PRIMARY index from the columns flagged as primary keys. */
function syncPrimaryIndex(table: Table, allocId: () => number): void {
  const pkIds = table.columns.filter((c) => c.primary_key).map((c) => c.id);
  const existing = table.indices.find((i) => i.kind === 0);

  if (pkIds.length === 0) {
    table.indices = table.indices.filter((i) => i.kind !== 0);
    return;
  }

  const columns = pkIds.map((id) => ({ id_column: id, length_param: 0 }));
  if (existing) {
    existing.columns = columns;
    existing.name = "PRIMARY";
  } else {
    table.indices.push({
      id: allocId(),
      name: "PRIMARY",
      kind: 0,
      fk_ref_def_obj_id: -1,
      columns,
    });
  }
}

function reindexColumns(table: Table): void {
  table.columns.forEach((column, index) => {
    column.pos = index;
  });
}

function datatypeDefaults(model: Model, datatypeId: number): boolean[] {
  const datatype = model.datatypes.find((dt) => dt.id === datatypeId);
  return datatype ? [...datatype.option_defaults] : [];
}

function isIdentifyingKind(kind: number): boolean {
  return kind === 0 || kind === 1 || kind === 4;
}

function fkColumnName(
  settings: Model["settings"],
  src: Table,
  dest: Table,
  sourceColumn: Column,
): string {
  const prefix = settings.fk_prefix ?? "";
  const postfix = settings.fk_postfix ?? "";
  let mapped: string;
  if (settings.table_name_in_refs) {
    const tablePrefix = `${src.name}_`;
    mapped = sourceColumn.name.startsWith(tablePrefix)
      ? sourceColumn.name
      : `${tablePrefix}${prefix}${sourceColumn.name}${postfix}`;
  } else {
    mapped = `${prefix}${sourceColumn.name}${postfix}`;
  }
  if (src.id === dest.id && mapped === sourceColumn.name) {
    mapped = `${mapped}_2`;
  }
  return mapped;
}

/**
 * Mirrors DBDesigner `CheckAllRelations`: keeps FK columns and their FK
 * definition indexes in sync with the relation PK -> FK mappings.
 */
function checkRelations(model: Model): Model {
  const next = structuredClone(model);
  const allocId = () => nextId(next);
  const settings = next.settings;

  for (const relation of next.relations) {
    if (relation.kind === 3) continue;
    const src = next.tables.find((t) => t.id === relation.src_table);
    const dest = next.tables.find((t) => t.id === relation.dest_table);
    if (!src || !dest) continue;

    const pkColumns = src.columns.filter((column) => column.primary_key);
    const pkNames = new Set(pkColumns.map((column) => column.name.toLowerCase()));
    const kept = relation.fk_fields.filter(([srcName]) =>
      pkNames.has(srcName.toLowerCase()),
    );
    const mapped = new Set(kept.map(([srcName]) => srcName.toLowerCase()));
    for (const pkColumn of pkColumns) {
      if (!mapped.has(pkColumn.name.toLowerCase())) {
        kept.push([pkColumn.name, fkColumnName(settings, src, dest, pkColumn)]);
      }
    }
    relation.fk_fields = kept;

    const identifying = isIdentifyingKind(relation.kind);
    for (const [srcName, destName] of kept) {
      const srcColumn = src.columns.find(
        (column) => column.name.toLowerCase() === srcName.toLowerCase(),
      );
      if (!srcColumn || !destName) continue;

      let destColumn = dest.columns.find(
        (column) => column.name.toLowerCase() === destName.toLowerCase(),
      );
      const defaults = datatypeDefaults(next, srcColumn.id_datatype);
      if (!destColumn) {
        const pkCount = dest.columns.filter((column) => column.primary_key).length;
        destColumn = {
          id: allocId(),
          name: destName,
          pos: pkCount,
          id_datatype: srcColumn.id_datatype,
          datatype_params: srcColumn.datatype_params,
          width: srcColumn.width,
          prec: srcColumn.prec,
          primary_key: identifying,
          not_null: srcColumn.not_null,
          auto_inc: false,
          is_foreign_key: true,
          default_value: "",
          comments: "",
          option_selected: defaults,
        };
        dest.columns.splice(pkCount, 0, destColumn);
        reindexColumns(dest);
      } else {
        destColumn.is_foreign_key = true;
        if (identifying) destColumn.primary_key = true;
        destColumn.id_datatype = srcColumn.id_datatype;
        destColumn.datatype_params = srcColumn.datatype_params;
        destColumn.option_selected = defaults;
      }
    }

    const fkColumnIds = kept
      .map(([, destName]) =>
        dest.columns.find(
          (column) => column.name.toLowerCase() === destName.toLowerCase(),
        ),
      )
      .filter((column): column is Column => column !== undefined)
      .map((column) => column.id);

    const fkIndex = dest.indices.find(
      (index) => index.fk_ref_def_obj_id === relation.id,
    );
    if (!relation.create_ref_def) {
      if (fkIndex) {
        dest.indices = dest.indices.filter((index) => index !== fkIndex);
      }
    } else if (fkIndex) {
      if (fkColumnIds.length === 0) {
        dest.indices = dest.indices.filter((index) => index !== fkIndex);
      } else {
        fkIndex.columns = fkColumnIds.map((id) => ({
          id_column: id,
          length_param: 0,
        }));
      }
    } else if (settings.create_fk_ref_def_index && fkColumnIds.length > 0) {
      const indexCount = dest.indices.filter(
        (index) => index.fk_ref_def_obj_id > -1,
      ).length;
      dest.indices.push({
        id: allocId(),
        name: `${dest.name}_FKIndex${indexCount + 1}`,
        kind: 1,
        fk_ref_def_obj_id: relation.id,
        columns: fkColumnIds.map((id) => ({
          id_column: id,
          length_param: 0,
        })),
      });
    }
  }

  for (const table of next.tables) {
    syncPrimaryIndex(table, allocId);
  }
  return next;
}

export function createTable(model: Model, x = 80, y = 80): Model {
  const next = clone(model);
  const base = nextId(next);
  const tableId = base;
  const columnId = base + 1;
  const indexId = base + 2;
  const datatype = integerDatatypeId(next);

  const column: Column = {
    id: columnId,
    name: "id",
    pos: 0,
    id_datatype: datatype,
    datatype_params: "",
    width: -1,
    prec: -1,
    primary_key: true,
    not_null: true,
    auto_inc: true,
    is_foreign_key: false,
    default_value: "",
    comments: "",
    option_selected: [],
  };

  const table: Table = {
    id: tableId,
    name: uniqueTableName(next),
    x,
    y,
    table_type: 0,
    table_prefix: 0,
    nm_table: false,
    temporary: false,
    comments: "",
    standard_inserts: "",
    table_options: "",
    is_linked_object: false,
    columns: [column],
    indices: [
      {
        id: indexId,
        name: "PRIMARY",
        kind: 0,
        fk_ref_def_obj_id: -1,
        columns: [{ id_column: columnId, length_param: 0 }],
      },
    ],
  };

  next.tables.push(table);
  return next;
}

export function updateTable(
  model: Model,
  tableId: number,
  patch: Partial<
    Pick<
      Table,
      "name" | "comments" | "temporary" | "table_type" | "table_prefix" | "nm_table" | "standard_inserts" | "table_options"
    >
  >,
): Model {
  const next = clone(model);
  const table = next.tables.find((t) => t.id === tableId);
  if (table) Object.assign(table, patch);
  return next;
}

export function setTablePosition(
  model: Model,
  tableId: number,
  x: number,
  y: number,
): Model {
  const next = clone(model);
  const table = next.tables.find((t) => t.id === tableId);
  if (table) {
    table.x = x;
    table.y = y;
  }
  return next;
}

export function deleteTable(model: Model, tableId: number): Model {
  const next = clone(model);
  next.tables = next.tables.filter((t) => t.id !== tableId);
  next.relations = next.relations.filter(
    (r) => r.src_table !== tableId && r.dest_table !== tableId,
  );
  return next;
}

export function addColumn(model: Model, tableId: number): Model {
  const next = clone(model);
  const table = next.tables.find((t) => t.id === tableId);
  if (!table) return model;

  const columnId = nextId(next);
  const used = new Set(table.columns.map((c) => c.name.toLowerCase()));
  let n = 1;
  while (used.has(`column_${n}`)) n += 1;

  table.columns.push({
    id: columnId,
    name: `column_${n}`,
    pos: table.columns.length,
    id_datatype: integerDatatypeId(next),
    datatype_params: "",
    width: -1,
    prec: -1,
    primary_key: false,
    not_null: false,
    auto_inc: false,
    is_foreign_key: false,
    default_value: "",
    comments: "",
    option_selected: [],
  });
  syncPrimaryIndex(table, () => nextId(next));
  return next;
}

export function updateColumn(
  model: Model,
  tableId: number,
  columnId: number,
  patch: Partial<Column>,
): Model {
  const next = clone(model);
  const table = next.tables.find((t) => t.id === tableId);
  const column = table?.columns.find((c) => c.id === columnId);
  if (!table || !column) return model;

  Object.assign(column, patch);
  syncPrimaryIndex(table, () => nextId(next));
  return next;
}

export function deleteColumn(
  model: Model,
  tableId: number,
  columnId: number,
): Model {
  const next = clone(model);
  const table = next.tables.find((t) => t.id === tableId);
  if (!table) return model;

  table.columns = table.columns.filter((c) => c.id !== columnId);
  table.indices.forEach((idx) => {
    idx.columns = idx.columns.filter((ic) => ic.id_column !== columnId);
  });
  table.indices = table.indices.filter((idx) => idx.columns.length > 0);
  syncPrimaryIndex(table, () => nextId(next));
  return next;
}

/** Recomputes counts from the live model, keeping note/image totals from load. */
export function summaryFromModel(model: Model, base: ModelSummary): ModelSummary {
  return {
    ...base,
    tables: model.tables.length,
    columns: model.tables.reduce((n, t) => n + t.columns.length, 0),
    relations: model.relations.length,
    indices: model.tables.reduce((n, t) => n + t.indices.length, 0),
    notes: model.notes.length,
    images: model.images.length,
    datatypes: model.datatypes.length,
  };
}

// ---- Relações ----

export function createRelation(
  model: Model,
  srcTableId: number,
  destTableId: number,
  kind = 1,
): Model {
  const next = clone(model);
  const src = next.tables.find((t) => t.id === srcTableId);
  const dest = next.tables.find((t) => t.id === destTableId);
  if (!src || !dest) return model;

  const relationId = nextId(next);
  const used = new Set(next.relations.map((r) => r.name.toLowerCase()));
  let n = 1;
  while (used.has(`rel_${n}`)) n += 1;

  next.relations.push({
    id: relationId,
    name: `Rel_${n}`,
    kind,
    src_table: srcTableId,
    dest_table: destTableId,
    fk_fields: [],
    create_ref_def: next.settings.activate_ref_def_for_new_relations ?? false,
    matching: 0,
    on_delete: 3,
    on_update: 3,
    invisible: false,
    optional_start: false,
    optional_end: false,
    comments: "",
    fk_fields_comments: "",
  });

  return checkRelations(next);
}

export function updateRelation(
  model: Model,
  relationId: number,
  patch: Partial<Relation>,
): Model {
  const next = clone(model);
  const relation = next.relations.find((r) => r.id === relationId);
  if (!relation) return model;
  Object.assign(relation, patch);
  return checkRelations(next);
}

export function deleteRelation(model: Model, relationId: number): Model {
  const next = clone(model);
  const removed = next.relations.some((r) => r.id === relationId);
  next.relations = next.relations.filter((r) => r.id !== relationId);
  if (removed) {
    for (const table of next.tables) {
      table.indices = table.indices.filter(
        (index) => index.fk_ref_def_obj_id !== relationId,
      );
    }
  }
  return checkRelations(next);
}

// ---- Índices ----

export function addIndex(model: Model, tableId: number): Model {
  const next = clone(model);
  const table = next.tables.find((t) => t.id === tableId);
  if (!table) return model;

  const indexId = nextId(next);
  table.indices.push({
    id: indexId,
    name: `${table.name}_index${indexId}`,
    kind: 1,
    fk_ref_def_obj_id: -1,
    columns: [],
  });
  return next;
}

export function updateIndex(
  model: Model,
  tableId: number,
  indexId: number,
  patch: Partial<Pick<Index, "name" | "kind">>,
): Model {
  const next = clone(model);
  const table = next.tables.find((t) => t.id === tableId);
  const index = table?.indices.find((i) => i.id === indexId);
  if (!index) return model;
  Object.assign(index, patch);
  return next;
}

export function deleteIndex(
  model: Model,
  tableId: number,
  indexId: number,
): Model {
  const next = clone(model);
  const table = next.tables.find((t) => t.id === tableId);
  if (!table) return model;
  table.indices = table.indices.filter(
    (i) => i.id !== indexId || i.kind === 0,
  );
  return next;
}

export function toggleIndexColumn(
  model: Model,
  tableId: number,
  indexId: number,
  columnId: number,
  enabled: boolean,
): Model {
  const next = clone(model);
  const table = next.tables.find((t) => t.id === tableId);
  const index = table?.indices.find((i) => i.id === indexId);
  if (!index) return model;

  const present = index.columns.some((c) => c.id_column === columnId);
  if (enabled && !present) {
    index.columns.push({ id_column: columnId, length_param: 0 });
  } else if (!enabled) {
    index.columns = index.columns.filter((c) => c.id_column !== columnId);
  }
  return next;
}

export const RELATION_KINDS: { value: number; label: string }[] = [
  { value: 0, label: "1:1" },
  { value: 1, label: "1:n" },
  { value: 2, label: "1:n (non-identifying)" },
  { value: 3, label: "n:m" },
  { value: 4, label: "1:1 (subtype)" },
  { value: 5, label: "1:1 (non-identifying)" },
];

export const MATCHING_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: "Full" },
  { value: 1, label: "Partial" },
];

export const REF_ACTIONS: { value: number; label: string }[] = [
  { value: 0, label: "RESTRICT" },
  { value: 1, label: "CASCADE" },
  { value: 2, label: "SET NULL" },
  { value: 3, label: "NO ACTION" },
  { value: 4, label: "SET DEFAULT" },
];

export const INDEX_KINDS: { value: number; label: string }[] = [
  { value: 1, label: "INDEX" },
  { value: 2, label: "UNIQUE" },
  { value: 3, label: "FULLTEXT" },
];

// ---- Notas ----

export function createNote(model: Model, x = 80, y = 80): Model {
  const next = clone(model);
  const used = new Set(next.notes.map((n) => n.name.toLowerCase()));
  let n = 1;
  while (used.has(`note_${n}`)) n += 1;
  next.notes.push({
    id: nextId(next),
    name: `Note_${n}`,
    x,
    y,
    text: "Note",
  });
  return next;
}

export function updateNote(
  model: Model,
  noteId: number,
  patch: Partial<Pick<Note, "name" | "text">>,
): Model {
  const next = clone(model);
  const note = next.notes.find((n) => n.id === noteId);
  if (note) Object.assign(note, patch);
  return next;
}

export function setNotePosition(
  model: Model,
  noteId: number,
  x: number,
  y: number,
): Model {
  const next = clone(model);
  const note = next.notes.find((n) => n.id === noteId);
  if (note) {
    note.x = x;
    note.y = y;
  }
  return next;
}

export function deleteNote(model: Model, noteId: number): Model {
  const next = clone(model);
  next.notes = next.notes.filter((n) => n.id !== noteId);
  return next;
}

// ---- Imagens ----

export function updateImage(
  model: Model,
  imageId: number,
  patch: Partial<
    Pick<ModelImage, "name" | "width" | "height" | "stretch">
  >,
): Model {
  const next = clone(model);
  const image = next.images.find((i) => i.id === imageId);
  if (image) Object.assign(image, patch);
  return next;
}

export function setImagePosition(
  model: Model,
  imageId: number,
  x: number,
  y: number,
): Model {
  const next = clone(model);
  const image = next.images.find((i) => i.id === imageId);
  if (image) {
    image.x = x;
    image.y = y;
  }
  return next;
}

export function deleteImage(model: Model, imageId: number): Model {
  const next = clone(model);
  next.images = next.images.filter((i) => i.id !== imageId);
  return next;
}

// ---- Regiões ----

export const REGION_COLORS = [
  "#fecaca",
  "#fde68a",
  "#bbf7d0",
  "#bfdbfe",
  "#e9d5ff",
  "#fbcfe8",
  "#fed7aa",
  "#a7f3d0",
];

export function regionColor(color: number): string {
  const index = (Math.max(1, color) - 1) % REGION_COLORS.length;
  return REGION_COLORS[index];
}

export function createRegion(model: Model, x = 60, y = 60): Model {
  const next = clone(model);
  const used = new Set(next.regions.map((r) => r.name.toLowerCase()));
  let n = 1;
  while (used.has(`region_${n}`)) n += 1;
  next.regions.push({
    id: nextId(next),
    name: `Region_${n}`,
    x,
    y,
    width: 320,
    height: 220,
    color: 1,
    table_prefix: 0,
    table_type: 0,
    overwrite_table_prefix: false,
    overwrite_table_type: false,
    comments: "",
  });
  return next;
}

export function updateRegion(
  model: Model,
  regionId: number,
  patch: Partial<
    Pick<
      Region,
      | "name"
      | "color"
      | "width"
      | "height"
      | "comments"
      | "table_type"
      | "table_prefix"
      | "overwrite_table_prefix"
      | "overwrite_table_type"
    >
  >,
): Model {
  const next = clone(model);
  const region = next.regions.find((r) => r.id === regionId);
  if (region) Object.assign(region, patch);
  return next;
}

export function setRegionPosition(
  model: Model,
  regionId: number,
  x: number,
  y: number,
): Model {
  const next = clone(model);
  const region = next.regions.find((r) => r.id === regionId);
  if (region) {
    region.x = x;
    region.y = y;
  }
  return next;
}

export function deleteRegion(model: Model, regionId: number): Model {
  const next = clone(model);
  next.regions = next.regions.filter((r) => r.id !== regionId);
  return next;
}

export interface ImageData {
  name: string;
  format: string;
  hex: string;
  width: number;
  height: number;
}

export function createImage(
  model: Model,
  data: ImageData,
  x = 120,
  y = 120,
): Model {
  const next = clone(model);
  const used = new Set(next.images.map((i) => i.name.toLowerCase()));
  const base = (data.name.trim() || "image").replace(/\s+/g, "_");
  let name = base;
  let n = 1;
  while (used.has(name.toLowerCase())) {
    n += 1;
    name = `${base}_${n}`;
  }
  next.images.push({
    id: nextId(next),
    name,
    x,
    y,
    width: data.width,
    height: data.height,
    img_width: data.width,
    img_height: data.height,
    stretch: true,
    img_format: data.format,
    img_data: data.hex,
  });
  return next;
}

export function replaceImageData(
  model: Model,
  imageId: number,
  data: ImageData,
): Model {
  const next = clone(model);
  const image = next.images.find((i) => i.id === imageId);
  if (!image) return model;
  image.img_data = data.hex;
  image.img_format = data.format;
  image.img_width = data.width;
  image.img_height = data.height;
  image.width = data.width;
  image.height = data.height;
  return next;
}

// ---- Copiar/colar (objetos) ----

function uniqueName(base: string, used: Set<string>): string {
  if (!used.has(base.toLowerCase())) return base;
  let n = 2;
  while (used.has(`${base}_${n}`.toLowerCase())) n += 1;
  return `${base}_${n}`;
}

export function pasteTable(model: Model, source: Table): Model {
  const next = clone(model);
  let cursor = nextId(next);
  const tableId = cursor;
  cursor += 1;

  const columnIdMap = new Map<number, number>();
  const columns = source.columns.map((column) => {
    const id = cursor;
    cursor += 1;
    columnIdMap.set(column.id, id);
    return { ...structuredClone(column), id };
  });
  const indices = source.indices.map((index) => ({
    ...structuredClone(index),
    id: cursor++,
    columns: index.columns.map((ic) => ({
      ...ic,
      id_column: columnIdMap.get(ic.id_column) ?? ic.id_column,
    })),
  }));

  const used = new Set(next.tables.map((t) => t.name.toLowerCase()));
  next.tables.push({
    ...structuredClone(source),
    id: tableId,
    name: uniqueName(`${source.name}_copy`, used),
    x: source.x + 30,
    y: source.y + 30,
    columns,
    indices,
  });
  return next;
}

export function pasteNote(model: Model, source: Note): Model {
  const next = clone(model);
  const used = new Set(next.notes.map((n) => n.name.toLowerCase()));
  next.notes.push({
    ...structuredClone(source),
    id: nextId(next),
    name: uniqueName(`${source.name}_copy`, used),
    x: source.x + 30,
    y: source.y + 30,
  });
  return next;
}

export function pasteRegion(model: Model, source: Region): Model {
  const next = clone(model);
  const used = new Set(next.regions.map((r) => r.name.toLowerCase()));
  next.regions.push({
    ...structuredClone(source),
    id: nextId(next),
    name: uniqueName(`${source.name}_copy`, used),
    x: source.x + 30,
    y: source.y + 30,
  });
  return next;
}

export function pasteImage(model: Model, source: ModelImage): Model {
  const next = clone(model);
  const used = new Set(next.images.map((i) => i.name.toLowerCase()));
  next.images.push({
    ...structuredClone(source),
    id: nextId(next),
    name: uniqueName(`${source.name}_copy`, used),
    x: source.x + 30,
    y: source.y + 30,
  });
  return next;
}

// ---- Datatypes ----

export function addDatatype(model: Model): Model {
  const next = clone(model);
  const used = new Set(next.datatypes.map((d) => d.type_name.toLowerCase()));
  let n = 1;
  while (used.has(`newtype_${n}`)) n += 1;
  next.datatypes.push({
    id: nextId(next),
    id_group: 0,
    type_name: `NEWTYPE_${n}`,
    param_count: 0,
    option_count: 0,
    param_required: false,
    synonym_group: 0,
    physical_mapping: false,
    physical_type_name: "",
    description: "",
    edit_params_as_string: false,
    params: [],
    option_names: [],
    option_defaults: [],
  });
  return next;
}

export function updateDatatype(
  model: Model,
  datatypeId: number,
  patch: Partial<Datatype>,
): Model {
  const next = clone(model);
  const datatype = next.datatypes.find((d) => d.id === datatypeId);
  if (datatype) Object.assign(datatype, patch);
  return next;
}

export function deleteDatatype(model: Model, datatypeId: number): Model {
  const next = clone(model);
  next.datatypes = next.datatypes.filter((d) => d.id !== datatypeId);
  return next;
}

export function datatypeUsage(model: Model, datatypeId: number): number {
  return model.tables.reduce(
    (count, table) =>
      count + table.columns.filter((c) => c.id_datatype === datatypeId).length,
    0,
  );
}

// ---- Query commands / history ----

export function addQueryCommand(
  model: Model,
  sql: string,
  position?: string,
): Model {
  const next = clone(model);
  next.query_commands.push({
    sql_cmd_type: 4,
    stored_position:
      position ?? `SQL Commands/${new Date().toLocaleString("en-US")}`,
    sql_text: sql,
  });
  return next;
}

export function deleteQueryCommand(model: Model, index: number): Model {
  const next = clone(model);
  next.query_commands = next.query_commands.filter((_, i) => i !== index);
  return next;
}

export function queryCommandLabel(command: QueryCommand): string {
  const text = command.sql_text.replace(/\s+/g, " ").trim();
  return text.length > 60 ? `${text.slice(0, 60)}…` : text;
}

// ---- Add / Link Model ----

export function mergeModel(target: Model, source: Model): Model {
  const next = clone(target);

  const datatypeMap = new Map<number, number>();
  for (const datatype of source.datatypes) {
    let existing = next.datatypes.find(
      (d) => d.type_name.toLowerCase() === datatype.type_name.toLowerCase(),
    );
    if (!existing) {
      existing = { ...structuredClone(datatype), id: nextId(next) };
      next.datatypes.push(existing);
    }
    datatypeMap.set(datatype.id, existing.id);
  }

  const tableMap = new Map<number, number>();
  const usedTableNames = new Set(next.tables.map((t) => t.name.toLowerCase()));

  for (const table of source.tables) {
    let cursor = nextId(next);
    const tableId = cursor;
    cursor += 1;

    const columnIdMap = new Map<number, number>();
    const columns = table.columns.map((column) => {
      const id = cursor;
      cursor += 1;
      columnIdMap.set(column.id, id);
      return {
        ...structuredClone(column),
        id,
        id_datatype:
          datatypeMap.get(column.id_datatype) ?? column.id_datatype,
      };
    });

    const indices = table.indices.map((index) => ({
      ...structuredClone(index),
      id: cursor++,
      columns: index.columns.map((ic) => ({
        ...ic,
        id_column: columnIdMap.get(ic.id_column) ?? ic.id_column,
      })),
    }));

    const name = uniqueName(table.name, usedTableNames);
    usedTableNames.add(name.toLowerCase());
    next.tables.push({
      ...structuredClone(table),
      id: tableId,
      name,
      x: table.x + 40,
      y: table.y + 40,
      columns,
      indices,
    });
    tableMap.set(table.id, tableId);
  }

  for (const relation of source.relations) {
    const src = tableMap.get(relation.src_table);
    const dest = tableMap.get(relation.dest_table);
    if (src === undefined || dest === undefined) continue;
    next.relations.push({
      ...structuredClone(relation),
      id: nextId(next),
      src_table: src,
      dest_table: dest,
    });
  }

  const usedNoteNames = new Set(next.notes.map((n) => n.name.toLowerCase()));
  for (const note of source.notes) {
    const name = uniqueName(note.name, usedNoteNames);
    usedNoteNames.add(name.toLowerCase());
    next.notes.push({
      ...structuredClone(note),
      id: nextId(next),
      name,
      x: note.x + 40,
      y: note.y + 40,
    });
  }

  const usedRegionNames = new Set(
    next.regions.map((r) => r.name.toLowerCase()),
  );
  for (const region of source.regions) {
    const name = uniqueName(region.name, usedRegionNames);
    usedRegionNames.add(name.toLowerCase());
    next.regions.push({
      ...structuredClone(region),
      id: nextId(next),
      name,
      x: region.x + 40,
      y: region.y + 40,
    });
  }

  const usedImageNames = new Set(next.images.map((i) => i.name.toLowerCase()));
  for (const image of source.images) {
    const name = uniqueName(image.name, usedImageNames);
    usedImageNames.add(name.toLowerCase());
    next.images.push({
      ...structuredClone(image),
      id: nextId(next),
      name,
      x: image.x + 40,
      y: image.y + 40,
    });
  }

  return next;
}
