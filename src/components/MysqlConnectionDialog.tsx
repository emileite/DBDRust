import { useState } from "react";

interface Props {
  title?: string;
  onConnect: (url: string) => void;
  onClose: () => void;
}

export default function MysqlConnectionDialog({
  title,
  onConnect,
  onClose,
}: Props) {
  const [host, setHost] = useState("localhost");
  const [port, setPort] = useState("3306");
  const [user, setUser] = useState("root");
  const [password, setPassword] = useState("");
  const [database, setDatabase] = useState("");

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="modal mysql-modal"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <span>{title ?? "MySQL connection"}</span>
          <button onClick={onClose}>Close</button>
        </div>
        <form
          className="mysql-body"
          onSubmit={(e) => {
            e.preventDefault();
            if (!database.trim()) return;
            const auth = password
              ? `${encodeURIComponent(user)}:${encodeURIComponent(password)}`
              : encodeURIComponent(user);
            onConnect(
              `mysql://${auth}@${host}:${port}/${encodeURIComponent(database)}`,
            );
          }}
        >
          <div className="mysql-row">
            <label className="field">
              Host
              <input value={host} onChange={(e) => setHost(e.target.value)} />
            </label>
            <label className="field">
              Port
              <input value={port} onChange={(e) => setPort(e.target.value)} />
            </label>
          </div>
          <label className="field">
            Database
            <input
              value={database}
              onChange={(e) => setDatabase(e.target.value)}
              required
            />
          </label>
          <label className="field">
            User
            <input value={user} onChange={(e) => setUser(e.target.value)} />
          </label>
          <label className="field">
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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
