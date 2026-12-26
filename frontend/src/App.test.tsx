import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";

describe("portfolio app", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders repository data from the existing backend contract", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          source: "github",
          fetchedAt: "2026-12-25T20:00:00.000Z",
          stale: false,
          user: {
            login: "Jad-Ghr",
            name: "Jad Ghribi",
            htmlUrl: "https://github.com/Jad-Ghr",
            avatarUrl: "",
            publicRepos: 12,
            createdAt: "2023-06-06T14:45:38Z",
          },
          repositories: [
            {
              name: "cloud-platform",
              description: "A production cloud platform",
              url: "https://github.com/Jad-Ghr/cloud-platform",
              language: "Terraform",
              stars: 8,
              forks: 2,
              updatedAt: "2026-12-20T00:00:00Z",
              pushedAt: "2026-12-20T00:00:00Z",
              topics: ["azure", "terraform"],
              archived: false,
              fork: false,
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    render(<App />);
    expect(screen.getByText(/loading repositories/i)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("cloud-platform")).toBeInTheDocument());
  });

  it("shows an empty state when there are no public projects", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          source: "github",
          fetchedAt: "2026-12-25T20:00:00.000Z",
          stale: false,
          user: {
            login: "Jad-Ghr",
            name: "Jad Ghribi",
            htmlUrl: "https://github.com/Jad-Ghr",
            avatarUrl: "",
            publicRepos: 0,
            createdAt: "2023-06-06T14:45:38Z",
          },
          repositories: [],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    render(<App />);
    expect(await screen.findByText(/no public projects found/i)).toBeInTheDocument();
  });
});
