import type { NextFunction, Request, RequestHandler, Response } from "express";
import client from "prom-client";

const HTTP_REQUEST_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"];

function normalizeRoute(req: Request): string {
  if (req.route?.path) {
    const base = req.baseUrl || "";
    const routePath = String(req.route.path);
    return `${base}${routePath}` || "/";
  }

  const path = req.originalUrl.split("?")[0] || "/";
  return path
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27,36}/gi, ":id")
    .replace(/\/\d+(?=\/|$)/g, "/:id");
}

export interface Metrics {
  middleware: RequestHandler;
  handler: RequestHandler;
}

export function createMetrics(): Metrics {
  const register = new client.Registry();
  client.collectDefaultMetrics({ register });

  const httpRequests = new client.Counter({
    name: "http_requests_total",
    help: "Total number of HTTP requests.",
    labelNames: ["method", "route", "status_code"],
    registers: [register],
  });

  const httpDuration = new client.Histogram({
    name: "http_request_duration_seconds",
    help: "Duration of HTTP requests in seconds.",
    labelNames: ["method", "route", "status_code"],
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
    registers: [register],
  });

  const processUptime = new client.Gauge({
    name: "process_uptime_seconds",
    help: "Process uptime in seconds.",
    registers: [register],
  });

  const middleware: RequestHandler = (req: Request, res: Response, next: NextFunction) => {
    if (req.path === "/metrics" || !HTTP_REQUEST_METHODS.includes(req.method)) {
      next();
      return;
    }

    const startedAt = process.hrtime.bigint();
    res.once("finish", () => {
      const route = normalizeRoute(req);
      const labels = {
        method: req.method,
        route,
        status_code: String(res.statusCode),
      };
      const durationSeconds = Number(process.hrtime.bigint() - startedAt) / 1e9;
      httpRequests.inc(labels);
      httpDuration.observe(labels, durationSeconds);
    });
    next();
  };

  const handler: RequestHandler = async (_req: Request, res: Response) => {
    processUptime.set(process.uptime());
    res.setHeader("Content-Type", register.contentType);
    res.status(200).send(await register.metrics());
  };

  return { middleware, handler };
}
