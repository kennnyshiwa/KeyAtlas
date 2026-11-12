import { describe, it, expect } from "vitest";
import { enrichProject, buildVendorLookups, isPlaceholderVendorName } from "./geekhack-enrich";
import type { ExtractedThread } from "./geekhack";

function makeProject() {
  return {
    id: "p1",
    title: "GMK CYL Mayan Blue",
    slug: "gmk-cyl-mayan-blue",
    status: "INTEREST_CHECK",
    description: "A normal description.",
    designer: null,
    vendorId: null,
    priceMin: null,
    priceMax: null,
    currency: null,
    icDate: null,
    gbStartDate: null,
    gbEndDate: null,
    tags: ["geekhack", "auto-imported"],
    createdAt: new Date("2026-11-11T12:00:00Z"),
    links: [],
    projectVendors: [],
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any;
}

function makeThread(contentText: string): ExtractedThread {
  return {
    sourceUrl: "https://geekhack.org/index.php?topic=127319.0",
    fetchedAt: new Date().toISOString(),
    topicId: "127319",
    title: "[IC] GMK CYL Mayan Blue",
    canonicalUrl: "https://geekhack.org/index.php?topic=127319.0",
    op: {
      messageId: "1",
      postNumber: 1,
      author: "tester",
      timestamp: null,
      contentHtml: `<p>${contentText}</p>`,
      contentText,
      links: [],
      imageUrls: [],
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any,
    posts: [],
    metadata: { postCount: 1, uniqueAuthors: 1, allLinks: [], allImageUrls: [] },
  };
}

// Verbatim vendor section from topic 127319: every region slot is empty.
const EMPTY_REGION_LIST =
  "Vendors: \nCN: \nSEA:\nUK: \nKR: \nEU: \nCA: \nOCE:\nUS: \nothers TBD\n\nCollaborations: TBD\nPricing: TBD\n";

describe("enrichProject structured vendor list", () => {
  it("does not turn empty region slots into vendors", () => {
    const result = enrichProject(makeProject(), makeThread(EMPTY_REGION_LIST), buildVendorLookups([]));
    expect(result.unknownVendors).toEqual([]);
  });

  it("still captures filled region slots", () => {
    const text = "Vendors:\nUS: NovelKeys\nEU: \nUK: Proto[Typist]\n";
    const result = enrichProject(makeProject(), makeThread(text), buildVendorLookups([]));
    expect(result.unknownVendors).toEqual([
      { name: "NovelKeys", region: "US" },
      { name: "Proto[Typist]", region: "UK" },
    ]);
  });

  it("never links an existing placeholder vendor from post text", () => {
    const lookups = buildVendorLookups([{ id: "v-tbd", name: "TBD", slug: "tbd", storefrontUrl: null }]);
    const result = enrichProject(makeProject(), makeThread(EMPTY_REGION_LIST), lookups);
    expect(result.vendorsToLink).toEqual([]);
  });
});

describe("isPlaceholderVendorName", () => {
  it.each(["TBD", "others TBD", "N/A", "SEA:", "UK", "North America", ""])("rejects %j", (name) => {
    expect(isPlaceholderVendorName(name)).toBe(true);
  });

  it.each(["NovelKeys", "KBDfans", "Proto[Typist]", "Ka-Mi", "Cannon Keys"])("accepts %j", (name) => {
    expect(isPlaceholderVendorName(name)).toBe(false);
  });
});
