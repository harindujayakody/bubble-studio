"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Download,
  CloudAlert,
  CloudCheck,
  CloudOff,
  Film,
  LoaderCircle,
  Moon,
  Plus,
  ImageIcon,
  Redo2,
  Ruler,
  Wand2,
  LayoutTemplate,
  Save,
  FolderOpen,
  Sun,
  Undo2,
} from "lucide-react";
import {
  AdjustIcon,
  BlurIcon,
  BulkIcon,
  CropIcon,
  DrawIcon,
  ElementsIcon,
  FiltersIcon,
  PhotoIcon,
  SettingsIcon,
  TextIcon,
  VideoIcon,
  type ToolIcon,
} from "./tool-icons";
import { setThemePref, useResolvedTheme } from "@/lib/theme";
import { ensureExportFolder, saveExport, type ExportKind } from "@/lib/editor/save";
import { extractAudio } from "@/lib/editor/media-tools";
import { loadGif } from "@/lib/editor/gif";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CustomSizeForm } from "./custom-size";
import { MagicResizeDialog } from "./magic-resize";
import {
  deleteDraft,
  loadDraft,
  listDrafts,
  saveDraft,
  setAutosave,
  useAutosave,
  type Draft,
  type DraftAsset,
  type DraftSummary,
} from "@/lib/editor/draft";
import { DESIGN_EXT, isAppPath, packDesign, unpackDesign } from "@/lib/editor/design-file";
import { zipSync } from "fflate";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CanvasStage, type LayerPatch, type RegionDefaults } from "./canvas-stage";
import { SizePreview, StartScreen, type StartStep, type StartTool } from "./start-screen";
import { ExtractAudioScreen, MergeVideosScreen, SlideshowScreen } from "./media-tool-screens";
import { WatermarkSection } from "./watermark-panel";
import { refreshMyTemplates } from "./templates-gallery";
import { saveMyTemplate } from "@/lib/editor/templates";
import { DrawPanel } from "./draw-panel";
import { fromPost, strokesHit, toPost, type Brush, type PostStroke } from "@/lib/editor/draw";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { LayersMenu } from "./layers-menu";
import { DesktopUpdateListener } from "./desktop-updates";
import { SettingsPanel } from "./settings-panel";
import { BulkPanel, BulkReelPanel, NO_VARIATIONS, type BulkClip, type BulkPhoto, type BulkVariations } from "./bulk-panel";
import { CaptionsSection, Timeline, VideoBar, VideoPanel } from "./reel";
import {
  applyClipVolume,
  createFrameCanvas,
  exportReel,
  formatTime,
  loadAudio,
  loadVideo,
  onEachFrame,
  paintFrame,
  reelFormat,
  setMediaMuted,
  syncMusic,
  setPlaybackRate,
} from "@/lib/editor/video";
import { keptParts, playable, reelLength, speedOf } from "@/lib/editor/segments";
import type { LibrarySticker } from "@/lib/editor/stickers";
import type { LibraryTrack } from "@/lib/editor/sticker-library";
import { BlurPanel, ElementsPanel, type NewSticker } from "./panels-extra";
import { AdjustPanel, CropPanel, FiltersPanel, PhotoPanel, TextPanel } from "./panels";
import { RangeField } from "./controls";
import { useHistory } from "@/lib/editor/use-history";
import { canFastExport, fastExportReel, probeVideo, reelDesignFor } from "@/lib/editor/fast-export";
import { SINHALA_RE, nearestWeight } from "@/lib/editor/fonts";
import { getBrand } from "@/lib/editor/brand";
import { moveLayer, nextZ, restack } from "@/lib/editor/layers";
import { isSample, loadSamples } from "@/lib/editor/samples";
import { addPage, deletePage, goToPage, movePage, pageStates } from "@/lib/editor/pages";
import { PageStrip } from "./page-strip";
import { RefineDialog } from "./refine-dialog";
import { getBgModel } from "./remove-background";
import { setLang, useLang, useT } from "@/lib/i18n";
import { inkFor, mix } from "@/lib/editor/color";
import {
  defaultCrop,
  ensureFonts,
  exportDims,
  exportPost,
  fitExport,
  orientImage,
  postDims,
  type Assets,
} from "@/lib/editor/render";
import {
  DEFAULT_FILL,
  DEFAULT_STATE,
  POST_SIZES,
  TEXT_STYLES,
  type PostSizeId,
  type Orientation,
  type Sticker,
  type TextLayer,
  type TextStyleId,
  type ToolId,
} from "@/lib/editor/types";

const TOOLS: { id: ToolId; label: string; icon: ToolIcon; key: string }[] = [
  { id: "photo", label: "Photo", icon: PhotoIcon, key: "P" },
  { id: "filters", label: "Filters", icon: FiltersIcon, key: "F" },
  { id: "adjust", label: "Adjust", icon: AdjustIcon, key: "A" },
  { id: "crop", label: "Crop", icon: CropIcon, key: "C" },
  { id: "text", label: "Text", icon: TextIcon, key: "T" },
  { id: "elements", label: "Elements", icon: ElementsIcon, key: "E" },
  { id: "draw", label: "Draw", icon: DrawIcon, key: "D" },
  { id: "blur", label: "Blur", icon: BlurIcon, key: "B" },
  { id: "bulk", label: "Bulk", icon: BulkIcon, key: "M" },
  { id: "settings", label: "Settings", icon: SettingsIcon, key: "S" },
];

/** Where new stickers land, so they don't pile up under the centred headline. */
const SPOTS = [
  [0.78, 0.2],
  [0.22, 0.2],
  [0.78, 0.8],
  [0.22, 0.8],
  [0.5, 0.18],
] as const;

const DEFAULT_TEXT: Record<TextStyleId, string> = {
  headline: "Grand opening",
  subheading: "This Saturday, 10am",
  sinhala: "සුබ අලුත් අවුරුද්දක් වේවා",
  body: "Add your details here",
};

const ACCEPT = "image/jpeg,image/png,image/webp,image/gif,image/avif";
const ACCEPT_VIDEO = "video/mp4,video/webm,video/quicktime,video/x-m4v,video/*";

export function Editor({ stickers, music: musicLibrary }: { stickers: LibrarySticker[]; music: LibraryTrack[] }) {
  const { state, update, reset, undo, redo, canUndo, canRedo } = useHistory(DEFAULT_STATE);
  /** False until a size is picked on the start screen. */
  const [started, setStarted] = useState(false);
  /** Which start-screen step to open on, and a pending "new post" waiting for confirmation. */
  const [startStep, setStartStep] = useState<StartStep>("media");
  const [pendingNew, setPendingNew] = useState<StartStep | null>(null);
  /** Original files behind uploads, kept so auto-save can store them. */
  const files = useRef(new Map<string, Blob>());
  /** Photos queued for bulk editing with the current design. */
  const [bulkPhotos, setBulkPhotos] = useState<BulkPhoto[]>([]);
  /** Separate bulk edits: the shared design every untouched photo starts from; null when off. */
  const [bulkSeparate, setBulkSeparate] = useState<typeof DEFAULT_STATE | null>(null);
  const [bulkReelSeparate, setBulkReelSeparate] = useState<typeof DEFAULT_STATE | null>(null);
  const [bulkVariations, setBulkVariations] = useState<BulkVariations>(NO_VARIATIONS);
  const bulkFileRef = useRef<HTMLInputElement>(null);
  /** Clips queued for bulk reels with the current reel design. */
  const [bulkClips, setBulkClips] = useState<BulkClip[]>([]);
  const bulkClipRef = useRef<HTMLInputElement>(null);
  const autosave = useAutosave();
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [recents, setRecents] = useState<DraftSummary[]>([]);
  const [startTool, setStartTool] = useState<StartTool | null>(null);
  // Which saved design this is; a new one gets a fresh id, an opened one keeps its own.
  const designId = useRef<string>("");
  const [tool, setTool] = useState<ToolId>("photo");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** Layers selected together with `selectedId` (Shift-click, selection box, groups). */
  const [multi, setMulti] = useState<string[]>([]);
  /** Copied layers (Ctrl/Cmd+C) with the images they use, so pasting works in another design too. */
  const layerClipboard = useRef<{ texts: TextLayer[]; stickers: Sticker[]; images: Assets; blobs: Map<string, Blob> } | null>(null);
  /** Decoded images for the photo and uploaded stickers, keyed by id. Kept out of history. */
  const [photos, setPhotos] = useState<Assets>({});
  const [regionDefaults, setRegionDefaults] = useState<RegionDefaults>({ kind: "blur", shape: "rect", strength: 60 });
  const stickerFileRef = useRef<HTMLInputElement>(null);
  const designFileRef = useRef<HTMLInputElement>(null);
  const lang = useLang();
  const tr = useT();
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const videoFileRef = useRef<HTMLInputElement>(null);
  const musicFileRef = useRef<HTMLInputElement>(null);
  const musicVideoRef = useRef<HTMLInputElement>(null);
  const cellFileRef = useRef<HTMLInputElement>(null);
  const gifFileRef = useRef<HTMLInputElement>(null);
  const frameFileRef = useRef<HTMLInputElement>(null);
  const pendingFrame = useRef<string | null>(null);
  const pendingCell = useRef(0);
  /** Loaded music, keyed by track id (library URL or upload id). */
  const [tracks, setTracks] = useState<Record<string, HTMLAudioElement>>({});
  /** Loaded clips, keyed by id like photos. */
  const [videos, setVideos] = useState<Record<string, HTMLVideoElement>>({});
  /** Fires once per video frame so the canvas can redraw without re-rendering React. */
  const clock = useMemo(() => new EventTarget(), []);
  const [startedBlank, setStartedBlank] = useState(false);
  const [fontsVersion, setFontsVersion] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  /** Set when the text field should take focus after the next commit. */
  const pendingFocus = useRef<"focus" | "select" | null>(null);

  const photo = state.photoId ? photos[state.photoId] : undefined;
  const video = state.media === "video" && state.video ? videos[state.video.id] : undefined;
  const musicEl = state.media === "video" && state.music ? tracks[state.music.id] : undefined;

  // Only the clip on the canvas may play: switching clips (e.g. in bulk reels) stops the others,
  // and the music, so their sound doesn't carry on in the background.
  useEffect(() => {
    let stopped = false;
    for (const v of Object.values(videos)) {
      if (v !== video && !v.paused) {
        v.pause();
        stopped = true;
      }
    }
    if (stopped) for (const a of Object.values(tracks)) a.pause();
  }, [video, videos, tracks]);
  const { rotation, flipX, flipY } = state.orientation;
  const photoSource = useMemo(
    () => (photo ? orientImage(photo, { rotation, flipX, flipY }) : null),
    [photo, rotation, flipX, flipY],
  );
  // For reels the "photo" is a canvas holding the current video frame, so every tool works unchanged.
  const frame = useMemo(
    () => (video ? createFrameCanvas(video, { rotation, flipX, flipY }) : null),
    [video, rotation, flipX, flipY],
  );
  const source = state.media === "video" ? frame : photoSource;
  /** The reel's playback time, read by the stage on every frame. */
  const getTime = useCallback(() => video?.currentTime ?? 0, [video]);

  /** New text and icons default to white with a shadow when they sit on a photo or video. */
  const hasPicture = !!source;
  // On a plain background, pick dark or light so new items are visible straight away.
  const bgMid = state.background.kind === "gradient" ? mix(state.background.from, state.background.to) : state.background.from;
  const defaultInk = hasPicture || inkFor(bgMid) === "light" ? "#ffffff" : "#111111";

  // Copy each new video frame into the frame canvas and tell the stage to redraw.
  const clipNow = useRef(state.video);
  useEffect(() => {
    clipNow.current = state.video;
  });
  const speed = state.video ? speedOf(state.video) : 1;
  useEffect(() => {
    if (video) setPlaybackRate(video, speed);
  }, [video, speed]);
  useEffect(() => {
    if (!video || !frame) return;
    const o = { rotation, flipX, flipY };
    const tick = () => {
      paintFrame(frame, video, o);
      clock.dispatchEvent(new Event("frame"));
    };
    // Preview loops over the kept parts, skipping deleted ones. Export turns looping off, which also switches this off.
    const keepInTrim = () => {
      const clip = clipNow.current;
      if (!video.loop || !clip) return;
      const next = playable(clip, video.currentTime);
      if (next === "end") video.currentTime = keptParts(clip)[0].start;
      else if (next !== null && !video.paused) video.currentTime = next;
    };
    const stop = onEachFrame(video, () => {
      keepInTrim();
      tick();
    });
    video.addEventListener("seeked", tick);
    video.addEventListener("timeupdate", keepInTrim);
    tick();
    return () => {
      stop();
      video.removeEventListener("seeked", tick);
      video.removeEventListener("timeupdate", keepInTrim);
    };
  }, [video, frame, clock, rotation, flipX, flipY]);

  // Selection can point at a layer that undo just removed.
  const selectedKind = state.texts.some((t) => t.id === selectedId)
    ? "text"
    : state.stickers.some((t) => t.id === selectedId)
      ? "sticker"
      : state.regions.some((t) => t.id === selectedId)
        ? "region"
        : null;
  const selected = selectedKind ? selectedId : null;
  // The multi-selection only counts while it holds the current layer; any other selection replaces it.
  const selectedIds = useMemo(
    () =>
      selected
        ? multi.includes(selected)
          ? multi.filter((id) => state.texts.some((t) => t.id === id) || state.stickers.some((t) => t.id === id))
          : [selected]
        : [],
    [selected, multi, state.texts, state.stickers],
  );

  // Redraw once the typefaces used on the post have arrived.
  const fontKey =
    state.texts.map((t) => `${t.fontFamily}:${t.fontWeight}:${SINHALA_RE.test(t.text)}`).join("|");
  useEffect(() => {
    let alive = true;
    ensureFonts(state).then(() => alive && setFontsVersion((v) => v + 1));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fontKey]);

  // Preview sound: the clip's volume, and background music kept in step with the video.
  useEffect(() => {
    if (!video || !state.video) return;
    applyClipVolume(video, state.video);
    if (!musicEl || !state.music) return;
    const clip = state.video;
    const track = state.music;
    const sync = () => {
      setMediaMuted(musicEl, video.muted);
      syncMusic(musicEl, track, clip, video);
    };
    const events = ["play", "pause", "seeked", "timeupdate", "volumechange"] as const;
    events.forEach((e) => video.addEventListener(e, sync));
    sync();
    return () => {
      events.forEach((e) => video.removeEventListener(e, sync));
      musicEl.pause();
    };
  }, [video, musicEl, state.video, state.music]);

  /** Add a track and fit it to the reel. */
  const addTrack = async (id: string, name: string, src: string) => {
    try {
      const el = tracks[id] ?? (await loadAudio(src));
      if (!tracks[id]) setTracks((m) => ({ ...m, [id]: el }));
      update((s) => ({
        ...s,
        music: { id, name, src, duration: el.duration, offset: 0, volume: lastMusicVolume(), on: true, loop: true, fade: true },
      }));
      const reel = state.video ? reelLength(state.video) : 0;
      if (reel) {
        toast.success(`${name} added`, {
          description:
            el.duration >= reel
              ? `Cut to your ${formatTime(reel)} reel.`
              : `It's ${formatTime(el.duration)} long, so it loops to fill your ${formatTime(reel)} reel.`,
        });
      }
    } catch (err) {
      toast.error("This music couldn't be loaded", { description: err instanceof Error ? err.message : undefined });
    }
  };

  const loadMusicFile = (file: File) => {
    if (!file.type.startsWith("audio/")) {
      toast.error("That file isn't audio", { description: "Choose an MP3, M4A or WAV file." });
      return;
    }
    const id = crypto.randomUUID();
    files.current.set(id, file);
    void addTrack(id, file.name.replace(/\.[^.]+$/, ""), URL.createObjectURL(file));
  };

  /** Use the sound of a video (e.g. a song from a phone clip) as the reel's music. */
  const loadMusicFromVideo = (file: File) => {
    const name = file.name.replace(/\.[^.]+$/, "");
    toast.promise(
      extractAudio(file, "m4a", () => {}).then((blob) => loadMusicFile(new File([blob], `${name}.m4a`, { type: "audio/mp4" }))),
      {
        loading: "Taking the sound from the video…",
        success: "Music added from the video",
        error: (err) => (err instanceof Error ? err.message : "Couldn't take the sound from that video"),
      },
    );
  };

  const loadVideoFile = useCallback(
    async (file: File) => {
      try {
        const v = await loadVideo(file);
        const id = crypto.randomUUID();
        files.current.set(id, file);
        setVideos((m) => ({ ...m, [id]: v }));
        update((s) => ({
          ...s,
          video: {
            id,
            name: file.name,
            duration: v.duration,
            trimStart: 0,
            trimEnd: Math.min(v.duration, 90),
            audio: true,
            volume: 100,
          },
          custom: fitExport(v.videoWidth, v.videoHeight),
          crop: null,
          orientation: { rotation: 0, flipX: false, flipY: false },
        }));
        if (v.duration > 90) {
          toast("Trimmed to the first 90 seconds", { description: "Facebook reels can be up to 90 seconds. Adjust it under Video." });
        }
      } catch (err) {
        toast.error("This video couldn't be opened", { description: err instanceof Error ? err.message : undefined });
      }
    },
    [update],
  );

  const pickPhoto = () => (state.media === "video" ? videoFileRef : fileRef).current?.click();

  const addSticker = (n: NewSticker, assets: Assets = photos) => {
    const count = state.stickers.length;
    const base = n.kind === "image" ? 360 : n.kind === "emoji" ? 200 : 180;
    let size = base;
    const img = n.kind === "image" ? assets[n.value] : null;
    // Keep tall uploads inside the post.
    if (img && img.height > img.width) size = Math.round(base * (img.width / img.height));
    const sticker: Sticker = {
      id: crypto.randomUUID(),
      x: SPOTS[count % SPOTS.length][0],
      y: SPOTS[count % SPOTS.length][1],
      size,
      rotation: 0,
      color: defaultInk,
      opacity: 100,
      z: nextZ(state),
      ...n,
    };
    update((s) => ({ ...s, stickers: [...s.stickers, sticker] }));
    setSelectedId(sticker.id);
    setStartedBlank(true);
    setTool("elements");
  };

  const loadSticker = (file: File) => {
    // SVGs can pull in outside resources, which taints the canvas and blocks export.
    if (!file.type.startsWith("image/") || file.type === "image/svg+xml") {
      toast.error("That file isn't an image", { description: "Choose a PNG, JPG or WebP image." });
      return;
    }
    const img = new Image();
    img.onload = () => {
      const id = crypto.randomUUID();
      files.current.set(id, file);
      const next = { ...photos, [id]: img };
      setPhotos(next);
      addSticker({ kind: "image", value: id }, next);
    };
    img.onerror = () => toast.error("This image couldn't be opened", { description: "Try saving it as PNG or JPG." });
    img.src = URL.createObjectURL(file);
  };


  /** An animated GIF sticker for a reel: frames are unpacked once, then drawn by time. */
  const loadGifFile = async (file: File) => {
    if (file.type !== "image/gif") {
      toast.error("That file isn't a GIF", { description: "Choose an animated .gif file." });
      return;
    }
    const id = crypto.randomUUID();
    try {
      await loadGif(id, file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = reject;
        i.src = URL.createObjectURL(file);
      });
      files.current.set(id, file);
      const next = { ...photos, [id]: img };
      setPhotos(next);
      addSticker({ kind: "gif", value: id, size: 320 }, next);
    } catch {
      toast.error("This GIF couldn't be opened", { description: "Try another GIF file." });
    }
  };

  // Draw tool: brush settings, and the stroke being drawn (in post fractions).
  const [brush, setBrush] = useState<{ type: Brush | "eraser"; color: string; width: number }>({ type: "pen", color: "#ff3d6e", width: 10 });
  const stroke = useRef<{ layerId: string; strokes: PostStroke[]; key: string } | null>(null);
  const onDraw = (phase: "start" | "move" | "end", x: number, y: number) => {
    const { w: pw, h: ph } = postDims(state);
    if (phase === "end") {
      stroke.current = null;
      return;
    }
    // Continue the selected drawing (if it isn't rotated); otherwise start a new one.
    const current = state.stickers.find((s) => s.id === selected && s.kind === "drawing" && !s.rotation);
    if (brush.type === "eraser") {
      if (!current) return;
      const all = toPost(current, pw, ph);
      const hit = strokesHit(all, x, y, brush.width, pw, ph);
      if (!hit.some(Boolean)) return;
      const left = all.filter((_, i) => !hit[i]);
      update(
        (s) => ({
          ...s,
          stickers: left.length
            ? s.stickers.map((t) => (t.id === current.id ? { ...t, ...fromPost(left, pw, ph) } : t))
            : s.stickers.filter((t) => t.id !== current.id),
        }),
        `erase:${current.id}`,
      );
      if (!left.length) setSelectedId(null);
      return;
    }
    if (phase === "start") {
      const layerId = current?.id ?? crypto.randomUUID();
      const strokes = current ? toPost(current, pw, ph) : [];
      strokes.push({ pts: [x, y], color: brush.color, brush: brush.type, width: brush.width });
      stroke.current = { layerId, strokes, key: `draw:${crypto.randomUUID()}` };
    } else {
      const st = stroke.current?.strokes.at(-1);
      if (!st) return;
      const [lx, ly] = st.pts.slice(-2);
      if (Math.hypot((x - lx) * pw, (y - ly) * ph) < 1.5) return;
      st.pts.push(x, y);
    }
    const { layerId, strokes, key } = stroke.current!;
    const fit = fromPost(strokes, pw, ph);
    update((s) => {
      const exists = s.stickers.some((t) => t.id === layerId);
      const layer: Sticker = exists
        ? { ...s.stickers.find((t) => t.id === layerId)!, ...fit }
        : { id: layerId, kind: "drawing", value: "drawing", rotation: 0, color: brush.color, opacity: 100, z: nextZ(s), ...fit };
      return { ...s, stickers: exists ? s.stickers.map((t) => (t.id === layerId ? layer : t)) : [...s.stickers, layer] };
    }, key);
    if (phase === "start") {
      setSelectedId(layerId);
      setStartedBlank(true);
    }
  };

  /** Cut the background out of the photo, or out of an image sticker. The original is kept for Restore. */
  const [removingBg, setRemovingBg] = useState(false);
  const removeBg = async (stickerId?: string) => {
    const sticker = stickerId ? state.stickers.find((s) => s.id === stickerId) : undefined;
    const sourceId = sticker ? sticker.value : state.photoId;
    const img = sourceId ? photos[sourceId] : undefined;
    if (!sourceId || !img) return;
    setRemovingBg(true);
    try {
      const { removeBackground } = await import("@/lib/editor/bg-remove");
      const cut = await removeBackground(img, getBgModel());
      const blob = await new Promise<Blob>((resolve, reject) => cut.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't encode the cut-out."))), "image/png"));
      const cutImg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = reject;
        i.src = URL.createObjectURL(blob);
      });
      const id = crypto.randomUUID();
      files.current.set(id, blob);
      setPhotos((p) => ({ ...p, [id]: cutImg }));
      if (sticker) {
        update((s) => ({ ...s, stickers: s.stickers.map((x) => (x.id === sticker.id ? { ...x, value: id, original: x.original ?? x.value } : x)) }));
      } else {
        update((s) => ({ ...s, photoId: id, photoOriginal: s.photoOriginal ?? s.photoId }));
      }
      toast.success("Background removed", { description: "Use Restore to bring it back." });
    } catch (err) {
      toast.error("Couldn't remove the background", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setRemovingBg(false);
    }
  };

  /** Refine edges: the cut-out being refined (the photo, or an image sticker) and its original. */
  const [refining, setRefining] = useState<{ stickerId?: string } | null>(null);
  const refineSticker = refining?.stickerId ? state.stickers.find((s) => s.id === refining.stickerId) : undefined;
  const refineCut = refining ? photos[(refineSticker ? refineSticker.value : state.photoId) ?? ""] : undefined;
  const refineOriginal = refining ? photos[(refineSticker ? refineSticker.original : state.photoOriginal) ?? ""] : undefined;
  const applyRefine = (blob: Blob) => {
    const target = refining;
    setRefining(null);
    const img = new Image();
    img.onload = () => {
      const id = crypto.randomUUID();
      files.current.set(id, blob);
      setPhotos((p) => ({ ...p, [id]: img }));
      // The original stays, so Restore still brings back the untouched photo.
      if (target?.stickerId) update((s) => ({ ...s, stickers: s.stickers.map((x) => (x.id === target.stickerId ? { ...x, value: id } : x)) }));
      else update((s) => ({ ...s, photoId: id }));
      toast.success("Edges refined");
    };
    img.src = URL.createObjectURL(blob);
  };

  /** Put a brand logo on the post as an image sticker. */
  const addBrandLogo = async (dataUrl: string) => {
    const blob = await (await fetch(dataUrl)).blob();
    const img = new Image();
    img.onload = () => {
      const id = crypto.randomUUID();
      files.current.set(id, blob);
      const next = { ...photos, [id]: img };
      setPhotos(next);
      addSticker({ kind: "image", value: id, size: 260 }, next);
    };
    img.src = dataUrl;
  };

  /** The photo inside a frame layer. */
  const loadFramePhoto = (file: File, frameId: string) => {
    if (!file.type.startsWith("image/") || file.type === "image/svg+xml") {
      toast.error("That file isn't a photo", { description: "Choose a JPG, PNG or WebP image." });
      return;
    }
    const img = new Image();
    img.onload = () => {
      const id = crypto.randomUUID();
      files.current.set(id, file);
      setPhotos((p) => ({ ...p, [id]: img }));
      update((s) => ({
        ...s,
        stickers: s.stickers.map((x) => (x.id === frameId ? { ...x, photo: id, pan: { x: 0, y: 0, zoom: 1 } } : x)),
      }));
    };
    img.onerror = () => toast.error("This photo couldn't be opened", { description: "Try saving it as JPG or PNG." });
    img.src = URL.createObjectURL(file);
  };

  /** A photo for one cell of the collage. */
  const loadCellPhoto = (file: File, index: number) => {
    if (!file.type.startsWith("image/") || file.type === "image/svg+xml") {
      toast.error("That file isn't a photo", { description: "Choose a JPG, PNG or WebP image." });
      return;
    }
    const img = new Image();
    img.onload = () => {
      const id = crypto.randomUUID();
      files.current.set(id, file);
      setPhotos((p) => ({ ...p, [id]: img }));
      update((s) => {
        if (!s.grid) return s;
        const cells = [...s.grid.cells];
        cells[index] = id;
        return { ...s, grid: { ...s.grid, cells } };
      });
      setStartedBlank(true);
    };
    img.onerror = () => toast.error("This photo couldn't be opened", { description: "Try saving it as JPG or PNG." });
    img.src = URL.createObjectURL(file);
  };

  /** Stickers from /public/custom_icons load on first use and are then kept with the other images. */
  const addCustomSticker = (id: string, src: string) => {
    if (photos[id]) {
      addSticker({ kind: "image", value: id });
      return;
    }
    const img = new Image();
    img.onload = () => {
      const next = { ...photos, [id]: img };
      setPhotos(next);
      addSticker({ kind: "image", value: id }, next);
    };
    img.onerror = () => toast.error("This sticker couldn't be loaded", { description: "Check your connection and try again." });
    img.src = src;
  };

  const loadFile = (file: File) => {
    if (file.name.toLowerCase().endsWith(DESIGN_EXT)) return void openDesignFile(file);
    if (state.media === "video") {
      if (file.type.startsWith("video/")) return void loadVideoFile(file);
      // Dropped images in a reel become stickers.
      if (file.type.startsWith("image/")) return void loadSticker(file);
      toast.error("That file isn't a video", { description: "Choose an MP4 or WebM clip." });
      return;
    }
    if (file.type.startsWith("video/")) {
      toast.error("Videos go in a reel", { description: "Start a new reel from the home screen (click the Bubble Studio logo)." });
      return;
    }
    if (!file.type.startsWith("image/")) {
      toast.error("That file isn't an image", { description: "Choose a JPG, PNG or WebP photo." });
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const id = crypto.randomUUID();
      files.current.set(id, file);
      setPhotos((p) => ({ ...p, [id]: img }));
      update((s) => ({
        ...s,
        photoId: id,
        photoName: file.name,
        custom: fitExport(img.naturalWidth, img.naturalHeight),
        crop: null,
        orientation: { rotation: 0, flipX: false, flipY: false },
      }));
      setTool((t) => (t === "photo" ? "filters" : t));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      toast.error("This photo couldn't be opened", {
        description: "Your browser may not support this format. Try saving it as JPG or PNG.",
      });
    };
    img.src = url;
  };


  const setOrientation = (o: Orientation) =>
    update((s) => {
      // A quarter turn swaps the upload's width and height, which "original" size follows.
      const turned = (s.orientation.rotation - o.rotation) % 180 !== 0;
      const custom = turned && s.custom ? { w: s.custom.h, h: s.custom.w } : s.custom;
      return { ...s, orientation: o, crop: null, custom };
    });

  const addText = (style: TextStyleId, text?: string) => {
    const st = TEXT_STYLES[style];
    const offset = state.texts.length * 0.06;
    // Brand fonts: headings take the heading font, small text the body font (Sinhala keeps its own).
    const kit = getBrand();
    const brandFont = style === "sinhala" ? null : style === "body" ? (kit.bodyFont ?? kit.headingFont) : kit.headingFont;
    const layer: TextLayer = {
      id: crypto.randomUUID(),
      text: text ?? DEFAULT_TEXT[style],
      x: 0.5,
      y: Math.min(0.85, (style === "headline" ? 0.42 : style === "body" ? 0.7 : 0.58) + offset),
      fontFamily: brandFont ?? st.fontFamily,
      fontWeight: brandFont ? nearestWeight(brandFont, st.fontWeight) : st.fontWeight,
      fontSize: st.fontSize,
      color: defaultInk,
      align: "center",
      uppercase: st.uppercase,
      letterSpacing: st.letterSpacing,
      lineHeight: st.lineHeight,
      width: st.width,
      shadow: hasPicture,
      fill: DEFAULT_FILL,
      rotation: 0,
      z: nextZ(state),
    };
    update((s) => ({ ...s, texts: [...s.texts, layer] }));
    setSelectedId(layer.id);
    setTool("text");
    pendingFocus.current = "select";
  };

  useEffect(() => {
    const el = textareaRef.current;
    if (!pendingFocus.current || !el) return;
    el.focus();
    if (pendingFocus.current === "select") el.select();
    pendingFocus.current = null;
  });

  /** Select from the canvas and bring up the matching panel. */
  /** A layer and the rest of its group. */
  const unitOf = (id: string) => {
    const group = (state.texts.find((t) => t.id === id) ?? state.stickers.find((t) => t.id === id))?.group;
    return group ? [...state.texts, ...state.stickers].filter((l) => l.group === group).map((l) => l.id) : [id];
  };

  const selectLayer = (id: string | null, additive = false) => {
    if (!id) {
      setSelectedId(null);
      setMulti([]);
      return;
    }
    const unit = unitOf(id);
    if (additive && selectedIds.length) {
      const has = unit.every((u) => selectedIds.includes(u));
      const next = has ? selectedIds.filter((x) => !unit.includes(x)) : [...new Set([...selectedIds, ...unit])];
      setMulti(next);
      setSelectedId(has ? (next.at(-1) ?? null) : id);
      return;
    }
    setMulti(unit);
    setSelectedId(id);
    if (state.texts.some((t) => t.id === id)) setTool("text");
    else if (state.stickers.some((t) => t.id === id)) setTool("elements");
    else if (state.regions.some((t) => t.id === id)) setTool("blur");
  };

  const selectMany = (ids: string[]) => {
    const all = [...new Set(ids.flatMap(unitOf))];
    setMulti(all);
    setSelectedId(all.at(-1) ?? null);
  };

  const patchMany = (patches: LayerPatch[], key: string) => {
    if (!patches.length) return;
    const byId = new Map(patches.map((p) => [p.id, p.patch]));
    update(
      (s) => ({
        ...s,
        texts: s.texts.map((t) => (byId.has(t.id) ? { ...t, ...byId.get(t.id) } : t)),
        stickers: s.stickers.map((t) => (byId.has(t.id) ? { ...t, ...byId.get(t.id) } : t)),
      }),
      key,
    );
  };

  /** Group, ungroup, lock, duplicate or delete the selected layers. */
  const arrange = useCallback((action: "group" | "ungroup" | "lock" | "unlock" | "duplicate" | "delete") => {
    const ids = new Set(selectedIds);
    const pick = <T extends { id: string }>(list: T[]) => list.filter((l) => ids.has(l.id));
    if (action === "delete") {
      update((s) => ({ ...s, texts: s.texts.filter((t) => !ids.has(t.id)), stickers: s.stickers.filter((t) => !ids.has(t.id)), regions: s.regions.filter((r) => !ids.has(r.id)) }));
      setSelectedId(null);
      setMulti([]);
      return;
    }
    if (action === "duplicate") {
      // Copies keep their grouping among themselves, under a new group id.
      const groups = new Map<string, string>();
      const copy = <T extends { id: string; x: number; y: number; z: number; group?: string }>(l: T, z: number): T => {
        if (l.group && !groups.has(l.group)) groups.set(l.group, crypto.randomUUID());
        return { ...structuredClone(l), id: crypto.randomUUID(), x: Math.min(0.97, l.x + 0.03), y: Math.min(0.97, l.y + 0.03), z, group: l.group ? groups.get(l.group) : undefined };
      };
      const z = nextZ(state);
      const texts = pick(state.texts).map((t, i) => copy(t, z + i));
      const stickers = pick(state.stickers).map((t, i) => copy(t, z + texts.length + i));
      update((s) => ({ ...s, texts: [...s.texts, ...texts], stickers: [...s.stickers, ...stickers] }));
      const fresh = [...texts, ...stickers].map((l) => l.id);
      setMulti(fresh);
      setSelectedId(fresh.at(-1) ?? null);
      return;
    }
    const group = action === "group" ? crypto.randomUUID() : undefined;
    const change = <T extends { id: string; group?: string; locked?: boolean }>(l: T): T => {
      if (!ids.has(l.id)) return l;
      if (action === "group") return { ...l, group };
      if (action === "ungroup") return { ...l, group: undefined };
      return { ...l, locked: action === "lock" };
    };
    update((s) => ({ ...s, texts: s.texts.map(change), stickers: s.stickers.map(change) }));
    toast.success(
      { group: "Grouped: they move together", ungroup: "Ungrouped", lock: "Locked in place", unlock: "Unlocked" }[action],
    );
  }, [selectedIds, state, update]);

  // Keyboard: undo/redo, delete, nudge, tool keys.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target instanceof HTMLElement ? e.target : document.body;
      const typing = el.closest("input, textarea, select, [contenteditable=true]");
      const mod = e.ctrlKey || e.metaKey;
      if (!typing && mod && !e.altKey && e.key.toLowerCase() === "c" && selectedIds.length) {
        // Every selected layer, with the images it uses.
        const texts = state.texts.filter((t) => selectedIds.includes(t.id)).map((t) => structuredClone(t));
        const stickers = state.stickers.filter((t) => selectedIds.includes(t.id)).map((t) => structuredClone(t));
        if (!texts.length && !stickers.length) return;
        const images: Assets = {};
        const blobs = new Map<string, Blob>();
        for (const id of stickers.flatMap((t) => [t.value, t.original, t.photo]).filter((id): id is string => !!id)) {
          if (photos[id]) images[id] = photos[id];
          const blob = files.current.get(id);
          if (blob) blobs.set(id, blob);
        }
        layerClipboard.current = { texts, stickers, images, blobs };
        e.preventDefault();
        const n = texts.length + stickers.length;
        toast.success(n === 1 ? "Layer copied" : `${n} layers copied`);
        return;
      }
      if (!typing && mod && !e.altKey && e.key.toLowerCase() === "v" && layerClipboard.current) {
        e.preventDefault();
        const copied = layerClipboard.current;
        // Fresh ids, a small offset, the same stacking order on top, and groups kept among the copies.
        const groups = new Map<string, string>();
        const fresh = <T extends { id: string; x: number; y: number; z: number; group?: string }>(l: T, z: number): T => {
          if (l.group && !groups.has(l.group)) groups.set(l.group, crypto.randomUUID());
          return { ...structuredClone(l), id: crypto.randomUUID(), x: Math.min(0.95, l.x + 0.03), y: Math.min(0.95, l.y + 0.03), z, group: l.group ? groups.get(l.group) : undefined };
        };
        const order = [...copied.texts, ...copied.stickers].sort((a, b) => a.z - b.z).map((l) => l.id);
        const base = nextZ(state);
        const texts = copied.texts.map((t) => fresh(t, base + order.indexOf(t.id)));
        const stickers = copied.stickers.map((t) => fresh(t, base + order.indexOf(t.id)));
        for (const [assetId, blob] of copied.blobs) files.current.set(assetId, blob);
        setPhotos((existing) => ({ ...existing, ...copied.images }));
        update((s) => ({ ...s, texts: [...s.texts, ...texts], stickers: [...s.stickers, ...stickers] }));
        const ids = [...texts, ...stickers].map((l) => l.id);
        setMulti(ids);
        setSelectedId(ids.at(-1) ?? null);
        setTool(stickers.length ? "elements" : "text");
        return;
      }
      if (mod && e.key.toLowerCase() === "z") {
        if (typing) return;
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && (e.key === "]" || e.key === "[") && selected && selectedKind !== "region") {
        e.preventDefault();
        const to = e.key === "]" ? (e.shiftKey ? "top" : 1) : e.shiftKey ? "bottom" : -1;
        update((s) => restack(s, selected, to));
        return;
      }
      if (!typing && mod && !e.altKey && e.key.toLowerCase() === "d" && selectedIds.length) {
        e.preventDefault();
        arrange("duplicate");
        return;
      }
      if (mod && e.key.toLowerCase() === "y") {
        if (typing) return;
        e.preventDefault();
        redo();
        return;
      }
      if (typing || mod) return;
      // Blur areas: arrows move, Alt + arrows resize, Shift for bigger steps.
      if (selected && selectedKind === "region" && e.key.startsWith("Arrow")) {
        const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (!d) return;
        e.preventDefault();
        const step = e.shiftKey ? 0.02 : 0.004;
        update(
          (s) => ({
            ...s,
            regions: s.regions.map((r) => {
              if (r.id !== selected) return r;
              if (e.altKey) {
                const w = Math.min(1 - r.x, Math.max(0.02, r.w + d[0] * step));
                const h = Math.min(1 - r.y, Math.max(0.02, r.h + d[1] * step));
                return { ...r, w, h };
              }
              return {
                ...r,
                x: Math.min(1 - r.w, Math.max(0, r.x + d[0] * step)),
                y: Math.min(1 - r.h, Math.max(0, r.y + d[1] * step)),
              };
            }),
          }),
          `${e.altKey ? "resize" : "nudge"}:${selected}`,
        );
        return;
      }
      if (e.altKey) return;
      if (selected && (e.key === "Delete" || e.key === "Backspace")) {
        e.preventDefault();
        if (selectedIds.length > 1) return arrange("delete");
        update((s) => ({
          ...s,
          texts: s.texts.filter((t) => t.id !== selected),
          stickers: s.stickers.filter((t) => t.id !== selected),
          regions: s.regions.filter((t) => t.id !== selected),
        }));
        setSelectedId(null);
        return;
      }
      if (selected && selectedKind !== "region" && e.key.startsWith("Arrow") && !el.closest("[role=slider]")) {
        e.preventDefault();
        const step = e.shiftKey ? 0.02 : 0.004;
        const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
        if (!d) return;
        // Every selected layer moves, except locked ones.
        const nudge = <T extends { id: string; x: number; y: number; locked?: boolean }>(t: T): T =>
          selectedIds.includes(t.id) && !t.locked ? { ...t, x: Math.min(1, Math.max(0, t.x + d[0])), y: Math.min(1, Math.max(0, t.y + d[1])) } : t;
        update(
          (s) => ({ ...s, texts: s.texts.map(nudge), stickers: s.stickers.map(nudge) }),
          `nudge:${selected}`,
        );
        return;
      }
      if (e.key === "Escape") {
        setSelectedId(null);
        return;
      }
      if (e.shiftKey && e.key.toLowerCase() === "d") {
        setThemePref(document.documentElement.classList.contains("dark") ? "light" : "dark");
        return;
      }
      if (e.shiftKey) return;
      const t = TOOLS.find((x) => x.key.toLowerCase() === e.key.toLowerCase());
      if (t && !el.closest("[role=radiogroup], [role=listbox]")) setTool(t.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, selectedKind, selectedIds, arrange, state, photos, undo, redo, update]);

  // A collage has no single photo; its first cell stands in for filter previews.
  const firstCell = state.grid?.cells.find((c) => c && photos[c]) ?? null;
  const lookSource = useMemo(
    () => source ?? (firstCell ? orientImage(photos[firstCell], { rotation: 0, flipX: false, flipY: false }, 1080) : null),
    [source, firstCell, photos],
  );

  const showEmpty =
    state.media === "video"
      ? !state.video
      : !state.photoId && !state.grid && state.texts.length === 0 && state.stickers.length === 0 && !startedBlank;

  // Auto-save: shortly after each change, store the design and the files it uses in this browser.
  useEffect(() => {
    if (!started || !autosave || showEmpty || !designId.current) return;
    const timer = window.setTimeout(async () => {
      setSaveStatus("saving");
      try {
        // Very large uploads are skipped; on resume the user is asked to add them again.
        const small = new Map([...files.current].filter(([, blob]) => blob.size <= MAX_SAVED_FILE));
        await saveDraft(buildDraft(state, designId.current), small);
        setSaveStatus("saved");
      } catch {
        setSaveStatus("error");
      }
    }, 800);
    return () => window.clearTimeout(timer);
  }, [state, started, autosave, showEmpty]);

  // Recent designs for the start screen.
  useEffect(() => {
    if (started) return;
    let alive = true;
    void listDrafts().then((d) => alive && setRecents(d));
    return () => {
      alive = false;
    };
  }, [started, autosave]);

  const removeRecent = async (id: string) => {
    await deleteDraft(id);
    setRecents(await listDrafts());
  };

  /** Rebuild a saved design: its layout plus every photo, video, sticker and track it used. */
  const resumeDraft = async (id: string) => {
    try {
      const saved = await loadDraft(id);
      if (!saved) {
        toast.error("There's no saved post to continue");
        return;
      }
      await openSaved(saved.draft, saved.files);
    } catch {
      toast.error("The saved post couldn't be opened", { description: "Your browser may have cleared its storage." });
    }
  };

  /** Open a design (a recent one or a .bubble file) with its stored files. */
  const openSaved = async (draft: Draft & { id: string }, stored: Map<string, Blob>) => {
    {
      let next = draft.state;
      const nextPhotos: Assets = {};
      const nextVideos: Record<string, HTMLVideoElement> = {};
      const nextTracks: Record<string, HTMLAudioElement> = {};
      const imageFrom = (src: string) =>
        new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = reject;
          img.src = src;
        });
      const missing: string[] = [];

      // Every page's photos, images and frames (a carousel has several).
      for (const pg of pageStates(next)) {
        if (pg.photoId) {
          const blob = stored.get(pg.photoId);
          if (blob) nextPhotos[pg.photoId] = await imageFrom(URL.createObjectURL(blob));
          else if (!missing.includes("photo")) missing.push("photo");
        }
        if (pg.photoOriginal) {
          const blob = stored.get(pg.photoOriginal);
          if (blob) nextPhotos[pg.photoOriginal] = await imageFrom(URL.createObjectURL(blob));
        }
        for (const cell of pg.grid?.cells ?? []) {
          const blob = cell && !nextPhotos[cell] ? stored.get(cell) : undefined;
          if (cell && blob) nextPhotos[cell] = await imageFrom(URL.createObjectURL(blob));
        }
        Object.assign(nextPhotos, await loadSamples(pg));
        for (const s of pg.stickers) {
          if (s.kind === "frame") {
            const blob = s.photo && !nextPhotos[s.photo] ? stored.get(s.photo) : undefined;
            if (s.photo && blob) nextPhotos[s.photo] = await imageFrom(URL.createObjectURL(blob));
            continue;
          }
          if (s.kind === "gif" && !nextPhotos[s.value]) {
            const blob = stored.get(s.value);
            if (blob) {
              await loadGif(s.value, blob).catch(() => {});
              nextPhotos[s.value] = await imageFrom(URL.createObjectURL(blob));
            }
            continue;
          }
          if (s.kind === "image" && s.original && !nextPhotos[s.original]) {
            const blob = stored.get(s.original);
            const lib = stickers.find((l) => l.id === s.original);
            const src = blob ? URL.createObjectURL(blob) : lib?.src;
            if (src) nextPhotos[s.original] = await imageFrom(src).catch(() => undefined as unknown as HTMLImageElement);
          }
          if (s.kind !== "image" || nextPhotos[s.value]) continue;
          const blob = stored.get(s.value);
          const library = stickers.find((l) => l.id === s.value);
          const src = blob ? URL.createObjectURL(blob) : library?.src;
          if (src) nextPhotos[s.value] = await imageFrom(src).catch(() => undefined as unknown as HTMLImageElement);
        }
      }
      if (next.video) {
        const blob = stored.get(next.video.id);
        if (blob) nextVideos[next.video.id] = await loadVideo(blob);
        else missing.push("video");
      }
      if (next.music) {
        const blob = stored.get(next.music.id);
        const src = blob ? URL.createObjectURL(blob) : isAppPath(next.music.src) ? next.music.src : null;
        if (src) {
          nextTracks[next.music.id] = await loadAudio(src);
          next = { ...next, music: { ...next.music, src } };
        } else {
          next = { ...next, music: null };
          missing.push("music");
        }
      }

      for (const [fileId, blob] of stored) files.current.set(fileId, blob);
      designId.current = draft.id;
      setPhotos(nextPhotos);
      setVideos(nextVideos);
      setTracks(nextTracks);
      reset(next);
      setSelectedId(null);
      setTool("photo");
      setStartedBlank(true);
      setStarted(true);
      if (missing.length) {
        toast("Some files weren't saved", { description: `Add the ${missing.join(" and ")} again.` });
      }
    }
  };

  /** Save as file: the design and its media in one .bubble file, to back up or move to another computer. */
  const saveDesignFile = async () => {
    try {
      const draft = buildDraft(state, designId.current ?? crypto.randomUUID());
      const name = (draft.name ?? "design").replace(/[\/:*?"<>|]+/g, "-").trim() || "design";
      await ensureExportFolder();
      const where = await saveExport(await packDesign(draft, files.current), `${name}${DESIGN_EXT}`, "designs");
      if (!window.bubbleDesktop) toast.success("Design saved", { description: where ?? `${name}${DESIGN_EXT}` });
    } catch {
      toast.error("The design file couldn't be saved");
    }
  };

  const openDesignFile = async (file: File) => {
    try {
      const { draft, files: stored } = await unpackDesign(file);
      await openSaved(draft, stored);
      toast.success("Design opened", { description: file.name });
    } catch (err) {
      toast.error("This file couldn't be opened", { description: err instanceof Error ? err.message : undefined });
    }
  };

  const toggleAutosave = (on: boolean) => {
    setAutosave(on);
    if (on) {
      toast.success("Auto-save is on", { description: "Your 5 latest designs are kept in this browser only." });
    } else {
      void deleteDraft();
      setSaveStatus("idle");
      toast("Auto-save is off", { description: "Saved designs were deleted from this browser." });
    }
  };

  /** Load several photos for bulk editing; the photo already in the design joins them first. */
  const addBulkPhotos = async (list: File[]) => {
    const images = list.filter((f) => f.type.startsWith("image/"));
    if (images.length < list.length) toast("Some files were skipped", { description: "Only JPG, PNG and WebP photos can be added." });
    const loaded = await Promise.all(
      images.map(
        (file) =>
          new Promise<BulkPhoto | null>((resolve) => {
            const img = new Image();
            img.onload = () => resolve({ id: crypto.randomUUID(), name: file.name, img, file });
            img.onerror = () => resolve(null);
            img.src = URL.createObjectURL(file);
          }),
      ),
    );
    const fresh = loaded.filter((p): p is BulkPhoto => !!p);
    setBulkPhotos((current) => {
      const start = [...current];
      const mainBlob = state.photoId ? files.current.get(state.photoId) : undefined;
      if (current.length === 0 && state.photoId && photos[state.photoId] && mainBlob) {
        start.push({ id: state.photoId, name: state.photoName ?? "photo", img: photos[state.photoId], file: mainBlob });
      }
      return [...start, ...fresh];
    });
    if (fresh.length) toast.success(`${fresh.length} photo${fresh.length === 1 ? "" : "s"} added`);
  };

  /** Read several clips for bulk reels; the clip already in the reel joins them first. */
  const addBulkClips = async (list: File[]) => {
    const videos = list.filter((f) => f.type.startsWith("video/"));
    if (videos.length < list.length) toast("Some files were skipped", { description: "Only video files can be added." });
    const toProbe: { id: string; name: string; file: Blob }[] = [];
    const mainBlob = state.video ? files.current.get(state.video.id) : undefined;
    if (bulkClips.length === 0 && state.video && mainBlob) {
      toProbe.push({ id: state.video.id, name: state.video.name, file: mainBlob });
    }
    for (const f of videos) toProbe.push({ id: crypto.randomUUID(), name: f.name, file: f });
    const failed: string[] = [];
    const loaded: BulkClip[] = [];
    for (const item of toProbe) {
      try {
        loaded.push({ ...item, ...(await probeVideo(item.file)) });
      } catch {
        failed.push(item.name);
      }
    }
    setBulkClips((current) => [...current, ...loaded]);
    if (failed.length) toast.error(`Couldn't read ${failed.length} clip${failed.length === 1 ? "" : "s"}`, { description: failed.join(", ") });
    const added = loaded.length - (bulkClips.length === 0 && state.video && mainBlob ? 1 : 0);
    if (added > 0) toast.success(`${added} clip${added === 1 ? "" : "s"} added`);
  };

  /** Make a bulk photo the one shown in the editor, to fine-tune the design on it. */
  const openBulkPhoto = (p: BulkPhoto) => {
    files.current.set(p.id, p.file);
    setPhotos((m) => ({ ...m, [p.id]: p.img }));
    setSelectedId(null);
    if (bulkSeparate) {
      // Keep the edits of the photo being left; the canvas design is that photo's own.
      const leaving = state.photoId;
      if (leaving && leaving !== p.id) {
        setBulkPhotos((list) => list.map((x) => (x.id === leaving ? { ...x, design: state } : x)));
      }
    }
    if (bulkSeparate && p.design) {
      // Back to this photo's own edits.
      update(() => p.design!);
      return;
    }
    update((s) => ({
      ...(bulkSeparate ?? s),
      photoId: p.id,
      photoName: p.name,
      crop: null,
      orientation: { rotation: 0, flipX: false, flipY: false },
      custom: fitExport(p.img.naturalWidth, p.img.naturalHeight),
    }));
  };

  /** Open a bulk clip in the editor. With separate editing, each clip keeps its own design. */
  const openBulkClip = async (c: BulkClip) => {
    const base = bulkReelSeparate;
    if (base) {
      const leaving = state.video?.id;
      if (leaving && leaving !== c.id && bulkClips.some((x) => x.id === leaving)) {
        setBulkClips((list) => list.map((x) => (x.id === leaving ? { ...x, design: state } : x)));
      }
    }
    try {
      // Clips keep their own id, so their saved designs point at the right video.
      if (!videos[c.id]) {
        const v = await loadVideo(c.file);
        setVideos((m) => ({ ...m, [c.id]: v }));
      }
      files.current.set(c.id, c.file);
      setSelectedId(null);
      if (base && c.design) update(() => c.design!);
      else update((s) => reelDesignFor(base ?? s, c));
    } catch (err) {
      toast.error("This video couldn't be opened", { description: err instanceof Error ? err.message : undefined });
    }
  };

  /** Clear the editor and go back to the start screen, at the given step. */
  const startNew = (step: StartStep) => {
    for (const v of Object.values(videos)) {
      v.pause();
      v.remove();
    }
    for (const a of Object.values(tracks)) a.pause();
    setVideos({});
    setBulkPhotos([]);
    setBulkSeparate(null);
    setBulkReelSeparate(null);
    setBulkClips([]);
    setSelectedId(null);
    setTool("photo");
    setStartedBlank(false);
    setStartStep(step);
    setPendingNew(null);
    setStarted(false);
  };

  /** Ask first when there's something on the post that would be lost. */
  const requestNew = (step: StartStep) => {
    const hasWork = state.photoId || state.video || state.music || state.texts.length || state.stickers.length || state.regions.length;
    if (hasWork) setPendingNew(step);
    else startNew(step);
  };

  // The photo keeps its framing relative to the new shape only roughly, so reset the crop.
  const setSize = (size: PostSizeId, canvas?: { w: number; h: number }) =>
    update((s) => {
      if (s.size === size && size !== "custom") return s;
      const next = {
        ...s,
        size,
        canvas: size === "custom" ? (canvas ?? s.canvas ?? null) : s.canvas,
        crop: null,
        custom: size === "original" && source ? fitExport(source.width, source.height) : s.custom,
      };
      if (!source || s.regions.length === 0) return next;
      // Regions are stored relative to the post; carry them through photo pixels into the new frame.
      const from = s.crop ?? defaultCrop(source.width, source.height, postDims(s).aspect);
      const toAspect = postDims(next).aspect;
      const to = defaultCrop(source.width, source.height, toAspect);
      const fromH = from.size / postDims(s).aspect;
      const toH = to.size / toAspect;
      const regions = s.regions.map((r) => {
        const px = from.x + r.x * from.size;
        const py = from.y + r.y * fromH;
        const x = (px - to.x) / to.size;
        const y = (py - to.y) / toH;
        const w = (r.w * from.size) / to.size;
        const h = (r.h * fromH) / toH;
        return { ...r, x, y, w, h };
      });
      return { ...next, regions };
    });

  if (!started) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <header className="app-header flex h-14 shrink-0 items-center gap-2.5 px-3 md:px-4">
          <BrandMark />
          <span className="font-heading text-[15px] font-semibold tracking-[-0.01em]">Bubble Studio</span>
          <div className="ml-auto flex items-center gap-1">
            <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => designFileRef.current?.click()}>
              <FolderOpen /> <span className="hidden sm:inline">{tr("Open file")}</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              lang={lang === "si" ? "en" : "si"}
              aria-label={lang === "si" ? "Switch the interface to English" : "Switch the interface to Sinhala"}
              onClick={() => setLang(lang === "si" ? "en" : "si")}
            >
              {lang === "si" ? "English" : "සිංහල"}
            </Button>
            <ThemeToggle />
          </div>
          <DesktopUpdateListener />
        </header>
        <input
          ref={designFileRef}
          type="file"
          accept={`${DESIGN_EXT},application/zip`}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          aria-label="Open a design file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void openDesignFile(f);
          }}
        />
        {startTool === "merge" ? (
          <MergeVideosScreen onBack={() => setStartTool(null)} />
        ) : startTool === "extract" ? (
          <ExtractAudioScreen onBack={() => setStartTool(null)} />
        ) : startTool === "slideshow" ? (
          <SlideshowScreen
            onBack={() => setStartTool(null)}
            onDone={(file, size) => {
              // The slideshow opens as a reel, ready for music, text and captions.
              designId.current = crypto.randomUUID();
              reset({ ...DEFAULT_STATE, media: "video", size });
              setStartTool(null);
              setTool("photo");
              setStarted(true);
              void loadVideoFile(file);
            }}
          />
        ) : (
          <StartScreen
            key={startStep}
            onTool={setStartTool}
            onTemplate={(t) => {
              designId.current = crypto.randomUUID();
              reset(t);
              setStartedBlank(true);
              void loadSamples(t).then((samples) => setPhotos((p) => ({ ...p, ...samples })));
              // Point at the first photo frame (empty or a sample) so "Choose photo" is right there.
              const slot = t.stickers.find((s) => s.kind === "frame" && (!s.photo || isSample(s.photo)));
              setSelectedId(slot?.id ?? null);
              setTool(slot ? "elements" : "text");
              setStarted(true);
            }}
            initialStep={startStep}
            recents={recents}
            onOpen={resumeDraft}
            onRemove={removeRecent}
            onPick={(media, size, openTool, canvas) => {
              designId.current = crypto.randomUUID();
              reset({ ...DEFAULT_STATE, media, size, canvas: canvas ?? null });
              if (openTool) setTool(openTool);
              setStarted(true);
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <DesktopUpdateListener />
      <TopBar
        onSaveFile={() => void saveDesignFile()}
        onOpenFile={() => designFileRef.current?.click()}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={undo}
        onRedo={redo}
        source={source}
        assets={photos}
        state={state}
        onSize={setSize}
        onHome={() => requestNew("media")}
        onNew={requestNew}
        autosave={
          <AutosaveMenu on={autosave} status={saveStatus} onToggle={toggleAutosave} />
        }
        video={video}
        frame={frame}
        music={musicEl}
        getVideoFile={() => (state.video ? files.current.get(state.video.id) : undefined)}
        onApply={(next) => update(() => next)}
        layers={
          <LayersMenu
            state={state}
            assets={photos}
            selectedId={selected}
            onSelect={selectLayer}
            onSelectPhoto={() => {
              setSelectedId(null);
              setTool("photo");
            }}
            onRestack={(id, dir) => update((s) => restack(s, id, dir))}
            onMove={(id, index) => update((s) => moveLayer(s, id, index))}
            onDelete={(id) => {
              update((s) => ({
                ...s,
                texts: s.texts.filter((t) => t.id !== id),
                stickers: s.stickers.filter((t) => t.id !== id),
                regions: s.regions.filter((t) => t.id !== id),
              }));
              if (id === selectedId) setSelectedId(null);
            }}
          />
        }
      />

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <ToolRail tool={tool} onTool={setTool} media={state.media} />

        <main
          className="order-1 flex h-[min(56vh,480px)] min-w-0 shrink-0 flex-col pt-2 md:order-3 md:h-auto md:min-h-0 md:flex-1 md:pt-3"
          aria-label="Canvas"
        >
          <CanvasStage
            source={source}
            assets={photos}
            state={state}
            tool={tool}
            selectedId={selected}
            selectedIds={selectedIds}
            fontsVersion={fontsVersion}
            showEmpty={showEmpty}
            clock={clock}
            getTime={state.media === "video" && video ? getTime : undefined}
            regionDefaults={regionDefaults}
            onSelect={selectLayer}
            onSelectMany={selectMany}
            onPatchMany={patchMany}
            onArrange={arrange}
            onTextChange={(id, patch, key) =>
              update((s) => ({ ...s, texts: s.texts.map((t) => (t.id === id ? { ...t, ...patch } : t)) }), key)
            }
            onStickerChange={(id, patch, key) =>
              update((s) => ({ ...s, stickers: s.stickers.map((t) => (t.id === id ? { ...t, ...patch } : t)) }), key)
            }
            onRegions={(fn, key) => update((s) => ({ ...s, regions: fn(s.regions) }), key)}
            onCropChange={(crop, key) => update((s) => ({ ...s, crop }), key)}
            onPickPhoto={pickPhoto}
            onStartBlank={() => {
              setStartedBlank(true);
              setTool("photo");
            }}
            onDropFile={loadFile}
            onDraw={tool === "draw" ? onDraw : undefined}
            onDropFiles={
              tool === "bulk" ? (list) => void (state.media === "video" ? addBulkClips(list) : addBulkPhotos(list)) : undefined
            }
          />
          {state.media === "photo" && tool !== "bulk" && !showEmpty && (
            <PageStrip
              state={state}
              assets={photos}
              onGo={(i) => {
                setSelectedId(null);
                update((s) => goToPage(s, i));
              }}
              onAdd={(copy) => {
                setSelectedId(null);
                update((s) => addPage(s, copy));
              }}
              onDelete={(i) => {
                setSelectedId(null);
                update((s) => deletePage(s, i));
              }}
              onMove={(i, to) => update((s) => movePage(s, i, to))}
            />
          )}
          {video && state.video && (
            <>
              <VideoBar video={video} clip={state.video} />
              <Timeline
                state={state}
                video={video}
                clip={state.video}
                selectedId={selected}
                onSelect={selectLayer}
                onTiming={(id, timing) =>
                  update(
                    (s) => ({
                      ...s,
                      texts: s.texts.map((t) => (t.id === id ? { ...t, ...timing } : t)),
                      stickers: s.stickers.map((t) => (t.id === id ? { ...t, ...timing } : t)),
                    }),
                    `timing:${id}`,
                  )
                }
              />
            </>
          )}
        </main>

        <aside
          className="order-2 min-h-0 flex-1 overflow-y-auto border-t border-rule bg-sheet md:w-[328px] md:flex-none md:shrink-0 md:border-t-0 md:border-r"
          aria-label={`${TOOLS.find((t) => t.id === tool)?.label} settings`}
        >
          {tool === "photo" && state.media === "video" && (
            <VideoPanel
              state={state}
              update={update}
              video={video}
              onPickVideo={pickPhoto}
              onRemoveVideo={() => {
                video?.pause();
                update((s) => ({ ...s, video: null, crop: null }));
              }}
              musicLibrary={musicLibrary}
              onPickMusic={(t) => void addTrack(t.id, t.name, t.src)}
              onUploadMusic={() => musicFileRef.current?.click()}
              onMusicFromVideo={() => musicVideoRef.current?.click()}
            />
          )}
          {tool === "photo" && state.media === "photo" && (
            <PhotoPanel
              state={state}
              update={update}
              onPickPhoto={pickPhoto}
              onRemovePhoto={() => update((s) => ({ ...s, photoId: null, photoName: null, photoOriginal: null, crop: null }))}
              onRemoveBackground={() => void removeBg()}
              onRefineBackground={() => setRefining({})}
              removingBackground={removingBg}
            />
          )}
          {tool === "photo" && <WatermarkSection />}
          {tool === "draw" && (
            <DrawPanel
              brush={brush}
              onBrush={setBrush}
              editing={state.stickers.some((s) => s.id === selected && s.kind === "drawing")}
              onNewDrawing={() => setSelectedId(null)}
            />
          )}
          {tool === "filters" && <FiltersPanel source={lookSource} state={state} update={update} />}
          {tool === "adjust" && <AdjustPanel source={lookSource} state={state} update={update} />}
          {tool === "crop" && <CropPanel source={source} state={state} update={update} onOrient={setOrientation} />}
          {tool === "text" && (
            <TextPanel
              state={state}
              update={update}
              selectedId={selected}
              onSelect={setSelectedId}
              onAdd={addText}
              textareaRef={textareaRef}
            />
          )}
          {tool === "text" && state.video && <CaptionsSection state={state} update={update} video={video} getFile={() => (state.video ? files.current.get(state.video.id) : undefined)} onSelect={setSelectedId} />}
          {tool === "elements" && (
            <ElementsPanel
              state={state}
              update={update}
              assets={photos}
              selectedId={selected}
              onSelect={setSelectedId}
              onAdd={addSticker}
              onAddCustom={addCustomSticker}
              library={stickers}
              onUpload={() => stickerFileRef.current?.click()}
              onUploadGif={() => gifFileRef.current?.click()}
              onAddLogo={(l) => void addBrandLogo(l)}
              onRemoveBackground={(id) => void removeBg(id)}
              onRefineBackground={(id) => setRefining({ stickerId: id })}
              removingBackground={removingBg}
              onPickFramePhoto={(id) => {
                pendingFrame.current = id;
                frameFileRef.current?.click();
              }}
              onPickCell={(i) => {
                pendingCell.current = i;
                cellFileRef.current?.click();
              }}
            />
          )}
          {tool === "bulk" && state.media === "video" && (
            <BulkReelPanel
              state={state}
              assets={photos}
              clips={bulkClips}
              musicLibrary={musicLibrary}
              variations={bulkVariations}
              onVariations={setBulkVariations}
              separate={bulkReelSeparate}
              onSeparate={(on) => {
                setBulkReelSeparate(on ? state : null);
                if (!on) setBulkClips((list) => list.map((c) => ({ ...c, design: undefined })));
                toast(on ? "Editing clips separately" : "One design for every clip", {
                  description: on ? "Click a clip to edit it on its own." : "Separate edits were cleared.",
                });
              }}
              onFiles={(list) => void addBulkClips(list)}
              onAdd={() => bulkClipRef.current?.click()}
              onRemove={(id) => setBulkClips((list) => list.filter((c) => c.id !== id))}
              onOpen={(c) => void openBulkClip(c)}
              onClear={() => setBulkClips([])}
            />
          )}
          {tool === "bulk" && state.media === "photo" && (
            <BulkPanel
              state={state}
              assets={photos}
              photos={bulkPhotos}
              variations={bulkVariations}
              onVariations={setBulkVariations}
              separate={bulkSeparate}
              onSeparate={(on) => {
                setBulkSeparate(on ? state : null);
                if (!on) setBulkPhotos((list) => list.map((p) => ({ ...p, design: undefined })));
                toast(on ? "Editing photos separately" : "One design for every photo", {
                  description: on ? "Click a photo to edit it on its own." : "Separate edits were cleared.",
                });
              }}
              onFiles={(list) => void addBulkPhotos(list)}
              onAdd={() => bulkFileRef.current?.click()}
              onRemove={(id) => setBulkPhotos((list) => list.filter((p) => p.id !== id))}
              onOpen={openBulkPhoto}
              onClear={() => setBulkPhotos([])}
            />
          )}
          {tool === "settings" && <SettingsPanel />}
          {tool === "blur" && (
            <BlurPanel
              state={state}
              update={update}
              selectedId={selected}
              onSelect={setSelectedId}
              defaults={regionDefaults}
              onDefaults={setRegionDefaults}
            />
          )}
        </aside>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) loadFile(f);
          e.target.value = "";
        }}
      />
      <AlertDialog open={pendingNew !== null} onOpenChange={(open) => !open && setPendingNew(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Start a new {pendingNew === "reel" ? "reel" : "post"}?</AlertDialogTitle>
            <AlertDialogDescription>
              Your current design will be cleared and can&apos;t be brought back. To keep it, use New → Save as file first.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction
             
              onClick={() => pendingNew && startNew(pendingNew)}
            >
              Start new
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <input
        ref={bulkClipRef}
        type="file"
        multiple
        accept={ACCEPT_VIDEO}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const list = Array.from(e.target.files ?? []);
          if (list.length) void addBulkClips(list);
          e.target.value = "";
        }}
      />
      <input
        ref={bulkFileRef}
        type="file"
        multiple
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const list = Array.from(e.target.files ?? []);
          if (list.length) void addBulkPhotos(list);
          e.target.value = "";
        }}
      />
      <input
        ref={frameFileRef}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && pendingFrame.current) loadFramePhoto(f, pendingFrame.current);
          e.target.value = "";
        }}
      />
      <input
        ref={gifFileRef}
        type="file"
        accept="image/gif"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void loadGifFile(f);
          e.target.value = "";
        }}
      />
      <input
        ref={cellFileRef}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) loadCellPhoto(f, pendingCell.current);
          e.target.value = "";
        }}
      />
      <input
        ref={musicVideoRef}
        type="file"
        accept={ACCEPT_VIDEO}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) loadMusicFromVideo(f);
          e.target.value = "";
        }}
      />
      <input
        ref={musicFileRef}
        type="file"
        accept="audio/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) loadMusicFile(f);
          e.target.value = "";
        }}
      />
      <input
        ref={videoFileRef}
        type="file"
        accept={ACCEPT_VIDEO}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void loadVideoFile(f);
          e.target.value = "";
        }}
      />
      <input
        ref={stickerFileRef}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) loadSticker(f);
          e.target.value = "";
        }}
      />
      {refining && refineCut && refineOriginal && (
        <RefineDialog cut={refineCut} original={refineOriginal} onCancel={() => setRefining(null)} onDone={applyRefine} />
      )}
      <input
        ref={designFileRef}
        type="file"
        accept={`${DESIGN_EXT},application/zip`}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        aria-label="Open a design file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void openDesignFile(f);
        }}
      />
    </div>
  );
}

function ToolRail({ tool, onTool, media }: { tool: ToolId; onTool: (t: ToolId) => void; media: "photo" | "video" }) {
  const tr = useT();
  const nav = useRef<HTMLElement>(null);
  // Keep the active tool in view when it changes (not on every render, which would fight scrolling).
  useEffect(() => {
    nav.current?.querySelector("[data-active]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [tool]);
  return (
    <nav
      ref={nav}
      aria-label="Tools"
      className="order-3 flex shrink-0 gap-0.5 overflow-x-auto border-t border-rule bg-sheet px-1.5 py-1 [scrollbar-width:none] md:order-1 md:w-[76px] md:flex-col md:gap-1 md:overflow-x-visible md:overflow-y-auto md:border-t-0 md:border-r md:px-1.5 md:py-2.5"
    >
      {TOOLS.map((tool_) => {
        // In a reel the first tool holds the video instead of a photo.
        const t = media === "video" && tool_.id === "photo" ? { ...tool_, label: "Video", icon: VideoIcon } : tool_;
        const active = t.id === tool;
        const Icon = t.icon;
        return (
          <Tooltip key={t.id}>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  aria-current={active ? "page" : undefined}
                  data-active={active || undefined}
                  onClick={() => onTool(t.id)}
                  className={cn(
                    t.id === "settings" && "md:mt-auto",
                    "tool-button group flex min-w-[58px] flex-1 flex-col items-center gap-1 rounded-lg py-1 text-[11px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-aqua md:flex-none",
                    active ? "text-ink" : "text-ink-soft hover:text-ink",
                  )}
                />
              }
            >
              <span
                className={cn(
                  "grid size-10 place-items-center rounded-xl transition-colors duration-150",
                  active ? "bg-brand-wash text-brand" : "group-hover:bg-tile",
                )}
              >
                <Icon className="size-[22px]" />
              </span>
              <span className={cn("max-w-full px-0.5 text-center leading-tight", active && "font-semibold")}>{tr(t.label)}</span>
            </TooltipTrigger>
            <TooltipContent side="right" className="hidden md:inline-flex">
              {tr(t.label)} <kbd className="font-mono text-[10px] opacity-70">{t.key}</kbd>
            </TooltipContent>
          </Tooltip>
        );
      })}
    </nav>
  );
}

/** One click between light and dark. "Follow the system" lives in Settings. */
function ThemeToggle() {
  const theme = useResolvedTheme();
  const next = theme === "dark" ? "light" : "dark";
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button variant="ghost" size="icon" aria-label={`Switch to ${next} mode`} onClick={() => setThemePref(next)} />
        }
      >
        {theme === "dark" ? <Sun /> : <Moon />}
      </TooltipTrigger>
      <TooltipContent>{theme === "dark" ? "Light mode" : "Dark mode"}</TooltipContent>
    </Tooltip>
  );
}

function TopBar({
  onSaveFile,
  onOpenFile,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  source,
  assets,
  state,
  onSize,
  onHome,
  onNew,
  autosave,
  video,
  frame,
  music,
  getVideoFile,
  layers,
  onApply,
}: {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  source: ReturnType<typeof orientImage> | null;
  assets: Assets;
  state: typeof DEFAULT_STATE;
  onSize: (size: PostSizeId, canvas?: { w: number; h: number }) => void;
  onHome: () => void;
  onNew: (step: StartStep) => void;
  autosave: React.ReactNode;
  video: HTMLVideoElement | undefined;
  frame: HTMLCanvasElement | null;
  music: HTMLAudioElement | undefined;
  getVideoFile: () => Blob | undefined;
  layers: React.ReactNode;
  /** Replace the design, e.g. with a Magic resize result. */
  onApply: (state: typeof DEFAULT_STATE) => void;
  onSaveFile: () => void;
  onOpenFile: () => void;
}) {
  const [magicOpen, setMagicOpen] = useState(false);
  return (
    <header className="app-header flex h-14 shrink-0 items-center gap-1.5 px-2.5 sm:gap-2 md:px-4">
      <button
        type="button"
        onClick={onHome}
        title="Home: start something new"
        className="flex shrink-0 items-center gap-2.5 rounded-lg p-0.5 pr-1.5 outline-none hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white"
      >
        <BrandMark />
        <span className="hidden font-heading text-[15px] font-semibold tracking-[-0.01em] lg:inline">Bubble Studio</span>
      </button>
      <span className="hidden h-5 w-px bg-white/25 sm:block" aria-hidden />
      <SizeMenu
        value={state.size}
        custom={state.custom}
        canvas={state.canvas ?? null}
        options={
          state.media === "video"
            ? ["story", "feed", "landscape", "original"]
            : ["square", "feed", "portrait", "landscape", "story", "original", ...(state.size === "custom" ? (["custom"] as const) : [])]
        }
        reel={state.media === "video"}
        onChange={onSize}
        onCustom={state.media === "photo" ? (dims) => onSize("custom", dims) : undefined}
        onMagic={state.media === "photo" ? () => setMagicOpen(true) : undefined}
      />
      {state.media === "photo" && (
        <MagicResizeDialog
          open={magicOpen}
          onOpenChange={setMagicOpen}
          state={state}
          source={source}
          assets={assets}
          onOpenDesign={onApply}
        />
      )}

      <NewMenu
        onNew={onNew}
        onSaveFile={onSaveFile}
        onOpenFile={onOpenFile}
        onSaveTemplate={() => {
          const name = state.texts.find((t) => t.text.trim())?.text.trim().slice(0, 40) ?? "My template";
          if (saveMyTemplate(state, name)) {
            refreshMyTemplates();
            toast.success("Saved as a template", { description: "Find it under My templates on the start page." });
          } else toast.error("Couldn't save the template", { description: "Browser storage is full." });
        }}
      />
      <div className="hidden sm:block">{autosave}</div>

      <div className="ml-auto flex items-center gap-0.5 sm:gap-1">
        <Tooltip>
          <TooltipTrigger render={<Button variant="ghost" size="icon" aria-label="Undo" disabled={!canUndo} onClick={onUndo} />}>
            <Undo2 />
          </TooltipTrigger>
          <TooltipContent>Undo <kbd className="font-mono text-[10px] opacity-70">Ctrl Z</kbd></TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger render={<Button variant="ghost" size="icon" aria-label="Redo" disabled={!canRedo} onClick={onRedo} />}>
            <Redo2 />
          </TooltipTrigger>
          <TooltipContent>Redo <kbd className="font-mono text-[10px] opacity-70">Ctrl Shift Z</kbd></TooltipContent>
        </Tooltip>
        <span className="mx-1 hidden h-5 w-px bg-white/25 sm:block" aria-hidden />
        <div className="hidden sm:block">
          <ThemeToggle />
        </div>
        {layers}
        <span className="w-1" aria-hidden />
        {state.media === "video" ? (
          <ReelExportButton
            video={video}
            frame={frame}
            music={music}
            assets={assets}
            state={state}
            getVideoFile={getVideoFile}
          />
        ) : (
          <ExportButton source={source} assets={assets} state={state} />
        )}
      </div>
    </header>
  );
}

function ExportButton({
  source,
  assets,
  state,
}: {
  source: ReturnType<typeof orientImage> | null;
  assets: Assets;
  state: typeof DEFAULT_STATE;
}) {
  const [format, setFormat] = useState<"png" | "jpeg">("jpeg");
  const [quality, setQuality] = useState(92);
  const [name, setName] = useState(() => freshName("post"));
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const tr = useT();

  const download = async () => {
    // Ask for the save folder now, while the click still counts as the user's.
    await ensureExportFolder();
    setBusy(true);
    try {
      const blob = await exportPost(source, assets, state, format, quality);
      const base = name.trim().replace(/[\\/:*?"<>|]+/g, "-") || "facebook-post";
      const filename = `${base}.${format === "jpeg" ? "jpg" : "png"}`;
      const where = await saveExport(blob, filename, "photos");
      setName(freshName("post"));
      setOpen(false);
      if (!window.bubbleDesktop) toast.success("Post saved", { description: `${where ?? filename} · ${formatBytes(blob.size)}` });
    } catch (err) {
      toast.error("Export failed", { description: err instanceof Error ? err.message : "Please try again." });
    } finally {
      setBusy(false);
    }
  };

  // Carousel: every page as a numbered image, together in one ZIP (post-1.jpg, post-2.jpg...).
  const pages = pageStates(state);
  const downloadAll = async () => {
    await ensureExportFolder();
    setBusy(true);
    try {
      const base = name.trim().replace(/[\/:*?"<>|]+/g, "-") || "facebook-post";
      const ext = format === "jpeg" ? "jpg" : "png";
      const files: Record<string, Uint8Array> = {};
      for (const [i, page] of pages.entries()) {
        const photo = page.photoId ? assets[page.photoId] : undefined;
        const blob = await exportPost(photo ? orientImage(photo, page.orientation) : null, assets, page, format, quality);
        files[`${base}-${i + 1}.${ext}`] = new Uint8Array(await blob.arrayBuffer());
      }
      const zip = new Blob([zipSync(files, { level: 0 }) as BlobPart], { type: "application/zip" });
      const where = await saveExport(zip, `${base}-carousel.zip`, "photos");
      setName(freshName("post"));
      setOpen(false);
      if (!window.bubbleDesktop) toast.success(`${pages.length} pages saved`, { description: `${where ?? `${base}-carousel.zip`} · ${formatBytes(zip.size)}` });
    } catch (err) {
      toast.error("Export failed", { description: err instanceof Error ? err.message : "Please try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button className="cta h-9 px-3.5" aria-label="Export" />}>
        <Download /> {tr("Export")}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 gap-0 p-0">
        <div className="border-b border-rule px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">{tr("Export post")}</h2>
          <p className="mt-0.5 font-mono text-xs text-ink-soft tabular">
            {exportDims(state).w} × {exportDims(state).h} px · {POST_SIZES[state.size].label.toLowerCase()}
          </p>
        </div>
        <div className="grid gap-4 px-4 py-4">
          <div className="grid gap-2">
            <span className="text-[13px] text-ink-soft">{tr("Format")}</span>
            <ToggleGroup
              variant="outline"
              spacing={0}
              value={[format]}
              onValueChange={(v) => v[0] && setFormat(v[0] as "png" | "jpeg")}
              className="w-full"
            >
              <ToggleGroupItem value="jpeg" className="flex-1">JPG</ToggleGroupItem>
              <ToggleGroupItem value="png" className="flex-1">PNG</ToggleGroupItem>
            </ToggleGroup>
            <p className="text-xs text-pretty text-ink-soft">
              {format === "jpeg"
                ? "Smaller file. Best for photos."
                : "Larger file with no compression. Best for text-heavy posts and logos."}
            </p>
          </div>
          {format === "jpeg" && (
            <RangeField label="Quality" value={quality} min={60} max={100} format={(v) => `${v}%`} onChange={setQuality} />
          )}
          <div className="grid gap-2">
            <label htmlFor="export-name" className="text-[13px] text-ink-soft">{tr("File name")}</label>
            <div className="flex items-center gap-1.5">
              <Input id="export-name" value={name} onChange={(e) => setName(e.target.value)} className="bg-sheet" />
              <span className="font-mono text-xs text-ink-soft">.{format === "jpeg" ? "jpg" : "png"}</span>
            </div>
          </div>
          {pages.length > 1 && (
            <Button onClick={downloadAll} disabled={busy} className="h-9">
              <Download /> {busy ? "Preparing…" : `Download all ${pages.length} pages (ZIP)`}
            </Button>
          )}
          <Button onClick={download} disabled={busy} variant={pages.length > 1 ? "outline" : "default"} className="h-9">
            <Download /> {busy ? "Preparing…" : pages.length > 1 ? `Download page ${(state.page ?? 0) + 1} only` : `Download ${format === "jpeg" ? "JPG" : "PNG"}`}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function ReelExportButton({
  video,
  frame,
  music,
  assets,
  state,
  getVideoFile,
}: {
  video: HTMLVideoElement | undefined;
  frame: HTMLCanvasElement | null;
  music: HTMLAudioElement | undefined;
  assets: Assets;
  state: typeof DEFAULT_STATE;
  /** The original clip file; with it the reel can be encoded frame by frame instead of recorded. */
  getVideoFile: () => Blob | undefined;
}) {
  const fast = useMemo(() => canFastExport(), []);
  const [name, setName] = useState(() => freshName("reel"));
  const [open, setOpen] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const abort = useRef<AbortController | null>(null);
  const format = useMemo(() => (typeof window === "undefined" ? null : reelFormat()), []);
  const clip = state.video;
  const busy = progress !== null;
  const length = clip ? reelLength(clip) : 0;

  const fileBase = () => name.trim().replace(/[\\/:*?"<>|]+/g, "-") || "facebook-reel";
  const save = (blob: Blob, filename: string, kind: ExportKind = "reels") => saveExport(blob, filename, kind);

  const record = async () => {
    if (!video || !frame || !clip) return;
    await ensureExportFolder();
    abort.current = new AbortController();
    const signal = abort.current.signal;
    setProgress(0);
    const realtime = () =>
      exportReel({ video, frame, orientation: state.orientation, assets, state, music, onProgress: setProgress, signal });
    try {
      const file = getVideoFile();
      let result: { blob: Blob; ext: string };
      let note: string | null = null;
      if (fast && file) {
        try {
          const started = performance.now();
          result = await fastExportReel({ file, orientation: state.orientation, assets, state, onProgress: setProgress, signal });
          const seconds = (performance.now() - started) / 1000;
          if (seconds < length) note = (`Exported in ${seconds.toFixed(1)} s, ${Math.max(1, Math.round(length / seconds))}× faster than real time.`);
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") throw err;
          toast("Using real-time recording", { description: err instanceof Error ? err.message : undefined });
          setProgress(0);
          result = await realtime();
        }
      } else {
        result = await realtime();
      }
      const { blob, ext } = result;
      const filename = `${fileBase()}.${ext}`;
      const where = await save(blob, filename);
      setName(freshName("reel"));
      setOpen(false);
      if (!window.bubbleDesktop) toast.success("Reel saved", { description: `${where ?? filename} · ${formatBytes(blob.size)}` });
      if (note) toast(note);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") toast("Export cancelled");
      else toast.error("Export failed", { description: err instanceof Error ? err.message : "Please try again." });
    } finally {
      setProgress(null);
      abort.current = null;
    }
  };

  const saveFrame = async () => {
    const blob = await exportPost(frame, assets, state, "jpeg", 92, video?.currentTime);
    await save(blob, `${fileBase()}-frame.jpg`, "photos");
    toast.success("Frame saved", { description: formatBytes(blob.size) });
  };

  return (
    <Popover open={open} onOpenChange={(o) => !busy && setOpen(o)}>
      <PopoverTrigger render={<Button className="cta h-9 px-3.5" />}>
        <Download /> Export
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 gap-0 p-0">
        <div className="border-b border-rule px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Export reel</h2>
          <p className="mt-0.5 font-mono text-xs text-ink-soft tabular">
            {exportDims(state).w} × {exportDims(state).h} · {formatTime(length)} · {format?.label ?? "video"}
          </p>
        </div>
        {!clip ? (
          <p className="px-4 py-4 text-sm text-pretty text-ink-soft">Add a video first, then come back to export.</p>
        ) : !format ? (
          <p className="px-4 py-4 text-sm text-pretty text-ink-soft">
            This browser can&apos;t record video. Open Bubble Studio in the latest Chrome, Edge or Safari to export reels.
          </p>
        ) : (
          <div className="grid gap-4 px-4 py-4">
            <p className="text-xs text-pretty text-ink-soft">
              {fast
                ? "Fast export: the reel is built frame by frame, usually several times faster than its length. "
                : `Recording plays your clip once in real time, so it takes about ${Math.ceil(length)} seconds. Keep this window open. `}
              {soundSummary(state)}
              {!fast && format.ext === "webm" && " This browser saves WebM; Facebook accepts it."}
            </p>
            <div className="grid gap-2">
              <label htmlFor="reel-name" className="text-[13px] text-ink-soft">File name</label>
              <div className="flex items-center gap-1.5">
                <Input id="reel-name" value={name} disabled={busy} onChange={(e) => setName(e.target.value)} className="bg-sheet" />
                <span className="font-mono text-xs text-ink-soft">.{format.ext}</span>
              </div>
            </div>
            {busy ? (
              <div className="grid gap-2" role="status" aria-live="polite">
                <div className="flex items-baseline justify-between text-[13px]">
                  <span className="text-ink">Recording…</span>
                  <span className="font-mono text-xs text-ink-soft tabular">{Math.round((progress ?? 0) * 100)}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className="h-full bg-brand transition-[width] duration-200" style={{ width: `${(progress ?? 0) * 100}%` }} />
                </div>
                <Button variant="outline" onClick={() => abort.current?.abort()}>
                  Cancel
                </Button>
              </div>
            ) : (
              <div className="grid gap-2">
                <Button onClick={record} className="h-9">
                  <Film /> Export {format.label}
                </Button>
                <Button variant="ghost" size="sm" onClick={saveFrame}>
                  Save this frame as JPG
                </Button>
              </div>
            )}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

type SaveStatus = "idle" | "saving" | "saved" | "error";

/** Largest upload we copy into browser storage; bigger videos would eat the quota. */
const MAX_SAVED_FILE = 500 * 1024 * 1024;

/** The design plus the list of uploaded files it depends on. */
/** A name for the recent-designs card: the top text, else the file, else "Untitled". */
function designName(state: typeof DEFAULT_STATE) {
  const top = [...state.texts].sort((a, b) => b.z - a.z).find((t) => t.text.trim());
  const name = top?.text.trim().replace(/\s+/g, " ") ?? state.photoName ?? state.video?.name;
  if (!name) return state.media === "video" ? "Untitled reel" : "Untitled post";
  return name.length > 40 ? `${name.slice(0, 39)}…` : name;
}

function buildDraft(state: typeof DEFAULT_STATE, id: string): Draft & { id: string } {
  const assets: DraftAsset[] = [];
  const image = (assetId: string) => !assets.some((a) => a.id === assetId) && assets.push({ id: assetId, kind: "image" });
  // Every page of a carousel, so each page's photos are saved too.
  for (const page of pageStates(state)) {
    if (page.photoId) image(page.photoId);
    if (page.photoOriginal) image(page.photoOriginal);
    for (const cell of page.grid?.cells ?? []) if (cell) image(cell);
    for (const s of page.stickers) {
      if ((s.kind === "image" || s.kind === "gif") && !s.value.startsWith("custom:")) image(s.value);
      if (s.kind === "frame" && s.photo && !isSample(s.photo)) image(s.photo);
      if (s.original && !s.original.startsWith("custom:")) image(s.original);
    }
  }
  if (state.video) assets.push({ id: state.video.id, kind: "video", name: state.video.name });
  if (state.music && !state.music.src.startsWith("/")) assets.push({ id: state.music.id, kind: "audio", name: state.music.name });
  return { id, name: designName(state), state, savedAt: Date.now(), thumb: snapshotThumb(), assets };
}

/** A small picture of the post for the "Continue" card. */
function snapshotThumb(): string | null {
  const stage = document.querySelector<HTMLCanvasElement>('canvas[aria-label="Post preview"]');
  if (!stage) return null;
  const w = 240;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = Math.round((stage.height / stage.width) * w);
  c.getContext("2d")?.drawImage(stage, 0, 0, c.width, c.height);
  try {
    return c.toDataURL("image/jpeg", 0.7);
  } catch {
    return null;
  }
}

/** Top-bar switch and status for keeping the last post in this browser. */
function AutosaveMenu({ on, status, onToggle }: { on: boolean; status: SaveStatus; onToggle: (on: boolean) => void }) {
  const label = !on ? "Not saved" : status === "saving" ? "Saving…" : status === "error" ? "Not saved" : "Saved";
  const Icon = !on ? CloudOff : status === "saving" ? LoaderCircle : status === "error" ? CloudAlert : CloudCheck;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            className={cn("gap-1.5 px-2", !(on && status !== "error") && "dim")}
            aria-label={`Auto-save: ${label}`}
          />
        }
      >
        <Icon className={cn(status === "saving" && on && "animate-spin")} />
        <span className="hidden lg:inline">{label}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72 p-1">
        <DropdownMenuCheckboxItem checked={on} onCheckedChange={(v) => onToggle(!!v)} className="items-start py-2">
          <span className="flex flex-col gap-0.5">
            <span className="text-sm font-medium text-ink">Keep my recent designs</span>
            <span className="text-[11px] text-pretty text-ink-soft">
              Saves your 5 latest designs automatically, with their photos and videos, on this computer only. Turning
              it off deletes them.
            </span>
          </span>
        </DropdownMenuCheckboxItem>
        {on && status === "error" && (
          <p className="px-2 pt-1 pb-2 text-[11px] text-pretty text-destructive">
            The last save failed, usually because browser storage is full. Try removing a large video.
          </p>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** "New" in the top bar: start a photo post or a reel without hunting for the way back. */
function NewMenu({
  onNew,
  onSaveTemplate,
  onSaveFile,
  onOpenFile,
}: {
  onNew: (step: StartStep) => void;
  onSaveTemplate: () => void;
  onSaveFile: () => void;
  onOpenFile: () => void;
}) {
  const tr = useT();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="sm" className="gap-1.5 px-2" aria-label="Create new" />}>
        <Plus />
        <span className="hidden md:inline">{tr("New")}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 p-1">
        <DropdownMenuItem onClick={() => onNew("size")} className="gap-3 py-2">
          <ImageIcon className="text-brand" />
          <span className="flex flex-col">
            <span className="text-sm font-medium text-ink">{tr("New photo post")}</span>
            <span className="text-[11px] text-ink-soft">{tr("Choose a size, then add a photo")}</span>
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onSaveTemplate} className="gap-3 py-2">
          <LayoutTemplate className="text-brand" />
          <span className="flex flex-col">
            <span className="text-sm font-medium text-ink">{tr("Save as template")}</span>
            <span className="text-[11px] text-ink-soft">{tr("Reuse this layout from the start page")}</span>
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onNew("reel")} className="gap-3 py-2">
          <Film className="text-brand" />
          <span className="flex flex-col">
            <span className="text-sm font-medium text-ink">{tr("New video reel")}</span>
            <span className="text-[11px] text-ink-soft">9:16 or the video&apos;s own size</span>
          </span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onSaveFile} className="gap-3 py-2">
          <Save className="text-brand" />
          <span className="flex flex-col">
            <span className="text-sm font-medium text-ink">{tr("Save as file")}</span>
            <span className="text-[11px] text-ink-soft">{tr("A .bubble file with its photos and videos")}</span>
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onOpenFile} className="gap-3 py-2">
          <FolderOpen className="text-brand" />
          <span className="flex flex-col">
            <span className="text-sm font-medium text-ink">{tr("Open file")}</span>
            <span className="text-[11px] text-ink-soft">{tr("Continue a design saved as .bubble")}</span>
          </span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function soundSummary(state: typeof DEFAULT_STATE) {
  const original = state.video?.audio && (state.video?.volume ?? 0) > 0;
  const music = state.music?.on && state.music.volume > 0 ? state.music : null;
  if (original && music) return `Sound: the original audio at ${state.video!.volume}% plus ${music.name} at ${music.volume}%.`;
  if (music) return `Sound: ${music.name} at ${music.volume}%, original audio muted.`;
  if (original) return `Sound: the original audio at ${state.video!.volume}%.`;
  return "This reel will be silent.";
}

function SizeMenu({
  value,
  custom,
  canvas,
  onCustom,
  onMagic,
  options,
  reel,
  onChange,
}: {
  value: PostSizeId;
  custom: { w: number; h: number } | null;
  canvas: { w: number; h: number } | null;
  /** Photos: resize the design to a typed width and height. */
  onCustom?: (dims: { w: number; h: number }) => void;
  /** Photos: open Magic resize. */
  onMagic?: () => void;
  options: PostSizeId[];
  reel: boolean;
  onChange: (size: PostSizeId) => void;
}) {
  // In a reel the 9:16 preset reads as "Reel"; "Original size" shows the upload's real pixels.
  const describe = (id: PostSizeId) => {
    const s = POST_SIZES[id];
    if (id === "custom") {
      const c = canvas ?? { w: 1080, h: 1080 };
      return { label: s.label, ratio: `${c.w}×${c.h}`, detail: `${c.w} × ${c.h} · your size`, w: c.w, h: c.h };
    }
    if (id === "original") {
      return {
        label: s.label,
        ratio: custom ? `${custom.w}×${custom.h}` : "Fit",
        detail: custom ? `${custom.w} × ${custom.h} · same as your ${reel ? "video" : "photo"}` : `Matches your ${reel ? "video" : "photo"}`,
        w: custom?.w ?? 4,
        h: custom?.h ?? 3,
      };
    }
    return { label: reel && id === "story" ? "Reel" : s.label, ratio: s.ratio, detail: `${s.ratio} · ${s.w} × ${s.h}`, w: s.w, h: s.h };
  };
  const current = describe(value);
  const [customOpen, setCustomOpen] = useState(false);
  return (
    <>
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="sm" className="gap-1.5 px-2" aria-label={`Post size: ${current.label}`} />}
      >
        {reel && <Film className="dim" />}
        <span className="hidden sm:inline">{current.label}</span>
        <span className="dim font-mono text-xs tabular">{current.ratio}</span>
        <ChevronDown className="dim" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72 p-1">
        {options.map((id) => {
          const s = describe(id);
          return (
            <DropdownMenuItem
              key={id}
              onClick={() => onChange(id)}
              className={cn("gap-3 py-2", id === value && "bg-brand-wash")}
            >
              <span className="grid w-10 shrink-0 place-items-center">
                <SizePreview w={s.w} h={s.h} max={26} dashed={id === "original" && !custom} />
              </span>
              <span className="flex flex-1 flex-col">
                <span className="text-sm font-medium text-ink">{s.label}</span>
                <span className="font-mono text-[11px] text-ink-soft tabular">{s.detail}</span>
              </span>
              {id === value && <Check className="text-brand" />}
            </DropdownMenuItem>
          );
        })}
        {onCustom && (
          <>
            <DropdownMenuSeparator />
            {onMagic && (
              <DropdownMenuItem onClick={onMagic} className="gap-3 py-2">
                <span className="grid w-10 shrink-0 place-items-center text-brand">
                  <Wand2 className="size-4" />
                </span>
                <span className="flex flex-1 flex-col">
                  <span className="text-sm font-medium text-ink">Magic resize…</span>
                  <span className="text-[11px] text-ink-soft">This design at several sizes at once</span>
                </span>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => setCustomOpen(true)} className="gap-3 py-2">
              <span className="grid w-10 shrink-0 place-items-center text-brand">
                <Ruler className="size-4" />
              </span>
              <span className="flex flex-1 flex-col">
                <span className="text-sm font-medium text-ink">Custom size…</span>
                <span className="text-[11px] text-ink-soft">Resize to any width and height</span>
              </span>
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
    {onCustom && (
      <Dialog open={customOpen} onOpenChange={setCustomOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Resize design</DialogTitle>
            <DialogDescription>Text and stickers keep their places; the photo refills the new shape.</DialogDescription>
          </DialogHeader>
          <CustomSizeForm
            initial={canvas ?? { w: current.w, h: current.h }}
            submitLabel="Resize"
            onSubmit={(dims) => {
              onCustom(dims);
              setCustomOpen(false);
            }}
          />
        </DialogContent>
      </Dialog>
    )}
    </>
  );
}

function BrandMark() {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/favicon.png" alt="" width={30} height={30} className="size-[30px] shrink-0 rounded-[8px] ring-1 ring-white/30" />
  );
}

/** A new file name for each export, e.g. "bubble-post-20261108-k3f9", so saves never overwrite. */
function freshName(kind: string) {
  const d = new Date();
  const date = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  return `bubble-${kind}-${date}-${Math.random().toString(36).slice(2, 6)}`;
}

/** The music volume the user last chose (80 by default). */
function lastMusicVolume() {
  try {
    const v = Number(localStorage.getItem("bubble-studio:music-volume"));
    return Number.isFinite(v) && v > 0 && v <= 100 ? v : 80;
  } catch {
    return 80;
  }
}

function formatBytes(n: number) {
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
