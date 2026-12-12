/**
 * Pre-deploy importer check: runs the real Geekhack auto-import orchestration
 * against the E2E database with recorded Geekhack pages, then asserts the
 * results in the database (and over HTTP when E2E_BASE_URL is set).
 */
import "dotenv/config";
import { assertLocalE2eDatabase } from "../support/test-db-guard";
import { E2E_IMPORTER_USER_ID, E2E_PROJECTS } from "../support/seed-data";
import { installGeekhackFixtureNetwork } from "./geekhack-fixture-network";

const IC_TOPIC = "120481"; // board 132, no [IC] prefix: status must come from the board
const GB_TOPIC = "127233"; // board 70
const LINKED_TOPIC = E2E_PROJECTS.smrt.geekhackTopicId; // board 70, already linked by the seed
const MOVED_TOPIC = "900001"; // "MOVED:" redirect row on board 132
const MOVED_THREAD_TOPIC = "900002"; // normal listing title on board 70, but the thread is a moved notice
const TOPIC_IDS = [IC_TOPIC, GB_TOPIC, LINKED_TOPIC, MOVED_TOPIC, MOVED_THREAD_TOPIC];

const failures: string[] = [];
function check(ok: boolean, message: string) {
  console.log(`${ok ? "PASS" : "FAIL"} ${message}`);
  if (!ok) failures.push(message);
}

async function main() {
  assertLocalE2eDatabase();
  process.env.GEEKHACK_IMPORT_USER_ID = E2E_IMPORTER_USER_ID;
  const network = installGeekhackFixtureNetwork();

  const { prisma } = await import("@/lib/prisma");
  const { runGeekhackAutoImport } = await import("@/lib/import/geekhack-auto-import");

  const linkFor = (topicId: string) =>
    prisma.projectLink.findMany({
      where: { type: "GEEKHACK", url: { contains: `topic=${topicId}.` } },
      include: { project: { select: { id: true, title: true, slug: true, status: true, published: true } } },
    });
  const counts = async () => ({
    projects: await prisma.project.count(),
    links: await prisma.projectLink.count(),
    images: await prisma.projectImage.count(),
  });

  const before = await counts();
  const first = await runGeekhackAutoImport({ maxPages: 1, topicIds: TOPIC_IDS });
  console.log("first run:", JSON.stringify(first));
  const afterFirst = await counts();

  check(first.errors.length === 0, `first run has no errors (${first.errors.join("; ")})`);
  check(first.imported === 2, `first run imported 2 topics (got ${first.imported})`);
  check(afterFirst.projects === before.projects + 2, "exactly 2 new projects");

  const ic = await linkFor(IC_TOPIC);
  check(ic.length === 1, `board 132 topic ${IC_TOPIC} has one Geekhack link`);
  check(ic[0]?.project.status === "INTEREST_CHECK", `board 132 topic is INTEREST_CHECK (got ${ic[0]?.project.status})`);
  check(ic[0]?.label === "Geekhack IC", `board 132 link label is "Geekhack IC" (got ${ic[0]?.label})`);
  check(ic[0]?.project.published === true, "board 132 project is published");

  const gb = await linkFor(GB_TOPIC);
  check(gb.length === 1, `board 70 topic ${GB_TOPIC} has one Geekhack link`);
  check(gb[0]?.project.status === "GROUP_BUY", `board 70 topic is GROUP_BUY (got ${gb[0]?.project.status})`);
  check(gb[0]?.label === "Geekhack GB", `board 70 link label is "Geekhack GB" (got ${gb[0]?.label})`);

  const moved = await linkFor(MOVED_TOPIC);
  const movedThread = await linkFor(MOVED_THREAD_TOPIC);
  const movedTitles = await prisma.project.count({
    where: { OR: [{ title: { startsWith: "MOVED", mode: "insensitive" } }, { title: { contains: "KAT Lagoon" } }] },
  });
  check(moved.length === 0, "MOVED: listing row was skipped");
  check(
    network.served.some((u) => u.includes(`topic=${MOVED_THREAD_TOPIC}.`)) && movedThread.length === 0,
    "moved-notice thread was fetched and skipped"
  );
  check(movedTitles === 0, "no project was created from a moved topic");

  const linked = await linkFor(LINKED_TOPIC);
  check(linked.length === 1, `already-linked topic ${LINKED_TOPIC} still has exactly one link`);
  check(linked[0]?.project.id === E2E_PROJECTS.smrt.id, "already-linked topic stays on the seeded project");
  check(
    !network.served.some((u) => u.includes(`topic=${LINKED_TOPIC}.`)),
    "already-linked topic was skipped before fetching its thread"
  );
  check(
    network.blocked.every((u) => !u.includes("geekhack.org/index.php")),
    `no unrecorded Geekhack page was requested (${network.blocked.filter((u) => u.includes("geekhack.org/index.php")).join(", ")})`
  );

  const second = await runGeekhackAutoImport({ maxPages: 1, topicIds: TOPIC_IDS });
  console.log("second run:", JSON.stringify(second));
  const afterSecond = await counts();
  check(second.imported === 0, `re-run imports nothing (got ${second.imported})`);
  check(
    JSON.stringify(afterSecond) === JSON.stringify(afterFirst),
    `re-run adds no rows (${JSON.stringify(afterFirst)} -> ${JSON.stringify(afterSecond)})`
  );

  const baseUrl = process.env.E2E_BASE_URL;
  if (baseUrl) {
    for (const row of [ic[0], gb[0]]) {
      if (!row) continue;
      const res = await fetch(`${baseUrl}/api/search?q=${encodeURIComponent(row.project.title)}&limit=10`);
      const text = await res.text();
      check(
        res.ok && text.includes(`"${row.project.slug}"`),
        `imported "${row.project.title}" is searchable over HTTP (status ${res.status})`
      );
      const page = await fetch(`${baseUrl}/projects/${row.project.slug}`);
      check(page.status === 200, `imported project page /projects/${row.project.slug} returns 200`);
    }
  }

  await prisma.$disconnect();

  if (failures.length > 0) {
    console.error(`\nImporter check failed: ${failures.length} assertion(s)`);
    process.exit(1);
  }
  console.log("\nImporter check passed");
}

main().catch((err) => {
  console.error("Importer check crashed:", err);
  process.exit(1);
});
