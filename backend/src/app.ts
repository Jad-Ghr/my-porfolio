import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import type { AppEnv } from "./config/env.js";
import { createErrorHandler } from "./middleware/errorHandler.js";
import { notFound } from "./middleware/notFound.js";
import { createContactRouter } from "./modules/contact/contact.router.js";
import { ContactService, type Mailer } from "./modules/contact/contact.service.js";
import { createHealthRouter } from "./modules/health/health.router.js";
import { createGithubRouter } from "./modules/github/github.router.js";
import { GithubService } from "./modules/github/github.service.js";
import { createMetrics } from "./metrics.js";

export interface AppDependencies {
  env: AppEnv;
  githubService?: GithubService;
  mailer?: Mailer | null;
  enableRateLimit?: boolean;
}

export function createApp(deps: AppDependencies): express.Express {
  const { env } = deps;
  const app = express();
  app.disable("x-powered-by");
  if (env.TRUST_PROXY === "true") {
    app.set("trust proxy", 1);
  }

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || env.corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      methods: ["GET", "POST"],
      allowedHeaders: ["Content-Type", "Accept"],
      maxAge: 600,
    }),
  );
  app.use(express.json({ limit: "16kb" }));

  const metrics = createMetrics();
  app.use(metrics.middleware);
  app.get("/metrics", metrics.handler);

  if (deps.enableRateLimit !== false) {
    app.use(
      rateLimit({
        windowMs: env.RATE_LIMIT_WINDOW_MS,
        limit: env.RATE_LIMIT_MAX,
        standardHeaders: "draft-7",
        legacyHeaders: false,
        message: { error: "rate_limited", message: "Too many requests. Try again later." },
      }),
    );
  }

  const github =
    deps.githubService ??
    new GithubService({
      ...(env.GITHUB_TOKEN ? { token: env.GITHUB_TOKEN } : {}),
      timeoutMs: env.GITHUB_TIMEOUT_MS,
      cacheTtlMs: env.GITHUB_CACHE_TTL_SECONDS * 1000,
    });
  const contact = new ContactService(
    env.CONTACT_DATA_DIR,
    deps.mailer === undefined ? null : deps.mailer,
  );

  app.use("/api", createHealthRouter(env.CONTACT_DATA_DIR));
  app.use("/api/github", createGithubRouter(github));

  const contactLimiter = rateLimit({
    windowMs: env.CONTACT_RATE_LIMIT_WINDOW_MS,
    limit: env.CONTACT_RATE_LIMIT_MAX,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "rate_limited", message: "Too many contact messages. Try again later." },
  });
  const contactRouter = createContactRouter(contact);
  app.use("/api/contact", deps.enableRateLimit === false ? contactRouter : [contactLimiter, contactRouter]);

  app.use(notFound);
  app.use(createErrorHandler(env.NODE_ENV));
  return app;
}
