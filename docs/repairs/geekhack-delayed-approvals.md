# Geekhack delayed-approval discovery (2026-12-04)

## Failure

GMK CYL Benthic (topic127365) was created November27 and moderator-bumped December3, after topic127372 was imported. The implicit latest-imported topic-ID cutoff discarded it before dedup. Topic IDs are creation order, not visibility/approval order.

## Behavior

Normal discovery evaluates all topics on the requested recent board pages, then uses existing source-URL and title/lineage dedup. No implicit numeric high-water mark. `minTopicIdExclusive` remains an explicit manual filter, not a scheduled default.

The production OpenClaw automation `afd8eeda-a896-4f4f-9f08-c8472da1295c` continues at08:00/20:00 America/New_York, with `maxPages=3` replacing150 before deployment. Historical crawling remains an explicit backfill operation. Page-bounded discovery cannot guarantee recovery of topics outside its window.

Authenticated targeted repair: `/api/cron/geekhack-scan?maxPages=3&topicIds=127365`. This is an exact discovery allowlist, not a direct fetch bypass; normal dedup/content checks apply. Empty or malformed query lists are rejected. Do not log the cron credential. After repair verify one published row, canonical source, media, search, v1/iOS API, and a repeated targeted run importing zero.

## Regression coverage

`geekhack-auto-import-orchestration.test.ts`: delayed lower-ID approval, cross-board and repeated-run dedup, explicit cutoff, exact and empty allowlists.
`api/cron/geekhack-scan/route.test.ts`: authenticated targeting and malformed allowlist rejection.
