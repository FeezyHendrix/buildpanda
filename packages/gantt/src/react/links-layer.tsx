import { arrowHead, linkPath, type BarBox } from "./link-paths.ts";
import type { GanttRow } from "./types.ts";

export interface LinkKey {
  predecessorId: string;
  successorId: string;
}

export const sameLink = (a: LinkKey | null, b: LinkKey) => Boolean(a && a.predecessorId === b.predecessorId && a.successorId === b.successorId);

interface LinksLayerProps {
  rows: readonly GanttRow[];
  boxes: ReadonlyMap<string, BarBox>;
  selected: LinkKey | null;
  onSelect(link: LinkKey | null, at?: { x: number; y: number }): void;
  selectable: boolean;
  /** Draw only this row's links; null draws only the critical path's links. Leave out to draw every link. */
  only?: string | null;
}

const LINK_NAMES = { FS: "finish to start", SS: "start to start", FF: "finish to finish", SF: "start to finish" } as const;

/**
 * Every link between two rows that are showing. A link on the critical path
 * (both ends critical) is drawn in the critical colour. Each path has a wide
 * transparent twin so a thin line is still easy to click.
 */
export function LinksLayer({ rows, boxes, selected, onSelect, selectable, only }: LinksLayerProps) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const paths = rows.flatMap((row) =>
    (row.links ?? []).flatMap((link) => {
      const from = boxes.get(link.predecessorId);
      const to = boxes.get(row.id);
      if (!from || !to) return [];
      const key = { predecessorId: link.predecessorId, successorId: row.id };
      const critical = Boolean(byId.get(link.predecessorId)?.critical && row.critical);
      if (only !== undefined && (only === null ? !critical : link.predecessorId !== only && row.id !== only)) return [];
      const path = linkPath(link.type, from, to);
      const name = `${byId.get(link.predecessorId)?.name ?? "Task"} to ${row.name}, ${LINK_NAMES[link.type]}${link.lag ? `, ${link.lag > 0 ? "+" : ""}${link.lag} days` : ""}`;
      return [{ key, critical, path, name }];
    }),
  );

  return (
    <g className="bpg-links">
      {paths.map(({ key, critical, path, name }) => {
        const active = sameLink(selected, key);
        const cls = `bpg-link${critical ? " bpg-link--critical" : ""}${active ? " bpg-link--selected" : ""}`;
        return (
          <g key={`${key.predecessorId}>${key.successorId}`} className={cls}>
            <title>{name}</title>
            <path className="bpg-link-line" d={path.d} />
            <path className="bpg-link-arrow" d={arrowHead(path.arrow)} />
            {selectable ? (
              <path
                className="bpg-link-hit"
                d={path.d}
                role="button"
                aria-label={`Link from ${name}`}
                aria-pressed={active}
                tabIndex={0}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(active ? null : key, { x: path.arrow.x, y: path.arrow.y });
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect(active ? null : key, { x: path.arrow.x, y: path.arrow.y });
                  }
                }}
              />
            ) : null}
          </g>
        );
      })}
    </g>
  );
}
