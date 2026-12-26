import { z } from "zod";
import { sanitizeMultiline, sanitizeText } from "../../utils/sanitize.js";

export const contactSchema = z
  .object({
    name: z.string().min(1).max(80),
    email: z.string().min(3).max(120),
    subject: z.string().min(1).max(120),
    message: z.string().min(1).max(4000),
    companyWebsite: z.string().max(200).optional().default(""),
  })
  .strict()
  .transform((input) => ({
    name: sanitizeText(input.name),
    email: sanitizeText(input.email).toLowerCase(),
    subject: sanitizeText(input.subject),
    message: sanitizeMultiline(input.message),
    companyWebsite: sanitizeText(input.companyWebsite),
  }))
  .superRefine((input, context) => {
    if (input.companyWebsite.length > 0) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["companyWebsite"],
        message: "Spam check failed.",
      });
    }
    if (input.name.length < 2) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ["name"], message: "Enter your name." });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["email"],
        message: "Enter a valid email address.",
      });
    }
    if (input.subject.length < 3) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["subject"],
        message: "Enter a subject.",
      });
    }
    if (input.message.length < 10) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["message"],
        message: "Message must be at least 10 characters.",
      });
    }
  });

export type ContactInput = z.infer<typeof contactSchema>;
