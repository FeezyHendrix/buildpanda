function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

function optional(name: string, fallback: string): string {
  return process.env[name] ?? fallback;
}

// Secret that may be empty in dev/test but MUST be set in production: an empty
// auth signing secret forges sessions trivially, so we fail fast at boot.
function requiredInProduction(name: string, devFallback: string): string {
  const value = process.env[name];
  if (value) return value;
  if (env === "production") {
    throw new Error(`Missing required env var in production: ${name}`);
  }
  return devFallback;
}

function optionalNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (Number.isNaN(parsed)) {
    throw new Error(`Env var ${name} must be a number, got "${raw}"`);
  }
  return parsed;
}

function optionalBool(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  return raw === "1" || raw.toLowerCase() === "true";
}

const env = optional("NODE_ENV", "development");

const storageEndpoint = optional("AWS_ENDPOINT_URL", optional("S3_ENDPOINT", ""));
const whatsappEnabled = optionalBool("WHATSAPP_ENABLED", false);
const whatsappValue = (name: string) => whatsappEnabled ? required(name) : optional(name, "");
const telegramEnabled = optionalBool("TELEGRAM_ENABLED", false);
const telegramValue = (name: string) => telegramEnabled ? required(name) : optional(name, "");

export const config = {
  env,
  isProduction: env === "production",
  isTest: env === "test",
  // The timezone dates are read in. "Overdue", "this month" and "late" are all
  // relative to a site's local day, not to UTC.
  timezone: optional("PROJECT_TIMEZONE", "Africa/Lagos"),

  http: {
    host: optional("HOST", "0.0.0.0"),
    port: optionalNumber("PORT", 3000),
    // Comma-separated list. Defaults include the app (5173), admin (5174) and
    // marketing site (3002, packages/website: posts demo, consultation and
    // question leads). In production this must include https://buildpanda.io
    // (and www) for the lead forms to work.
    corsOrigins: optional(
      "CORS_ORIGIN",
      "http://localhost:5173,http://localhost:5174,http://localhost:5175,http://localhost:3002",
    )
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
    logLevel: optional("LOG_LEVEL", "info"),
    // X25519 private key (base64url, 32 bytes) that turns on encrypted API
    // payloads. Set on test and app; left empty locally so payloads stay
    // readable while developing. Generate one with `pnpm payload-key`.
    payloadKey: optional("API_PAYLOAD_KEY", ""),
  },

  cluster: {
    workers: optionalNumber("CLUSTER_WORKERS", optionalNumber("WEB_CONCURRENCY", 1)),
  },

  worker: {
    runWorkers: optionalBool("RUN_WORKERS", true),
  },

  dbPoolMax: optionalNumber("DB_POOL_MAX", 10),

  // Emails auto-promoted to the global `admin` role on login (bootstraps the
  // first platform admin without manual DB edits). Comma-separated.
  adminEmails: optional("ADMIN_EMAILS", "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean),

  db:
    env === "production"
      ? { connectionString: required("DATABASE_URL") }
      : {
          host: optional("DB_HOST", "localhost"),
          port: optionalNumber("DB_PORT", 5432),
          database: optional("DB_NAME", "buildpanda"),
          user: optional("DB_USER", "postgres"),
          password: optional("DB_PASSWORD", "postgres"),
        },

  auth: {
    secret: requiredInProduction("BETTER_AUTH_SECRET", "dev-insecure-secret-change-me"),
    baseUrl: optional("BETTER_AUTH_URL", "http://localhost:3000"),
  },

  messagingAgent: { portalUrl: optional("MESSAGING_AGENT_PORTAL_URL", "") },

  consulting: {
    orgId: optional("BUILDPANDA_CONSULTING_ORG_ID", ""),
  },

  finance: {
    vatPct: optionalNumber("FINANCE_DEFAULT_VAT_PCT", 7.5),
    whtPct: optionalNumber("FINANCE_DEFAULT_WHT_PCT", 0),
    retentionPct: optionalNumber("FINANCE_DEFAULT_RETENTION_PCT", 0),
  },

  mail: {
    token: optional("SENDBYTE_API_KEY", ""),
    fromAddress: optional("SENDBYTE_FROM_ADDRESS", "noreply@buildpanda.io"),
    fromName: optional("SENDBYTE_FROM_NAME", "BuildPanda"),
    // Must sit on a domain verified in SendByte, or every send fails with
    // `domain_not_verified`. buildpanda.io is the only verified domain.
    replyToAddress: optional("SENDBYTE_REPLY_TO", "hello@buildpanda.io"),
    appUrl: optional("CORS_ORIGIN", "http://localhost:5173")
      .split(",")[0]!
      .trim(),
    logoUrl: optional("EMAIL_LOGO_URL", "https://buildpanda.io/logo.png"),
    walkthroughVideoUrl: optional("WALKTHROUGH_VIDEO_URL", "https://buildpanda.io"),
    // Inboxes that receive leads from the marketing site (demo and
    // consultation requests, FAQ questions). Comma-separated.
    leadsNotifyAddresses: optional("LEADS_NOTIFY_EMAIL", "michael@buildpanda.io")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
    // Copied on every lead email. Comma-separated; set it empty for none.
    leadsCcAddresses: optional("LEADS_CC_EMAIL", "innocent@buildpanda.io")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
    // Inboxes told about every new account. Comma-separated; set it empty to
    // switch the notification off rather than editing code.
    signupNotifyAddresses: optional("SIGNUP_NOTIFY_EMAIL", "michael@buildpanda.io")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  },

  uploads: {
    maxFileBytes: optionalNumber("UPLOAD_MAX_BYTES", 25 * 1024 * 1024),
  },

  // Expo over-the-air updates. An empty publish token disables publishing
  // entirely rather than leaving the endpoint open, so the feature is inert
  // until CI is given a token.
  ota: {
    publishToken: optional("OTA_PUBLISH_TOKEN", ""),
    maxAssetBytes: optionalNumber("OTA_MAX_ASSET_BYTES", 64 * 1024 * 1024),
  },

  // Web push (VAPID). When the key pair is empty the feature no-ops: the
  // public-key endpoint returns "" (frontend hides the toggle) and delivery
  // logs instead of sending — mirroring how mail degrades without a token.
  push: {
    vapidPublicKey: optional("WEB_PUSH_VAPID_PUBLIC_KEY", ""),
    vapidPrivateKey: optional("WEB_PUSH_VAPID_PRIVATE_KEY", ""),
    contact: optional("WEB_PUSH_CONTACT", ""),
  },

  // Background jobs. When url is empty the queue runs in inline mode (see
  // QueueManager) so the app still functions without a Redis server.
  redis: {
    url: optional("REDIS_URL", ""),
  },

  whatsapp: {
    enabled: whatsappEnabled,
    verifyToken: whatsappValue("WHATSAPP_VERIFY_TOKEN"),
    appSecret: whatsappValue("WHATSAPP_APP_SECRET"),
    accessToken: whatsappValue("WHATSAPP_ACCESS_TOKEN"),
    phoneNumberId: whatsappValue("WHATSAPP_PHONE_NUMBER_ID"),
    businessNumber: whatsappValue("WHATSAPP_BUSINESS_NUMBER"),
    apiVersion: whatsappValue("WHATSAPP_API_VERSION"),
  },

  telegram: {
    enabled: telegramEnabled,
    botToken: telegramValue("TELEGRAM_BOT_TOKEN"),
    botId: telegramValue("TELEGRAM_BOT_ID"),
    botUsername: telegramValue("TELEGRAM_BOT_USERNAME").replace(/^@/, ""),
    webhookSecret: telegramValue("TELEGRAM_WEBHOOK_SECRET"),
  },

  rateLimit: {
    enabled: optionalBool("RATE_LIMIT_ENABLED", true),
    global: {
      max: optionalNumber("RATE_LIMIT_GLOBAL_MAX", 300),
      timeWindow: optionalNumber("RATE_LIMIT_GLOBAL_WINDOW_MS", 60_000),
    },
  },

  // Panda AI insights. When apiKey is empty the engine falls back to a
  // deterministic local analyzer instead of calling Moonshot/KIMI.
  ai: {
    apiKey: optional("KIMI_API_KEY", ""),
    baseUrl: optional("KIMI_BASE_URL", "https://api.moonshot.ai/v1"),
    model: optional("KIMI_MODEL", "kimi-k2-0905-preview"),
    timeoutMs: optionalNumber("KIMI_TIMEOUT_MS", 45_000),
  },

  openai: {
    apiKey: optional("OPENAI_API_KEY", ""),
    baseUrl: optional("OPENAI_BASE_URL", "https://api.openai.com/v1"),
    model: optional("OPENAI_MODEL", "gpt-4o-mini"),
    embedModel: optional("OPENAI_EMBED_MODEL", "text-embedding-3-small"),
    timeoutMs: optionalNumber("OPENAI_TIMEOUT_MS", 60_000),
  },

  // Vision-only provider. DeepSeek V4.1 (served as `deepseek-flash`) reads
  // drawings and site photos for Panda AI; text/tool calls stay on the
  // providers above. Empty key => vision falls back to the active text provider.
  deepseek: {
    apiKey: optional("DEEPSEEK_API_KEY", ""),
    baseUrl: optional("DEEPSEEK_BASE_URL", "https://api.deepseek.com"),
    model: optional("DEEPSEEK_MODEL", "deepseek-flash"),
    timeoutMs: optionalNumber("DEEPSEEK_TIMEOUT_MS", 60_000),
    // Long-document calls (spec/BoQ extraction, schedules, bill build-up) use
    // the 1M window. The char cap bounds spend per call; the output cap must be
    // explicit because DeepSeek defaults to 8K output tokens.
    maxInputChars: optionalNumber("DEEPSEEK_MAX_INPUT_CHARS", 400_000),
    maxOutputTokens: optionalNumber("DEEPSEEK_MAX_OUTPUT_TOKENS", 32_000),
  },

  // Railway wires these from the bucket service as AWS_S3_BUCKET_NAME,
  // AWS_DEFAULT_REGION and AWS_ENDPOINT_URL; the S3_* names are the older
  // local-dev spelling and still work.
  storage: {
    bucket: optional("AWS_S3_BUCKET_NAME", optional("S3_BUCKET", "buildpanda")),
    region: optional("AWS_DEFAULT_REGION", optional("AWS_REGION", "us-east-1")),
    endpoint: storageEndpoint,
    accessKeyId: optional("AWS_ACCESS_KEY_ID", ""),
    secretAccessKey: optional("AWS_SECRET_ACCESS_KEY", ""),
    forcePathStyle: optional("S3_FORCE_PATH_STYLE", "auto"),
    ensureBucketOnStartup: optional("S3_ENSURE_BUCKET", env === "production" ? "false" : "true") === "true",
    // SSE-S3 (AES256) on server-initiated writes. Real S3 supports it natively;
    // a plain MinIO (custom endpoint, no KES/KMS) returns NotImplemented, so it
    // defaults off whenever a custom endpoint is configured.
    serverSideEncryption: optionalBool("S3_SERVER_SIDE_ENCRYPTION", storageEndpoint === ""),
  },

  errorSink: {
    slackWebhookUrl: optional("ERROR_SINK_SLACK_WEBHOOK_URL", ""),
    environment: optional("ERROR_SINK_ENVIRONMENT", "") || optional("SENTRY_ENVIRONMENT", "") || env,
    release: optional("ERROR_SINK_RELEASE", "") || optional("RAILWAY_GIT_COMMIT_SHA", "") || optional("SENTRY_RELEASE", "") || "unknown",
  },

  // Sentry error monitoring. Only runs in production (i.e. on Railway, which
  // sets NODE_ENV=production) AND when a DSN is configured — never in local or
  // dev, even if a DSN leaks into the environment. tracesSampleRate defaults
  // low in production.
  sentry: {
    dsn: optional("SENTRY_DSN", ""),
    enabled: env === "production" && Boolean(optional("SENTRY_DSN", "")),
    environment: optional("SENTRY_ENVIRONMENT", env),
    release: optional("SENTRY_RELEASE", ""),
    tracesSampleRate: optionalNumber("SENTRY_TRACES_SAMPLE_RATE", env === "production" ? 0.1 : 1.0),
  },
} as const;

if (config.whatsapp.enabled) {
  if (!/^\+?[1-9]\d{6,14}$/.test(config.whatsapp.businessNumber)) throw new Error("WHATSAPP_BUSINESS_NUMBER must be an international phone number");
  if (!/^\d+$/.test(config.whatsapp.phoneNumberId)) throw new Error("WHATSAPP_PHONE_NUMBER_ID must be numeric");
  if (!/^v\d+\.\d+$/.test(config.whatsapp.apiVersion)) throw new Error("WHATSAPP_API_VERSION must be pinned as vNN.N");
}

if (config.telegram.enabled) {
  if (!/^[1-9]\d{0,15}$/.test(config.telegram.botId)) throw new Error("TELEGRAM_BOT_ID must be a positive numeric ID");
  if (!/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(config.telegram.botUsername)) throw new Error("TELEGRAM_BOT_USERNAME must be a valid bot username");
  if (!new RegExp(`^${config.telegram.botId}:[A-Za-z0-9_-]{20,}$`).test(config.telegram.botToken)) throw new Error("TELEGRAM_BOT_TOKEN must belong to TELEGRAM_BOT_ID");
  if (!/^[A-Za-z0-9_-]{32,256}$/.test(config.telegram.webhookSecret)) throw new Error("TELEGRAM_WEBHOOK_SECRET must contain 32–256 letters, digits, underscores or hyphens");
}

export type Config = typeof config;
