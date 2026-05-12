import { contextBridge, ipcRenderer } from "electron";
import { IPC, type SentinelApi } from "./ipc.js";
import type { ModelLoadStatus } from "../src/types.js";

const api: SentinelApi = {
  loadModels: () => ipcRenderer.invoke(IPC.modelsLoad),
  onModelStatus: (cb) => {
    const listener = (_e: unknown, s: ModelLoadStatus) => cb(s);
    ipcRenderer.on(IPC.modelsStatusEvent, listener);
    return () => ipcRenderer.removeListener(IPC.modelsStatusEvent, listener);
  },
  checkLink: (url) => ipcRenderer.invoke(IPC.checkLink, url),
  checkScreenshot: (image) => ipcRenderer.invoke(IPC.checkScreenshot, image),
  checkTx: (payload) => ipcRenderer.invoke(IPC.checkTx, payload),
  stubTranscribe: () => ipcRenderer.invoke(IPC.stubTranscribe),
  stubTranslate: () => ipcRenderer.invoke(IPC.stubTranslate),
};

contextBridge.exposeInMainWorld("sentinel", api);
