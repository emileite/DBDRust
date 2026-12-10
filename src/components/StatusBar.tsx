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
        {summary.tables} tables · {summary.columns} columns ·{" "}
        {summary.relations} relations · {summary.indices} indices
      </span>
      <span className={`status-dirty${dirty ? " on" : ""}`}>
        {dirty ? "unsaved changes" : "saved"}
      </span>
    </footer>
  );
}
