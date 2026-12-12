import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  projectLink: { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn() },
  project: { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn() },
  scan: vi.fn(),
  fetchThread: vi.fn(),
  prefill: vi.fn(),
  mirror: vi.fn(),
  index: vi.fn(),
  notify: vi.fn(),
  google: vi.fn(),
  sitemap: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { project: mocks.project, projectLink: mocks.projectLink } }));
vi.mock("@/lib/meilisearch", () => ({ indexProject: mocks.index }));
vi.mock("@/lib/notifications/watchlist", () => ({ notifyWatchlistMatches: mocks.notify }));
vi.mock("@/lib/google-indexing", () => ({ notifyGoogleIndexing: mocks.google, notifyGoogleOfSitemap: mocks.sitemap }));
vi.mock("@/lib/import/geekhack", () => ({ fetchGeekhackThread: mocks.fetchThread, buildGeekhackPrefillPayload: mocks.prefill }));
vi.mock("@/lib/import/imgur-mirror", () => ({ mirrorImportMedia: mocks.mirror }));
vi.mock("@/lib/import/geekhack-scanner", async (importOriginal) => ({
  ...await importOriginal<typeof import("./geekhack-scanner")>(),
  scanBoardForTopics: mocks.scan,
}));

import { runGeekhackAutoImport } from "./geekhack-auto-import";

const url = (id: string) => `https://geekhack.org/index.php?topic=${id}.0`;
const entry = (topicId: string, title: string) => ({ topicId, title, boardId: 70, url: url(topicId) });
const benthic = entry("127365", "[IC] GMK CYL Benthic");
const newer = entry("127372", "[IC] GMK CYL Already Imported");
const body = "An ocean-inspired doubleshot keycap set with multiple kits and international support. ".repeat(3);
let importedIds: Set<string>;

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  importedIds = new Set([newer.topicId]);
  // Higher topic already imported before the delayed lower-ID approval appears.
  mocks.projectLink.findMany.mockImplementation(async () => [...importedIds].map((id) => ({ url: url(id) })));
  mocks.projectLink.findFirst.mockImplementation(async ({ where }) => {
    const exact = where.OR.find((part: { url: unknown }) => typeof part.url === "string")?.url as string;
    const id = exact?.match(/topic=(\d+)/)?.[1];
    return id && importedIds.has(id) ? { id: `link-${id}` } : null;
  });
  mocks.scan.mockImplementation(async (boardId: number) => boardId === 132 ? [benthic, newer] : [benthic]);
  mocks.fetchThread.mockResolvedValue({ topicId: benthic.topicId, title: benthic.title, op: { contentHtml: `<p>${body}</p>`, contentText: body } });
  mocks.prefill.mockImplementation(() => ({ title: "GMK CYL Benthic", description: `<p>${body}</p>`, images: [] }));
  mocks.mirror.mockImplementation(async (description, images) => ({ description, images }));
  mocks.project.findUnique.mockResolvedValue(null);
  mocks.project.findMany.mockResolvedValue([{ id: "newer-project", title: newer.title, links: [{ url: newer.url }] }]);
  mocks.project.create.mockImplementation(async ({ data }) => {
    importedIds.add(data.links.create[0].url.match(/topic=(\d+)/)[1]);
    return { id: "benthic-project", ...data };
  });
});
afterEach(() => vi.useRealTimers());

async function run(opts?: Parameters<typeof runGeekhackAutoImport>[0]) {
  const promise = runGeekhackAutoImport(opts);
  await vi.runAllTimersAsync();
  return promise;
}

describe("runGeekhackAutoImport delayed approvals", () => {
  it("imports an unseen lower topic ID despite a higher imported ID, once across boards and repeated runs", async () => {
    expect(await run()).toEqual({ scanned: 2, imported: 1, skipped: 1, errors: [] });
    expect(mocks.scan.mock.calls).toEqual([[132, 3], [70, 3]]);
    expect(mocks.fetchThread).toHaveBeenCalledExactlyOnceWith(benthic.url);
    expect(mocks.project.create).toHaveBeenCalledTimes(1);
    expect(mocks.project.create.mock.calls[0][0].data.links.create[0].url).toBe(benthic.url);
    expect(mocks.index).toHaveBeenCalledTimes(1);
    expect(await run()).toEqual({ scanned: 2, imported: 0, skipped: 2, errors: [] });
    expect(mocks.fetchThread).toHaveBeenCalledTimes(1);
    expect(mocks.project.create).toHaveBeenCalledTimes(1);
  });

  it("honors an explicit manual topic cutoff without changing the default", async () => {
    expect(await run({ minTopicIdExclusive: 127370 })).toEqual({ scanned: 1, imported: 0, skipped: 1, errors: [] });
    expect(mocks.fetchThread).not.toHaveBeenCalled();
  });

  it("restricts targeted recovery to the exact allowlisted topic and still deduplicates", async () => {
    const unrelated = entry("127380", "[IC] Another New Set");
    mocks.scan.mockResolvedValue([benthic, unrelated, newer]);
    expect(await run({ topicIds: [benthic.topicId] })).toEqual({ scanned: 1, imported: 1, skipped: 0, errors: [] });
    expect(mocks.fetchThread).toHaveBeenCalledExactlyOnceWith(benthic.url);
    expect(await run({ topicIds: [benthic.topicId] })).toEqual({ scanned: 1, imported: 0, skipped: 1, errors: [] });
    expect(mocks.project.create).toHaveBeenCalledTimes(1);
  });

  it("does not turn an empty allowlist into an unbounded import", async () => {
    expect(await run({ topicIds: [] })).toEqual({ scanned: 0, imported: 0, skipped: 0, errors: [] });
    expect(mocks.fetchThread).not.toHaveBeenCalled();
  });
});
