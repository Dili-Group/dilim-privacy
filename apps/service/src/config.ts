// Environment of the privacy service, validated once at boot: a missing or malformed value stops the
// process instead of surfacing later as a 500 on the first request.
import { PRIVACY_APP_IDS, type PrivacyAppId } from "@dili-group/privacy";
import { z } from "zod";

export interface AppEndpoints {
  readonly id: PrivacyAppId;
  /** One or more base URLs; each gets its own DSAR call (mini-apps runs several Workers under one id). */
  readonly baseUrls: readonly string[];
}

export interface Config {
  readonly databaseUrl: string;
  readonly port: number;
  readonly subjectSecret: string;
  /** 32 bytes, AES-256-GCM key for DSAR identifiers and export payloads. */
  readonly dataKey: Buffer;
  readonly adminToken: string;
  /** `PRIVACY_APP_SECRET_<ID>`; an app without a secret cannot call the service. */
  readonly appSecrets: ReadonlyMap<PrivacyAppId, string>;
  /** `PRIVACY_APPS`: apps that implement the §4 DSAR endpoints. */
  readonly apps: readonly AppEndpoints[];
  /** 0 disables the in-process worker (tests drive it by hand). */
  readonly dsarPollMs: number;
  readonly dsarMaxAttempts: number;
  readonly dsarDueDays: Readonly<Record<"lookup" | "export" | "erase", number>>;
}

/** `office-os` ⇒ `PRIVACY_APP_SECRET_OFFICE_OS`. */
export function appSecretEnvName(app: PrivacyAppId): string {
  return `PRIVACY_APP_SECRET_${app.toUpperCase().replace(/-/g, "_")}`;
}

const secret = (min: number) => z.string().min(min);
const positiveInt = (fallback: number) => z.coerce.number().int().positive().default(fallback);

// Identifiers reach these URLs, so plain HTTP is only allowed to the local machine (tests, local dev).
const appUrl = z
  .url()
  .refine((u) => {
    // zod 4 runs the refine even when z.url() failed; keep that a validation issue, not a TypeError.
    if (!URL.canParse(u)) return false;
    const url = new URL(u);
    if (url.search !== "" || url.hash !== "") return false;
    if (url.protocol === "https:") return true;
    return url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  }, "must be https (http only to localhost), without query or fragment");

const appEntry = z
  .object({
    id: z.enum(PRIVACY_APP_IDS),
    base_url: appUrl.optional(),
    base_urls: z.array(appUrl).min(1).optional(),
  })
  .strict()
  .refine((e) => (e.base_url === undefined) !== (e.base_urls === undefined), "give base_url or base_urls, not both");

const env = z.object({
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  PRIVACY_SUBJECT_SECRET: secret(32),
  PRIVACY_DATA_KEY: z
    .string()
    .refine((v) => Buffer.from(v, "base64").length === 32, "must be 32 bytes, base64 (openssl rand -base64 32)"),
  PRIVACY_ADMIN_TOKEN: secret(32),
  PRIVACY_APPS: z.string().default("[]"),
  PRIVACY_DSAR_POLL_MS: z.coerce.number().int().min(0).default(30_000),
  PRIVACY_DSAR_MAX_ATTEMPTS: positiveInt(10),
  // Draft deadlines from compliance/retention-schedule.md (NĐ 356/2025 Điều 5: view/provide 10 days, erase
  // 20 days) — lawyer approval pending, which is why they are config and not constants.
  PRIVACY_DSAR_DUE_DAYS_LOOKUP: positiveInt(10),
  PRIVACY_DSAR_DUE_DAYS_EXPORT: positiveInt(10),
  PRIVACY_DSAR_DUE_DAYS_ERASE: positiveInt(20),
});

/** Throws with the names of the bad variables only — never their values. */
export function loadConfig(source: Readonly<Record<string, string | undefined>>): Config {
  const parsed = env.safeParse(source);
  if (!parsed.success) throw new Error(`Invalid environment: ${describe(parsed.error)}`);
  const e = parsed.data;

  const appSecrets = new Map<PrivacyAppId, string>();
  for (const app of PRIVACY_APP_IDS) {
    const value = source[appSecretEnvName(app)];
    if (value === undefined || value === "") continue;
    if (value.length < 32) throw new Error(`Invalid environment: ${appSecretEnvName(app)} must be at least 32 characters`);
    appSecrets.set(app, value);
  }

  let rawApps: unknown;
  try {
    rawApps = JSON.parse(e.PRIVACY_APPS);
  } catch {
    throw new Error("Invalid environment: PRIVACY_APPS is not JSON");
  }
  const apps = z.array(appEntry).safeParse(rawApps);
  if (!apps.success) throw new Error(`Invalid environment: PRIVACY_APPS ${describe(apps.error)}`);
  const seen = new Set<PrivacyAppId>();
  const registry: AppEndpoints[] = [];
  for (const entry of apps.data) {
    if (seen.has(entry.id)) throw new Error(`Invalid environment: PRIVACY_APPS lists '${entry.id}' twice`);
    if (!appSecrets.has(entry.id)) throw new Error(`Invalid environment: ${appSecretEnvName(entry.id)} is missing`);
    seen.add(entry.id);
    const baseUrls = [...new Set(entry.base_urls ?? [entry.base_url ?? ""])];
    registry.push({ id: entry.id, baseUrls });
  }

  return {
    databaseUrl: e.DATABASE_URL,
    port: e.PORT,
    subjectSecret: e.PRIVACY_SUBJECT_SECRET,
    dataKey: Buffer.from(e.PRIVACY_DATA_KEY, "base64"),
    adminToken: e.PRIVACY_ADMIN_TOKEN,
    appSecrets,
    apps: registry,
    dsarPollMs: e.PRIVACY_DSAR_POLL_MS,
    dsarMaxAttempts: e.PRIVACY_DSAR_MAX_ATTEMPTS,
    dsarDueDays: {
      lookup: e.PRIVACY_DSAR_DUE_DAYS_LOOKUP,
      export: e.PRIVACY_DSAR_DUE_DAYS_EXPORT,
      erase: e.PRIVACY_DSAR_DUE_DAYS_ERASE,
    },
  };
}

function describe(error: z.ZodError): string {
  return error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ");
}
