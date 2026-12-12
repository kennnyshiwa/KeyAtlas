import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { MeiliSearch } from "meilisearch";
import { hashPassword } from "../src/lib/password";
import {
  configureDesignersIndex,
  configureProjectsIndex,
  configureVendorsIndex,
  projectToSearchDocument,
} from "../src/lib/meilisearch";
import { requireEnv } from "./support/env";
import { assertLocalE2eDatabase } from "./support/test-db-guard";
import { E2E_ADMIN, E2E_IMPORTER_USER_ID, E2E_PROJECTS, E2E_USER } from "./support/seed-data";

async function main() {
  const connectionString = assertLocalE2eDatabase();
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  const verifiedAt = new Date("2026-01-01T00:00:00Z");

  try {
    // An admin exists so sign-in never promotes the E2E user (ensureAtLeastOneAdmin).
    await prisma.user.upsert({
      where: { id: E2E_ADMIN.id },
      update: {},
      create: { ...E2E_ADMIN, role: "ADMIN", emailVerified: verifiedAt },
    });

    const passwordHash = await hashPassword(requireEnv("E2E_USER_PASSWORD"));
    await prisma.user.upsert({
      where: { id: E2E_USER.id },
      update: { passwordHash, emailVerified: verifiedAt, bannedAt: null, forcePasswordReset: false },
      create: {
        id: E2E_USER.id,
        email: E2E_USER.email,
        username: E2E_USER.username,
        name: E2E_USER.name,
        passwordHash,
        emailVerified: verifiedAt,
      },
    });

    await prisma.user.upsert({
      where: { id: E2E_IMPORTER_USER_ID },
      update: {},
      create: { id: E2E_IMPORTER_USER_ID, name: "Geekhack Importer", username: "e2e-geekhack-importer" },
    });

    for (const p of Object.values(E2E_PROJECTS)) {
      const data = {
        title: p.title,
        slug: p.slug,
        description: p.description,
        category: p.category,
        status: p.status,
        featured: p.featured,
        tags: [...p.tags],
        published: true,
        creatorId: E2E_ADMIN.id,
      };
      await prisma.project.upsert({ where: { id: p.id }, update: data, create: { id: p.id, ...data } });

      if ("geekhackTopicId" in p) {
        const url = `https://geekhack.org/index.php?topic=${p.geekhackTopicId}.0`;
        await prisma.projectLink.deleteMany({ where: { projectId: p.id, type: "GEEKHACK" } });
        await prisma.projectLink.create({
          data: { projectId: p.id, type: "GEEKHACK", url, label: "Geekhack GB" },
        });
      }
    }

    // /api/search queries all three indexes, so they must exist.
    await configureProjectsIndex();
    await configureDesignersIndex();
    await configureVendorsIndex();
    const meili = new MeiliSearch({
      host: process.env.MEILISEARCH_HOST ?? "http://localhost:7700",
      apiKey: process.env.MEILISEARCH_API_KEY ?? "",
    });
    const projects = await prisma.project.findMany({
      where: { published: true },
      include: { vendor: { select: { name: true, slug: true } } },
    });
    const task = await meili.index("projects").addDocuments(projects.map(projectToSearchDocument)).waitTask();
    if (task.status !== "succeeded") {
      throw new Error(`Meilisearch indexing failed: ${JSON.stringify(task.error)}`);
    }

    console.log(`[e2e seed] users=3 projects=${projects.length} indexed=${projects.length}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("[e2e seed] failed:", err);
  process.exit(1);
});
