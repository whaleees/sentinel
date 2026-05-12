import type { ModelLoadStatus, Verdict } from "../src/types.js";

export const IPC = {
  modelsLoad: "sentinel:models:load",
  modelsStatus: "sentinel:models:status",
  modelsStatusEvent: "sentinel:models:status-event",
  checkLink: "sentinel:check:link",
  checkScreenshot: "sentinel:check:screenshot",
  checkTx: "sentinel:check:tx",
  stubTranscribe: "sentinel:stub:transcribe",
  stubTranslate: "sentinel:stub:translate",
} as const;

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
