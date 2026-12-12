/**
 * The E2E seed and importer check write to the database. They refuse to run
 * unless DATABASE_URL points at a local database whose name ends in "_e2e",
 * so they can never touch the production database (host "postgres", db "keyatlas").
 */
export function assertLocalE2eDatabase(): string {
  const raw = process.env.DATABASE_URL;
  if (!raw) throw new Error("DATABASE_URL is not set");

  const url = new URL(raw);
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const dbName = url.pathname.replace(/^\//, "");
  const localHosts = new Set(["localhost", "127.0.0.1", "::1"]);

  if (!localHosts.has(host) || !dbName.endsWith("_e2e")) {
    throw new Error(
      `Refusing to touch ${host}/${dbName}: E2E writes need a local database whose name ends in _e2e`
    );
  }
  return raw;
}
