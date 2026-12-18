import { workingTime, type WorkingTime } from "./calendar.ts";
import type { Link, ScheduleDriver, ScheduleInput, ScheduleProblem, ScheduleResult, ScheduleTask, ScheduledTask } from "./types.ts";

/**
 * Inside the engine a task occupies working-day positions [es, ef): it starts at
 * the beginning of position es and finishes at the end of position ef - 1. A
 * milestone has es === ef and sits at the end of position es - 1, so a
 * milestone after a task that finishes on Friday is shown on that Friday and
 * the task after the milestone starts on Monday, as in Microsoft Project.
 */
interface Node {
  task: ScheduleTask;
  duration: number;
  preds: Link[];
  succs: { taskId: string; link: Link }[];
  es: number;
  ef: number;
  ls: number;
  lf: number;
  driver: ScheduleDriver;
}

const round = (n: number) => Math.round(Number.isFinite(n) ? n : 0);

/** Links on a summary stand for links on every task under it. */
function leavesOf(id: string, children: Map<string, string[]>): string[] {
  const kids = children.get(id);
  if (!kids || kids.length === 0) return [id];
  return kids.flatMap((kid) => leavesOf(kid, children));
}

/** Tasks that wait on themselves through their links: Tarjan's strongly connected groups larger than one. */
function loops(nodes: Map<string, Node>): Set<string> {
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const inLoop = new Set<string>();
  let counter = 0;
  function visit(id: string): void {
    index.set(id, counter);
    low.set(id, counter++);
    stack.push(id);
    onStack.add(id);
    for (const s of nodes.get(id)!.succs) {
      if (!index.has(s.taskId)) {
        visit(s.taskId);
        low.set(id, Math.min(low.get(id)!, low.get(s.taskId)!));
      } else if (onStack.has(s.taskId)) {
        low.set(id, Math.min(low.get(id)!, index.get(s.taskId)!));
      }
    }
    if (low.get(id) !== index.get(id)) return;
    const group: string[] = [];
    let member: string;
    do {
      member = stack.pop()!;
      onStack.delete(member);
      group.push(member);
    } while (member !== id);
    if (group.length > 1) group.forEach((m) => inLoop.add(m));
  }
  for (const id of nodes.keys()) if (!index.has(id)) visit(id);
  return inLoop;
}

/** Kahn's order of a graph with no loops left in it. */
function order(nodes: Map<string, Node>): string[] {
  const indegree = new Map([...nodes.keys()].map((id) => [id, 0]));
  for (const node of nodes.values()) for (const s of node.succs) indegree.set(s.taskId, (indegree.get(s.taskId) ?? 0) + 1);
  const queue = [...indegree].filter(([, n]) => n === 0).map(([id]) => id);
  const sorted: string[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    sorted.push(id);
    for (const s of nodes.get(id)!.succs) {
      const left = indegree.get(s.taskId)! - 1;
      indegree.set(s.taskId, left);
      if (left === 0) queue.push(s.taskId);
    }
  }
  return sorted;
}

/** Where a link lets its successor start, as an early start. */
function earliestFrom(pred: Node, link: Link, duration: number): number {
  switch (link.type) {
    case "SS": return pred.es + link.lag;
    case "FF": return pred.ef + link.lag - duration;
    case "SF": return pred.es + link.lag - duration;
    default: return pred.ef + link.lag;
  }
}

/** The latest a link lets its predecessor finish, given where the successor sits late. */
function latestFinishFor(succ: Node, link: Link, duration: number): number {
  switch (link.type) {
    case "SS": return succ.ls - link.lag + duration;
    case "FF": return succ.lf - link.lag;
    case "SF": return succ.lf - link.lag + duration;
    default: return succ.ls - link.lag;
  }
}

/** How far a task's early finish is from pushing this successor. */
function gapTo(pred: Node, succ: Node, link: Link): number {
  switch (link.type) {
    case "SS": return succ.es - link.lag - pred.es;
    case "FF": return succ.ef - link.lag - pred.ef;
    case "SF": return succ.ef - link.lag - pred.es;
    default: return succ.es - link.lag - pred.ef;
  }
}

export function schedule(input: ScheduleInput): ScheduleResult {
  const time = workingTime(input.calendar);
  const problems: ScheduleProblem[] = [];
  const known = new Map(input.tasks.map((t) => [t.id, t]));
  const children = new Map<string, string[]>();
  for (const t of input.tasks) {
    if (t.parentId && known.has(t.parentId) && t.parentId !== t.id) {
      children.set(t.parentId, [...(children.get(t.parentId) ?? []), t.id]);
    }
  }
  const isSummary = (id: string) => (children.get(id)?.length ?? 0) > 0;

  const nodes = new Map<string, Node>();
  for (const task of input.tasks) {
    if (isSummary(task.id)) continue;
    const duration = Math.max(0, round(task.duration));
    nodes.set(task.id, { task, duration, preds: [], succs: [], es: 0, ef: 0, ls: 0, lf: 0, driver: { kind: "start" } });
  }
  for (const task of input.tasks) {
    for (const link of task.links ?? []) {
      if (!known.has(link.predecessorId)) {
        problems.push({ taskId: task.id, kind: "unknown-predecessor", message: `Waits on a task that does not exist (${link.predecessorId}).` });
        continue;
      }
      const lag = round(link.lag);
      for (const succId of leavesOf(task.id, children)) {
        for (const predId of leavesOf(link.predecessorId, children)) {
          if (predId === succId) continue;
          const normal: Link = { predecessorId: predId, type: link.type, lag };
          nodes.get(succId)!.preds.push(normal);
          nodes.get(predId)!.succs.push({ taskId: succId, link: normal });
        }
      }
    }
  }

  const looped = loops(nodes);
  if (looped.size > 0) {
    for (const id of looped) problems.push({ taskId: id, kind: "loop", message: "Its links make it wait on itself; the links inside the loop are ignored." });
    for (const node of nodes.values()) {
      if (!looped.has(node.task.id)) continue;
      node.preds = node.preds.filter((l) => !looped.has(l.predecessorId));
      node.succs = node.succs.filter((s) => !looped.has(s.taskId));
    }
    for (const node of nodes.values()) node.succs = node.succs.filter((s) => !(looped.has(s.taskId) && looped.has(node.task.id)));
  }
  const sequence = order(nodes);

  const start = time.index(input.projectStart);
  forwardPass(sequence, nodes, time, start);
  const finish = Math.max(start, ...[...nodes.values()].map((n) => n.ef));
  backwardPass(sequence, nodes, time, finish);

  for (const node of nodes.values()) {
    const c = node.task.constraint;
    // Only a deadline-like or fixed date can be broken; a "no earlier than" date just pushes the task.
    const breakable = c?.type === "SNLT" || c?.type === "FNLT" || c?.type === "MSO" || c?.type === "MFO";
    if (breakable && node.ls < node.es) {
      problems.push({ taskId: node.task.id, kind: "constraint", message: "Its constraint date cannot be met with its links." });
    }
  }

  const scheduled = new Map<string, ScheduledTask>();
  for (const node of nodes.values()) scheduled.set(node.task.id, describe(node, nodes, time, finish));
  for (const task of input.tasks) if (isSummary(task.id)) rollUp(task.id, children, scheduled, time);

  return {
    tasks: input.tasks.map((t) => scheduled.get(t.id)!),
    projectStart: time.date(start),
    projectFinish: time.date(Math.max(start, finish - 1)),
    problems,
  };
}

function forwardPass(sequence: string[], nodes: Map<string, Node>, time: WorkingTime, projectStart: number): void {
  for (const id of sequence) {
    const node = nodes.get(id)!;
    const { task, duration } = node;
    const milestone = duration === 0;
    // A date given to a milestone means the end of that day.
    const at = (date: string) => time.index(date) + (milestone ? 1 : 0);
    let es: number;
    let driver: ScheduleDriver = { kind: "start" };

    if (task.actualStart) {
      es = at(task.actualStart);
      driver = { kind: "actual", date: task.actualStart };
    } else if (task.manual) {
      es = at(task.manual.start);
      driver = { kind: "manual" };
    } else {
      es = projectStart + (milestone ? 1 : 0);
      // A later candidate takes over; on a tie the link explains the date better than a pin does.
      for (const link of node.preds) {
        const from = earliestFrom(nodes.get(link.predecessorId)!, link, duration);
        if (from > es || (from === es && driver.kind === "start")) {
          es = from;
          driver = { kind: "link", predecessorId: link.predecessorId, type: link.type, lag: link.lag };
        }
      }
      const c = task.constraint;
      if (c?.date) {
        const day = time.index(c.date);
        const pinned = { kind: "constraint", type: c.type, date: c.date } as const;
        const later = (candidate: number) => {
          if (candidate > es || (candidate === es && driver.kind === "start")) {
            es = candidate;
            driver = pinned;
          }
        };
        if (c.type === "SNET") later(at(c.date));
        if (c.type === "FNET") later(day + 1 - duration);
        if (c.type === "MSO") { es = at(c.date); driver = pinned; }
        if (c.type === "MFO") { es = day + 1 - duration; driver = pinned; }
      }
    }

    node.es = es;
    node.driver = driver;
    node.ef = task.actualFinish ? Math.max(es, time.index(task.actualFinish) + 1) : es + duration;
    if (task.manual && !task.actualFinish) node.ef = Math.max(es, time.index(task.manual.finish) + (milestone ? 0 : 1));
  }
}

function backwardPass(sequence: string[], nodes: Map<string, Node>, time: WorkingTime, projectFinish: number): void {
  for (const id of [...sequence].reverse()) {
    const node = nodes.get(id)!;
    const length = node.ef - node.es;
    let lf = projectFinish;
    for (const s of node.succs) lf = Math.min(lf, latestFinishFor(nodes.get(s.taskId)!, s.link, length));
    const c = node.task.constraint;
    if (c?.date) {
      const day = time.index(c.date);
      if (c.type === "SNLT") lf = Math.min(lf, day + length + (length === 0 ? 1 : 0));
      if (c.type === "FNLT") lf = Math.min(lf, day + 1);
    }
    // Pinned work cannot move later than where it is.
    const pinned = c?.type === "MSO" || c?.type === "MFO" || Boolean(node.task.manual) || Boolean(node.task.actualStart);
    if (pinned) lf = Math.min(lf, node.ef);
    node.lf = lf;
    node.ls = lf - length;
  }
}

function describe(node: Node, nodes: Map<string, Node>, time: WorkingTime, projectFinish: number): ScheduledTask {
  const length = node.ef - node.es;
  const milestone = length === 0;
  const startOf = (pos: number) => time.date(milestone ? Math.max(pos - 1, 0) : pos);
  const finishOf = (pos: number) => time.date(Math.max(pos - 1, 0));
  const totalFloat = node.ls - node.es;
  let free = node.succs.length === 0 ? projectFinish - node.ef : Number.POSITIVE_INFINITY;
  for (const s of node.succs) free = Math.min(free, gapTo(node, nodes.get(s.taskId)!, s.link));
  const done = Boolean(node.task.actualFinish) || (node.task.percentComplete ?? 0) >= 100;
  return {
    id: node.task.id,
    start: startOf(node.es),
    finish: milestone ? startOf(node.es) : finishOf(node.ef),
    duration: length,
    earlyStart: startOf(node.es),
    earlyFinish: milestone ? startOf(node.es) : finishOf(node.ef),
    lateStart: startOf(node.ls),
    lateFinish: milestone ? startOf(node.ls) : finishOf(node.lf),
    totalFloat,
    freeFloat: totalFloat < 0 ? 0 : Math.max(0, Math.min(free, totalFloat)),
    critical: !done && totalFloat <= 0,
    summary: false,
    milestone,
    driver: node.driver,
  };
}

/** A summary spans its children and is critical when any of them is. */
function rollUp(id: string, children: Map<string, string[]>, scheduled: Map<string, ScheduledTask>, time: WorkingTime): ScheduledTask {
  const done = scheduled.get(id);
  if (done) return done;
  const kids = (children.get(id) ?? []).map((kid) => rollUp(kid, children, scheduled, time));
  const first = (dates: string[]) => dates.reduce((a, b) => (a < b ? a : b));
  const last = (dates: string[]) => dates.reduce((a, b) => (a > b ? a : b));
  const start = first(kids.map((k) => k.start));
  const finish = last(kids.map((k) => k.finish));
  const totalFloat = Math.min(...kids.map((k) => k.totalFloat));
  const result: ScheduledTask = {
    id,
    start,
    finish,
    duration: time.count(start, finish),
    earlyStart: first(kids.map((k) => k.earlyStart)),
    earlyFinish: last(kids.map((k) => k.earlyFinish)),
    lateStart: first(kids.map((k) => k.lateStart)),
    lateFinish: last(kids.map((k) => k.lateFinish)),
    totalFloat,
    freeFloat: Math.min(...kids.map((k) => k.freeFloat)),
    critical: kids.some((k) => k.critical),
    summary: true,
    milestone: false,
    driver: { kind: "summary" },
  };
  scheduled.set(id, result);
  return result;
}
