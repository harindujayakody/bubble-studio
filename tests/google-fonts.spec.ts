import { expect, test } from "@playwright/test";

// Searching the font menu offers Google Fonts; picking one downloads it and the text uses it.
// shortcut: needs fonts.googleapis.com, so it's skipped on CI to keep CI off the network.
test("pick a Google font from the font search", async ({ page }) => {
  test.skip(!!process.env.CI, "needs Google Fonts");
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(async () => {
    await page.getByRole("button", { name: /Photo post Filters/ }).click();
    await expect(page.getByRole("img", { name: "Post preview" })).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 60_000 });
  await page.getByRole("button", { name: "Text", exact: true }).click();
  await page.getByRole("button", { name: "Headline", exact: true }).click();

  await page.getByRole("combobox", { name: "Font" }).click();
  await page.getByRole("textbox", { name: "Search fonts" }).fill("lobster two");
  await page.getByRole("option", { name: /Lobster Two/ }).click();
  await expect(page.getByRole("combobox", { name: "Font" })).toContainText("Lobster Two");
  await expect.poll(() => page.evaluate(() => document.fonts.check('700 48px "Lobster Two"')), { timeout: 20_000 }).toBe(true);
  expect(errors).toEqual([]);
});
