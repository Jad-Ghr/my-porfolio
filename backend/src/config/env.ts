import { z } from "zod";

const emptyToUndefined = (value: unknown) => {
  if (typeof value !== "string") {
    return value;
  }
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
};

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  TRUST_PROXY: z.enum(["true", "false"]).default("false"),
  CORS_ORIGINS: z.string().default("http://localhost:5173,http://localhost:8080"),
  GITHUB_TOKEN: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  GITHUB_CACHE_TTL_SECONDS: z.coerce.number().int().min(30).max(86400).default(600),
  GITHUB_TIMEOUT_MS: z.coerce.number().int().min(1000).max(20000).default(8000),
  CONTACT_DATA_DIR: z.string().min(1).default("data"),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900_000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
  CONTACT_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(3_600_000),
  CONTACT_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(5),
  SMTP_HOST: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_USER: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  SMTP_PASS: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  SMTP_FROM: z.preprocess(emptyToUndefined, z.string().email().optional()),
  CONTACT_TO: z.preprocess(emptyToUndefined, z.string().email().optional()),
});

export type AppEnv = z.infer<typeof schema> & {
  corsOrigins: string[];
  emailConfigured: boolean;
};

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = schema.parse(source);
  const emailConfigured = Boolean(
    parsed.SMTP_HOST && parsed.SMTP_FROM && parsed.CONTACT_TO && parsed.SMTP_PORT,
  );
  return {
    ...parsed,
    corsOrigins: parsed.CORS_ORIGINS.split(",")
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0),
    emailConfigured,
  };
}
