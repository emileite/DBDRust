import { Database, HardDrive, Trash2 } from "lucide-react";
import type { SavedConnection } from "../types/connection";

interface Props {
  connections: SavedConnection[];
  onUse: (connection: SavedConnection) => void;
  onAddSqlite: () => void;
  onAddMysql: () => void;
  onAddOdbc: () => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

function maskTarget(connection: SavedConnection): string {
  if (connection.kind === "mysql") {
    return connection.target.replace(
      /^(mysql:\/\/)([^@]*)@/,
      (_match, protocol, credentials) =>
        `${protocol}${credentials.split(":")[0]}@`,
    );
  }
  if (connection.kind === "odbc") {
    return connection.target.replace(/(PWD|Password)=([^;]*)/gi, "$1=***");
  }
  return connection.target;
}

export default function ConnectionsDialog({
  connections,
  onUse,
  onAddSqlite,
  onAddMysql,
  onAddOdbc,
  onDelete,
  onClose,
}: Props) {
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="modal connections-modal"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <span>Connections</span>
          <button onClick={onClose}>Close</button>
        </div>
        <div className="connections-body">
          <div className="connections-add">
            <button onClick={onAddSqlite}>
              <HardDrive size={14} strokeWidth={1.75} />
              Add SQLite...
            </button>
            <button onClick={onAddMysql}>
              <Database size={14} strokeWidth={1.75} />
              Add MySQL...
            </button>
            <button onClick={onAddOdbc}>
              <Database size={14} strokeWidth={1.75} />
              Add ODBC...
            </button>
          </div>

          <div className="connections-list">
            {connections.map((connection) => (
              <div className="connection-row" key={connection.id}>
                <div className="connection-info">
                  <strong>{connection.name}</strong>
                  <span className="muted">
                    {connection.kind} · {maskTarget(connection)}
                  </span>
                </div>
                <button onClick={() => onUse(connection)}>Use</button>
                <button
                  className="danger"
                  title="Delete connection"
                  onClick={() => onDelete(connection.id)}
                >
                  <Trash2 size={13} strokeWidth={1.75} />
                </button>
              </div>
            ))}
            {connections.length === 0 && (
              <div className="muted">No saved connections.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
