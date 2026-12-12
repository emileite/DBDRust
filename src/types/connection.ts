export type ConnectionKind = "sqlite" | "mysql" | "odbc";

export interface SavedConnection {
  id: string;
  name: string;
  kind: ConnectionKind;
  target: string;
}

export interface StoredModelInfo {
  name: string;
  updated_at: string;
}
