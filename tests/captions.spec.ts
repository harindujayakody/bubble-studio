import { expect, test } from "@playwright/test";
import { CAPTION_STYLES, buildSrt, captionLook, captionStyleOf, groupWords, parseSrt, spreadLines, wordAt } from "../src/lib/editor/captions";
import type { VideoClip } from "../src/lib/editor/types";

test("parse an .srt with Windows line ends, tags and a broken block", () => {
  const srt = "1\r\n00:00:01,000 --> 00:00:02,500\r\nHello <i>there</i>\r\n\r\n2\r\n00:00:03,200 --> 00:00:05,000\r\nTwo\r\nlines\r\n\r\n3\r\nnot a time\r\nskip me\r\n";
  expect(parseSrt(srt)).toEqual([
    { start: 1, end: 2.5, text: "Hello there" },
    { start: 3.2, end: 5, text: "Two\nlines" },
  ]);
  expect(parseSrt("WEBVTT\n\n00:00:00.5 --> 00:00:01.25\nVTT works")).toEqual([{ start: 0.5, end: 1.25, text: "VTT works" }]);
});

test("spread lines over the kept parts of a reel", () => {
  const clip: VideoClip = { id: "c", name: "c", duration: 20, trimStart: 0, trimEnd: 10, audio: true, volume: 100, parts: [{ start: 0, end: 2 }, { start: 6, end: 10 }] };
  const cues = spreadLines("one line\n\nanother!", clip);
  expect(cues.map((c) => c.text)).toEqual(["one line", "another!"]);
  // 6 s of reel split evenly (same length lines): 0-3 s reel = source 0-2 then 6-7.
  expect(cues[0].start).toBe(0);
  expect(cues[0].end).toBeCloseTo(7, 2);
  expect(cues[1].start).toBeCloseTo(7, 2);
  expect(cues[1].end).toBeCloseTo(10, 2);
});

test("an .srt follows the reel's cuts and speed, and round-trips", () => {
  const clip: VideoClip = { id: "c", name: "c", duration: 20, trimStart: 0, trimEnd: 10, audio: true, volume: 100, parts: [{ start: 0, end: 2 }, { start: 6, end: 10 }], speed: 2 };
  const srt = buildSrt(
    [
      { start: 0.5, end: 1.5, text: "first" },
      { start: 3, end: 4, text: "in the cut" },
      { start: 7, end: 9, text: "last" },
    ],
    clip,
  );
  expect(srt).toBe("1\n00:00:00,250 --> 00:00:00,750\nfirst\n\n2\n00:00:01,500 --> 00:00:02,500\nlast\n");
  expect(parseSrt(srt).map((c) => c.text)).toEqual(["first", "last"]);
});

test("spoken words become short captions: max words, pauses and phrase ends", () => {
  const w = (text: string, start: number, end: number) => ({ text, start, end });
  const words = [w(" Hola", 0, 0.3), w(" a", 0.3, 0.4), w(" todos,", 0.4, 0.8), w(" hoy", 0.85, 1.1), w(" vamos", 1.1, 1.4), w(" a", 1.4, 1.5), w(" cocinar", 1.5, 2), w(" pan.", 3.2, 3.6)];
  const cues = groupWords(words, 3);
  expect(cues.map((c) => c.text)).toEqual(["Hola a todos,", "hoy vamos a", "cocinar", "pan."]);
  // Back-to-back captions touch; a real pause (2 → 3.2) stays.
  expect(cues[0].end).toBe(0.85);
  expect(cues[2].end).toBe(2);
  expect(groupWords(words, 1)).toHaveLength(8);
  expect(groupWords(words, 2).every((c) => c.text.split(" ").length <= 2)).toBe(true);
});

test("a border added to a boxed caption keeps its style", () => {
  for (const id of ["box", "pill", "highlight"] as const) {
    const look = captionLook(id, false);
    expect(captionStyleOf({ ...look, outline: { on: true, width: 20, color: "#000000" } } as never)).toBe(id);
  }
});

test("which word is being said: from word times, or spread evenly when there are none", () => {
  const w = (text: string, start: number, end: number) => ({ text, start, end });
  const [cue] = groupWords([w("Fresh", 1, 1.4), w("bread", 1.5, 1.9), w("daily", 2.2, 2.8)], 3);
  expect(cue.words).toEqual([0, 0.5, 1.2000000000000002]);
  const layer = { start: cue.start, end: cue.end, words: cue.words };
  expect(wordAt(layer, 3, 0.9)).toBe(-1);
  expect(wordAt(layer, 3, 1.6)).toBe(1);
  expect(wordAt(layer, 3, 2.5)).toBe(2);
  // Typed or edited captions (no times, or a different word count) spread over the caption.
  expect(wordAt({ start: 0, end: 3 }, 3, 1.1)).toBe(1);
  expect(wordAt({ ...layer, words: [0, 0.5] }, 3, 2.9)).toBe(2);
});

test("every caption style is recognised again, whichever style it was switched from", () => {
  for (const from of CAPTION_STYLES)
    for (const to of CAPTION_STYLES) {
      const layer = { id: "c", text: "Hi", z: 1, ...captionLook(from.id, false) };
      expect(captionStyleOf({ ...layer, ...captionLook(to.id, false) }), `${from.id} → ${to.id}`).toBe(to.id);
    }
});
