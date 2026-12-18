import { useRef, useState, type KeyboardEvent } from "react";
import type { TreeLine } from "./tree.ts";
import type { GanttCellContext, GanttCellKey, GanttColumn, GanttRow } from "./types.ts";

interface GridProps {
  lines: readonly TreeLine[];
  columns: readonly GanttColumn[];
  rowNumber: (id: string) => number | undefined;
  collapsed: ReadonlySet<string>;
  selectedId: string | null;
  editable: boolean;
  onToggle(id: string): void;
  onSelect(id: string): void;
  onEditCell?(id: string, key: GanttCellKey, value: string): void;
}

const INPUT_TYPE: Partial<Record<GanttCellKey, string>> = { start: "date", finish: "date", duration: "number" };

function EditCell({ initial, kind, label, onDone }: { initial: string; kind: GanttCellKey; label: string; onDone(value: string | null): void }) {
  const [value, setValue] = useState(initial);
  // Enter or Escape ends the edit; the blur that follows must not end it twice.
  const done = useRef(false);
  const finish = (result: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(result);
  };
  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") finish(value);
    if (e.key === "Escape") finish(null);
  }
  return (
    <input
      className="bpg-cell-input"
      aria-label={label}
      autoFocus
      type={INPUT_TYPE[kind] ?? "text"}
      min={kind === "duration" ? 0 : undefined}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={onKeyDown}
      onBlur={() => finish(value)}
    />
  );
}

/** The table half of the chart: one row per line, its cells, the outline toggles, and editing in place. */
export function GanttGrid({ lines, columns, rowNumber, collapsed, selectedId, editable, onToggle, onSelect, onEditCell }: GridProps) {
  const [editing, setEditing] = useState<{ id: string; key: string } | null>(null);

  function startEdit(row: GanttRow, column: GanttColumn) {
    if (!editable || !column.edit || row.locked || !onEditCell) return;
    if ((row.kind === "summary" || row.kind === "group") && column.edit !== "name") return; // a summary's dates come from its tasks
    setEditing({ id: row.id, key: column.key });
  }

  return (
    <div role="rowgroup" className="bpg-grid-body">
      {lines.map((line) => {
        const { row } = line;
        const ctx: GanttCellContext = { rowNumber, level: line.level };
        const open = !collapsed.has(row.id);
        return (
          <div
            key={row.id}
            role="row"
            aria-level={line.level + 1}
            aria-expanded={line.hasChildren ? open : undefined}
            aria-selected={selectedId === row.id}
            className={`bpg-grid-row${selectedId === row.id ? " bpg-grid-row--selected" : ""}${row.kind === "summary" || row.kind === "group" ? " bpg-grid-row--summary" : ""}${row.critical ? " bpg-grid-row--critical" : ""}`}
            onClick={() => onSelect(row.id)}
          >
            {columns.map((column) => {
              const isEditing = editing?.id === row.id && editing.key === column.key;
              return (
                <div
                  key={column.key}
                  role="gridcell"
                  className={`bpg-cell bpg-cell--${column.align ?? "left"}${column.edit && editable && !row.locked ? " bpg-cell--editable" : ""}`}
                  style={{ width: column.width }}
                  tabIndex={column.edit && editable && !row.locked ? 0 : undefined}
                  onDoubleClick={() => startEdit(row, column)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !isEditing) startEdit(row, column);
                  }}
                >
                  {isEditing && column.edit ? (
                    <EditCell
                      kind={column.edit}
                      label={`${column.header} for ${row.name}`}
                      initial={column.editValue ? column.editValue(row, ctx) : String(column.render(row, ctx) ?? "")}
                      onDone={(value) => {
                        setEditing(null);
                        const before = column.editValue ? column.editValue(row, ctx) : String(column.render(row, ctx) ?? "");
                        if (value !== null && value !== before) onEditCell?.(row.id, column.edit!, value);
                      }}
                    />
                  ) : column.key === "name" ? (
                    <span className="bpg-name" style={{ paddingLeft: line.level * 16 }}>
                      {line.hasChildren ? (
                        <button
                          type="button"
                          className="bpg-toggle"
                          aria-label={open ? `Collapse ${row.name}` : `Expand ${row.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggle(row.id);
                          }}
                        >
                          <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true" className={open ? "bpg-toggle-open" : undefined}>
                            <path d="M3 1.5 7 5 3 8.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                          </svg>
                        </button>
                      ) : (
                        <span className="bpg-toggle-space" />
                      )}
                      <span className="bpg-name-text" title={row.name}>{column.render(row, ctx)}</span>
                    </span>
                  ) : (
                    <span className="bpg-cell-text">{column.render(row, ctx)}</span>
                  )}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
