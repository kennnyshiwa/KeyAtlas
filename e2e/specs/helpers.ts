import { expect, type Page } from "@playwright/test";
import { requireEnv } from "../support/env";
import { E2E_USER } from "../support/seed-data";

export async function signIn(page: Page) {
  await page.goto("/sign-in");
  await page.locator("#email").fill(E2E_USER.email);
  await page.locator("#password").fill(requireEnv("E2E_USER_PASSWORD"));
  await page.locator("form:has(#email) button[type=submit]").click();
  await expect(page).toHaveURL(/\/$/);

  const session = await page.request.get("/api/auth/session");
  expect(session.ok()).toBeTruthy();
  const body = await session.json();
  expect(body?.user?.id).toBe(E2E_USER.id);
}
