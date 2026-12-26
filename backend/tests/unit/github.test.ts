import { describe, expect, it, vi } from "vitest";
import { assertGithubUrl, GithubService } from "../../src/modules/github/github.service.js";
import { HttpError } from "../../src/utils/httpError.js";

describe("GitHub URL guard", () => {
  it("allows only the fixed public profile endpoints", () => {
    expect(() => assertGithubUrl("https://api.github.com/users/Jad-Ghr")).not.toThrow();
    expect(() => assertGithubUrl("https://api.github.com/users/Jad-Ghr/repos?per_page=100")).not.toThrow();
    expect(() => assertGithubUrl("https://example.com/users/Jad-Ghr")).toThrow(HttpError);
    expect(() => assertGithubUrl("https://api.github.com/users/other/repos")).toThrow(HttpError);
    expect(() => assertGithubUrl("http://api.github.com/users/Jad-Ghr")).toThrow(HttpError);
  });
});

describe("GithubService", () => {
  it("maps the public profile and serves a cached snapshot without a second request", async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (String(url).includes("/repos")) {
        return jsonResponse([
          {
            name: "DevOps-Implementation",
            description: "Pipeline",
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
        ]);
      }
      return jsonResponse({
        login: "Jad-Ghr",
        name: "Jad_Ghribi",
        html_url: "https://github.com/Jad-Ghr",
        avatar_url: "https://avatars.githubusercontent.com/u/135722169?v=4",
        public_repos: 15,
        created_at: "2023-06-06T14:45:38Z",
      });
    });

    const service = new GithubService({
      timeoutMs: 1000,
      cacheTtlMs: 60_000,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    const first = await service.getSnapshot();
    const second = await service.getSnapshot();
    expect(first.user.login).toBe("Jad-Ghr");
    expect(first.repositories[0]?.name).toBe("DevOps-Implementation");
    expect(second.stale).toBe(false);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("returns stale data when GitHub fails after a successful fetch", async () => {
    let calls = 0;
    const fetchImpl = vi.fn(async (url: string) => {
      calls += 1;
      if (calls > 2) {
        throw new Error("network down");
      }
      if (String(url).includes("/repos")) {
        return jsonResponse([]);
      }
      return jsonResponse({
        login: "Jad-Ghr",
        name: null,
        html_url: "https://github.com/Jad-Ghr",
        avatar_url: "",
        public_repos: 15,
        created_at: "2023-06-06T14:45:38Z",
      });
    });

    const service = new GithubService({
      timeoutMs: 1000,
      cacheTtlMs: 1,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    await service.getSnapshot();
    await new Promise((resolve) => setTimeout(resolve, 5));
    const stale = await service.getSnapshot();
    expect(stale.stale).toBe(true);
    expect(stale.user.publicRepos).toBe(15);
  });

  it("does not include a token in the error surface", async () => {
    const fetchImpl = vi.fn(async () => new Response("no", { status: 403 }));
    const service = new GithubService({
      token: "secret-token-value",
      timeoutMs: 1000,
      cacheTtlMs: 1000,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    await expect(service.getSnapshot()).rejects.toMatchObject({ code: "github_rate_limited" });
    await expect(service.getSnapshot()).rejects.not.toThrow(/secret-token-value/);
  });
});

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}
