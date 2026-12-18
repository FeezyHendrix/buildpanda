import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { ROUTE_MATCHERS } from "../../plugins/feature-flags.ts";
import { FEATURE_FLAGS } from "./definitions.ts";

const MODULES = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Served whatever is switched off: without these nobody can sign in, reach a project or turn a module back on. */
const ALWAYS_ON = [
  "/admin", "/feature-flags", "/maintenance", "/healthz", "/debug-sentry", "/static", "/ota", "/ws", "/error-reports",
  "/users", "/v2/onboarding", "/v2/invitations", "/org-profile", "/org-permissions", "/permissions", "/me/projects",
  "/data-commitment", "/product-discovery", "/project-templates", "/files", "/search", "/references", "/link-preview", "/delay-reasons",
  "/telegram/webhook", "/whatsapp/webhook", // the provider retries a refusal; the bot's own setting stops it
  "/api/auth", "/projects/:id/access", "/projects/:id/currency", "/projects/:id/settings", "/projects/:id/progress", "/projects/:id/attention-areas", "/projects/:id/schedule-of-values",
  "/projects/:id/members", // company people's access to a project, like /access: a switched-off module must not lock them out
];
/** The project record itself, and nothing below it. */
const ALWAYS_ON_EXACT = ["/projects", "/projects/:id"];

function routeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return routeFiles(path);
    return /(routes|index)\.ts$/.test(entry.name) && !entry.name.includes(".test.") ? [path] : [];
  });
}

const normal = (path: string) => path.replace(/:[A-Za-z]+/g, ":x");
const under = (path: string, prefix: string) => normal(path) === normal(prefix) || normal(path).startsWith(`${normal(prefix)}/`);

const routes = routeFiles(MODULES).flatMap((file) =>
  [...readFileSync(file, "utf8").matchAll(/["'`](\/[a-z][^"'`\s$]*)["'`]\s*,/g)].map((match) => ({ path: match[1]!, file: relative(MODULES, file) })));

test("every module is behind a feature flag or is deliberately always on", () => {
  assert.ok(routes.length > 400, `only found ${routes.length} routes; the scan is broken`);
  const missing = routes.filter(({ path }) =>
    !ROUTE_MATCHERS.some((matcher) => matcher.pattern.test(path.replace(/:[A-Za-z]+/g, "x")))
    && !ALWAYS_ON.some((prefix) => under(path, prefix)) && !ALWAYS_ON_EXACT.some((exact) => normal(path) === normal(exact)));
  assert.deepEqual(missing.map(({ path, file }) => `${path} (${file})`), []);
});

test("no feature flag points at an address that does not exist", () => {
  const dead = FEATURE_FLAGS.flatMap((flag) => flag.routePrefixes
    .filter((prefix) => !prefix.startsWith("/admin") && !routes.some(({ path }) => under(path, prefix)))
    .map((prefix) => `${flag.key}: ${prefix}`));
  assert.deepEqual(dead, []);
});
