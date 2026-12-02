import { expect, test } from "@playwright/test";

// Real speech-to-text: a 7 s clip of synthetic English speech becomes short captions, at most
// 3 words each, in order. Downloads the Whisper model (77 MB) from Hugging Face, so CI skips it.
test.skip(!!process.env.CI, "downloads the speech model");
test.setTimeout(300_000);

test("make captions from speech, 3 words at most", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(async () => {
    await page.getByRole("button", { name: /Reel\s*9:16/ }).click({ timeout: 2_000 });
    await expect(page.getByRole("button", { name: "Choose video" }).first()).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 60_000 });
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose video" }).first().click();
  await (await chooser).setFiles("tests/fixtures/speech.mp4");
  await expect(page.getByRole("button", { name: "Split at playhead" })).toBeVisible();

  await page.getByRole("button", { name: "Text", exact: true }).click();
  await page.getByRole("radio", { name: "Pop" }).click();
  await page.getByRole("button", { name: "Make captions from speech" }).click();
  await expect(page.getByRole("status").filter({ hasText: /speech model|Listening/ })).toBeVisible();

  const items = page.getByRole("list", { name: "Captions" }).getByRole("listitem");
  await expect(items.first()).toBeVisible({ timeout: 240_000 });
  const lines = await items.locator("span.truncate").allTextContents();
  if (process.env.OUT) await page.getByRole("img", { name: "Post preview" }).screenshot({ path: process.env.OUT });
  console.log(lines);
  expect(lines.every((l) => l.trim().split(/\s+/).length <= 3)).toBe(true);
  const said = lines.join(" ").toLowerCase();
  for (const word of ["bakery", "bread", "chocolate", "cake"]) expect(said).toContain(word);
  expect(errors).toEqual([]);
});
