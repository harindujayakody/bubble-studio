import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { strToU8, zipSync } from "fflate";

// A flat yellow photo, with or without Noise; grain shows as variation between neighbouring pixels.
function design(noise: number) {
  const adjust = { brightness: 0, contrast: 0, saturation: 0, warmth: 0, fade: 0, vignette: 0, blur: 0, noise };
  const state = { media: "photo", size: "square", texts: [], stickers: [], regions: [], photoId: "p", adjust, background: { kind: "solid", from: "#ffffff", to: "#ffffff" } };
  return zipSync({
    "design.json": strToU8(JSON.stringify({ format: "bubble-studio-design", version: 1, name: "Noise", state, assets: [{ id: "p", kind: "image" }], types: { p: "image/jpeg" } })),
    "media/p": readFileSync("tests/fixtures/photo2.jpg"),
  });
}

/** Spread of brightness across a 20×20 patch in the yellow middle. */
const spread = (page: Page) =>
  page.getByRole("img", { name: "Post preview" }).evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext("2d")!.getImageData(Math.round(c.width * 0.5), Math.round(c.height * 0.5), 20, 20).data;
    const v: number[] = [];
    for (let i = 0; i < d.length; i += 4) v.push(d[i] + d[i + 1] + d[i + 2]);
    return Math.max(...v) - Math.min(...v);
  });

for (const [noise, check] of [[0, (n: number) => expect(n).toBeLessThan(12)], [80, (n: number) => expect(n).toBeGreaterThan(30)]] as const) {
  test(`noise ${noise}`, async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.goto("/", { waitUntil: "networkidle" });
    await page.locator('input[aria-label="Open a design file"]').setInputFiles({ name: "n.bubble", mimeType: "application/zip", buffer: Buffer.from(design(noise)) });
    await expect(page.getByRole("img", { name: "Post preview" })).toBeVisible();
    await expect.poll(() => spread(page).then((n) => (check(n), true)).catch(() => false)).toBe(true);
  });
}
