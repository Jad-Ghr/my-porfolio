import type { ErrorRequestHandler } from "express";
import { HttpError } from "../utils/httpError.js";
import { logger } from "../utils/logger.js";

export function createErrorHandler(nodeEnv: string): ErrorRequestHandler {
  return (error, _req, res, _next) => {
    if (typeof error === "object" && error !== null && "type" in error && error.type === "entity.too.large") {
      res.status(413).json({ error: "payload_too_large", message: "Request body is too large." });
      return;
    }

    if (error instanceof SyntaxError && "body" in error) {
      res.status(400).json({ error: "invalid_json", message: "Request body must be valid JSON." });
      return;
    }

    if (error instanceof HttpError) {
      res.status(error.status).json({
        error: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
      });
      return;
    }

    logger.error("Unhandled request error", {
      name: error instanceof Error ? error.name : "Error",
    });

    res.status(500).json({
      error: "internal_error",
      message: "The server could not complete this request.",
      ...(nodeEnv === "production" ? {} : { detail: error instanceof Error ? error.message : "Unknown error" }),
    });
  };
}
