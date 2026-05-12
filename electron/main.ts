import { app, BrowserWindow, ipcMain, net } from "electron";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { writeFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";

import { IPC } from "./ipc.js";
import { loadAllModels, unloadAll, getCachedModels } from "../src/core/models.js";
import { bootstrapCorpus, closeCorpus } from "../src/core/rag.js";
import { checkLink, checkScreenshot, checkTransaction } from "../src/core/pipeline.js";
import type { ModelLoadStatus, Verdict } from "../src/types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

let mainWindow: BrowserWindow | null = null;
let modelsReady = false;
let modelsLoading: Promise<void> | null = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 780,
    backgroundColor: "#0b0d12",
    title: "Sentinel",
    webPreferences: {
      preload: join(__dirname, "../preload/preload.mjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
    mainWindow.webContents.openDevTools({ mode: "detach" });
  } else {
    mainWindow.loadFile(join(__dirname, "../renderer/index.html"));
  }
}

function emitStatus(s: ModelLoadStatus) {
  mainWindow?.webContents.send(IPC.modelsStatusEvent, s);
}

async function ensureModels(): Promise<void> {
  if (modelsReady) return;
  if (modelsLoading) return modelsLoading;
  modelsLoading = (async () => {
    await loadAllModels((kind, percentage) => {
      emitStatus({ model: kind, percentage, done: percentage >= 100 });
    });
    const m = getCachedModels()!;
    await bootstrapCorpus(m.embeddings);
    modelsReady = true;
  })();
  try {
    await modelsLoading;
  } finally {
    modelsLoading = null;
  }
}

ipcMain.handle(IPC.modelsLoad, async () => {
  try {
    await ensureModels();
    return { ok: true as const };
  } catch (err) {
    const message = (err as Error).message ?? String(err);
    emitStatus({ model: "llm", percentage: 0, done: false, error: message });
    return { ok: false as const, error: message };
  }
});

ipcMain.handle(IPC.checkLink, async (_e, url: string): Promise<Verdict> => {
  await ensureModels();
  const fetched = await tryFetchUrl(url).catch(() => "");
  return checkLink(url, fetched);
});

ipcMain.handle(IPC.checkScreenshot, async (_e, image: { name: string; bytes: ArrayBuffer }): Promise<Verdict> => {
  await ensureModels();
  const dir = await mkdtemp(join(tmpdir(), "sentinel-shot-"));
  const ext = image.name.split(".").pop() || "png";
  const path = join(dir, `shot.${ext}`);
  await writeFile(path, Buffer.from(image.bytes));
  return checkScreenshot(path);
});

ipcMain.handle(IPC.checkTx, async (_e, payload: string): Promise<Verdict> => {
  await ensureModels();
  return checkTransaction(payload);
});

ipcMain.handle(IPC.stubTranscribe, async () => {
  return {
    ok: true,
    text: "[stub] Parakeet/Whisper transcription is wired into the SDK. v1.5 will surface this UI; for v1 we ship as a roadmap item, since shipping it half-wired would weaken the demo.",
  };
});

ipcMain.handle(IPC.stubTranslate, async () => {
  return {
    ok: true,
    text: "[stub] NMT translation is wired into the SDK. v1.5 will surface this UI for non-English scam corpora; for v1 we ship as a roadmap item.",
  };
});

async function tryFetchUrl(url: string, timeoutMs = 8000): Promise<string> {
  return new Promise((resolve, reject) => {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      reject(new Error("Invalid URL"));
      return;
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      reject(new Error("Only http(s) URLs are supported"));
      return;
    }

    const request = net.request({ url, redirect: "follow" });
    const timeout = setTimeout(() => {
      request.abort();
      reject(new Error("Fetch timed out"));
    }, timeoutMs);
    let body = "";
    request.on("response", (response) => {
      response.on("data", (chunk) => {
        body += chunk.toString("utf-8");
        if (body.length > 200_000) {
          request.abort();
        }
      });
      response.on("end", () => {
        clearTimeout(timeout);
        resolve(stripHtml(body).slice(0, 8000));
      });
      response.on("error", (err: Error) => {
        clearTimeout(timeout);
        reject(err);
      });
    });
    request.on("error", (err) => {
      clearTimeout(timeout);
      reject(err);
    });
    request.end();
  });
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", async (event) => {
  if (!modelsReady && !modelsLoading) return;
  event.preventDefault();
  try {
    await closeCorpus();
    await unloadAll();
  } finally {
    modelsReady = false;
    app.exit(0);
  }
});
