import type { StructuredProgramme } from "@/api/programme-import";

/** Says when Panda AI read the programme, and what to check against the file. */
export function ProgrammeReadNotice({ result }: { result: StructuredProgramme }) {
  const warnings = result.warnings ?? [];
  if (result.readBy !== "panda-ai" && warnings.length === 0) return null;
  return (
    <div role="note" className="border border-line-hair bg-surface-alt p-3 text-sm text-ink">
      {result.readBy === "panda-ai" ? (
        <p>
          Panda AI read this programme from your file and arranged it into phases. Check the dates and links against the
          file; you can edit any activity after the import.
        </p>
      ) : null}
      {warnings.length > 0 ? (
        <ul className={result.readBy === "panda-ai" ? "mt-2 space-y-1" : "space-y-1"}>
          {warnings.map((w) => (
            <li key={w} className="flex gap-2 text-warning-700">
              <span aria-hidden="true">!</span>
              <span>{w}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

ProgrammeReadNotice.displayName = "ProgrammeReadNotice";
