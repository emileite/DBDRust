export interface QueryResult {
  columns: string[];
  rows: (string | null)[][];
  rows_affected: number;
}

export interface SyncReport {
  tables_created: number;
  tables_dropped: number;
  columns_added: number;
  warnings: string[];
}
