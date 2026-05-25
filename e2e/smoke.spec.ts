import { expect, test } from "@playwright/test";

test("home page exposes immersive AuraArt entry points", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "AuraArt" })).toBeVisible();
  await expect(page.locator(".sample-tile")).toHaveCount(0);
});

test("create page renders image-only creation modes and a disabled submit without an active user", async ({ page }) => {
  await page.goto("/create");
  await expect(page.locator(".mode-switch .mode-option")).toHaveCount(2);
  await expect(page.getByText("文生视频")).toHaveCount(0);
  await expect(page.getByText("图生视频")).toHaveCount(0);
  await expect(page.locator(".creator-panel .primary-button.large")).toBeDisabled();
});

test("create page does not expose video controls", async ({ page }) => {
  await page.goto("/create");

  await expect(page.getByText("时长")).toHaveCount(0);
  await expect(page.getByText("生成音频")).toHaveCount(0);
  await expect(page.locator('select option[value="720p"]')).toHaveCount(0);
});

test("library page does not expose media filters", async ({ page }) => {
  await page.goto("/library");
  await expect(page.locator(".library-media-filter a")).toHaveCount(0);
  await expect(page.getByText("视频")).toHaveCount(0);
});

test("templates page renders a main state", async ({ page }) => {
  await page.goto("/templates");
  await expect(page.locator("main")).toBeVisible();
});

test("login and register pages expose password auth", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator('input[type="email"]')).toBeVisible();
  await expect(page.locator('input[type="password"]')).toBeVisible();

  await page.goto("/register");
  await expect(page.locator('input[type="email"]')).toBeVisible();
  await expect(page.locator('input[type="password"]')).toBeVisible();
});

test("mobile create page has no horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/create");
  await expect(page.locator(".mobile-bottom-nav")).toBeVisible();

  const metrics = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth
  }));

  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
});

test("mobile library page has no horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/library");
  await expect(page.locator(".mobile-bottom-nav")).toBeVisible();

  const metrics = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth
  }));

  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
});
