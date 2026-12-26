import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { HttpError } from "../../utils/httpError.js";
import { logger } from "../../utils/logger.js";
import type { ContactInput } from "./contact.schema.js";

export interface Mailer {
  send(input: ContactInput): Promise<void>;
}

export interface StoredContact extends ContactInput {
  id: string;
  receivedAt: string;
  delivery: "email" | "not_configured" | "failed";
}

export interface ContactResult {
  status: number;
  body: {
    status: "accepted" | "not_sent";
    delivery: StoredContact["delivery"];
    message: string;
  };
}

export class ContactService {
  constructor(
    private readonly dataDir: string,
    private readonly mailer: Mailer | null,
  ) {}

  async submit(input: ContactInput): Promise<ContactResult> {
    if (!this.mailer) {
      await this.store(input, "not_configured");
      return {
        status: 202,
        body: {
          status: "accepted",
          delivery: "not_configured",
          message:
            "Your message was saved on this server. Email delivery is not configured, so it was not sent to an inbox.",
        },
      };
    }

    try {
      await this.mailer.send(input);
    } catch {
      await this.store(input, "failed");
      logger.error("Contact email delivery failed");
      return {
        status: 502,
        body: {
          status: "not_sent",
          delivery: "failed",
          message: "Email delivery failed. The message was not sent.",
        },
      };
    }

    await this.store(input, "email");
    return {
      status: 201,
      body: {
        status: "accepted",
        delivery: "email",
        message: "Your message was sent.",
      },
    };
  }

  private async store(input: ContactInput, delivery: StoredContact["delivery"]): Promise<void> {
    const record: StoredContact = {
      id: randomUUID(),
      receivedAt: new Date().toISOString(),
      delivery,
      name: input.name,
      email: input.email,
      subject: input.subject,
      message: input.message,
      companyWebsite: "",
    };
    try {
      await mkdir(this.dataDir, { recursive: true });
      const file = path.join(this.dataDir, "messages.json");
      const existing = await readMessages(file);
      existing.push(record);
      await writeFile(file, JSON.stringify(existing, null, 2), { encoding: "utf8", mode: 0o600 });
    } catch {
      logger.error("Contact message could not be stored");
      throw new HttpError(503, "contact_not_stored", "The message could not be saved.");
    }
  }
}

async function readMessages(file: string): Promise<StoredContact[]> {
  try {
    const raw = await readFile(file, "utf8");
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredContact[]) : [];
  } catch (error) {
    const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
    if (code === "ENOENT") {
      return [];
    }
    throw error;
  }
}
