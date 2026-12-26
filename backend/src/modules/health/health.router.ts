import { access } from "node:fs/promises";
import { constants } from "node:fs";
import { Router } from "express";

export function createHealthRouter(dataDir: string): Router {
  const router = Router();

  router.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  router.get("/ready", async (_req, res) => {
    let dataDirStatus: "ok" | "unavailable" = "ok";
    try {
      await access(dataDir, constants.W_OK);
    } catch {
      dataDirStatus = "unavailable";
    }
    const ready = dataDirStatus === "ok";
    res.status(ready ? 200 : 503).json({
      status: ready ? "ready" : "not_ready",
      checks: { contactDataDir: dataDirStatus },
    });
  });

  return router;
}
