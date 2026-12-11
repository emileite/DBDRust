export interface QueryResult {
  columns: string[];
  rows: (string | null)[][];
  rows_affected: number;
}
