/**
 * The VAT a company adds to what it bills its client.
 *
 * Only a company that charges VAT adds any: small contractors under the
 * registration threshold switch it off in their settings. The VAT a supplier
 * charges the company is a different figure and never comes through here.
 */
export interface CompanyVatSource {
  charges_vat?: boolean | null;
  default_tax_pct?: string | number | null;
}

/** A percentage, e.g. 7.5, or 0 when the company does not charge VAT. */
export function billedVatPct(org: CompanyVatSource | null | undefined, fallbackPct = 7.5): number {
  if (!org?.charges_vat) return 0;
  return org.default_tax_pct === null || org.default_tax_pct === undefined ? fallbackPct : Number(org.default_tax_pct);
}
