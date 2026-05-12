import React, { useEffect, useState } from "react";
import type { ModelLoadStatus } from "../types.js";
import { Loader } from "./components/Loader.js";
import { LinkCheck } from "./tabs/LinkCheck.js";
import { ScreenshotCheck } from "./tabs/ScreenshotCheck.js";
import { TxCheck } from "./tabs/TxCheck.js";

type TabKey = "link" | "shot" | "tx";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "link", label: "Link Check" },
  { key: "shot", label: "Screenshot Check" },
  { key: "tx", label: "Transaction Check" },
];

export function App() {
  const [tab, setTab] = useState<TabKey>("link");
  const [status, setStatus] = useState<Record<string, ModelLoadStatus>>({});
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    const off = window.sentinel.onModelStatus((s) => {
      setStatus((prev) => ({ ...prev, [s.model]: s }));
      if (s.error) setLoadError(s.error);
    });
    window.sentinel.loadModels().then((r) => {
      if (r.ok) setReady(true);
      else setLoadError(r.error);
    });
    return off;
  }, []);

  const loadingLabel = (() => {
    if (loadError) return loadError;
    if (ready) return "All models loaded — ready.";
    const order: Array<ModelLoadStatus["model"]> = ["llm", "embeddings", "ocr"];
    for (const m of order) {
      const s = status[m];
      if (!s || !s.done) {
        const pretty = m === "llm" ? "multimodal LLM (SmolVLM2)" : m === "embeddings" ? "embeddings (EmbeddingGemma)" : "OCR (latin recognizer)";
        return `Downloading ${pretty} (${s ? s.percentage.toFixed(0) : 0}%)…`;
      }
    }
    return "Finalizing…";
  })();

  const currentPercentage = (() => {
    const order: Array<ModelLoadStatus["model"]> = ["llm", "embeddings", "ocr"];
    for (const m of order) {
      const s = status[m];
      if (!s || !s.done) return s?.percentage ?? 0;
    }
    return 100;
  })();

  return (
    <div className="app">
      <div className="header">
        <div className="title">
          <span className="title-dot" />
          Sentinel
          <span className="muted" style={{ marginLeft: 6, fontWeight: 400 }}>on-device scam shield for Solana</span>
        </div>
        <div className="subtitle">{ready ? "● ready" : loadError ? "● error" : "● loading models"}</div>
      </div>

      <div className="tabs">
        {TABS.map((t) => (
          <button
            key={t.key}
            className={`tab ${tab === t.key ? "active" : ""}`}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="tab-content">
        {!ready ? (
          <Loader label={loadingLabel} percentage={currentPercentage} error={loadError ?? undefined} />
        ) : (
          <>
            {tab === "link" && <LinkCheck />}
            {tab === "shot" && <ScreenshotCheck />}
            {tab === "tx" && <TxCheck />}
          </>
        )}
      </div>
    </div>
  );
}
