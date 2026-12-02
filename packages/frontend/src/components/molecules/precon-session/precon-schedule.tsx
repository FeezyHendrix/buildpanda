import { useMemo, useState } from "react";
import { Badge } from "@/components/atoms/badge";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/atoms/table";
import { FilterTabs } from "@/components/molecules/filter-tabs";
import { ContentText } from "@/components/molecules/rich-content";
import { RowFocusAvatars, focusByRow } from "@/components/molecules/precon-session/presence-avatars";
import { buildSchedule, type ScheduleGroup } from "@/components/molecules/precon-session/schedule-model";
import type { PreconBoqRow, PreconSnapshot, PresenceUser } from "@/api/precon";
import type { LengthUnit } from "@/api/takeoffs";
import { useHasOrgPermission } from "@/hooks/use-organization";
import { isVersionConflict, usePreconPresence, useUpdatePreconRow } from "@/hooks/use-precon";
import { useTakeoffAccess, useUpdateTakeoff } from "@/hooks/use-takeoffs";
import { useSession } from "@/stores/auth";
import { getApiErrorMessage } from "@/lib/api-error";
import { displayMeasure, useMeasureProfile } from "@/lib/measure-profile";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

const naira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 });
const NO_USERS: PresenceUser[] = [];
const UNIT_TABS: readonly { value: LengthUnit; label: string }[] = [
  { value: "mm", label: "mm" },
  { value: "m", label: "m" },
];

interface Props {
  sessionId: string;
  snapshot: PreconSnapshot;
  selectedRowId: string | null;
  onSelectRow: (rowId: string | null, sheetId?: string | null) => void;
}

interface RowProps {
  row: PreconBoqRow;
  sessionId: string;
  selected: boolean;
  traced: boolean;
  canEdit: boolean;
  lengthUnit: LengthUnit;
  focusedBy: PresenceUser[];
  onSelect: () => void;
}

function ScheduleRow({ row, sessionId, selected, traced, canEdit, lengthUnit, focusedBy, onSelect }: RowProps) {
  const update = useUpdatePreconRow(sessionId);
  const [rateDraft, setRateDraft] = useState<string | null>(null);

  const commitRate = () => {
    const raw = rateDraft;
    setRateDraft(null);
    if (raw === null || raw.trim() === "") return;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0 || value === row.rate) return;
    update.mutate(
      { rowId: row.id, input: { version: row.version, changes: { rate: value } } },
      {
        onError: (error) =>
          toast(isVersionConflict(error) ? "Someone else changed this row. It has been refreshed; enter the rate again." : getApiErrorMessage(error, "Could not save the rate."), "error"),
      },
    );
  };

  return (
    <TableRow onClick={onSelect} aria-selected={selected} className={cn(selected && "bg-primary-50 hover:bg-primary-50")}>
      <TableCell>
        <div className="flex min-w-0 items-center gap-2">
          {/* the button makes the row reachable by keyboard; the row click is the mouse shortcut */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect();
            }}
            className={cn("min-w-0 truncate text-left font-medium outline-none focus-visible:underline", selected ? "text-primary-700" : "text-gray-900")}
          >
            <ContentText value={row.description} />
          </button>
          <RowFocusAvatars users={focusedBy} />
          {traced ? null : <Badge tone="warning">No shape</Badge>}
        </div>
      </TableCell>
      <TableCell align="right" className="whitespace-nowrap tabular-nums text-gray-700">
        {displayMeasure(row.qty, row.unit, lengthUnit)}
      </TableCell>
      <TableCell align="right">
        {canEdit ? (
          <input
            aria-label={`Rate for ${row.description}`}
            inputMode="decimal"
            placeholder="Add rate"
            value={rateDraft ?? row.rate ?? ""}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => setRateDraft(e.target.value)}
            onBlur={commitRate}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") setRateDraft(null);
            }}
            className="h-8 w-24 rounded-md border border-transparent bg-transparent px-2 text-right text-[13px] tabular-nums text-gray-800 outline-none placeholder:text-gray-400 hover:border-line focus:border-primary-500 focus:bg-white"
          />
        ) : (
          <span className="tabular-nums text-gray-700">{row.rate !== null ? row.rate.toLocaleString("en") : "—"}</span>
        )}
      </TableCell>
      <TableCell align="right" className="whitespace-nowrap font-medium tabular-nums text-gray-900">
        {row.amount !== null ? naira.format(row.amount) : <span className="font-normal text-gray-400">Unpriced</span>}
      </TableCell>
    </TableRow>
  );
}
ScheduleRow.displayName = "ScheduleRow";

function GroupHeading({ group, lengthUnit }: { group: ScheduleGroup; lengthUnit: LengthUnit }) {
  const quantities = Object.entries(group.quantities)
    .map(([unit, sum]) => displayMeasure(sum, unit, lengthUnit))
    .join(" · ");
  return (
    <tr className="border-b border-line-hair bg-surface-alt">
      <th scope="colgroup" colSpan={2} className="px-4 py-2 text-left text-[13px] font-semibold text-gray-900">
        {group.name}
        <span className="ml-2 font-normal text-ink-muted">{quantities}</span>
      </th>
      <td colSpan={2} className="px-4 py-2 text-right text-[13px] font-semibold tabular-nums text-gray-900">
        {group.amount !== null ? naira.format(group.amount) : ""}
      </td>
    </tr>
  );
}
GroupHeading.displayName = "GroupHeading";

/**
 * The take-off read as a table beside the sheet: every shape drawn is a line,
 * grouped the way the person named it. It follows the same live feed as the
 * list, so a row another person adds or edits appears here as they do it, and
 * their avatar marks the row they are on. Picking a row lights its shape.
 */
export function PreconSchedule({ sessionId, snapshot, selectedRowId, onSelectRow }: Props) {
  const { plain, lengthUnit } = useMeasureProfile();
  const canEdit = useHasOrgPermission("takeoffs", "edit");
  const { canMeasure } = useTakeoffAccess();
  const takeoffId = snapshot.session.takeoffId ?? "";
  const updateTakeoff = useUpdateTakeoff(takeoffId);
  const presence = usePreconPresence(sessionId);
  const { data: auth } = useSession();
  const focused = useMemo(() => focusByRow(presence, auth?.user?.id ?? null), [presence, auth?.user?.id]);
  const schedule = useMemo(() => buildSchedule(snapshot.rows, snapshot.geometries), [snapshot.rows, snapshot.geometries]);
  const others = new Set(presence.filter((p) => p.id !== auth?.user?.id).map((p) => p.id)).size;
  const total = plain ? snapshot.summary.measuredTotal : snapshot.summary.grandTotal;

  return (
    <aside className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-line bg-white" aria-label="Schedule">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line p-3">
        <h2 className="text-sm font-semibold text-gray-900">Schedule</h2>
        <p className="text-xs text-ink-muted">
          {schedule.rowCount} line{schedule.rowCount === 1 ? "" : "s"}
          {others > 0 ? ` · ${others} other ${others === 1 ? "person" : "people"} here now` : ""}
        </p>
        {takeoffId && canMeasure ? (
          <FilterTabs
            className="ml-auto"
            items={UNIT_TABS}
            value={lengthUnit}
            ariaLabel="Unit for lengths"
            onChange={(next) => updateTakeoff.mutate({ lengthUnit: next }, { onError: (e) => toast(getApiErrorMessage(e, "Could not change the unit."), "error") })}
          />
        ) : null}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {schedule.rowCount === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-ink-muted">Nothing measured yet. Draw on the sheet and each shape becomes a line here.</p>
        ) : (
          <Table>
            <TableHead>
              <tr>
                <TableHeaderCell>Item</TableHeaderCell>
                <TableHeaderCell align="right">Quantity</TableHeaderCell>
                <TableHeaderCell align="right">Rate (₦)</TableHeaderCell>
                <TableHeaderCell align="right">Amount</TableHeaderCell>
              </tr>
            </TableHead>
            {schedule.groups.map((group) => (
              <TableBody key={group.name}>
                <GroupHeading group={group} lengthUnit={lengthUnit} />
                {group.rows.map((row) => (
                  <ScheduleRow
                    key={row.id}
                    row={row}
                    sessionId={sessionId}
                    selected={row.id === selectedRowId}
                    traced={schedule.sheetByRow.has(row.id)}
                    canEdit={canEdit}
                    lengthUnit={lengthUnit}
                    focusedBy={focused.get(row.id) ?? NO_USERS}
                    onSelect={() => onSelectRow(row.id === selectedRowId ? null : row.id, schedule.sheetByRow.get(row.id) ?? null)}
                  />
                ))}
              </TableBody>
            ))}
          </Table>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-gray-50 p-3">
        <div>
          <p className="text-xs text-ink-muted">
            {plain ? "Total" : "Draft total"} · {schedule.pricedCount} of {schedule.rowCount} priced
          </p>
          <p className="text-lg font-medium tabular-nums text-gray-900">{naira.format(total)}</p>
        </div>
        {schedule.rowCount === 0 ? null : schedule.untracedCount === 0 ? (
          <Badge tone="success" dot>
            Every line has a shape on a drawing
          </Badge>
        ) : (
          <Badge tone="warning" dot>
            {schedule.untracedCount} line{schedule.untracedCount === 1 ? " has" : "s have"} no shape on a drawing
          </Badge>
        )}
      </div>
    </aside>
  );
}
PreconSchedule.displayName = "PreconSchedule";
