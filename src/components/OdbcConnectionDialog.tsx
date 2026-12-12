import { useState } from "react";

interface Props {
  title?: string;
  onConnect: (name: string, connectionString: string) => void;
  onClose: () => void;
}

export default function OdbcConnectionDialog({
  title,
  onConnect,
  onClose,
}: Props) {
  const [name, setName] = useState("ODBC");
  const [connectionString, setConnectionString] = useState("");

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal mysql-modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>{title ?? "ODBC connection"}</span>
          <button onClick={onClose}>Close</button>
        </div>
        <form
          className="mysql-body"
          onSubmit={(e) => {
            e.preventDefault();
            if (!connectionString.trim()) return;
            onConnect(name.trim() || "ODBC", connectionString.trim());
          }}
        >
          <label className="field">
            Name
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field">
            Connection string
            <textarea
              rows={4}
              value={connectionString}
              placeholder="Driver={...};Server=...;Database=...;UID=...;PWD=..."
              onChange={(e) => setConnectionString(e.target.value)}
            />
          </label>
          <button type="submit" className="mysql-connect">
            Connect
          </button>
        </form>
      </div>
    </div>
  );
}
