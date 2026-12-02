/** Reference width that font and sticker sizes were designed against. */
export const POST_SIZE = 1080;

export type PostSizeId = "square" | "portrait" | "feed" | "landscape" | "story" | "original" | "custom";

export const POST_SIZES: Record<PostSizeId, { label: string; ratio: string; w: number; h: number; use: string }> = {
  square: { label: "Square post", ratio: "1:1", w: 1080, h: 1080, use: "Feed posts and ads" },
  portrait: { label: "Portrait post", ratio: "3:4", w: 1080, h: 1440, use: "Fills more of the feed on phones" },
  feed: { label: "Feed 4:5", ratio: "4:5", w: 1080, h: 1350, use: "Tall feed posts and reels" },
  landscape: { label: "Landscape", ratio: "16:9", w: 1920, h: 1080, use: "Link shares, events and video covers" },
  story: { label: "Story or reel", ratio: "9:16", w: 1080, h: 1920, use: "Full-screen stories and reel covers" },
  // Placeholder until media is loaded; the real size comes from PostState.custom.
  original: { label: "Original size", ratio: "Fit", w: 1080, h: 1080, use: "Exports at the exact size of your upload" },
  // Placeholder; the real size comes from PostState.canvas.
  custom: { label: "Custom size", ratio: "Custom", w: 1080, h: 1080, use: "Any width and height you type" },
};

/** Largest side we export at when matching an upload, to stay inside browser canvas limits. */
export const MAX_EXPORT_SIDE = 4096;

export type ToolId = "photo" | "filters" | "adjust" | "crop" | "text" | "elements" | "draw" | "blur" | "bulk" | "settings";

export type Adjustments = {
  brightness: number; // -100..100
  contrast: number; // -100..100
  saturation: number; // -100..100
  warmth: number; // -100..100
  fade: number; // 0..100
  vignette: number; // 0..100
  blur: number; // 0..100
  /** Film grain, 0..100. Missing in designs saved before it existed. */
  noise?: number;
};

export const DEFAULT_ADJUSTMENTS: Adjustments = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
  fade: 0,
  vignette: 0,
  blur: 0,
  noise: 0,
};

export type Orientation = {
  rotation: 0 | 90 | 180 | 270;
  flipX: boolean;
  flipY: boolean;
};

/** Crop in pixels of the oriented source image. `size` is the width; the height follows the post's ratio. */
export type Crop = { x: number; y: number; size: number };

export type TextAlign = "left" | "center" | "right";

/** Colour fill behind text: one box around the block, or a band behind each line. */
export type TextFill = {
  mode: "none" | "box" | "lines";
  color: string;
  opacity: number; // 0..100
  radius: number; // 0..100, share of the maximum rounding
  padding: number; // 0..100
};

export const DEFAULT_FILL: TextFill = { mode: "none", color: "#7d2ae8", opacity: 100, radius: 30, padding: 40 };

/** A stroke around the letters. `color: "auto"` picks black or white for contrast with the text. */
export type TextOutline = { on: boolean; width: number; color: "auto" | string };

export const DEFAULT_OUTLINE: TextOutline = { on: false, width: 30, color: "auto" };

export type TextEffectType = "none" | "curve" | "glow" | "neon" | "hollow" | "gradient" | "echo";
/** `amount`: curve −100..100 (negative bends down), otherwise 0..100. `color`: glow, neon, gradient end or echo colour. */
export type TextEffect = { type: TextEffectType; amount: number; color: string };

export type TextAnimationType = "none" | "fade" | "pop" | "slide" | "typewriter" | "wobble" | "bounce" | "pulse";
export type TextAnimation = { type: TextAnimationType; speed: number /* 0.5..3 */ };

/** When a layer shows in a reel, in seconds of the source video. Unset means the whole clip. */
export type Timing = { start?: number; end?: number };

export type TextLayer = {
  id: string;
  text: string;
  /** Anchor position as a fraction of the post (0..1). */
  x: number;
  y: number;
  fontFamily: string;
  fontWeight: number;
  fontSize: number; // px at 1080
  color: string;
  align: TextAlign;
  uppercase: boolean;
  letterSpacing: number; // em/100
  lineHeight: number; // multiplier
  /** Wrap width as a fraction of the post. */
  width: number;
  shadow: boolean;
  fill: TextFill;
  outline?: TextOutline;
  /** Reels: how the text moves. Photos ignore it. */
  anim?: TextAnimation;
  /** Curve, glow, neon, hollow, gradient or echo. */
  effect?: TextEffect;
  /** Reels: a caption line (see captions.ts), styled together with the others. */
  caption?: boolean;
  /** Captions: when each word is said, in seconds after `start`. Missing: spread evenly. */
  words?: number[];
  /** Captions: colour (and optionally font) the word being said; `reveal` shows words only once said (typewriter). */
  karaoke?: { color: string; outline: string; reveal: boolean; font?: string };
  /** Layers sharing a group id select and move together. */
  group?: string;
  /** Can't be moved or resized on the canvas until unlocked. */
  locked?: boolean;
  rotation: number; // degrees
  /** Stacking order shared with stickers; higher draws on top. */
  z: number;
} & Timing;

export type StickerKind = "emoji" | "icon" | "image" | "shape" | "animated" | "gif" | "frame" | "drawing" | "chart" | "table" | "qr";

export type ShapeId =
  | "square"
  | "rounded"
  | "circle"
  | "triangle"
  | "triangle-down"
  | "cross"
  | "plaque"
  | "ticket"
  | "parallelogram"
  | "parallelogram-left"
  | "trapezoid"
  | "trapezoid-down"
  | "u-shape"
  | "arch"
  | "right-triangle"
  | "semicircle"
  | "quarter"
  | "quarter-ring"
  | "half-ring"
  | "star"
  | "heart"
  | "hexagon"
  | "diamond"
  | "arrow"
  | "burst"
  | "bubble"
  | "line";

export type Sticker = {
  id: string;
  kind: StickerKind;
  /** Emoji character, icon name, or asset id for an image (uploaded or from the sticker set). */
  value: string;
  x: number; // centre, fraction of the post
  y: number;
  size: number; // width in px at 1080
  rotation: number;
  color: string; // icon stroke, shape fill, animated sticker colour
  opacity: number; // 0..100
  /** Shapes: which outline, and its look. */
  shape?: ShapeId;
  /** Shape fill; "none" leaves it hollow. Falls back to `color`. */
  fill?: string;
  stroke?: string;
  strokeWidth?: number; // px at 1080
  radius?: number; // 0..100, corner rounding of squares and bubbles
  /** Width / height. Shapes can be stretched; everything else is square or follows its image. */
  aspect?: number;
  /** Image stickers after "Remove background": the untouched image, for "Restore original". */
  original?: string;
  /** Frames: the photo inside (asset id) and how it sits: pan −1..1 each way, zoom ≥ 1. */
  photo?: string | null;
  pan?: { x: number; y: number; zoom: number };
  /** Drawings: strokes inside the layer's box (points 0..1, width relative to the box width). */
  strokes?: { pts: number[]; color: string; brush: "pen" | "marker" | "highlighter"; width: number }[];
  /** Charts: type and rows (see data-layers.ts). */
  chart?: { type: "bar" | "pie" | "line"; rows: { label: string; value: number }[] };
  /** Tables: rows of cells; the first row is the header. */
  table?: string[][];
  /** QR codes: what the code opens (a link, tel: or wa.me link, or text). */
  qr?: string;
  /** Stacking order shared with text layers; higher draws on top. */
  z: number;
  /** Layers sharing a group id select and move together. */
  group?: string;
  /** Can't be moved or resized on the canvas until unlocked. */
  locked?: boolean;
} & Timing;

/** An area of the photo to blur or pixelate, e.g. a face, number plate or price. */
export type Region = {
  id: string;
  kind: "blur" | "pixelate";
  shape: "rect" | "ellipse";
  /** Top-left corner and size, as fractions of the post. */
  x: number;
  y: number;
  w: number;
  h: number;
  strength: number; // 0..100
  /** Degrees clockwise around the area's centre. */
  rotation?: number;
};

export type Background = {
  kind: "solid" | "gradient";
  from: string;
  to: string;
  /** Set by a gradient preset: every colour, in order. Overrides from/to until a colour is edited. */
  stops?: string[];
  /** Name of the preset the stops came from. */
  preset?: string;
};

/** A video clip for reels. The element itself lives outside history, keyed by `id`. */
export type VideoClip = {
  id: string;
  name: string;
  duration: number; // seconds
  trimStart: number;
  trimEnd: number;
  /** Keep the clip's own sound in the export. */
  audio: boolean;
  /** Original sound level, 0..100. */
  volume: number;
  /** Kept parts of the source after splits and deletes (see segments.ts). Unset = the whole trim. */
  parts?: { start: number; end: number }[];
  /** Playback speed, 0.5..2. Unset = 1. */
  speed?: number;
};

/**
 * Background music for a reel. It always fits the reel: playback starts at
 * `offset` seconds into the track and is cut at the reel's end; a track shorter
 * than the reel loops when `loop` is on.
 */
export type MusicTrack = {
  /** Key for the loaded audio element (library tracks use their URL). */
  id: string;
  name: string;
  src: string;
  duration: number;
  offset: number;
  volume: number; // 0..100
  on: boolean;
  loop: boolean;
  /** Fade out over the last 1.5 seconds. */
  fade: boolean;
};

export type PostState = {
  /** A photo post or a video reel; chosen on the start screen. */
  media: "photo" | "video";
  size: PostSizeId;
  /** Pixel size of the uploaded photo or video, used when `size` is "original". */
  custom: { w: number; h: number } | null;
  /** Width and height typed by the user, used when `size` is "custom". */
  canvas?: { w: number; h: number } | null;
  video: VideoClip | null;
  music: MusicTrack | null;
  /** Present when a photo is loaded. The pixels themselves live outside history. */
  photoId: string | null;
  photoName: string | null;
  /** Set after "Remove background": the untouched photo, for "Restore original". */
  photoOriginal?: string | null;
  filter: string;
  filterStrength: number; // 0..100
  adjust: Adjustments;
  orientation: Orientation;
  crop: Crop | null;
  background: Background;
  regions: Region[];
  stickers: Sticker[];
  texts: TextLayer[];
  /** Photo collage that replaces the single photo. */
  grid?: CollageGrid | null;
  /** Carousels: every page's own content (see pages.ts); unset for a single post. */
  pages?: Pick<PostState, "photoId" | "photoName" | "photoOriginal" | "filter" | "filterStrength" | "adjust" | "orientation" | "crop" | "background" | "regions" | "stickers" | "texts" | "grid">[];
  /** The page being edited. */
  page?: number;
};

/** A photo collage: a layout of cells, each holding an uploaded image (asset id) or empty. */
export type CollageGrid = {
  layout: string;
  cells: (string | null)[];
  gap: number; // px at 1080
  radius: number; // px at 1080
};

export const DEFAULT_STATE: PostState = {
  media: "photo",
  size: "square",
  custom: null,
  video: null,
  music: null,
  photoId: null,
  photoName: null,
  filter: "original",
  filterStrength: 100,
  adjust: DEFAULT_ADJUSTMENTS,
  orientation: { rotation: 0, flipX: false, flipY: false },
  crop: null,
  background: { kind: "solid", from: "#ffffff", to: "#e9e2fb" },
  regions: [],
  stickers: [],
  texts: [],
};

export const TEXT_STYLES = {
  headline: {
    label: "Headline",
    fontFamily: "Anton",
    fontWeight: 400,
    fontSize: 132,
    uppercase: true,
    letterSpacing: 1,
    lineHeight: 1.02,
    width: 0.84,
  },
  subheading: {
    label: "Subheading",
    fontFamily: "Montserrat",
    fontWeight: 700,
    fontSize: 56,
    uppercase: false,
    letterSpacing: 0,
    lineHeight: 1.15,
    width: 0.8,
  },
  sinhala: {
    label: "සිංහල",
    fontFamily: "Noto Sans Sinhala",
    fontWeight: 800,
    fontSize: 96,
    uppercase: false,
    letterSpacing: 0,
    lineHeight: 1.25,
    width: 0.84,
  },
  body: {
    label: "Small text",
    fontFamily: "Poppins",
    fontWeight: 400,
    fontSize: 36,
    uppercase: false,
    letterSpacing: 0,
    lineHeight: 1.35,
    width: 0.7,
  },
} as const;

export type TextStyleId = keyof typeof TEXT_STYLES;
