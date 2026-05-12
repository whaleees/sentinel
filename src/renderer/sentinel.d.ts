import type { Verdict, ModelLoadStatus } from "../types.js";

export interface SentinelApi {
  loadModels: () => Promise<{ ok: true } | { ok: false; error: string }>;
  onModelStatus: (cb: (s: ModelLoadStatus) => void) => () => void;
  checkLink: (url: string) => Promise<Verdict>;
  checkScreenshot: (image: { name: string; bytes: ArrayBuffer }) => Promise<Verdict>;
  checkTx: (payload: string) => Promise<Verdict>;
  stubTranscribe: () => Promise<{ ok: boolean; text?: string; error?: string }>;
  stubTranslate: () => Promise<{ ok: boolean; text?: string; error?: string }>;
}

declare global {
  interface Window {
    sentinel: SentinelApi;
  }
}

export {};
