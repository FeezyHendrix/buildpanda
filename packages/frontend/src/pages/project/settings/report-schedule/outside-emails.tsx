import { useState } from "react";
import { Button } from "@/components/atoms/button";
import { Input } from "@/components/atoms/input";

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const MAX = 20;

/** Addresses outside the workspace, such as a client's director or a bank's surveyor. */
export function OutsideEmails({ value, onChange }: { value: string[]; onChange: (emails: string[]) => void }) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  function add(): void {
    const email = draft.trim().toLowerCase();
    if (!email) return;
    if (!EMAIL_RE.test(email)) return setError("Enter a full email address, for example name@company.com.");
    if (value.includes(email)) return setError("That address is already on the list.");
    if (value.length >= MAX) return setError(`You can add up to ${MAX} outside addresses.`);
    onChange([...value, email]);
    setDraft("");
    setError(null);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex max-w-md gap-2">
          <Input
            type="email"
            inputSize="sm"
            aria-label="Outside email address"
            placeholder="name@company.com"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
          />
          <Button type="button" variant="secondary" size="sm" className="h-9 shrink-0" onClick={add}>
            Add
          </Button>
      </div>
      {error ? <p role="alert" className="text-xs text-negative-600">{error}</p> : null}
      {value.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {value.map((email) => (
            <li key={email} className="inline-flex items-center gap-1 border border-[#EBEBEB] bg-white py-1 pr-1 pl-2.5 text-xs text-[#1E1E1E]">
              {email}
              <button
                  type="button"
                  aria-label={`Remove ${email}`}
                  onClick={() => onChange(value.filter((e) => e !== email))}
                  className="grid size-5 place-items-center text-gray-400 outline-none hover:text-gray-900 focus-visible:ring-2 focus-visible:ring-gray-900/10"
                >
                  <svg viewBox="0 0 12 12" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                    <path d="M2 2l8 8M10 2l-8 8" />
                  </svg>
                </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

OutsideEmails.displayName = "OutsideEmails";
