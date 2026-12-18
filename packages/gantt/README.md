# @buildpanda/gantt

A critical path scheduling engine and a Gantt chart for React, in the manner of
Microsoft Project. MIT licence. The engine has no dependencies and runs in the
browser and in Node, so a server and its web app place tasks the same way.

## The engine

```ts
import { schedule } from "@buildpanda/gantt";

const result = schedule({
  projectStart: "2026-01-05",
  calendar: { workingDays: [1, 2, 3, 4, 5], holidays: ["2026-01-01"] },
  tasks: [
    { id: "dig", duration: 2 },
    { id: "pour", duration: 1, links: [{ predecessorId: "dig", type: "FS", lag: 0 }] },
    { id: "cure", duration: 5, links: [{ predecessorId: "pour", type: "FS", lag: 0 }], constraint: { type: "SNET", date: "2026-01-12" } },
  ],
});
// result.tasks[i]: start, finish, early and late dates, totalFloat, freeFloat, critical
// result.projectFinish, result.problems (loops, constraints that cannot be met)
```

The engine does the following:

- It runs a forward pass and a backward pass over a working-day calendar (working weekdays and holidays).
- It supports finish-to-start, start-to-start, finish-to-finish and start-to-finish links, with lag or lead in working days.
- It supports these constraints: as soon as possible, start or finish no earlier than, start or finish no later than, must start on, and must finish on.
- A manually scheduled task keeps its dates. Work in progress runs from its actual start.
- A summary task rolls up the tasks under it. A link on a summary applies to every task under it.
- Total float and free float are in working days. If a task is not finished and its total float is zero or less, the task is critical.
- It reports a loop of links instead of failing. It ignores the links inside the loop and schedules the rest.
- Each task records its `driver`: the link, constraint date, actual start, manual date or programme start that placed it.

`startReason(driver, nameOf, formatDate)` turns a driver into one plain
sentence, for example "Starts after Blinding finishes, then 2 working days."
`rippleOf(input, { id, start })` (or `{ id, finish }`) reports which tasks a
change would move and how many working days the project finish would move.
Use it for a preview before a change is saved.

`parsePredecessors` and `formatPredecessors` read and write the Predecessors
column as Microsoft Project writes it, for example `3`, `3FS+2d` and `5SS-1d`.

## The chart

```tsx
import { Gantt } from "@buildpanda/gantt/react";
import "@buildpanda/gantt/gantt.css";

<Gantt
  rows={rows}
  calendar={calendar}
  zoom="week"
  today="2026-01-14"
  onMove={(id, start) => save(id, { start })}
  onResize={(id, finish) => save(id, { finish })}
  onLink={({ predecessorId, successorId, type }) => link(predecessorId, successorId, type)}
  onUnlink={({ predecessorId, successorId }) => unlink(predecessorId, successorId)}
  onEditCell={(id, column, value) => edit(id, column, value)}
/>
```

The chart draws what it is given and reports what the person did. The host app
reschedules, usually with the engine, and passes the new rows back. It has these parts:

- The table shows the row number, task name with collapsible summaries, duration, start, finish and predecessors. A Total Float column is available as `FLOAT_COLUMN`. Double-click a cell to edit it.
- The timeline has days, weeks or months, a shaded column for each day off, and a line for today.
- A bar is blue, or red on the critical path. A summary is a black bracket and a milestone is a diamond. A bar can also show its progress, a baseline under it, and a float line after it.
- To move a bar, drag it. To change its length, drag its right end. To link two bars, drag from a round handle onto another bar. The end you start from and the half of the bar you drop on set the link type.
- To remove a link, click its arrow and then press Remove link or the Delete key.
- On a narrow screen the table shows only the row number and the name, so the timeline stays in view.
- Pass `preview` to show, during a drag, where other rows would land (dashed outlines) and a short note, such as the change to the finish.
- A row can carry `markers` (a finish-by arrow, or a hatched period such as a delay) and `indicators` (icons in the first column, each with its sentence as the tooltip).
- `links="selected"` draws only the selected row's links, or the critical path's links when no row is selected.
- `visibleIds` filters the rows. The row numbers stay those of the full list, as task IDs do in Microsoft Project.
- The `fit` zoom fits the whole programme in the frame. A `ref` gives `scrollToDate` and `scrollToRow`.
- A row of kind `group` is a heading with no dates or bar.

Every colour and size is a CSS variable on `.bpg`, for example `--bpg-bar`,
`--bpg-critical` and `--bpg-row-h`. Set the variables to restyle the chart.

## Tests

```sh
pnpm --filter @buildpanda/gantt test
```
