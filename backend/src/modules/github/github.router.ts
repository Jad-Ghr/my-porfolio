import { Router } from "express";
import type { GithubService } from "./github.service.js";

export function createGithubRouter(service: GithubService): Router {
  const router = Router();

  router.get("/", async (_req, res, next) => {
    try {
      const snapshot = await service.getSnapshot();
      res.set("Cache-Control", "public, max-age=60");
      res.json(snapshot);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
