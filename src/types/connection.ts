export type ConnectionKind = "sqlite" | "mysql" | "odbc";

export interface SavedConnection {
  id: string;
  name: string;
  kind: ConnectionKind;
  target: string;
}
