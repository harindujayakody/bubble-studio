"use client";

import type { Word } from "./captions";

/**
 * Automatic captions, on this device: Whisper base (MIT, by OpenAI), exported for ONNX with word
 * timings, run with transformers.js (Apache-2.0) on the app's own ONNX Runtime. The model (about
 * 77 MB) downloads from Hugging Face the first time and is cached by the browser; the sound never
 * leaves the device.
 */
export type CaptionLanguage = "english" | "spanish";
export const CAPTION_LANGUAGES: { id: CaptionLanguage; label: string }[] = [
  { id: "english", label: "English" },
  { id: "spanish", label: "Español" },
];

const MODEL = "onnx-community/whisper-base_timestamped";
// Pinned, so a later change to the model on Hugging Face can't change the app's behaviour.
const REVISION = "608c49e61301901684bc36cac8f74b95ff6b5a8e";

type Chunk = { text: string; timestamp: [number, number | null] };
type Recognizer = (audio: Float32Array, options: object) => Promise<{ chunks?: Chunk[] }>;
let recognizer: Promise<Recognizer> | null = null;

/** Load Whisper once: from the browser's saved copy, or downloaded (`onProgress` gets the share done, 0..1) the first time. */
function load(onProgress: (fraction: number) => void) {
  recognizer ??= (async () => {
    const t = await import("@huggingface/transformers");
    t.env.allowLocalModels = false;
    // transformers.js points ONNX Runtime at a CDN; use the copy bundled with the app instead
    // (the background remover shares it). One thread: the app isn't cross-origin isolated.
    const wasm = t.env.backends.onnx.wasm!;
    wasm.wasmPaths = undefined;
    wasm.numThreads = 1;
    // Some of transformers.js's checks ask for the model's "main" files instead of the pinned
    // version, which would need the network; answer them from the saved pinned copy.
    if (typeof caches !== "undefined") {
      const store = await caches.open("transformers-cache");
      t.env.useCustomCache = true;
      t.env.customCache = {
        match: async (key: string | Request) => {
          const url = typeof key === "string" ? key : key.url;
          return (await store.match(url)) ?? store.match(url.replace("/resolve/main/", `/resolve/${REVISION}/`));
        },
        put: (key: string | Request, response: Response) => store.put(key, response),
      };
    }
    const options = { revision: REVISION, dtype: { encoder_model: "q8", decoder_model_merged: "q8" }, device: "wasm" } as const;
    let asr;
    try {
      // Saved from an earlier time: load it without the network, so it also works offline.
      asr = await t.pipeline("automatic-speech-recognition", MODEL, { ...options, local_files_only: true });
    } catch {
      const files = new Map<string, { loaded: number; total: number }>();
      asr = await t.pipeline("automatic-speech-recognition", MODEL, {
        ...options,
        progress_callback: (p: { status: string; file?: string; loaded?: number; total?: number }) => {
          if (p.status !== "progress" || !p.file || !p.total) return;
          files.set(p.file, { loaded: p.loaded ?? 0, total: p.total });
          let loaded = 0;
          let total = 0;
          for (const f of files.values()) {
            loaded += f.loaded;
            total += f.total;
          }
          onProgress(loaded / total);
        },
      });
      // Ask the browser to keep it rather than clear it when space runs low.
      void navigator.storage?.persist?.().catch(() => {});
    }
    return asr as unknown as Recognizer;
  })().catch((err) => {
    recognizer = null;
    throw err;
  });
  return recognizer;
}

/** Spoken words with their times (seconds from the start of `audio`). */
export async function transcribe(audio: Float32Array, language: CaptionLanguage, onDownload: (fraction: number) => void): Promise<Word[]> {
  const asr = await load(onDownload);
  const out = await asr(audio, { language, task: "transcribe", return_timestamps: "word", chunk_length_s: 30, stride_length_s: 5 });
  return (out.chunks ?? []).map((c) => ({ text: c.text, start: c.timestamp[0], end: c.timestamp[1] ?? c.timestamp[0] + 0.3 }));
}
