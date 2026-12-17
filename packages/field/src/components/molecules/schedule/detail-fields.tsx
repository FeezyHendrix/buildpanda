import { Card } from "@/components/atoms";
export interface DetailField {
    label: string;
    value: string | null | undefined;
}
/** What a label/value pair shows when nothing is recorded — the web's dash. */
export const ABSENT_VALUE = "Not set";
/**
 * Label/value pairs for a record. Every field stays in place and an empty one
 * shows a dash, as the web's key-date and stage cards do, so the crew can see
 * what is *not* recorded as well as what is.
 */
export function DetailFields({ fields }: {
    fields: readonly DetailField[];
}) {
    return (<Card>
      {fields.map((field) => (<div key={field.label} className="flex min-h-12 items-baseline justify-between gap-6 px-4 py-3">
          <span className="shrink-0 text-sm text-ink-muted">{field.label}</span>
          <span className={`min-w-0 break-words text-right text-base ${field.value ? "font-medium text-ink" : "text-grey-400"}`}>{field.value || ABSENT_VALUE}</span>
        </div>))}
    </Card>);
}
