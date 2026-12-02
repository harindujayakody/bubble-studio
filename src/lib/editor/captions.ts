import { DEFAULT_FILL, DEFAULT_OUTLINE, type TextLayer, type VideoClip } from "./types";
import { reelAt, reelLength, sourceAt } from "./segments";

/**
 * Captions are ordinary text layers marked `caption`, each shown from `start` to `end` (source
 * seconds, like every reel layer), so the timeline, undo and both exporters already handle them.
 * One style applies to all of them.
 */
export type CaptionStyle = "box" | "outline" | "highlight" | "pop" | "pill" | "karaoke" | "typewriter";
/** `words`: when each word is said, in seconds after `start` (automatic captions only). */
export type Cue = { start: number; end: number; text: string; words?: number[] };
/** One spoken word and when it's said, in source seconds. */
export type Word = { text: string; start: number; end: number };

export const CAPTION_STYLES: { id: CaptionStyle; label: string; hint: string }[] = [
  { id: "karaoke", label: "Karaoke", hint: "The word being said lights up" },
  { id: "typewriter", label: "Typewriter", hint: "Words appear as they're said" },
  { id: "pop", label: "Pop", hint: "Big bold capitals with a thick outline" },
  { id: "pill", label: "Pill", hint: "Dark on a white rounded box" },
  { id: "box", label: "Box", hint: "White on a dark box" },
  { id: "outline", label: "Outline", hint: "Bold white with a dark outline" },
  { id: "highlight", label: "Highlight", hint: "Dark on a yellow box" },
];

/** Where captions sit on the reel (their centre, as a share of the height). */
export const CAPTION_POSITIONS = [
  { id: "top", label: "Top", y: 0.2 },
  { id: "middle", label: "Middle", y: 0.5 },
  { id: "bottom", label: "Bottom", y: 0.8 },
] as const;
export type CaptionPosition = (typeof CAPTION_POSITIONS)[number]["id"];

/** The look of a caption in a style: everything except its words, timing, id and stacking. */
export function captionLook(style: CaptionStyle, sinhala: boolean): Omit<TextLayer, "id" | "text" | "z" | "start" | "end"> {
  const base = {
    x: 0.5,
    y: 0.8,
    fontFamily: sinhala ? "Noto Sans Sinhala" : "Poppins",
    fontWeight: 700,
    fontSize: 54,
    color: "#ffffff",
    align: "center" as const,
    uppercase: false,
    letterSpacing: 0,
    lineHeight: 1.25,
    width: 0.84,
    shadow: false,
    fill: DEFAULT_FILL,
    rotation: 0,
    caption: true,
    // Every style sets these, so switching styles never keeps the last one's outline.
    outline: { ...DEFAULT_OUTLINE, on: false },
    karaoke: undefined as TextLayer["karaoke"],
  };
  if (style === "karaoke" || style === "typewriter")
    return {
      ...base,
      color: "#111111",
      fontSize: 72,
      fontWeight: 800,
      uppercase: !sinhala,
      outline: { ...DEFAULT_OUTLINE, on: true, width: 40, color: "#ffffff" },
      karaoke: { color: "#ffe14d", outline: "#000000", reveal: style === "typewriter" },
    };
  if (style === "pop")
    return { ...base, fontSize: 76, fontWeight: 800, uppercase: !sinhala, letterSpacing: 2, shadow: true, outline: { ...DEFAULT_OUTLINE, on: true, width: 90, color: "#000000" } };
  if (style === "pill")
    return { ...base, color: "#111111", fill: { ...DEFAULT_FILL, mode: "box", color: "#ffffff", opacity: 100, radius: 100, padding: 90 } };
  if (style === "outline") return { ...base, fontSize: 60, fontWeight: 800, outline: { ...DEFAULT_OUTLINE, on: true, width: 45, color: "#000000" } };
  if (style === "highlight") return { ...base, color: "#111111", fill: { ...DEFAULT_FILL, mode: "lines", color: "#ffe14d", opacity: 100, radius: 25, padding: 35 } };
  return { ...base, fill: { ...DEFAULT_FILL, mode: "lines", color: "#000000", opacity: 70, radius: 25, padding: 35 } };
}

/** Which style a set of captions is using (from the first one). */
export function captionStyleOf(layer: TextLayer | undefined): CaptionStyle {
  if (!layer) return "box";
  if (layer.karaoke) return layer.karaoke.reveal ? "typewriter" : "karaoke";
  // Boxed styles first: any style can have a border added.
  if (layer.fill.mode !== "none") {
    const fill = layer.fill.color.toLowerCase();
    return fill === "#ffe14d" ? "highlight" : fill === "#ffffff" ? "pill" : "box";
  }
  return layer.shadow ? "pop" : "outline";
}

const time = (h: string, m: string, s: string, ms: string) => Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms.padEnd(3, "0")) / 1000;

/** Cues from an .srt (or .vtt) file. Malformed blocks are skipped. */
export function parseSrt(text: string): Cue[] {
  const cues: Cue[] = [];
  for (const block of text.replace(/\r/g, "").split(/\n{2,}/)) {
    const lines = block.trim().split("\n");
    const i = lines.findIndex((l) => l.includes("-->"));
    if (i < 0) continue;
    const m = lines[i].match(/(\d+):(\d{2}):(\d{2})[,.](\d{1,3})\s*-->\s*(\d+):(\d{2}):(\d{2})[,.](\d{1,3})/);
    const words = lines.slice(i + 1).join("\n").replace(/<[^>]+>/g, "").trim();
    if (!m || !words) continue;
    const start = time(m[1], m[2], m[3], m[4]);
    const end = time(m[5], m[6], m[7], m[8]);
    if (end > start) cues.push({ start, end, text: words });
  }
  return cues;
}

const stamp = (t: number) => {
  const ms = Math.max(0, Math.round(t * 1000));
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};

/** An .srt for the finished reel: times follow its cuts and speed. Cues in deleted parts drop out. */
export function buildSrt(cues: Cue[], clip: VideoClip): string {
  return cues
    .map((c) => ({ start: reelAt(clip, c.start), end: reelAt(clip, c.end), text: c.text }))
    .filter((c) => c.end - c.start > 0.05)
    .map((c, i) => `${i + 1}\n${stamp(c.start)} --> ${stamp(c.end)}\n${c.text}\n`)
    .join("\n");
}

/** One cue per line, spread evenly over the reel's kept parts, longer lines getting more time. */
export function spreadLines(text: string, clip: VideoClip): Cue[] {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return [];
  const length = reelLength(clip);
  const weights = lines.map((l) => Math.max(4, l.length));
  const total = weights.reduce((a, b) => a + b, 0);
  let at = 0;
  return lines.map((line, i) => {
    const span = (length * weights[i]) / total;
    const cue = { start: sourceAt(clip, at), end: sourceAt(clip, Math.min(length, at + span) - 0.001), text: line };
    at += span;
    return cue;
  });
}

/**
 * Short captions from spoken words, Canva style: at most `max` words each, a new one after a
 * pause or the end of a phrase, and no flicker between ones said back to back.
 */
export function groupWords(words: Word[], max: number): Cue[] {
  const cues: Cue[] = [];
  let cur: Word[] = [];
  const flush = () => {
    if (cur.length) cues.push({ start: cur[0].start, end: cur[cur.length - 1].end, text: cur.map((w) => w.text).join(" "), words: cur.map((w) => w.start - cur[0].start) });
    cur = [];
  };
  for (const w of words) {
    const text = w.text.trim();
    if (!text) continue;
    if (cur.length && (cur.length >= max || w.start - cur[cur.length - 1].end > 0.6)) flush();
    cur.push({ ...w, text });
    if (/[.!?…,;:]["')\]]*$/.test(text)) flush();
  }
  flush();
  for (let i = 0; i < cues.length; i++) {
    const next = cues[i + 1];
    // Close short gaps so the caption doesn't blink off between phrases; keep each readable.
    if (next && next.start - cues[i].end < 0.4) cues[i].end = next.start;
    cues[i].end = Math.max(cues[i].end, Math.min(cues[i].start + 0.35, next?.start ?? Infinity));
  }
  return cues;
}

/** Which word of a caption is being said at `time` (-1 before the first), from its word times or spread evenly. */
export function wordAt(layer: Pick<TextLayer, "start" | "end" | "words">, count: number, time: number): number {
  const start = layer.start ?? 0;
  const len = Math.max(0.1, (layer.end ?? start + 2) - start);
  const times = layer.words?.length === count ? layer.words : Array.from({ length: count }, (_, i) => (i * len) / count);
  let k = -1;
  times.forEach((t, i) => {
    if (start + t <= time + 1e-3) k = i;
  });
  return k;
}
