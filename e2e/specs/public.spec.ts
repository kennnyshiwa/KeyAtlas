import { expect, test } from "@playwright/test";
import { E2E_PROJECTS, E2E_SEARCH_QUERY } from "../support/seed-data";

const { aurora, nebula } = E2E_PROJECTS;

test("home page renders real project content", async ({ page }) => {
  const res = await page.goto("/");
  expect(res?.status()).toBe(200);
  await expect(page.locator("h1").first()).toBeVisible();
  await expect(page.locator(`a[href="/projects/${aurora.slug}"]`).first()).toBeVisible();
});

test("search returns the seeded project", async ({ page }) => {
  const api = await page.request.get(`/api/search?q=${E2E_SEARCH_QUERY}&limit=5`);
  expect(api.ok()).toBeTruthy();
  expect(JSON.stringify(await api.json())).toContain(aurora.slug);

  await page.goto("/");
  await page.getByPlaceholder("Search projects, designers, vendors...").first().fill(E2E_SEARCH_QUERY);
  const result = page.locator(`a[href="/projects/${aurora.slug}"]`).first();
  await expect(result).toBeVisible();
  await result.click();
  await expect(page).toHaveURL(new RegExp(`/projects/${aurora.slug}\$`));
  await expect(page.getByRole("heading", { name: aurora.title }).first()).toBeVisible();

  await page.goto(`/projects?q=${E2E_SEARCH_QUERY}`);
  await expect(page.locator(`a[href="/projects/${aurora.slug}"]`).first()).toBeVisible();
});

test("project detail page renders title and details", async ({ page }) => {
  const res = await page.goto(`/projects/${nebula.slug}`);
  expect(res?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: nebula.title }).first()).toBeVisible();
  await expect(page.getByText("gasket mounted 65% aluminium keyboard").first()).toBeVisible();
});
