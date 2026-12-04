import { fontString } from "./fonts";
import { loadGoogleFont } from "./google-fonts";
import { wordAt } from "./captions";
import { resolveLook } from "./filters";
import { autoOutline } from "./color";
import { stackOrder, visibleAt } from "./layers";
import { drawSticker, stickerSize } from "./stickers";
import { gridCells, shapePath } from "./elements";
import { drawWatermark, ensureWatermarkFont, getWatermark, watermarkApplies } from "./watermark";
import {
  MAX_EXPORT_SIDE,
  POST_SIZE,
  POST_SIZES,
  type Region,
  type Sticker,
  type Crop,
  type Orientation,
  type PostState,
  type TextEffect,
  type TextLayer,
} from "./types";

export type Source = HTMLCanvasElement;

/** Bake rotation and flips into a canvas so every later step works in one space. */
export function orientImage(
  img: HTMLImageElement,
  o: Orientation,
  maxSide = MAX_EXPORT_SIDE,
): Source {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * scale);
  const h = Math.round(img.naturalHeight * scale);
  const swap = o.rotation === 90 || o.rotation === 270;
  const canvas = document.createElement("canvas");
  canvas.width = swap ? h : w;
  canvas.height = swap ? w : h;
  const ctx = canvas.getContext("2d")!;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((o.rotation * Math.PI) / 180);
  ctx.scale(o.flipX ? -1 : 1, o.flipY ? -1 : 1);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  return canvas;
}

/**
 * The post's design space. Presets are their pixel size; "original" keeps the
 * upload's exact shape scaled so its short side is 1080, so text and sticker
 * sizes behave the same whatever the photo's resolution.
 */
export function postDims(state: Pick<PostState, "size" | "custom" | "canvas">) {
  const own = state.size === "original" ? state.custom : state.size === "custom" ? state.canvas : null;
  if (own) {
    const { w, h } = own;
    const k = POST_SIZE / Math.min(w, h);
    return { w: Math.round(w * k), h: Math.round(h * k), aspect: w / h };
  }
  const { w, h } = POST_SIZES[state.size];
  return { w, h, aspect: w / h };
}

/** The pixel size of the exported file: the preset, or the upload's own size (capped). */
export function exportDims(state: Pick<PostState, "size" | "custom" | "canvas">) {
  const own = state.size === "original" ? state.custom : state.size === "custom" ? state.canvas : null;
  if (own) {
    const { w, h } = own;
    const k = Math.min(1, MAX_EXPORT_SIDE / Math.max(w, h));
    return { w: Math.round(w * k), h: Math.round(h * k) };
  }
  const { w, h } = postDims(state);
  return { w, h };
}

/** Clamp an upload's size to what we can export. */
export function fitExport(w: number, h: number) {
  const k = Math.min(1, MAX_EXPORT_SIDE / Math.max(w, h));
  return { w: Math.round(w * k), h: Math.round(h * k) };
}

/** Largest centred crop of the given aspect (width / height) that fits the photo. */
export function defaultCrop(w: number, h: number, aspect: number): Crop {
  const size = Math.min(w, h * aspect);
  return { x: (w - size) / 2, y: (h - size / aspect) / 2, size };
}

export function clampCrop(c: Crop, w: number, h: number, aspect: number): Crop {
  const max = Math.min(w, h * aspect);
  const size = Math.max(max * 0.1, Math.min(c.size, max));
  return {
    size,
    x: Math.min(Math.max(0, c.x), w - size),
    y: Math.min(Math.max(0, c.y), h - size / aspect),
  };
}

export type Assets = Record<string, HTMLImageElement>;

export type TextBox = {
  id: string;
  kind: "text" | "sticker";
  /** Center and size as fractions of the post. */
  cx: number;
  cy: number;
  w: number;
  h: number;
  rotation: number;
};

type LaidOutText = {
  lines: { text: string; width: number }[];
  lineHeight: number;
  boxW: number;
  boxH: number;
};

function layoutText(ctx: CanvasRenderingContext2D, layer: TextLayer, scale: number, postW: number): LaidOutText {
  const fontSize = layer.fontSize * scale;
  ctx.font = fontString(layer.fontFamily, layer.fontWeight, fontSize);
  ctx.letterSpacing = `${(layer.letterSpacing / 100) * fontSize}px`;
  const maxWidth = layer.width * postW * scale;
  const source = layer.uppercase ? layer.text.toUpperCase() : layer.text;

  const lines: { text: string; width: number }[] = [];
  for (const paragraph of source.split("\n")) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push({ text: "", width: 0 });
      continue;
    }
    let line = words[0];
    for (const word of words.slice(1)) {
      const candidate = `${line} ${word}`;
      if (ctx.measureText(candidate).width > maxWidth) {
        lines.push({ text: line, width: ctx.measureText(line).width });
        line = word;
      } else {
        line = candidate;
      }
    }
    lines.push({ text: line, width: ctx.measureText(line).width });
  }

  const lineHeight = fontSize * layer.lineHeight;
  const boxW = Math.max(fontSize * 0.5, ...lines.map((l) => l.width));
  return { lines, lineHeight, boxW, boxH: lineHeight * lines.length };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeOutBack = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;

/** How an animated text layer looks `local` seconds after it appears. */
function textMotion(type: string, local: number, fontSize: number) {
  const m = { alpha: 1, dy: 0, rot: 0, scale: 1, chars: Infinity };
  const t = Math.max(0, local);
  switch (type) {
    case "fade":
      m.alpha = Math.min(1, t / 0.7);
      break;
    case "pop": {
      const p = Math.min(1, t / 0.5);
      m.scale = 0.55 + 0.45 * easeOutBack(p);
      m.alpha = Math.min(1, t / 0.25);
      break;
    }
    case "slide": {
      const p = easeOut(Math.min(1, t / 0.7));
      m.dy = (1 - p) * fontSize * 1.1;
      m.alpha = p;
      break;
    }
    case "typewriter":
      m.chars = Math.floor(t * 16);
      break;
    case "wobble":
      m.rot = Math.sin(t * Math.PI * 2 * 0.9) * 0.07;
      break;
    case "bounce":
      m.dy = -Math.abs(Math.sin(t * Math.PI * 1.4)) * fontSize * 0.16;
      break;
    case "pulse":
      m.scale = 1 + 0.045 * Math.sin(t * Math.PI * 2 * 0.8);
      break;
  }
  return m;
}

function drawText(
  ctx: CanvasRenderingContext2D,
  layer: TextLayer,
  scale: number,
  width: number,
  height: number,
  paint = true,
  time?: number,
): TextBox {
  const { lines, lineHeight, boxW, boxH } = layoutText(ctx, layer, scale, width / scale);
  const fontSize = layer.fontSize * scale;
  const cx = layer.x * width;
  const cy = layer.y * height;
  const fill = layer.fill;
  const pad = fill.mode === "none" ? 0 : (fill.padding / 100) * fontSize * 0.6;
  const padX = pad * (fill.mode === "lines" ? 0.8 : 1);
  const padY = pad * (fill.mode === "lines" ? 0.25 : 0.7);

  const effect = layer.effect && layer.effect.type !== "none" ? layer.effect : null;
  const arc = effect?.type === "curve" && Math.abs(effect.amount) >= 1 ? curveLayout(ctx, lines, effect.amount, fontSize) : null;

  const box: TextBox = {
    id: layer.id,
    kind: "text",
    cx: layer.x,
    cy: layer.y,
    w: (arc ? arc.w : boxW + padX * 2) / width,
    h: (arc ? arc.h : boxH + padY * 2) / height,
    rotation: layer.rotation,
  };
  if (!paint) return box;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((layer.rotation * Math.PI) / 180);
  // Reels: animation relative to when the layer appears, at the chosen speed.
  let chars = Infinity;
  if (time !== undefined && layer.anim && layer.anim.type !== "none") {
    const m = textMotion(layer.anim.type, (time - (layer.start ?? 0)) * layer.anim.speed, fontSize);
    ctx.globalAlpha *= m.alpha;
    ctx.translate(0, m.dy);
    ctx.rotate(m.rot);
    ctx.scale(m.scale, m.scale);
    chars = m.chars;
  }
  // Typewriter: show the first `chars` characters across the lines.
  let budget = chars;
  const shown = (text: string) => {
    if (budget === Infinity) return text;
    const part = text.slice(0, Math.max(0, budget));
    budget -= text.length;
    return part;
  };
  const visible = lines.map((l) => shown(l.text));
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";

  const left = -boxW / 2;
  const top = -boxH / 2;
  const lineX = (w: number) =>
    layer.align === "left" ? left : layer.align === "right" ? left + boxW - w : -w / 2;

  /** Paint the words straight (line by line) or along the curve. */
  const glyphs = (op: "fill" | "stroke", dx = 0, dy = 0) => {
    const put = (t: string, x: number, y: number) => (op === "fill" ? ctx.fillText(t, x + dx, y + dy) : ctx.strokeText(t, x + dx, y + dy));
    if (!arc) {
      lines.forEach((line, i) => put(visible[i], lineX(line.width), top + (i + 0.5) * lineHeight));
      return;
    }
    let left = budget === Infinity ? Infinity : visible.join(" ").length;
    for (const g of arc.glyphs) {
      if (left <= 0) break;
      left -= g.text.length;
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.rot);
      put(g.text, -g.w / 2, 0);
      ctx.restore();
    }
  };

  if (fill.mode !== "none" && !arc) {
    ctx.fillStyle = fill.color;
    ctx.globalAlpha = fill.opacity / 100;
    if (fill.mode === "box") {
      const w = boxW + padX * 2;
      const h = boxH + padY * 2;
      roundRect(ctx, -w / 2, -h / 2, w, h, (fill.radius / 100) * Math.min(w, h) * 0.5);
    } else {
      const h = lineHeight + padY * 2;
      lines.forEach((line, i) => {
        if (!visible[i]) return;
        roundRect(
          ctx,
          lineX(line.width) - padX,
          top + i * lineHeight - padY,
          line.width + padX * 2,
          h,
          (fill.radius / 100) * h * 0.5,
        );
      });
    }
    ctx.globalAlpha = 1;
  }

  if (layer.shadow) {
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = fontSize * 0.18;
    ctx.shadowOffsetY = fontSize * 0.05;
  }
  const outline = layer.outline;
  const karaoke = time !== undefined && layer.karaoke && !arc ? layer.karaoke : null;
  if (karaoke) {
    // Word by word: the word being said gets its own colours; typewriter hides words not said yet.
    const split = lines.map((l) => (l.text ? l.text.split(" ") : []));
    const now = Math.max(0, wordAt(layer, split.flat().length, time!));
    const base = outline?.on ? (outline.width / 100) * fontSize * 0.32 : 0;
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;
    for (const pass of ["stroke", "fill"] as const) {
      let n = 0;
      split.forEach((words, i) => {
        let x = lineX(lines[i].width);
        const y = top + (i + 0.5) * lineHeight;
        for (const word of words) {
          const idx = n++;
          const on = idx === now;
          // The spoken word can have its own font; each word advances by its own width.
          ctx.font = fontString(on && karaoke.font ? karaoke.font : layer.fontFamily, layer.fontWeight, fontSize);
          if (!(karaoke.reveal && idx > now)) {
            if (pass === "stroke") {
              const w = on ? Math.max(base, fontSize * 0.12) : base;
              if (w > 0) {
                ctx.strokeStyle = on ? karaoke.outline : outline!.color === "auto" ? autoOutline(layer.color) : outline!.color;
                ctx.lineWidth = w;
                ctx.strokeText(word, x, y);
              }
            } else {
              ctx.fillStyle = on ? karaoke.color : layer.color;
              ctx.fillText(word, x, y);
            }
          }
          x += ctx.measureText(`${word} `).width;
        }
      });
      ctx.shadowColor = "transparent";
    }
    ctx.restore();
    return box;
  }
  if (outline?.on && outline.width > 0) {
    // Stroke first (it carries the shadow), then fill on top so the outline sits outside the letters.
    ctx.strokeStyle = outline.color === "auto" ? autoOutline(layer.color) : outline.color;
    ctx.lineWidth = (outline.width / 100) * fontSize * 0.32;
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;
    glyphs("stroke");
    ctx.shadowColor = "transparent";
  }
  paintFill(ctx, effect, layer.color, fontSize, arc ? arc.w : boxW, glyphs);
  ctx.restore();
  return box;
}

/** The letters' fill, with the chosen effect. */
function paintFill(
  ctx: CanvasRenderingContext2D,
  effect: TextEffect | null,
  color: string,
  fontSize: number,
  boxW: number,
  glyphs: (op: "fill" | "stroke", dx?: number, dy?: number) => void,
) {
  const amount = (effect?.amount ?? 50) / 100;
  ctx.fillStyle = color;
  switch (effect?.type) {
    case "glow":
      ctx.shadowColor = effect.color;
      ctx.shadowBlur = fontSize * (0.08 + Math.abs(amount) * 0.5);
      glyphs("fill");
      glyphs("fill");
      ctx.shadowColor = "transparent";
      glyphs("fill");
      return;
    case "neon":
      // A light core inside layers of coloured glow, like a lit tube.
      ctx.fillStyle = effect.color;
      ctx.shadowColor = effect.color;
      for (const k of [0.7, 0.35, 0.15]) {
        ctx.shadowBlur = fontSize * k * (0.4 + Math.abs(amount));
        glyphs("fill");
      }
      ctx.shadowColor = "transparent";
      ctx.fillStyle = "#ffffff";
      ctx.globalAlpha *= 0.92;
      glyphs("fill");
      return;
    case "hollow":
      ctx.strokeStyle = color;
      ctx.lineWidth = fontSize * (0.015 + Math.abs(amount) * 0.07);
      ctx.lineJoin = "round";
      glyphs("stroke");
      return;
    case "gradient": {
      const g = ctx.createLinearGradient(-boxW / 2, 0, boxW / 2, 0);
      g.addColorStop(0, color);
      g.addColorStop(1, effect.color);
      ctx.fillStyle = g;
      glyphs("fill");
      return;
    }
    case "echo": {
      const d = fontSize * (0.02 + Math.abs(amount) * 0.07);
      ctx.save();
      ctx.fillStyle = effect.color;
      for (const [k, a] of [[3, 0.25], [2, 0.45], [1, 0.75]] as const) {
        ctx.globalAlpha *= a;
        glyphs("fill", d * k, d * k);
        ctx.globalAlpha /= a;
      }
      ctx.restore();
      glyphs("fill");
      return;
    }
    default:
      glyphs("fill");
  }
}

type ArcGlyph = { text: string; x: number; y: number; rot: number; w: number };

/**
 * Lay the text out along an arc (all lines joined). Positive amounts arch upward like a
 * rainbow, negative ones smile. Measured per grapheme so Sinhala clusters stay together.
 */
function curveLayout(ctx: CanvasRenderingContext2D, lines: { text: string }[], amount: number, fontSize: number) {
  const text = lines.map((l) => l.text).join(" ");
  const parts = typeof Intl !== "undefined" && "Segmenter" in Intl
    ? [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)].map((s) => s.segment)
    : [...text];
  const widths = parts.map((p) => ctx.measureText(p).width);
  const total = Math.max(1, widths.reduce((a, b) => a + b, 0));
  const theta = (Math.abs(amount) / 100) * Math.PI * 1.8;
  const r = total / theta;
  const s = amount > 0 ? 1 : -1;
  const sag = r * (1 - Math.cos(Math.min(theta, Math.PI * 1.999) / 2));
  const glyphs: ArcGlyph[] = [];
  let at = -total / 2;
  parts.forEach((p, i) => {
    const a = (at + widths[i] / 2) / r;
    glyphs.push({ text: p, w: widths[i], x: r * Math.sin(a), y: s * (r * (1 - Math.cos(a)) - sag / 2), rot: s * a });
    at += widths[i];
  });
  const w = (theta < Math.PI ? 2 * r * Math.sin(theta / 2) : 2 * r) + fontSize;
  return { glyphs, w, h: sag + fontSize * 1.3 };
}

type RenderOptions = {
  source: Source | null;
  /** Output width in px; the height follows the post's ratio. */
  width: number;
  /** Uploaded images used by image stickers. */
  assets?: Assets;
  state: PostState;
  /** Skip text and stickers, e.g. for filter thumbnails. */
  withText?: boolean;
  /** Lay out but don't paint this layer, e.g. while it is edited in place. */
  hideTextId?: string | null;
  /** Playback time in a reel; layers outside their timing are skipped. */
  time?: number;
  /** Override the look, e.g. to preview a preset in a thumbnail. */
  lookOverride?: { filter: string; strength: number; neutralAdjust?: boolean };
};

/** A tile of random grey for film grain, made once. */
let grainTile: HTMLCanvasElement | null = null;
function grain() {
  if (grainTile) return grainTile;
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + (Math.random() - 0.5) * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return (grainTile = c);
}

export function drawPhotoLook(
  ctx: CanvasRenderingContext2D,
  source: Source,
  state: PostState,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  dw: number,
  dh: number,
  lookOverride?: RenderOptions["lookOverride"],
  /** Reel time in seconds; grain moves with it. */
  time?: number,
) {
  const scale = dw / postDims(state).w;
  const look = resolveLook(
    lookOverride?.filter ?? state.filter,
    lookOverride?.strength ?? state.filterStrength,
    lookOverride?.neutralAdjust
      ? { brightness: 0, contrast: 0, saturation: 0, warmth: 0, fade: 0, vignette: 0, blur: 0, noise: 0 }
      : state.adjust,
    scale,
  );

  ctx.save();
  ctx.filter = look.css;
  // Blur pulls transparent pixels in from the edge; overdraw so the frame stays solid.
  const bleed = look.blurPx * 2;
  ctx.drawImage(source, sx, sy, sw, sh, -bleed, -bleed, dw + bleed * 2, dh + bleed * 2);
  ctx.filter = "none";

  for (const tint of look.tints) {
    ctx.globalCompositeOperation = tint.blend;
    ctx.globalAlpha = tint.alpha;
    ctx.fillStyle = tint.color;
    ctx.fillRect(0, 0, dw, dh);
  }
  ctx.globalAlpha = 1;

  if (look.fade > 0) {
    const v = Math.round(look.fade * 110);
    ctx.globalCompositeOperation = "lighten";
    ctx.fillStyle = `rgb(${v + 6},${v + 4},${v})`;
    ctx.fillRect(0, 0, dw, dh);
  }

  ctx.globalCompositeOperation = "source-over";
  if (look.vignette > 0) {
    const r = Math.hypot(dw, dh) / 2;
    const g = ctx.createRadialGradient(dw / 2, dh / 2, r * 0.35, dw / 2, dh / 2, r);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, `rgba(0,0,0,${(look.vignette * 0.8).toFixed(3)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, dw, dh);
  }

  if (look.noise > 0) {
    // Grain is sized in post pixels so it looks the same in the preview and the export. In a reel
    // it moves with the video's time, like real film grain; a photo's stays put.
    const pattern = ctx.createPattern(grain(), "repeat")!;
    const shift = time === undefined ? 0 : Math.floor(time * 24) * 97;
    pattern.setTransform(new DOMMatrix().scale(scale * 1.5).translate(shift % 256, (shift * 3) % 256));
    ctx.globalCompositeOperation = "overlay";
    ctx.globalAlpha = Math.min(1, look.noise * 1.1);
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, dw, dh);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }
  ctx.restore();
}

/** A photo inside a shape, centred on the current origin. Empty frames show a soft placeholder. */
function drawFrame(
  ctx: CanvasRenderingContext2D,
  s: Sticker,
  w: number,
  h: number,
  scale: number,
  assets: Assets,
  state: PostState,
  lookOverride?: RenderOptions["lookOverride"],
) {
  const path = shapePath(s.shape ?? "circle", w, h, s.radius ?? 0);
  const img = s.photo ? assets[s.photo] : undefined;
  ctx.save();
  ctx.globalAlpha *= s.opacity / 100;
  ctx.clip(path);
  if (img) {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const pan = s.pan ?? { x: 0, y: 0, zoom: 1 };
    const k = Math.max(w / iw, h / ih) * Math.max(1, pan.zoom);
    const sw = w / k;
    const sh = h / k;
    ctx.translate(-w / 2, -h / 2);
    drawPhotoLook(ctx, img as unknown as Source, state, ((iw - sw) / 2) * (1 + pan.x), ((ih - sh) / 2) * (1 + pan.y), sw, sh, w, h, lookOverride);
  } else {
    ctx.fillStyle = s.color || "#d9dbe1";
    ctx.fill(path);
  }
  ctx.restore();
  const bw = (s.strokeWidth ?? 0) * scale;
  if (bw > 0 && s.stroke) {
    ctx.save();
    ctx.clip(path);
    ctx.strokeStyle = s.stroke;
    ctx.lineWidth = bw * 2;
    ctx.stroke(path);
    ctx.restore();
  }
}

/** Blur or pixelate areas of what has been drawn so far (photo and background). */
function applyRegions(
  ctx: CanvasRenderingContext2D,
  regions: Region[],
  width: number,
  height: number,
  scale: number,
) {
  for (const r of regions) {
    const x = r.x * width;
    const y = r.y * height;
    const w = r.w * width;
    const h = r.h * height;
    if (w < 1 || h < 1) continue;
    const radius = (4 + (r.strength / 100) * 36) * scale;
    const a = ((r.rotation ?? 0) * Math.PI) / 180;
    const cx = x + w / 2;
    const cy = y + h / 2;
    // The rotated area's bounding box; pixel blocks stay upright inside it.
    const bw = Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a));
    const bh = Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a));
    const bx = cx - bw / 2;
    const by = cy - bh / 2;
    // Copy just the area, plus the margin a blur pulls pixels from, instead of the whole post on every frame.
    const m = r.kind === "blur" ? radius * 3 : 0;
    const sx = Math.max(0, Math.floor(bx - m));
    const sy = Math.max(0, Math.floor(by - m));
    const sw = Math.min(width, Math.ceil(bx + bw + m)) - sx;
    const sh = Math.min(height, Math.ceil(by + bh + m)) - sy;
    if (sw < 1 || sh < 1) continue;
    const copy = document.createElement("canvas");
    copy.width = sw;
    copy.height = sh;
    copy.getContext("2d")!.drawImage(ctx.canvas, sx, sy, sw, sh, 0, 0, sw, sh);

    ctx.save();
    ctx.beginPath();
    if (r.shape === "ellipse") ctx.ellipse(cx, cy, w / 2, h / 2, a, 0, Math.PI * 2);
    else {
      // The four corners, turned around the centre.
      const c = Math.cos(a);
      const s = Math.sin(a);
      for (const [px, py] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const lx = (px * w) / 2;
        const ly = (py * h) / 2;
        ctx.lineTo(cx + lx * c - ly * s, cy + lx * s + ly * c);
      }
      ctx.closePath();
    }
    ctx.clip();

    if (r.kind === "blur") {
      ctx.filter = `blur(${radius}px)`;
      ctx.drawImage(copy, sx, sy);
      ctx.filter = "none";
    } else {
      // Pixel blocks are sized in post px, so the effect looks the same at every zoom.
      const block = Math.max(2, (6 + (r.strength / 100) * 54) * scale);
      const cols = Math.max(1, Math.round(bw / block));
      const rows = Math.max(1, Math.round(bh / block));
      const small = document.createElement("canvas");
      small.width = cols;
      small.height = rows;
      small.getContext("2d")!.drawImage(copy, bx - sx, by - sy, bw, bh, 0, 0, cols, rows);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(small, 0, 0, cols, rows, bx, by, bw, bh);
    }
    ctx.restore();
  }
}

/** Each photo's last drawn layer (see renderPost). */
const photoLayers = new WeakMap<Source, { key: string; canvas: HTMLCanvasElement }>();
/** Halved copies of each photo, made once. Scaling a 12 MP photo down on every frame made dragging stutter. */
const halves = new WeakMap<Source, Source[]>();
/** The smallest halved copy that still has 2+ photo pixels per canvas pixel (`density` = photo px per canvas px), and its scale. */
export function halved(source: Source, density: number): [Source, number] {
  let list = halves.get(source);
  if (!list) halves.set(source, (list = [source]));
  let n = 0;
  while (n < 4 && density / 2 ** (n + 1) >= 2 && list[n].width >= 4) {
    if (!list[n + 1]) {
      const prev = list[n];
      const c = document.createElement("canvas");
      c.width = prev.width >> 1;
      c.height = prev.height >> 1;
      const x = c.getContext("2d")!;
      x.imageSmoothingQuality = "high";
      x.drawImage(prev, 0, 0, c.width, c.height);
      list[n + 1] = c;
    }
    n++;
  }
  return [list[n], list[n].width / source.width];
}

/** Draw the finished post. Used for the live canvas, thumbnails and export alike. */
export function renderPost(ctx: CanvasRenderingContext2D, opts: RenderOptions): TextBox[] {
  const { source, assets = {}, state, width, withText = true, hideTextId, lookOverride, time } = opts;
  const post = postDims(state);
  const scale = width / post.w;
  const height = Math.round(width / post.aspect);

  ctx.save();
  ctx.clearRect(0, 0, width, height);
  const bg = state.background;
  if (bg.kind === "gradient") {
    const g = ctx.createLinearGradient(0, 0, width, height);
    const stops = bg.stops?.length ? bg.stops : [bg.from, bg.to];
    stops.forEach((c, i) => g.addColorStop(stops.length === 1 ? 0 : i / (stops.length - 1), c));
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = bg.from;
  }
  ctx.fillRect(0, 0, width, height);

  if (state.grid && state.media === "photo") {
    // Collage: each cell shows its photo, cropped to fill, with the post's look.
    const cells = gridCells(state.grid, width, height, scale);
    cells.forEach((c, i) => {
      const id = state.grid!.cells[i];
      const img = id ? assets[id] : undefined;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(c.x, c.y, c.w, c.h, state.grid!.radius * scale);
      ctx.clip();
      if (img) {
        const iw = img.naturalWidth || img.width;
        const ih = img.naturalHeight || img.height;
        const k = Math.max(c.w / iw, c.h / ih);
        const sw = c.w / k;
        const sh = c.h / k;
        ctx.translate(c.x, c.y);
        drawPhotoLook(ctx, img as unknown as Source, state, (iw - sw) / 2, (ih - sh) / 2, sw, sh, c.w, c.h, lookOverride);
      } else if (withText) {
        // Empty cell: a soft placeholder, left out of thumbnails.
        ctx.fillStyle = "rgba(127,127,140,0.18)";
        ctx.fillRect(c.x, c.y, c.w, c.h);
      }
      ctx.restore();
    });
  } else if (source) {
    const crop = state.crop ?? defaultCrop(source.width, source.height, post.aspect);
    if (state.media === "photo") {
      // The photo with its look is kept and reused until crop, look or size change, so dragging a
      // layer doesn't re-filter the photo on every frame. (Reel frames change every frame: not cached.)
      const key = JSON.stringify([crop, width, height, state.size, state.custom, state.canvas, state.filter, state.filterStrength, state.adjust, lookOverride]);
      let hit = photoLayers.get(source);
      if (hit?.key !== key) {
        const c = hit?.canvas ?? document.createElement("canvas");
        c.width = width;
        c.height = height;
        const [img, k] = halved(source, crop.size / width);
        drawPhotoLook(c.getContext("2d")!, img, state, crop.x * k, crop.y * k, crop.size * k, (crop.size * k) / post.aspect, width, height, lookOverride);
        photoLayers.set(source, (hit = { key, canvas: c }));
      }
      ctx.drawImage(hit.canvas, 0, 0);
    } else {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, width, height);
      ctx.clip();
      drawPhotoLook(ctx, source, state, crop.x, crop.y, crop.size, crop.size / post.aspect, width, height, lookOverride, time);
      ctx.restore();
    }
  }

  applyRegions(ctx, state.regions, width, height, scale);

  const boxes: TextBox[] = [];
  if (withText) {
    for (const item of stackOrder(state)) {
      if (time !== undefined && !visibleAt(item.layer, time)) continue;
      if (item.kind === "sticker") {
        const s = item.layer;
        if ((s.kind === "image" || s.kind === "gif") && !assets[s.value]) continue;
        const { w, h } = stickerSize(s, assets);
        ctx.save();
        ctx.translate(s.x * width, s.y * height);
        ctx.rotate((s.rotation * Math.PI) / 180);
        if (s.kind === "frame") drawFrame(ctx, s, w * scale, h * scale, scale, assets, state, lookOverride);
        else drawSticker(ctx, s, scale, assets, time ?? 0);
        ctx.restore();
        boxes.push({ id: s.id, kind: "sticker", cx: s.x, cy: s.y, w: w / post.w, h: h / post.h, rotation: s.rotation });
      } else {
        const layer = item.layer;
        const hidden = layer.id === hideTextId;
        if (!layer.text.trim() && !hidden) continue;
        boxes.push(drawText(ctx, layer, scale, width, height, !hidden, state.media === "video" ? time : undefined));
      }
    }
    const wm = getWatermark();
    if (watermarkApplies(wm, state.media)) drawWatermark(ctx, wm, width, height);
  }
  ctx.restore();
  return boxes;
}

export async function ensureFonts(state: PostState) {
  if (typeof document === "undefined" || !document.fonts) return;
  const loads = state.texts.flatMap((t) =>
    [t.fontFamily, t.karaoke?.font].filter((f): f is string => !!f).map(async (family) => {
      await loadGoogleFont(family);
      await document.fonts.load(fontString(family, t.fontWeight, 48), t.text || "A").catch(() => []);
    }),
  );
  await Promise.all([...loads, ensureWatermarkFont()]);
}

export async function exportPost(
  source: Source | null,
  assets: Assets,
  state: PostState,
  format: "png" | "jpeg",
  quality: number,
  time?: number,
): Promise<Blob> {
  await ensureFonts(state);
  const canvas = document.createElement("canvas");
  const { w, h } = exportDims(state);
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  renderPost(ctx, { source, assets, state, width: w, time });
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("The browser could not encode the image."))),
      `image/${format}`,
      format === "jpeg" ? quality / 100 : undefined,
    ),
  );
}
