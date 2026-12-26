import { TtlCache } from "../../utils/cache.js";
import { HttpError } from "../../utils/httpError.js";
import type { GithubRepository, GithubSnapshot, GithubUser } from "./github.types.js";

const USER_URL = "https://api.github.com/users/Jad-Ghr";
const REPOS_URL = "https://api.github.com/users/Jad-Ghr/repos?per_page=100&sort=pushed";

export interface GithubClientOptions {
  token?: string;
  timeoutMs: number;
  cacheTtlMs: number;
  fetchImpl?: typeof fetch;
}

interface GithubUserResponse {
  login?: unknown;
  name?: unknown;
  html_url?: unknown;
  avatar_url?: unknown;
  public_repos?: unknown;
  created_at?: unknown;
}

interface GithubRepoResponse {
  name?: unknown;
  description?: unknown;
  html_url?: unknown;
  language?: unknown;
  stargazers_count?: unknown;
  forks_count?: unknown;
  updated_at?: unknown;
  pushed_at?: unknown;
  topics?: unknown;
  archived?: unknown;
  fork?: unknown;
}

export class GithubService {
  private readonly cache: TtlCache<Omit<GithubSnapshot, "stale">>;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly options: GithubClientOptions) {
    this.cache = new TtlCache(options.cacheTtlMs, 24 * 60 * 60 * 1000);
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async getSnapshot(): Promise<GithubSnapshot> {
    const cached = this.cache.get();
    if (cached && !cached.stale) {
      return { ...cached.value, stale: false };
    }

    try {
      const [user, repositories] = await Promise.all([
        this.fetchJson<GithubUserResponse>(USER_URL),
        this.fetchJson<GithubRepoResponse[]>(REPOS_URL),
      ]);
      const snapshot: Omit<GithubSnapshot, "stale"> = {
        source: "github",
        fetchedAt: new Date().toISOString(),
        user: mapUser(user),
        repositories: mapRepositories(repositories),
      };
      this.cache.set(snapshot);
      return { ...snapshot, stale: false };
    } catch (error) {
      if (cached) {
        return { ...cached.value, stale: true };
      }
      if (error instanceof HttpError) {
        throw error;
      }
      throw new HttpError(503, "github_unavailable", "GitHub data is temporarily unavailable.");
    }
  }

  private async fetchJson<T>(url: string): Promise<T> {
    assertGithubUrl(url);
    const headers: Record<string, string> = {
      Accept: "application/vnd.github+json",
      "User-Agent": "jad-ghribi-portfolio",
      "X-GitHub-Api-Version": "2022-11-28",
    };
    if (this.options.token) {
      headers.Authorization = `Bearer ${this.options.token}`;
    }

    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        headers,
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
    } catch {
      throw new HttpError(503, "github_unavailable", "GitHub data is temporarily unavailable.");
    }

    if (response.status === 403 || response.status === 429) {
      throw new HttpError(
        503,
        "github_rate_limited",
        "GitHub rate limit reached. Cached public data will be served when available.",
      );
    }

    if (!response.ok) {
      throw new HttpError(503, "github_unavailable", "GitHub data is temporarily unavailable.");
    }

    try {
      return (await response.json()) as T;
    } catch {
      throw new HttpError(503, "github_unavailable", "GitHub returned a response that could not be read.");
    }
  }
}

export function assertGithubUrl(url: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new HttpError(500, "github_request_blocked", "The GitHub request was blocked.");
  }
  const allowedPath = parsed.pathname === "/users/Jad-Ghr" || parsed.pathname === "/users/Jad-Ghr/repos";
  if (parsed.origin !== "https://api.github.com" || parsed.protocol !== "https:" || !allowedPath) {
    throw new HttpError(500, "github_request_blocked", "The GitHub request was blocked.");
  }
}

function mapUser(input: GithubUserResponse): GithubUser {
  if (typeof input.login !== "string" || typeof input.html_url !== "string") {
    throw new HttpError(503, "github_unavailable", "GitHub returned an unexpected profile.");
  }
  return {
    login: input.login,
    name: typeof input.name === "string" ? input.name : null,
    htmlUrl: input.html_url,
    avatarUrl: typeof input.avatar_url === "string" ? input.avatar_url : "",
    publicRepos: typeof input.public_repos === "number" ? input.public_repos : 0,
    createdAt: typeof input.created_at === "string" ? input.created_at : "",
  };
}

function mapRepositories(input: GithubRepoResponse[]): GithubRepository[] {
  if (!Array.isArray(input)) {
    throw new HttpError(503, "github_unavailable", "GitHub returned an unexpected repository list.");
  }
  return input
    .map((repo) => {
      if (typeof repo.name !== "string" || typeof repo.html_url !== "string") {
        return null;
      }
      const topics = Array.isArray(repo.topics)
        ? repo.topics.filter((topic): topic is string => typeof topic === "string")
        : [];
      return {
        name: repo.name,
        description: typeof repo.description === "string" ? repo.description : null,
        url: repo.html_url,
        language: typeof repo.language === "string" ? repo.language : null,
        stars: typeof repo.stargazers_count === "number" ? repo.stargazers_count : 0,
        forks: typeof repo.forks_count === "number" ? repo.forks_count : 0,
        updatedAt: typeof repo.updated_at === "string" ? repo.updated_at : "",
        pushedAt: typeof repo.pushed_at === "string" ? repo.pushed_at : "",
        topics,
        archived: repo.archived === true,
        fork: repo.fork === true,
      } satisfies GithubRepository;
    })
    .filter((repo): repo is GithubRepository => repo !== null)
    .sort((a, b) => (a.pushedAt < b.pushedAt ? 1 : -1));
}
