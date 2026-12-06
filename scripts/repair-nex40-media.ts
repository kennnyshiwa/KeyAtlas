/** Deliberately single-project repair. Default is read-only; --apply requires a new backup path. */
import { writeFile } from "node:fs/promises";
import { prisma } from "../src/lib/prisma";
import { classifyMirrorableImageUrl, mirrorImportImageUrlToLocal, rewriteImportImageUrlsInHtml } from "../src/lib/import/imgur-mirror";
import { validateImageUrl } from "../src/lib/import/geekhack-media-repair";

const ID = "cmx9pinbb006901nx9gvgfkml";
const SLUG = "nex40-40-keyboard-tape-radio-retro-futurism-by-keynex-studio";
const include = { images: { orderBy: { order: "asc" as const } }, links: true, _count: true };

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const backupPath = args[args.indexOf("--backup") + 1];
  if (apply && (!args.includes("--backup") || !backupPath || backupPath.startsWith("--"))) throw new Error("--apply requires --backup <new-file.json>");
  const before = await prisma.project.findUniqueOrThrow({ where: { id: ID }, include });
  if (before.slug !== SLUG || !before.published || !before.description?.includes("Design Philosophy") || !before.links.some(link => link.url === "https://geekhack.org/index.php?topic=127122.0")) throw new Error("NEX40 identity/source/body precondition failed");
  const urls = [...new Set([
    ...before.images.map(image => image.url),
    ...(before.heroImage ? [before.heroImage] : []),
    ...Array.from(before.description.matchAll(/(?:src|href)=["']([^"']+)["']/g), match => match[1]),
  ])].filter(url => classifyMirrorableImageUrl(url) === "imgbb");
  console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", id: ID, slug: SLUG, descriptionChars: before.description.length, gallery: before.images.length, sourcesToMirror: urls.length, relations: before._count }));
  if (!apply || urls.length === 0) return;
  // Before any media upload or DB mutation. Refuse overwrite of recovery evidence.
  await writeFile(backupPath, JSON.stringify(before, null, 2), { flag: "wx", mode: 0o600 });
  const rewrites = new Map<string, string>();
  // Sequential bounded downloads keep this one-time repair gentle on the host.
  for (const source of urls) {
    const url = await mirrorImportImageUrlToLocal(source, before.creatorId, { timeoutMs: 120_000 });
    if (url === source || !(await validateImageUrl(url))) throw new Error(`Mirrored image verification failed: ${source}`);
    rewrites.set(source, url);
    await writeFile(`${backupPath}.mapping.json`, JSON.stringify(Object.fromEntries(rewrites), null, 2), { mode: 0o600 });
    console.log(JSON.stringify({ mirrored: rewrites.size, total: urls.length }));
  }
  const nextDescription = rewriteImportImageUrlsInHtml(before.description, rewrites);
  // One serializable transaction; concurrent content/gallery changes fail closed.
  await prisma.$transaction(async tx => {
    const current = await tx.project.findUniqueOrThrow({ where: { id: ID }, include });
    // User follows/comments can arrive meanwhile; preserve them without blocking.
    const { _count: _beforeCounts, ...beforeContent } = before;
    const { _count: _currentCounts, ...currentContent } = current;
    if (JSON.stringify(beforeContent) !== JSON.stringify(currentContent)) throw new Error("Project changed during preparation; aborting without content writes");
    await tx.project.update({ where: { id: ID }, data: {
      description: nextDescription,
      heroImage: before.heroImage ? rewrites.get(before.heroImage) ?? before.heroImage : null,
    } });
    for (const image of before.images) {
      await tx.projectImage.update({ where: { id: image.id }, data: {
        url: rewrites.get(image.url) ?? image.url,
        linkUrl: image.linkUrl ? rewrites.get(image.linkUrl) ?? image.linkUrl : null,
      } });
    }
  }, { isolationLevel: "Serializable", timeout: 30_000 });
  const after = await prisma.project.findUniqueOrThrow({ where: { id: ID }, include });
  await writeFile(`${backupPath}.after.json`, JSON.stringify(after, null, 2), { flag: "wx", mode: 0o600 });
  console.log(JSON.stringify({ applied: true, id: after.id, slug: after.slug, gallery: after.images.length, descriptionChars: after.description?.length, relations: after._count }));
}
main().catch(error => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; }).finally(() => prisma.$disconnect());
