export type ConnectionKind = "sqlite" | "mysql";

export interface SavedConnection {
  id: string;
  name: string;
  kind: ConnectionKind;
  target: string;
}
