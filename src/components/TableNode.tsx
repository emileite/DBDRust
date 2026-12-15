import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import type { Column, Datatype, Table } from "../types/model";
import type { DisplayOptions } from "../state/useModelStore";

const SIDES = [
  ["top", Position.Top],
  ["right", Position.Right],
  ["bottom", Position.Bottom],
  ["left", Position.Left],
] as const;

export type TableFlowNode = Node<
  { table: Table; datatypes: Datatype[]; display: DisplayOptions },
  "table"
>;

function columnType(column: Column, datatypes: Datatype[]): string {
  const dt = datatypes.find((d) => d.id === column.id_datatype);
  const base = dt ? dt.physical_type_name || dt.type_name : "?";
  return `${base}${column.datatype_params}`;
}

export default function TableNode({ data, selected }: NodeProps) {
  const { table, datatypes, display } = data as unknown as {
    table: Table;
    datatypes: Datatype[];
    display: DisplayOptions;
  };

  const visibleColumns =
    display.columnLevel === "entity"
      ? []
      : display.columnLevel === "pk"
        ? table.columns.filter((c) => c.primary_key)
        : table.columns;
  const showType = display.columnLevel === "physical";

  return (
    <div className={`table-node${selected ? " selected" : ""}`}>
      {SIDES.map(([side, position]) => (
        <Handle
          key={`s-${side}`}
          type="source"
          position={position}
          id={`s-${side}`}
          isConnectableEnd={false}
          className="table-handle table-handle-source"
        />
      ))}
      {SIDES.map(([side, position]) => (
        <Handle
          key={`t-${side}`}
          type="target"
          position={position}
          id={`t-${side}`}
          isConnectableStart={false}
          className="table-handle table-handle-target"
        />
      ))}
      <div className="table-node-header">
        <span>{table.name}</span>
        <span className="table-node-count">{table.columns.length}</span>
      </div>
      {display.columnLevel !== "entity" && (
        <div className="table-node-body">
          {visibleColumns.map((column) => (
            <div className="table-node-col" key={column.id}>
              <span className="col-name">
                {column.primary_key && <span className="pk-badge">PK</span>}
                {column.is_foreign_key && <span className="fk-badge">FK</span>}
                {column.name}
              </span>
              {showType && (
                <span className="col-type">{columnType(column, datatypes)}</span>
              )}
            </div>
          ))}
          {visibleColumns.length === 0 && (
            <div className="table-node-empty">no columns</div>
          )}
        </div>
      )}
      {display.showIndices && table.indices.length > 0 && (
        <div className="table-node-indices">
          {table.indices.map((index) => (
            <div key={index.id} className="table-node-index">
              {index.kind === 0 ? "PRIMARY" : index.name}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
