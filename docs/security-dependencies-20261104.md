# Security dependency candidate — 2026-11-04

Base: `5056da9d2831f65b4a4abb946a81952e53a94f86` (fresh upstream main).
This is an implementation candidate, not deployment approval. No schema, API payload,
authentication policy, production configuration, or iOS source changes are included.

## Principal locked versions

| Package | Before | Candidate |
| --- | --- | --- |
| next / eslint-config-next | 16.1.6 | 16.4.5 |
| next-auth | 5.0.0-beta.30 | 5.0.0-beta.32 |
| @auth/core | 0.41.1 | 0.41.3 |
| @auth/prisma-adapter | 2.11.1 | 2.11.3 |
| prisma / @prisma/client / @prisma/adapter-pg | 7.4.0 | 7.10.1 |
| react / react-dom | 19.2.3 | 19.2.9 |
| nodemailer | 7.0.13 | 10.3.1 |
| sharp | 0.34.5 | 0.35.5 |
| @chenglou/pretext | 0.0.2 | 1.0.0 |
| sanitize-html | 2.17.0 | 2.18.1 |
| @tiptap/core | 3.22.0 | 3.32.2 |
| zod | 4.3.6 | 4.6.7 |
| vitest | 4.0.18 | 4.1.12 |

Other compatible transitive fixes are recorded exactly in package-lock.json.
No forced audit fix or unrelated major framework upgrades were used.

## Why changes beyond the lockfile are necessary

- The UI imported a bundled, stale Pretext implementation rather than its npm
  dependency. The existing local import path now forwards to the patched package
  and its types. All current callers typecheck; the unused legacy
  `layoutNextLine(prepared, start, width)` declaration is removed in favor of the
  upstream signature. A repeated-punctuation regression exercises the actual
  analysis implementation, and browser coverage exercises public project rendering.
- The only application use of the shadcn scaffolding CLI package was its static
  Tailwind stylesheet. Its identical CSS is now local with the MIT notice.
  Removing the CLI removes its vulnerable dependency tree, including deepmerge
  for which the current release has no fix. Existing UI components remain unchanged.
  Future component generation is a separate development operation requiring a
  reviewed tool version; the CLI is no longer installed by this application.
- Nodemailer 7/8/9 do not cover the current advisory ranges. Version 10 supplies
  its own types, so the old DefinitelyTyped package is removed. Auth.js currently
  declares an optional Nodemailer peer only through 8; the two scoped overrides
  intentionally select the patched direct dependency. KeyAtlas uses its own mail
  function, not Auth.js's Nodemailer provider. Real Auth.js credentials/session
  tests and a loopback SMTP sink cover these integration boundaries. Revisit these
  overrides when upstream widens its peer range, or before adding an email provider.
- Typography pins an affected selector parser; its scoped override selects patched
  6.1.5 without jumping that parser's major version.
- React Hooks lint tooling remains at the existing, non-advised 7.0.1. An incidental
  update to 7.1.1 introduced unrelated compiler lint checks; retaining the existing
  version preserves the baseline lint policy without disabling any rule.
- Vitest inlines next-auth so its extensionless Next subpath imports receive the
  same bundler resolution as the application. Authentication is not mocked in the
  new Auth.js regression suite; only persistence is doubled.

## Audits and residual risk

Fresh audits against the exact base and candidate:

| Audit | Before | Candidate |
| --- | --- | --- |
| Full | 6 critical, 39 high, 9 moderate, 3 low (57) | 16 moderate |
| Omit dev | 4 critical, 25 high, 5 moderate, 1 low (35) | 0 |

Counts are npm's affected-package totals, not distinct exploitable vulnerabilities.
The remaining full-tree findings trace to
[GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249),
minimatch below 11.0.1, under ESLint tooling. Versions 3.1.5 and 10.2.6 remain.
An unconditional override to 11 would break legacy callable APIs, and npm proposes
downgrading ESLint/Next lint configuration rather than a compatible security update.
No request handler imports minimatch or supplies glob patterns. This is a bounded
reachability observation, not an advisory waiver.

**The Dockerfile copies all node_modules into the runner**, including dev packages
and Prisma's migration CLI. Zero omit-dev findings therefore does not mean the
deployed image contains no advised packages. Production-image minimization and
residual-risk acceptance require a separately reviewed change.

## Evidence and gates

Evidence root:
`/Users/kennnyshiwa/.openclaw/workspace-keyatlas/evidence/keyatlas-security-20261104`.

- Full Vitest run with four disposable loopback PostgreSQL databases:
  **586 passed, 1 optional Redis test skipped**, 52 files.
- Typecheck and changed-source lint pass. Full lint has the **same 10 errors and
  33 warnings as baseline**; they are not silently suppressed.
- Default Turbopack production build passes with real Google font bytes fetched
  through the supported SSH helper and served by a loopback fixture. Normal
  font fetching remains blocked in this execution environment. The fixture is
  not committed and does not change production font configuration.
- Stock Prisma 7.10.1 engine download is HTTP 403 through both tested transports.
  Current 7.10.1 client generation and local schema initialization passed with
  the documented PRISMA_SCHEMA_ENGINE_BINARY override pointing to a checksum-
  verified cached engine (commit ab56fe763f921d033a6c195e7ddeb3e255bdbb57).
  This does **not** verify stock 7.10.1 migration-engine behavior.
- Production-build browser smoke (next start, not a deployed container) passes public project rendering, anonymous
  public/draft boundaries, wrong/correct credentials, session id/role, upload,
  byte-exact public delivery, deduplication and forged MIME rejection. It uses
  a returning-user state; an existing guest tour auto-navigation interfered with
  the first attempts. Third-party OAuth providers were not exercised.
- Shipped iOS forum (1) and related-project (2) contract tests pass against actual
  candidate route JSON, using pinned iOS source 989d0545ee6eb8013f56ab0ffe080488855803a7.
  No native binary or TestFlight release is implied or required by this diff.
- Independent QA, normal stock-engine generation/build, residual audit/lint
  disposition, CI, and parent-owned release gates remain outstanding.
- Roll back by reverting this candidate commit and reinstalling its parent lockfile.
  No candidate schema migration exists. Reversion restores known vulnerabilities.

## Authoritative sources

- [Next November 3 security release, patched 16.4.5](https://nextjs.org/blog/november-2026-security-release)
- [Auth.js fail-open advisory](https://github.com/nextauthjs/next-auth/security/advisories/GHSA-8fpg-xm3f-6cx3)
- [Auth.js malformed Bearer advisory](https://github.com/advisories/GHSA-xmf8-cvqr-rfgj)
- [Pretext algorithmic complexity advisory](https://github.com/chenglou/pretext/security/advisories/GHSA-5478-66c3-rhxr)
- [Sharp 0.35.5 changelog](https://sharp.pixelplumbing.com/changelog/v0.35.5/)
- [Sharp upstream image decoder advisory](https://github.com/advisories/GHSA-wq5f-xc86-pv6w)
- [Nodemailer changelog](https://github.com/nodemailer/nodemailer/blob/master/CHANGELOG.md)
- npm audit JSON preserves every advisory URL, affected range, and package path;
  registry metadata and complete version inventories are retained in the evidence root.
