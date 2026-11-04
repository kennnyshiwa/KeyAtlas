import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { clearCache, layout, layoutWithLines, prepare, prepareWithSegments, walkLineRanges } from "./layout";

// Keep the actual segmentation/layout algorithms; only browser text metrics are
// deterministic here. The browser smoke test exercises real Canvas as well.
beforeAll(() => {
  vi.stubGlobal("OffscreenCanvas", class {
    getContext() {
      return { font: "16px Arial", measureText: (text: string) => ({ width: text.length * 8 }) };
    }
  });
});
afterAll(() => { clearCache(); vi.unstubAllGlobals(); });

describe("patched text layout used by project headlines and admin tables", () => {
  it("retains wrapping, line ranges, and height contracts", () => {
    const prepared = prepareWithSegments("Keyboard project title with several words", "16px Arial");
    const lines = layoutWithLines(prepared, 100, 20);
    expect(lines.lineCount).toBeGreaterThan(1);
    expect(lines.height).toBe(lines.lineCount * 20);
    const ranges: unknown[] = [];
    expect(walkLineRanges(prepared, 100, (line) => ranges.push(line))).toBe(lines.lineCount);
    expect(ranges).toHaveLength(lines.lineCount);
    expect(layout(prepared, 100, 20)).toMatchObject({ height: lines.height, lineCount: lines.lineCount });
  });
  it("bounds repeated-punctuation analysis (GHSA-5478-66c3-rhxr)", () => {
    clearCache();
    const start = performance.now();
    const prepared = prepare("(".repeat(80_000), "16px Arial");
    expect(layout(prepared, 600, 20).lineCount).toBeGreaterThan(0);
    // Deliberately generous: upstream reports ~20s for the vulnerable algorithm.
    expect(performance.now() - start).toBeLessThan(5_000);
  }, 10_000);
});
