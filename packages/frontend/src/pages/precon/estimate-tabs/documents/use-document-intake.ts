import { useCallback, useEffect, useRef, useState } from "react";
import type { AddDocumentInput, DocumentConflict, DuplicateDocumentDetails, RevisionDecisionDetails } from "@/api/tenders";
import { useUploadFile } from "@/hooks/use-files";
import { useAddDocument } from "@/hooks/use-tender";
import { errorDetails, getApiErrorMessage } from "@/lib/api-error";
import { parseDocumentName, type ParsedDocumentName } from "@/lib/tender-meta";

export type IntakeState =
  | { phase: "uploading"; percent: number }
  | { phase: "registering" }
  /** The same bytes are already in the register. */
  | { phase: "duplicate"; conflict: DuplicateDocumentDetails }
  /** The sheet number is taken by a different file: a person says what this one is. */
  | { phase: "revision"; conflict: RevisionDecisionDetails }
  | { phase: "done"; replaced: boolean }
  | { phase: "skipped" }
  | { phase: "failed"; message: string };

export interface IntakeItem {
  id: string;
  name: string;
  parsed: ParsedDocumentName;
  state: IntakeState;
}

export type IntakeChoice = "replace" | "keep_both" | "add_anyway" | "skip";

interface Held { file: File; fileId: string | null; decision: Pick<AddDocumentInput, "replaces" | "allowDuplicate"> }

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Takes files into the document register. Uploading only stores a file and
 * lists it: nothing is analysed, nothing is replaced and no one is notified.
 * When the register cannot tell what a file is, the item waits for a person.
 * The state lives above the tabs, so leaving the Documents tab loses nothing.
 */
export function useDocumentIntake(proposalId: string) {
  const [items, setItems] = useState<IntakeItem[]>([]);
  // documents added in this visit, so the register can show where each one landed
  const [freshIds, setFreshIds] = useState<ReadonlySet<string>>(() => new Set());
  const held = useRef(new Map<string, Held>());
  const sequence = useRef(0);
  const upload = useUploadFile();
  const add = useAddDocument(proposalId);

  const patch = useCallback((id: string, state: IntakeState) => {
    setItems((list) => list.map((item) => (item.id === id ? { ...item, state } : item)));
  }, []);

  const register = useCallback(
    async (id: string, parsed: ParsedDocumentName) => {
      const entry = held.current.get(id);
      if (!entry?.fileId) return;
      patch(id, { phase: "registering" });
      try {
        const register = await add.mutateAsync({
          fileId: entry.fileId,
          label: parsed.title,
          kind: parsed.kind,
          sheetCode: parsed.sheetCode ?? undefined,
          revision: parsed.revision ?? undefined,
          discipline: parsed.discipline ?? undefined,
          receivedOn: today(),
          ...entry.decision,
        });
        held.current.delete(id);
        const added = register.find((document) => document.fileId === entry.fileId);
        if (added) {
          setFreshIds((ids) => new Set(ids).add(added.id));
          // the tint is a one-off: forget the row once it has played, so it never replays on a later visit to the tab
          window.setTimeout(() => setFreshIds((ids) => new Set([...ids].filter((id) => id !== added.id))), 2000);
        }
        patch(id, { phase: "done", replaced: typeof entry.decision.replaces === "string" });
      } catch (err) {
        const conflict = errorDetails<DocumentConflict>(err);
        if (conflict?.reason === "duplicate_document") patch(id, { phase: "duplicate", conflict });
        else if (conflict?.reason === "revision_decision_needed") patch(id, { phase: "revision", conflict });
        else patch(id, { phase: "failed", message: getApiErrorMessage(err, "The file was stored but not added to the register.") });
      }
    },
    [add, patch],
  );

  const start = useCallback(
    async (id: string, parsed: ParsedDocumentName) => {
      const entry = held.current.get(id);
      if (!entry) return;
      try {
        if (!entry.fileId) {
          patch(id, { phase: "uploading", percent: 0 });
          const uploaded = await upload.mutateAsync({ file: entry.file, onProgress: (percent) => patch(id, { phase: "uploading", percent }) });
          entry.fileId = uploaded.id;
        }
      } catch (err) {
        patch(id, { phase: "failed", message: getApiErrorMessage(err, "The upload did not finish.") });
        return;
      }
      await register(id, parsed);
    },
    [patch, register, upload],
  );

  const addFiles = useCallback(
    (files: File[]) => {
      const fresh = files.map((file) => {
        const id = `intake-${++sequence.current}`;
        held.current.set(id, { file, fileId: null, decision: {} });
        return { id, name: file.name, parsed: parseDocumentName(file.name), state: { phase: "uploading", percent: 0 } as IntakeState };
      });
      setItems((list) => [...list, ...fresh]);
      for (const item of fresh) void start(item.id, item.parsed);
    },
    [start],
  );

  /** A person's answer for a file the register could not place. Nothing is replaced unless they say so. */
  const resolve = useCallback(
    (item: IntakeItem, choice: IntakeChoice) => {
      const entry = held.current.get(item.id);
      if (!entry) return;
      if (choice === "skip") {
        held.current.delete(item.id);
        patch(item.id, { phase: "skipped" });
        return;
      }
      if (choice === "add_anyway") entry.decision.allowDuplicate = true;
      if (choice === "keep_both") entry.decision.replaces = null;
      if (choice === "replace" && item.state.phase === "revision") entry.decision.replaces = item.state.conflict.candidatePlanId;
      void register(item.id, item.parsed);
    },
    [patch, register],
  );

  const retry = useCallback((item: IntakeItem) => void start(item.id, item.parsed), [start]);

  const clearFinished = useCallback(() => {
    setItems((list) => list.filter((item) => item.state.phase !== "done" && item.state.phase !== "skipped"));
  }, []);

  // Once every file has landed or been skipped, the list has said what it had to say: it clears itself.
  const settled = items.length > 0 && items.every((item) => item.state.phase === "done" || item.state.phase === "skipped");
  useEffect(() => {
    if (!settled) return;
    const timer = window.setTimeout(clearFinished, 6000);
    return () => window.clearTimeout(timer);
  }, [settled, clearFinished]);

  const waiting = items.filter((item) => item.state.phase === "duplicate" || item.state.phase === "revision").length;
  const active = items.filter((item) => item.state.phase === "uploading" || item.state.phase === "registering").length;
  return { items, freshIds, addFiles, resolve, retry, clearFinished, waiting, active };
}

export type DocumentIntake = ReturnType<typeof useDocumentIntake>;
