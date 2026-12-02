import { expect, test } from "@playwright/test";

// Karaoke: the word being said turns yellow as the reel plays. Typewriter: words not said yet are hidden.
test("karaoke and typewriter captions follow the words", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(async () => {
    await page.getByRole("button", { name: /Reel\s*9:16/ }).click({ timeout: 2_000 });
    await expect(page.getByRole("button", { name: "Choose video" }).first()).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 60_000 });
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose video" }).first().click();
  await (await chooser).setFiles("tests/fixtures/red-blue.mp4");
  await expect(page.getByRole("button", { name: "Split at playhead" })).toBeVisible();

  await page.getByRole("button", { name: "Text", exact: true }).click();
  await page.getByRole("textbox", { name: "Caption lines" }).fill("Fresh bread daily");
  await page.getByRole("button", { name: "Spread lines over the reel" }).click();
  await expect(page.getByRole("radio", { name: "Karaoke" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("Spoken word colour").first()).toBeVisible();
  // Capitals, border and height apply to every caption.
  const caps = page.getByRole("switch", { name: "All capitals" });
  await expect(caps).toBeChecked();
  await caps.click();
  await expect(caps).not.toBeChecked();
  await caps.click();
  await expect(page.getByRole("group", { name: "Border" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Height on the reel" })).toBeVisible();

  // Pixels of the caption band (80% down the preview) at a time in the 4 s reel.
  const band = async (t: number) => {
    await page.evaluate(async (time) => {
      const v = document.querySelector("video")!;
      v.currentTime = time;
      await new Promise((r) => (v.onseeked = r));
      await new Promise((r) => setTimeout(r, 300));
    }, t);
    return page.evaluate(() => {
      const c = document.querySelector<HTMLCanvasElement>('canvas[aria-label="Post preview"]')!;
      const ctx = c.getContext("2d")!;
      const y0 = Math.round(c.height * 0.76);
      const d = ctx.getImageData(0, y0, c.width, Math.round(c.height * 0.08)).data;
      let yellow = 0;
      let dark = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i] > 200 && d[i + 1] > 190 && d[i + 2] < 140) yellow++;
        if (d[i] < 50 && d[i + 1] < 50 && d[i + 2] < 50) dark++;
      }
      return { yellow, dark };
    });
  };
  const middle = await band(2);
  expect(middle.yellow).toBeGreaterThan(30);

  await page.getByRole("radio", { name: "Typewriter" }).click();
  const early = await band(0.3);
  const late = await band(3.5);
  // Early on only "FRESH" shows (and it's the spoken one); by the end all three words do.
  expect(early.yellow).toBeGreaterThan(30);
  expect(late.dark).toBeGreaterThan(early.dark * 1.5);
  expect(errors).toEqual([]);
});
