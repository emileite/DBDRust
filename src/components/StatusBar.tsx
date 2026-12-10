import type { ModelSummary } from "../types/model";

interface Props {
  summary: ModelSummary;
  dirty: boolean;
}

export default function StatusBar({ summary, dirty }: Props) {
  return (
    <footer className="statusbar">
      <span className="status-mode">Design Mode</span>
      <span className="status-info">
        {summary.tables} tabelas · {summary.columns} colunas ·{" "}
        {summary.relations} relações · {summary.indices} índices
      </span>
      <span className={`status-dirty${dirty ? " on" : ""}`}>
        {dirty ? "alterações não salvas" : "salvo"}
      </span>
    </footer>
  );
}
