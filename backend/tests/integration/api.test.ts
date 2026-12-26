import { describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { GithubService } from "../../src/modules/github/github.service.js";
import { testEnv } from "../helpers.js";

function appWithGithub(fetchImpl: typeof fetch) {
  const env = testEnv();
  const githubService = new GithubService({
    timeoutMs: 1000,
    cacheTtlMs: 60_000,
    fetchImpl,
  });
  return createApp({ env, githubService, mailer: null, enableRateLimit: false });
}

describe("HTTP API", () => {
  it("serves valid Prometheus metrics", async () => {
    const app = appWithGithub(vi.fn() as unknown as typeof fetch);

    await request(app).get("/api/health");
    const response = await request(app).get("/metrics");

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toMatch(/text\/plain.*openmetrics|text\/plain.*charset=utf-8|text\/plain/i);
    expect(response.text).toContain("# HELP http_requests_total");
    expect(response.text).toContain("http_requests_total");
    expect(response.text).toContain('route="/api/health"');
    expect(response.text).toContain('status_code="200"');
    expect(response.text).toContain("process_uptime_seconds");
    expect(response.text).toContain("process_cpu");
    expect(response.text).not.toContain('route="/metrics"');
  });

  it("reports health without a stack trace", async () => {
    const response = await request(appWithGithub(vi.fn() as unknown as typeof fetch)).get("/api/health");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });

  it("returns 404 for unknown routes", async () => {
    const response = await request(appWithGithub(vi.fn() as unknown as typeof fetch)).get("/api/missing");
    expect(response.status).toBe(404);
    expect(response.body.error).toBe("not_found");
  });

  it("rejects an invalid contact message and does not claim it was sent", async () => {
    const response = await request(appWithGithub(vi.fn() as unknown as typeof fetch))
      .post("/api/contact")
      .send({ name: "A", email: "not-an-email", subject: "Hi", message: "short", companyWebsite: "" });
    expect(response.status).toBe(400);
    expect(response.body.error).toBe("validation_error");
    expect(JSON.stringify(response.body)).not.toMatch(/sent to an inbox|Your message was sent/i);
  });

  it("stores a valid message and states that email is not configured", async () => {
    const response = await request(appWithGithub(vi.fn() as unknown as typeof fetch))
      .post("/api/contact")
      .send({
        name: "Amina Ben Ali",
        email: "amina@example.com",
        subject: "Infrastructure role",
        message: "I would like to talk about your Jenkins and AKS work.",
        companyWebsite: "",
      });
    expect(response.status).toBe(202);
    expect(response.body.delivery).toBe("not_configured");
    expect(response.body.message).toMatch(/not sent/i);
  });

  it("rejects the honeypot field", async () => {
    const response = await request(appWithGithub(vi.fn() as unknown as typeof fetch))
      .post("/api/contact")
      .send({
        name: "Ada Lovelace",
        email: "ada@example.com",
        subject: "Hello there",
        message: "This is a long enough message.",
        companyWebsite: "https://spam.example",
      });
    expect(response.status).toBe(400);
  });

  it("reports a failed email delivery instead of success", async () => {
    const env = testEnv();
    const app = createApp({
      env,
      githubService: new GithubService({ timeoutMs: 1000, cacheTtlMs: 1000, fetchImpl: vi.fn() as unknown as typeof fetch }),
      mailer: { send: vi.fn(async () => Promise.reject(new Error("smtp down"))) },
      enableRateLimit: false,
    });
    const response = await request(app).post("/api/contact").send({
      name: "Amina Ben Ali",
      email: "amina@example.com",
      subject: "Infrastructure role",
      message: "I would like to talk about your Jenkins and AKS work.",
      companyWebsite: "",
    });
    expect(response.status).toBe(502);
    expect(response.body.delivery).toBe("failed");
    expect(response.body.message).toMatch(/not sent/i);
  });

  it("serves the GitHub snapshot from the backend", async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (String(url).includes("/repos")) {
        return new Response(
          JSON.stringify([
            {
              name: "DevOps-Implementation",
              description: "DevOps Implementation on Spring Boot & Angular Microservices Application",
              html_url: "https://github.com/Jad-Ghr/DevOps-Implementation",
              language: "Java",
              stargazers_count: 0,
              forks_count: 0,
              updated_at: "2026-05-12T08:33:29Z",
              pushed_at: "2026-05-12T08:33:14Z",
              topics: [],
              archived: false,
              fork: false,
            },
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          login: "Jad-Ghr",
          name: "Jad_Ghribi",
          html_url: "https://github.com/Jad-Ghr",
          avatar_url: "https://avatars.githubusercontent.com/u/1",
          public_repos: 15,
          created_at: "2023-06-06T14:45:38Z",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    const response = await request(appWithGithub(fetchImpl as unknown as typeof fetch)).get("/api/github");
    expect(response.status).toBe(200);
    expect(response.body.user.login).toBe("Jad-Ghr");
    expect(response.body.repositories).toHaveLength(1);
    expect(JSON.stringify(response.body)).not.toMatch(/token|authorization/i);
  });

  it("blocks a disallowed browser origin", async () => {
    const response = await request(appWithGithub(vi.fn() as unknown as typeof fetch))
      .get("/api/health")
      .set("Origin", "https://evil.example");
    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });
});
