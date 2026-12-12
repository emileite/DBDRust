// Mirrors crates/dbd-core/src/sql.rs (serde snake_case).

export type Dialect =
  | "my_sql"
  | "sqlite"
  | "postgres"
  | "oracle"
  | "sql_server";
export type ScriptMode = "creates" | "drops" | "optimize" | "repair";

export interface ExportOptions {
  dialect: Dialect;
  mode: ScriptMode;
  define_pk: boolean;
  create_indices: boolean;
  define_fk: boolean;
  table_options: boolean;
  output_comments: boolean;
  standard_inserts: boolean;
  hide_null_field: boolean;
  portable_indices: boolean;
  hide_on_delete_update_no_action: boolean;
  default_before_not_null: boolean;
  add_quotes_to_def_vals: boolean;
  enclose_names: boolean;
  drop_tables: boolean;
  drop_if_exists: boolean | null;
  physical_order: boolean;
  linux_line_breaks: boolean;
  do_not_use_rel_name_in_refdef: boolean;
}

export const defaultExportOptions: ExportOptions = {
  dialect: "my_sql",
  mode: "creates",
  define_pk: true,
  create_indices: true,
  define_fk: true,
  table_options: true,
  output_comments: true,
  standard_inserts: true,
  hide_null_field: false,
  portable_indices: false,
  hide_on_delete_update_no_action: false,
  default_before_not_null: false,
  add_quotes_to_def_vals: false,
  enclose_names: false,
  drop_tables: false,
  drop_if_exists: null,
  physical_order: true,
  linux_line_breaks: true,
  do_not_use_rel_name_in_refdef: true,
};
