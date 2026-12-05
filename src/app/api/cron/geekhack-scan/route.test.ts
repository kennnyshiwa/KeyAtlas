import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const { runImport } = vi.hoisted(() => ({ runImport: vi.fn() }));
vi.mock("@/lib/import/geekhack-auto-import", () => ({ runGeekhackAutoImport: runImport }));
import { GET } from "./route";

beforeEach(() => {
  vi.stubEnv("CRON_SECRET", "test-only-secret");
  runImport.mockReset().mockResolvedValue({ scanned: 1, imported: 1, skipped: 0, errors: [] });
});
afterEach(() => vi.unstubAllEnvs());
const request = (query: string, authenticated = true) => new NextRequest(`https://example.test/api/cron/geekhack-scan${query}`, {
  headers: authenticated ? { authorization: "Bearer test-only-secret" } : {},
});

describe("Geekhack scan targeted recovery", () => {
  it("requires authentication even for an exact topic allowlist", async () => {
    expect((await GET(request("?topicIds=127365", false))).status).toBe(401);
    expect(runImport).not.toHaveBeenCalled();
  });
  it("passes exact IDs and scan options to the importer without an implicit cutoff", async () => {
    expect((await GET(request("?topicIds=127365,127372&maxPages=3&maxImports=1"))).status).toBe(200);
    expect(runImport).toHaveBeenCalledExactlyOnceWith({ topicIds: ["127365", "127372"], maxPages: 3, maxImports: 1, minTopicIdExclusive: undefined });
  });
  it.each(["", "127365,", "127365abc", "127365,-1"])("rejects malformed allowlist %j instead of broadening the import", async (value) => {
    expect((await GET(request(`?topicIds=${encodeURIComponent(value)}`))).status).toBe(400);
    expect(runImport).not.toHaveBeenCalled();
  });
});
