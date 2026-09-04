import { describe, expect, it, vi } from "vitest";
import { createGistSyncService, GIST_FILENAME } from "../src/services/gist-sync-service.js";

function response(body, { ok = true, status = 200 } = {}) {
  return { ok, status, async json() { return body; } };
}

describe("GitHub Gist sync service", () => {
  it("creates a private Gist and never includes the token in uploaded progress", async () => {
    const fetchImpl = vi.fn(async () => response({ id: "gist-123" }));
    const service = createGistSyncService({ fetchImpl });
    const backup = { formatVersion: 2, progress: { hotel: { stage: 2 } } };

    await expect(service.push({ token: "secret-token", gistId: "", backup })).resolves.toEqual({ gistId: "gist-123" });

    const [url, request] = fetchImpl.mock.calls[0];
    const body = JSON.parse(request.body);
    expect({ url, method: request.method, auth: request.headers.Authorization }).toEqual({
      url: "https://api.github.com/gists", method: "POST", auth: "Bearer secret-token",
    });
    expect(body.public).toBe(false);
    expect(JSON.parse(body.files[GIST_FILENAME].content)).toEqual(backup);
    expect(request.body).not.toContain("secret-token");
  });

  it("updates an existing Gist and restores the named backup file", async () => {
    const backup = { formatVersion: 2, progress: {} };
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(response({ id: "gist-123" }))
      .mockResolvedValueOnce(response({ files: { [GIST_FILENAME]: { content: JSON.stringify(backup) } } }));
    const service = createGistSyncService({ fetchImpl });

    await expect(service.push({ token: "token", gistId: "gist-123", backup })).resolves.toEqual({ gistId: "gist-123" });
    await expect(service.pull({ token: "token", gistId: "gist-123" })).resolves.toEqual(backup);

    expect(fetchImpl.mock.calls[0][1].method).toBe("PATCH");
    expect(fetchImpl.mock.calls[1][0]).toBe("https://api.github.com/gists/gist-123");
  });

  it("reports GitHub API errors without exposing the token", async () => {
    const service = createGistSyncService({ fetchImpl: async () => response({ message: "Bad credentials" }, { ok: false, status: 401 }) });
    await expect(service.testConnection("very-secret")).rejects.toThrow("GitHub：Bad credentials（401）");
  });

  it("checks both account access and Gist permission", async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(response({ login: "learner" }))
      .mockResolvedValueOnce(response([]));
    const service = createGistSyncService({ fetchImpl });

    await expect(service.testConnection("token")).resolves.toEqual({ login: "learner" });
    expect(fetchImpl.mock.calls.map(([url]) => url)).toEqual([
      "https://api.github.com/user",
      "https://api.github.com/gists?per_page=1",
    ]);
  });
});
