export interface GithubUser {
  login: string;
  name: string | null;
  htmlUrl: string;
  avatarUrl: string;
  publicRepos: number;
  createdAt: string;
}

export interface GithubRepository {
  name: string;
  description: string | null;
  url: string;
  language: string | null;
  stars: number;
  forks: number;
  updatedAt: string;
  pushedAt: string;
  topics: string[];
  archived: boolean;
  fork: boolean;
}

export interface GithubSnapshot {
  source: "github";
  fetchedAt: string;
  stale: boolean;
  user: GithubUser;
  repositories: GithubRepository[];
}

export interface ApiError {
  error: string;
  message: string;
  details?: {
    fieldErrors?: Array<{ field: string; message: string }>;
  };
}

export interface ContactResponse {
  status: "accepted" | "not_sent";
  delivery: "email" | "not_configured" | "failed";
  message: string;
}
