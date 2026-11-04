import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import NextAuth from "next-auth";
import Keycloak from "next-auth/providers/keycloak";
import { getToken } from "next-auth/jwt";
import { hashPassword } from "./password";

const db = vi.hoisted(() => ({ findUnique: vi.fn(), count: vi.fn(), update: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: db } }));

// Real Auth.js handlers, CSRF, credential verification, JWT encryption and session
// callbacks. Only persistence is doubled; no provider or mail traffic is sent.
describe("patched Auth.js sign-in/session boundary", () => {
  let handlers: typeof import("./auth").handlers;
  let passwordHash: string;
  const origin = "http://localhost:3000";
  const cookieHeader = (response: Response) => response.headers.getSetCookie()
    .map((value) => value.split(";")[0]).join("; ");

  beforeAll(async () => {
    vi.stubEnv("AUTH_SECRET", "local-security-regression-secret-not-a-credential");
    vi.stubEnv("AUTH_URL", origin);
    for (const key of ["AUTH_DISCORD_ID", "AUTH_GOOGLE_ID", "APPLE_TEAM_ID"]) vi.stubEnv(key, "");
    passwordHash = await hashPassword("Test-only-Password9!");
    ({ handlers } = await import("./auth"));
  });
  beforeEach(() => {
    vi.clearAllMocks();
    db.findUnique.mockResolvedValue({ id: "security-user", email: "qa@example.invalid",
      name: "QA", role: "USER", passwordHash, emailVerified: new Date(),
      bannedAt: null, forcePasswordReset: false, lastSeenAt: new Date() });
    db.count.mockResolvedValue(1);
    db.update.mockResolvedValue({});
  });
  afterAll(() => vi.unstubAllEnvs());

  async function login(password = "Test-only-Password9!", validCsrf = true) {
    const csrf = await handlers.GET(new NextRequest(`${origin}/api/auth/csrf`));
    const { csrfToken } = await csrf.json();
    return handlers.POST(new NextRequest(`${origin}/api/auth/callback/credentials`, {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded",
        cookie: cookieHeader(csrf), "X-Auth-Return-Redirect": "1" },
      body: new URLSearchParams({ csrfToken: validCsrf ? csrfToken : "invalid",
        callbackUrl: origin, email: " QA@example.invalid ", password }),
    }));
  }

  it("signs in a verified user and decodes the existing user id/role session contract", async () => {
    const response = await login();
    expect((await response.json()).url).toBe(origin);
    const cookies = cookieHeader(response);
    expect(cookies).toContain("authjs.session-token=");
    const session = await handlers.GET(new NextRequest(`${origin}/api/auth/session`, { headers: { cookie: cookies } }));
    expect(await session.json()).toMatchObject({ user: { id: "security-user", role: "USER", email: "qa@example.invalid" } });
    expect(db.findUnique).toHaveBeenCalledWith({ where: { email: "qa@example.invalid" } });
  });
  it("rejects a wrong password without issuing a session", async () => {
    const response = await login("incorrect");
    expect((await response.json()).url).toContain("error=CredentialsSignin");
    expect(cookieHeader(response)).not.toContain("authjs.session-token=");
  });
  it("rejects a forged CSRF token before consulting user persistence", async () => {
    const response = await login(undefined, false);
    expect((await response.json()).url).toContain("error=MissingCSRF");
    expect(db.findUnique).not.toHaveBeenCalled();
  });
  it.each(["bannedAt", "forcePasswordReset", "emailVerified"])("rejects restricted account state %s", async (field) => {
    const user = await db.findUnique();
    db.findUnique.mockResolvedValue({ ...user, [field]: field === "emailVerified" ? null : field === "bannedAt" ? new Date() : true });
    const response = await login();
    expect((await response.json()).url).toContain("error=CredentialsSignin");
    expect(cookieHeader(response)).not.toContain("authjs.session-token=");
  });
  it("returns an anonymous session for no cookie or a tampered session cookie", async () => {
    for (const cookie of ["", "authjs.session-token=invalid"]) {
      const res = await handlers.GET(new NextRequest(`${origin}/api/auth/session`, { headers: { cookie } }));
      expect(await res.json()).toBeNull();
    }
  });
  it("does not throw on malformed Bearer encoding (GHSA-xmf8-cvqr-rfgj)", async () => {
    await expect(getToken({ req: new Request(origin, { headers: { authorization: "Bearer %E0%A4%A" } }),
      secret: "local-security-regression-secret-not-a-credential", salt: "authjs.session-token" })).resolves.toBeNull();
  });
  it("fails closed when Auth.js configuration is invalid (GHSA-8fpg-xm3f-6cx3)", async () => {
    const { auth } = NextAuth({ secret: "local-test-secret", trustHost: true, providers: [Keycloak({ clientId: "local", clientSecret: "local" })] });
    const protectedRoute = auth((req) => new Response(null, { status: req.auth ? 200 : 401 }));
    const res = await protectedRoute(new NextRequest(`${origin}/private`), { params: Promise.resolve({}) });
    if (!(res instanceof Response)) throw new Error("Auth wrapper did not return a response");
    expect(res.status).toBe(401);
  });
});
