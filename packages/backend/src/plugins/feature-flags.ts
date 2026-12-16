import type { FastifyPluginAsync } from "fastify";
import fp from "fastify-plugin";
import { FeatureDisabledError } from "../lib/errors.ts";
import { FEATURE_FLAGS } from "../modules/feature-flags/definitions.ts";
import { featureFlagsRepository } from "../modules/feature-flags/repository.ts";
import { featureFlagsService } from "../modules/feature-flags/service.ts";
import type { FeatureFlagDefinition } from "../modules/feature-flags/types.ts";

const CACHE_MS = 15_000;

export function toRegex(prefix: string): RegExp {
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const withParams = escaped.replace(/:([A-Za-z0-9_]+)/g, "[^/]+");
  return new RegExp(`^${withParams}(?:/|$)`);
}

export const ROUTE_MATCHERS = FEATURE_FLAGS.flatMap((flag: FeatureFlagDefinition) =>
  flag.routePrefixes.map((prefix) => ({ key: flag.key, label: flag.label, methods: flag.routeMethods, pattern: toRegex(prefix) })),
);

const featureFlagsPlugin: FastifyPluginAsync = async (fastify) => {
  const service = featureFlagsService(featureFlagsRepository(fastify.db));
  let cacheAt = 0;
  let cache = new Map<string, boolean>();

  async function enabled(key: string): Promise<boolean> {
    const now = Date.now();
    if (now - cacheAt > CACHE_MS) {
      const settings = await service.getSettings();
      cache = new Map(settings.flags.map((flag) => [flag.key, flag.enabled]));
      cacheAt = now;
    }
    return cache.get(key) ?? true;
  }

  fastify.addHook("onRequest", async (request) => {
    const path = request.url.split("?")[0] ?? request.url;
    if (path.startsWith("/admin") || path === "/feature-flags" || path.startsWith("/api/auth")) return;
    // Every match counts: the stock ledger lives under Materials, so either switch turns it off.
    for (const match of ROUTE_MATCHERS) {
      if (!match.pattern.test(path) || (match.methods && !match.methods.includes(request.method))) continue;
      if (!(await enabled(match.key))) throw new FeatureDisabledError(match.key, match.label);
    }
  });
};

export default fp(featureFlagsPlugin, { name: "feature-flags", dependencies: ["database"] });
