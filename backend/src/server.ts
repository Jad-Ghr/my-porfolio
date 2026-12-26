import { mkdir } from "node:fs/promises";
import { loadEnv } from "./config/env.js";
import { createApp } from "./app.js";
import { createSmtpMailer } from "./modules/contact/mailer.js";
import { logger } from "./utils/logger.js";

const env = loadEnv();

await mkdir(env.CONTACT_DATA_DIR, { recursive: true });

if (!env.emailConfigured) {
  logger.warn("Email delivery is not configured. Contact messages will be stored and reported as not sent.");
}

const app = createApp({
  env,
  mailer: createSmtpMailer(env),
});

app.listen(env.PORT, () => {
  logger.info("API listening", { port: env.PORT, env: env.NODE_ENV });
});
