import { readFileSync } from "fs";
import path from "path";
import dns from "dns/promises";

const FIXTURE_DIR = path.join(__dirname, "..", "fixtures", "geekhack");
// Geekhack serves ISO-8859-1; serve the recorded bytes the same way.
const CONTENT_TYPE = "text/html; charset=ISO-8859-1";

export interface FixtureNetworkLog {
  served: string[];
  blocked: string[];
}

/**
 * Replace the network for an importer run: Geekhack board/topic URLs are served
 * from recorded HTML under e2e/fixtures/geekhack, local services (Meilisearch)
 * pass through, and every other host is answered with a 404 and recorded.
 */
export function installGeekhackFixtureNetwork(): FixtureNetworkLog {
  const log: FixtureNetworkLog = { served: [], blocked: [] };
  const realFetch = globalThis.fetch;

  // The SSRF guard resolves geekhack.org before fetching; answer with a public
  // address so the guard runs without real DNS. No connection is ever made.
  const realResolve4 = dns.resolve4.bind(dns);
  const realResolve6 = dns.resolve6.bind(dns);
  Object.assign(dns, {
    resolve4: (host: string) => (host === "geekhack.org" ? Promise.resolve(["104.26.10.78"]) : realResolve4(host)),
    resolve6: (host: string) => (host === "geekhack.org" ? Promise.resolve([]) : realResolve6(host)),
  });

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);

    if (["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname)) {
      return realFetch(input, init);
    }

    if (url.hostname === "geekhack.org" && url.pathname === "/index.php") {
      const board = url.searchParams.get("board")?.match(/^(\d+)\.0$/)?.[1];
      const topic = url.searchParams.get("topic")?.match(/^(\d+)\./)?.[1];
      const file = board ? `board-${board}.html` : topic ? `topic-${topic}.html` : null;
      if (file) {
        try {
          const body = readFileSync(path.join(FIXTURE_DIR, file));
          log.served.push(url.href);
          return new Response(body, { status: 200, headers: { "content-type": CONTENT_TYPE } });
        } catch {
          // fall through to 404
        }
      }
    }

    log.blocked.push(url.href);
    return new Response("not recorded", { status: 404, headers: { "content-type": "text/plain" } });
  };

  return log;
}
