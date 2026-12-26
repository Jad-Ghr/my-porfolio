import { Router } from "express";
import { ZodError } from "zod";
import { HttpError } from "../../utils/httpError.js";
import { contactSchema } from "./contact.schema.js";
import type { ContactService } from "./contact.service.js";

export function createContactRouter(service: ContactService): Router {
  const router = Router();

  router.post("/", async (req, res, next) => {
    try {
      const parsed = contactSchema.safeParse(req.body);
      if (!parsed.success) {
        throw validationError(parsed.error);
      }
      const result = await service.submit(parsed.data);
      res.status(result.status).json(result.body);
    } catch (error) {
      next(error);
    }
  });

  return router;
}

function validationError(error: ZodError): HttpError {
  const fieldErrors = error.issues.map((issue) => ({
    field: issue.path.join(".") || "body",
    message: issue.message,
  }));
  return new HttpError(400, "validation_error", "The contact form is invalid.", { fieldErrors });
}
