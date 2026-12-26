import type { ApiError, ContactResponse, GithubSnapshot } from "./types";

async function readJson<T>(response: Response): Promise<T> {
  const body = (await response.json()) as T | ApiError;
  if (!response.ok) {
    throw body as ApiError;
  }
  return body as T;
}

export async function getGithubSnapshot(): Promise<GithubSnapshot> {
  const response = await fetch("/api/github", {
    headers: { Accept: "application/json" },
  });
  return readJson<GithubSnapshot>(response);
}

export async function submitContact(input: {
  name: string;
  email: string;
  subject: string;
  message: string;
  companyWebsite: string;
}): Promise<ContactResponse> {
  const response = await fetch("/api/contact", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });
  return readJson<ContactResponse>(response);
}
