import { Switcher } from "@/components/atoms/switcher";

interface ChargesVatRowProps {
  value: boolean;
  onChange: (value: boolean) => void;
}

/** The company's VAT switch. Off means nothing it bills carries VAT. */
export function ChargesVatRow({ value, onChange }: ChargesVatRowProps) {
  return (
    <div className="flex items-start justify-between gap-3 border border-line-hair p-3">
      <span className="text-sm text-gray-700">
        <span className="block font-medium text-gray-900">We charge VAT</span>
        <span className="mt-0.5 block text-xs text-gray-500">
          Turn on if your company is registered for VAT. New estimates, certificates and claims then add it.
          Anything already sent keeps the VAT it was sent with.
        </span>
      </span>
      <Switcher value={value ? "yes" : "no"} onChange={(v) => onChange(v === "yes")} />
    </div>
  );
}

ChargesVatRow.displayName = "ChargesVatRow";
