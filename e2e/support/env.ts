/**
 * E2E secrets are never stored in the repo. CI generates them per run and
 * exports them; local runs must export them first.
 */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `${name} is not set. Export a random value before running the E2E suite, e.g. \`export ${name}=$(openssl rand -hex 24)\`.`
    );
  }
  return value;
}
