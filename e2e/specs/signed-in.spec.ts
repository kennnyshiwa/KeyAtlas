import { expect, test } from "@playwright/test";
import { E2E_PROJECTS } from "../support/seed-data";
import { signIn } from "./helpers";

const { nebula } = E2E_PROJECTS;
const statusUrl = `/api/follow/status?targetType=PROJECT&targetId=${nebula.id}`;

test("email and password sign-in creates a session", async ({ page }) => {
  await signIn(page);
});

test("signed-in user can follow and unfollow a project", async ({ page }) => {
  await signIn(page);

  // Start from a known state.
  if ((await (await page.request.get(statusUrl)).json()).following) {
    await page.request.post("/api/follow", { data: { targetType: "PROJECT", targetId: nebula.id } });
  }

  await page.goto(`/projects/${nebula.slug}`);
  await page.getByRole("button", { name: "Follow", exact: true }).first().click();
  await expect(page.getByRole("button", { name: "Following", exact: true }).first()).toBeVisible();
  await expect.poll(async () => (await (await page.request.get(statusUrl)).json()).following).toBe(true);

  await page.reload();
  const following = page.getByRole("button", { name: "Following", exact: true }).first();
  await expect(following).toBeVisible();
  await following.click();
  await expect(page.getByRole("button", { name: "Follow", exact: true }).first()).toBeVisible();
  await expect.poll(async () => (await (await page.request.get(statusUrl)).json()).following).toBe(false);
});
