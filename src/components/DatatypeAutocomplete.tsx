import { useEffect, useMemo, useRef, useState } from "react";
import type { Column, Datatype } from "../types/model";

const MAX_OPTIONS = 50;

function findById(datatypes: Datatype[], id: number): Datatype | undefined {
  return datatypes.find((datatype) => datatype.id === id);
}

function findByName(
  datatypes: Datatype[],
  name: string,
): Datatype | undefined {
  const needle = name.trim().toLowerCase();
  if (!needle) return undefined;
  return (
    datatypes.find((datatype) => datatype.type_name.toLowerCase() === needle) ??
    datatypes.find(
      (datatype) => datatype.physical_type_name.toLowerCase() === needle,
    )
  );
}

function needsParams(datatype: Datatype): boolean {
  return datatype.param_count > 0 || datatype.param_required;
}

function formatWith(
  datatype: Datatype,
  params: string,
  emptyParens = false,
): string {
  if (params) return `${datatype.type_name}(${params})`;
  return emptyParens ? `${datatype.type_name}()` : datatype.type_name;
}

function formatColumn(column: Column, datatypes: Datatype[]): string {
  const datatype = findById(datatypes, column.id_datatype);
  if (!datatype) return "";
  return formatWith(datatype, column.datatype_params);
}

function parseText(text: string): {
  name: string;
  params: string;
  hasParens: boolean;
} {
  const match = text.match(/^\s*(.*?)\s*(?:\((.*)\))?\s*$/);
  return {
    name: (match?.[1] ?? "").trim(),
    params: (match?.[2] ?? "").trim(),
    hasParens: match?.[2] !== undefined,
  };
}

export default function DatatypeAutocomplete({
  column,
  datatypes,
  onCommit,
  onEnterNext,
}: {
  column: Column;
  datatypes: Datatype[];
  onCommit: (patch: Pick<Column, "id_datatype" | "datatype_params">) => void;
  onEnterNext: () => void;
}) {
  const [text, setText] = useState(() => formatColumn(column, datatypes));
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (document.activeElement !== inputRef.current) {
      setText(formatColumn(column, datatypes));
    }
  }, [column.id_datatype, column.datatype_params, datatypes]);

  const query = text.includes("(") ? text.slice(0, text.indexOf("(")) : text;
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return datatypes;
    return datatypes.filter(
      (datatype) =>
        datatype.type_name.toLowerCase().includes(needle) ||
        datatype.physical_type_name.toLowerCase().includes(needle),
    );
  }, [datatypes, query]);

  function focusInsideParens(value: string) {
    setTimeout(() => {
      const input = inputRef.current;
      if (!input) return;
      input.focus();
      const position = value.indexOf("(") + 1;
      input.setSelectionRange(position, position);
    }, 0);
  }

  function commitText(): boolean {
    const { name, params, hasParens } = parseText(text);
    const datatype = findByName(datatypes, name);
    if (!datatype) {
      setText(formatColumn(column, datatypes));
      return false;
    }
    const nextParams = hasParens
      ? params
      : datatype.id === column.id_datatype
        ? column.datatype_params
        : "";
    onCommit({
      id_datatype: datatype.id,
      datatype_params: nextParams,
    });
    setText(formatWith(datatype, nextParams));
    return true;
  }

  function choose(datatype: Datatype, explicitParams: string, viaEnter: boolean) {
    const sameType = datatype.id === column.id_datatype;
    const params = explicitParams
      ? explicitParams
      : sameType
        ? column.datatype_params
        : "";
    const requires = needsParams(datatype);
    const value = formatWith(datatype, params, requires && !params);
    setText(value);
    onCommit({ id_datatype: datatype.id, datatype_params: params });
    setOpen(false);

    if (requires && !params) {
      focusInsideParens(value);
      return;
    }
    if (viaEnter) {
      onEnterNext();
    } else {
      inputRef.current?.focus();
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      if (open) {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
      }
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setHighlight((current) =>
        Math.min(current + 1, Math.max(filtered.length - 1, 0)),
      );
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      setHighlight((current) => Math.max(current - 1, 0));
      return;
    }

    if (event.key !== "Enter") return;
    event.preventDefault();

    if (text.includes("(")) {
      if (commitText()) onEnterNext();
      return;
    }

    if (open && filtered.length > 0) {
      choose(filtered[highlight] ?? filtered[0], "", true);
      return;
    }

    if (commitText()) {
      const { name } = parseText(text);
      const datatype = findByName(datatypes, name);
      if (datatype && needsParams(datatype) && !column.datatype_params) {
        const value = formatWith(datatype, "", true);
        setText(value);
        focusInsideParens(value);
        return;
      }
      onEnterNext();
    }
  }

  return (
    <div className="datatype-autocomplete">
      <input
        ref={inputRef}
        className="datatype-input"
        value={text}
        spellCheck={false}
        autoComplete="off"
        onChange={(event) => {
          const value = event.target.value;
          setText(value);
          setHighlight(0);
          setOpen(!value.includes("("));
        }}
        onFocus={() => {
          if (!text.includes("(")) {
            setOpen(true);
            setHighlight(0);
          }
        }}
        onBlur={() => {
          setOpen(false);
          commitText();
        }}
        onKeyDown={handleKeyDown}
      />
      {open && (
        <div
          className="datatype-options"
          onMouseDown={(event) => event.preventDefault()}
        >
          {filtered.length === 0 && (
            <div className="datatype-empty">No datatype found</div>
          )}
          {filtered.slice(0, MAX_OPTIONS).map((datatype, index) => (
            <button
              type="button"
              key={datatype.id}
              className={`datatype-option${index === highlight ? " highlight" : ""}`}
              onMouseEnter={() => setHighlight(index)}
              onClick={() => choose(datatype, "", false)}
            >
              <span>
                {datatype.type_name}
                {needsParams(datatype) &&
                  datatype.params.length > 0 &&
                  `(${datatype.params.join(", ")})`}
              </span>
              {datatype.physical_type_name &&
                datatype.physical_type_name.toLowerCase() !==
                  datatype.type_name.toLowerCase() && (
                  <span className="datatype-physical">
                    {datatype.physical_type_name}
                  </span>
                )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
