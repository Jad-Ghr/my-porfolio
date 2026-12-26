import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { AppEnv } from "../src/config/env.js";

export function testEnv(dataDir = mkdtempSync(path.join(tmpdir(), "portfolio-contact-"))): AppEnv {
  return {
    NODE_ENV: "test",
    PORT: 3001,
    TRUST_PROXY: "false",
    CORS_ORIGINS: "http://localhost:5173",
    corsOrigins: ["http://localhost:5173"],
    GITHUB_CACHE_TTL_SECONDS: 600,
    GITHUB_TIMEOUT_MS: 2000,
    CONTACT_DATA_DIR: dataDir,
    RATE_LIMIT_WINDOW_MS: 60_000,
    RATE_LIMIT_MAX: 100,
    CONTACT_RATE_LIMIT_WINDOW_MS: 60_000,
    CONTACT_RATE_LIMIT_MAX: 5,
    SMTP_PORT: 587,
    emailConfigured: false,
  };
}
