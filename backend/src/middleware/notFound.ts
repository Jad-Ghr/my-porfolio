import type { RequestHandler } from "express";

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({
    error: "not_found",
    message: "This API route does not exist.",
  });
};
