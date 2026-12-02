import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { strToU8, zipSync } from "fflate";

// A square post with a portrait (3:4) photo: blue border, yellow middle. Centred, the yellow
// starts exactly at the top of the post.
function design() {
  const state = { media: "photo", size: "square", texts: [], stickers: [], regions: [], photoId: "p", background: { kind: "solid", from: "#ffffff", to: "#ffffff" } };
  return zipSync({
    "design.json": strToU8(JSON.stringify({ format: "bubble-studio-design", version: 1, name: "Pan", state, assets: [{ id: "p", kind: "image" }], types: { p: "image/jpeg" } })),
    "media/p": readFileSync("tests/fixtures/photo2.jpg"),
  });
}

const blue = (page: Page, fx: number, fy: number) =>
  page.getByRole("img", { name: "Post preview" }).evaluate((c: HTMLCanvasElement, [x, y]) => {
    const d = c.getContext("2d")!.getImageData(Math.round(c.width * x), Math.round(c.height * y), 1, 1).data;
    return d[2] > 150 && d[0] < 120;
  }, [fx, fy]);

test("double-click the photo, then drag it up and down inside the post", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto("/", { waitUntil: "networkidle" });
  await page.locator('input[aria-label="Open a design file"]').setInputFiles({ name: "pan.bubble", mimeType: "application/zip", buffer: Buffer.from(design()) });
  const post = page.getByRole("img", { name: "Post preview" });
  await expect.poll(() => blue(page, 0.5, 0.08)).toBe(false);

  const box = (await post.boundingBox())!;
  await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
  const pan = page.getByRole("application", { name: /Move the photo/ });
  await expect(pan).toBeVisible();

  // Drag down: the photo's top (blue) comes into view.
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + box.height * 0.4, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => blue(page, 0.5, 0.08)).toBe(true);

  // Drag back up: the bottom (blue) shows instead.
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.05, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => blue(page, 0.5, 0.92)).toBe(true);
  expect(await blue(page, 0.5, 0.08)).toBe(false);
});
