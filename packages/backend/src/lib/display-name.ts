/**
 * Sign-up takes an email and a password only; the real name arrives later, on
 * the onboarding wizard's "Representative" step, which overwrites `user.name`.
 * Until then `name` must still hold something — it is NOT NULL and it greets
 * the user in the verification email and on the dashboard — so derive a
 * stand-in from the email's local part: "jane.doe+builds@acme.com" -> "Jane Doe".
 */
export function displayNameFromEmail(email: string): string {
  const localPart = (email.split("@")[0] ?? "").replace(/\+.*$/, "");
  const name = localPart
    .split(/[._-]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
  return name || localPart || "New user";
}
