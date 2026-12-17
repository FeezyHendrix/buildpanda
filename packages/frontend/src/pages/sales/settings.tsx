import { ChargesVatRow } from "@/components/molecules/charges-vat-row";
import { ImageTextarea } from "@/components/molecules/image-textarea";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Input, INPUT_CLASS } from "@/components/atoms/input";
import { Spinner } from "@/components/atoms/spinner";
import { Label } from "@/components/atoms/label";
import { Button } from "@/components/atoms/button";
import { useOrgProfile, useUpdateOrgProfile } from "@/hooks/use-org-profile";
import { SUPPORTED_CURRENCIES, currencyLabel } from "@/lib/currency";
import { useFeatureFlag } from "@/hooks/use-feature-flags";
import type { FeatureFlagKey } from "@/lib/feature-flags";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

const selectClass = INPUT_CLASS;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const LIBRARY_LINKS: readonly { to: string; title: string; hint: string; flag?: FeatureFlagKey }[] = [
  { to: "/sales/settings/rate-library", title: "Rate library", hint: "Rate cards, build-ups and supplier quotes your estimates price against." },
  { to: "/sales/settings/templates", title: "Proposal templates", hint: "Payment stages, terms and pack text saved from a proposal for the next one." },
  { to: "/sales/settings/compliance-docs", title: "Compliance documents", hint: "Insurance, bonds and guarantees with expiry reminders.", flag: "compliance.companyDocuments" },
];

function LibraryLinks() {
  const complianceOn = useFeatureFlag("compliance.companyDocuments");
  return (
    <section className="flex flex-col gap-3 border border-line bg-white p-6">
      <h2 className="text-sm font-semibold text-gray-900">Library</h2>
      <p className="text-xs text-gray-500">What every proposal reuses. Kept once for the company.</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {LIBRARY_LINKS.filter((link) => complianceOn || link.flag !== "compliance.companyDocuments").map((link) => (
          <Link
            key={link.to}
            to={link.to}
            className="border border-line p-4 transition-colors hover:border-primary-300 hover:bg-primary-50"
          >
            <p className="text-sm font-semibold text-gray-900">{link.title}</p>
            <p className="mt-1 text-xs text-gray-500">{link.hint}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
LibraryLinks.displayName = "LibraryLinks";

function FieldRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

export default function SalesSettings() {
  const { data: profile, isLoading } = useOrgProfile();
  const update = useUpdateOrgProfile();

  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [defaultCurrency, setDefaultCurrency] = useState("NGN");
  const [defaultTaxLabel, setDefaultTaxLabel] = useState("VAT");
  const [defaultTaxPct, setDefaultTaxPct] = useState("7.5");
  const [chargesVat, setChargesVat] = useState(false);
  const [paymentInstructions, setPaymentInstructions] = useState("");

  useEffect(() => {
    if (profile) {
      setPhone(profile.phone ?? "");
      setAddress(profile.address ?? "");
      setContactEmail(profile.contactEmail ?? "");
      setWebsite(profile.website ?? "");
      setDefaultCurrency(profile.defaultCurrency);
      setDefaultTaxLabel(profile.defaultTaxLabel);
      setDefaultTaxPct(String(profile.defaultTaxPct));
      setChargesVat(profile.chargesVat);
      setPaymentInstructions(profile.paymentInstructions ?? "");
    }
  }, [profile]);

  function handleSave() {
    const normalizedContactEmail = contactEmail.trim().toLowerCase();
    if (normalizedContactEmail && !EMAIL_PATTERN.test(normalizedContactEmail)) {
      toast("Enter a valid contact email");
      return;
    }
    update.mutate({
      phone: phone.trim() || null,
      address: address.trim() || null,
      contactEmail: normalizedContactEmail || null,
      website: website.trim() || null,
      defaultCurrency,
      defaultTaxLabel: defaultTaxLabel.trim(),
      defaultTaxPct: parseFloat(defaultTaxPct) || 0,
      chargesVat,
      paymentInstructions: paymentInstructions.trim(),
    });
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner size="md" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8 p-6">
      <div>
        <h1 className="text-xl font-semibold text-gray-900">Settings</h1>
        <p className="mt-1 text-sm text-gray-500">
          Company profile and estimate defaults.
        </p>
      </div>

      <LibraryLinks />

      <section className="flex flex-col gap-4 border border-line bg-white p-6">
        <h2 className="text-sm font-semibold text-gray-900">Company Profile</h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FieldRow label="Company name">
            <Input value={profile?.name ?? ""} disabled placeholder="Company name" />
          </FieldRow>
          <FieldRow label="Contact email">
            <Input
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              onBlur={(e) => setContactEmail(e.target.value.trim().toLowerCase())}
              placeholder="billing@example.com"
            />
          </FieldRow>
          <FieldRow label="Phone">
            <Input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+234 800 000 0000"
            />
          </FieldRow>
          <FieldRow label="Website">
            <Input
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="https://example.com"
            />
          </FieldRow>
        </div>

        <FieldRow label="Office address">
          <ImageTextarea
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            rows={3}
            placeholder="123 Main Street, Lagos, Nigeria"
            className={cn(INPUT_CLASS, "h-auto min-h-24 resize-none py-3")}
          />
        </FieldRow>
      </section>

      <section className="flex flex-col gap-4 border border-line bg-white p-6">
        <h2 className="text-sm font-semibold text-gray-900">Estimate Defaults</h2>
        <p className="text-xs text-gray-500">
          These defaults pre-fill new estimates. You can override them per estimate.
        </p>

        <ChargesVatRow value={chargesVat} onChange={setChargesVat} />

        <div className={cn("grid grid-cols-1 gap-4", chargesVat ? "sm:grid-cols-3" : "sm:grid-cols-1 sm:max-w-xs")}>
          <FieldRow label="Default currency">
            <select
              value={defaultCurrency}
              onChange={(e) => setDefaultCurrency(e.target.value)}
              className={selectClass}
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {currencyLabel(c.code)}
                </option>
              ))}
            </select>
          </FieldRow>
          {chargesVat ? (
          <>
          <FieldRow label="Tax label">
            <Input
              value={defaultTaxLabel}
              onChange={(e) => setDefaultTaxLabel(e.target.value)}
              placeholder="VAT"
            />
          </FieldRow>
          <FieldRow label="Tax rate (%)">
            <Input
              type="number"
              min="0"
              max="100"
              step="0.5"
              value={defaultTaxPct}
              onChange={(e) => setDefaultTaxPct(e.target.value)}
              placeholder="7.5"
            />
          </FieldRow>
          </>
          ) : null}
        </div>
      </section>

      <section className="flex flex-col gap-4 border border-line bg-white p-6">
        <h2 className="text-sm font-semibold text-gray-900">Payment Instructions</h2>
        <p className="text-xs text-gray-500">
          Shown on every invoice so clients know how to pay you. Pre-fills new
          invoices; you can edit it per invoice.
        </p>

        <FieldRow label="Payment instructions">
          <ImageTextarea
            value={paymentInstructions}
            onChange={(e) => setPaymentInstructions(e.target.value)}
            rows={4}
            maxLength={2000}
            placeholder={"Bank: GTBank\nAccount name: Acme Builders Ltd\nAccount number: 0123456789\nReference: invoice number"}
            className={cn(INPUT_CLASS, "h-auto min-h-24 resize-none py-3")}
          />
        </FieldRow>
      </section>

      {update.isError && (
        <p className="bg-red-50 px-3 py-2 text-xs text-red-600">
          Failed to save. Please try again.
        </p>
      )}
      {update.isSuccess && (
        <p className="bg-green-50 px-3 py-2 text-xs text-green-700">
          Settings saved.
        </p>
      )}

      <div className="flex justify-end">
        <Button
          variant="primary"
          onClick={handleSave}
          loading={update.isPending}
        >
          Save changes
        </Button>
      </div>
    </div>
  );
}
