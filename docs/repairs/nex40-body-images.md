# NEX40 body and media (2026-12-05)

## Root cause / scope

Live v1API contains the entire Geekhack description (19,832 HTML
characters) and all38gallery entries. Canonicalized plain text equals the live
source exactly (5543characters); mobile web renders the body correctly. Source is topic127122, not an Imgur album.
The gallery hotlinked ImgBB because only Imgur/Geekhack/Drop/Postimg were eligible
for mirroring.38JPEGs total225,813,289bytes; largest14,840,896bytes. Seven exceed
Cloudflare hosted Images'10MB limit (https://developers.cloudflare.com/images/get-started/limits/).

ImgBB support intentionally accepts only direct `http(s)://i.ibb.co/*.<imageext>`;
viewer/album/lookalike hosts are excluded. Existing SSRF/MIME/magic-byte/20MiB
stream limits, dedup, import time budget and retry machinery remain active.
Static JPEG/PNG/WebP larger than1MB get oriented, uncropped display copies capped
at2560px (no upscale); other/small media is preserved. The source remains linked
on Geekhack. Original-byte hash is retained for source dedup; imageAsset bytes and
contentType describe the actual stored display copy. PNG alpha is preserved.

Native companion repair is in KeyAtlas-iOS: HTMLContentWebView previously waited
for didFinish(all images) before sizing its100pt frame, then reloaded its document
on every SwiftUI height update. DOM-ready height reporting and content-identity
navigation guards are required in a new native build. Backend media repair helps
existing clients but does not itself replace their renderer.

## Verification before release

-99 focused backend tests, TypeScript noEmit, clean lockfile install/Prisma and Next production build pass.
-Real source NEX-7:14,840,896→209,950bytes at2560×1707; NEX-39:1,135,826→465,316bytes at1920×2560.
-iOS companion real WKWebView test: text expands while first image never finishes,
  later size change resizes, height update never reloads, shorter content shrinks.
  Full simulator build passed.

## Targeted release / data repair

No schema migration. Usual review→commit→push→exactSHA CI success→Compose-only
app deploy. No broad scan/backfill. Native companion is independently reviewed,
built and released via the existing iOS release/TestFlight workflow.

Bundle from the reviewed backend worktree:

```sh
npx esbuild scripts/repair-nex40-media.ts --bundle --platform=node --format=esm --packages=external --outfile=/tmp/nex40-media-repair.mjs
```

Stage reviewed bundle under `/app` in app container so external packages resolve
from `/app/node_modules` (e.g. `/app/nex40-media-repair.mjs`). Container already has
DB/Cloudflare env; never copy/print credentials. Run `node /app/nex40-media-repair.mjs`
for a read-only dry run. It hardcodes projectID`cmx9pinbb006901nx9gvgfkml`, verifies
slug/source/published/full-text marker and reports counts. Before approval/apply,
record full project/source/gallery backup and existing social relation counts.

After parent review, run with `--apply --backup /tmp/nex40-before-<unique>.json`.
The script writes a mode0600exclusive-create full snapshot BEFORE any upload or
DB mutation. It mirrors only this project's ImgBB references sequentially, checks
hosted media, stores mapping progress. It then uses one serializable transaction,
failing if content/gallery changed since snapshot, and updates only description
URL references, hero URL and existing image-row URLs/linkURLs. No delete/recreate,
identity/order/caption/source/metadata/social changes. Concurrent new follows or
comments are preserved. Companion `.mapping.json` and `.after.json` are evidence.
Copy these files out before container replacement. The backup must persist.

Failures before final transaction leave project untouched; already-created image
assets permit idempotent retry by original-byte hash. A new backup path is needed
on retry. Rerunning after success finds0ImgBB sources and performs no writes.

Post-apply: re-read DB and public web/v1 API; exact38galleryIDs/order/captions,
projectID/slug/source links and metadata unchanged; every prepared image HTTP200
with image MIME; body text intact and all URLs consistently replaced. Verify
mobile web gallery next/last and description, native simulator HTML contract and
new app build. Refresh appropriate search document only if index stores hero URL.

Rollback is a guarded transaction restoring ONLY description, heroImage and
image-row url/linkUrl from the backup after verifying current values match the
`.after.json` snapshot. Do not overwrite intervening user edits or relations.
Keep mirrored assets for recovery, do not mass-delete them.
