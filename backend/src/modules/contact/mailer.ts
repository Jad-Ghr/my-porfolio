import nodemailer from "nodemailer";
import type { AppEnv } from "../../config/env.js";
import type { ContactInput } from "./contact.schema.js";
import type { Mailer } from "./contact.service.js";

export function createSmtpMailer(env: AppEnv): Mailer | null {
  if (!env.emailConfigured || !env.SMTP_HOST || !env.SMTP_FROM || !env.CONTACT_TO) {
    return null;
  }

  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: env.SMTP_USER && env.SMTP_PASS ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    connectionTimeout: 8000,
    socketTimeout: 8000,
  });

  return {
    async send(input: ContactInput): Promise<void> {
      await transport.sendMail({
        from: env.SMTP_FROM,
        to: env.CONTACT_TO,
        replyTo: input.email,
        subject: `[Portfolio] ${input.subject}`,
        text: `From: ${input.name} <${input.email}>\n\n${input.message}`,
      });
    },
  };
}
