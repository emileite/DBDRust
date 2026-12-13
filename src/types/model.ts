// Mirrors the Rust structs in crates/dbd-core/src/model.rs (serde snake_case).

export interface GlobalSettings {
  model_name: string;
  database_type: string;
  db_quote_character: string;
  zoom_factor: number;
  x_pos: number;
  y_pos: number;
  canvas_width: number;
  canvas_height: number;
  default_data_type: number;
  default_table_prefix: number;
  create_sql_for_linked_objects: boolean;
  table_name_in_refs: boolean;
  activate_ref_def_for_new_relations: boolean;
  fk_prefix: string;
  fk_postfix: string;
  create_fk_ref_def_index: boolean;
}

export interface Datatype {
  id: number;
  id_group: number;
  type_name: string;
  param_count: number;
  option_count: number;
  param_required: boolean;
  synonym_group: number;
  physical_mapping: boolean;
  physical_type_name: string;
  description: string;
  edit_params_as_string: boolean;
  params: string[];
  option_names: string[];
  option_defaults: boolean[];
}

export interface Column {
  id: number;
  name: string;
  pos: number;
  id_datatype: number;
  datatype_params: string;
  width: number;
  prec: number;
  primary_key: boolean;
  not_null: boolean;
  auto_inc: boolean;
  is_foreign_key: boolean;
  default_value: string;
  comments: string;
  option_selected: boolean[];
}

export interface IndexColumn {
  id_column: number;
  length_param: number;
}

export interface Index {
  id: number;
  name: string;
  kind: number;
  fk_ref_def_obj_id: number;
  columns: IndexColumn[];
}

export interface Table {
  id: number;
  name: string;
  x: number;
  y: number;
  table_type: number;
  table_prefix: number;
  nm_table: boolean;
  temporary: boolean;
  comments: string;
  standard_inserts: string;
  table_options: string;
  is_linked_object: boolean;
  columns: Column[];
  indices: Index[];
}

export interface Relation {
  id: number;
  name: string;
  kind: number;
  src_table: number;
  dest_table: number;
  fk_fields: [string, string][];
  create_ref_def: boolean;
  matching: number;
  on_delete: number;
  on_update: number;
  invisible: boolean;
  optional_start: boolean;
  optional_end: boolean;
  comments: string;
  fk_fields_comments: string;
}

export interface Note {
  id: number;
  name: string;
  x: number;
  y: number;
  text: string;
}

export interface ModelImage {
  id: number;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  img_width: number;
  img_height: number;
  stretch: boolean;
  img_format: string;
  img_data: string;
}

export interface Region {
  id: number;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: number;
  table_prefix: number;
  table_type: number;
  overwrite_table_prefix: boolean;
  overwrite_table_type: boolean;
  comments: string;
}

export interface QueryCommand {
  sql_cmd_type: number;
  stored_position: string;
  sql_text: string;
}

export interface Model {
  settings: GlobalSettings;
  table_prefixes: string[];
  datatypes: Datatype[];
  tables: Table[];
  relations: Relation[];
  notes: Note[];
  images: ModelImage[];
  regions: Region[];
  query_commands: QueryCommand[];
}

export interface ModelSummary {
  model_name: string;
  database_type: string;
  tables: number;
  columns: number;
  relations: number;
  indices: number;
  notes: number;
  images: number;
  datatypes: number;
}

export interface LoadedModel {
  summary: ModelSummary;
  model: Model;
  /** Re-serialized DBDesigner XML (round-tripped through the Rust DOM). */
  xml: string;
}
