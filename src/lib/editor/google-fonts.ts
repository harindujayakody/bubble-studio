"use client";

import { POSTER_FONTS, registerFont } from "./fonts";

/**
 * More fonts from Google Fonts (open licences), downloaded only when someone picks one; the
 * browser caches it after that. The bundled fonts stay the offline default.
 * The list (family, category, weights) comes from fonts.google.com/metadata/fonts.
 */
export type GoogleFont = [family: string, category: string, weights: string];

const FALLBACK: Record<string, string> = { s: "sans-serif", d: "sans-serif", h: "cursive", r: "serif", m: "monospace" };
const bundled = new Set(POSTER_FONTS.map((f) => f.family));

let list: Promise<GoogleFont[]> | null = null;
/** Every Google font not already bundled, most popular first. Loaded the first time it's asked for. */
export function googleFonts() {
  return (list ??= import("./google-fonts.json").then((m) => (m.default as GoogleFont[]).filter((f) => !bundled.has(f[0]))));
}

const loading = new Map<string, Promise<boolean>>();

/** Make a Google font usable: its weights are known at once, the font file downloads in the background. */
export function addGoogleFont([family, category, w]: GoogleFont): Promise<boolean> {
  const weights = w.split(",").map(Number);
  registerFont({ family, label: family, weights, fallback: FALLBACK[category] ?? "sans-serif", script: "latin" });
  let p = loading.get(family);
  if (!p) {
    p = new Promise<void>((resolve, reject) => {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, "+")}:wght@${weights.join(";")}&display=swap`;
      link.onload = () => resolve();
      link.onerror = () => {
        link.remove();
        reject(new Error("offline"));
      };
      document.head.append(link);
    })
      .then(() => Promise.all(weights.map((wt) => document.fonts.load(`${wt} 48px "${family}"`))))
      .then(() => true)
      .catch(() => {
        loading.delete(family); // try again next time, e.g. back online
        return false;
      });
    loading.set(family, p);
  }
  return p;
}

/** For saved designs: download a design's Google font if it uses one. False if it isn't one, or offline. */
export async function loadGoogleFont(family: string): Promise<boolean> {
  if (bundled.has(family)) return true;
  const font = (await googleFonts()).find((f) => f[0] === family);
  return font ? addGoogleFont(font) : false;
}
