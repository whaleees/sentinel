import React, { useState } from "react";
import type { Verdict } from "../../types.js";
import { VerdictView } from "../components/VerdictView.js";

export function ScreenshotCheck() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const pick = (f: File | null) => {
    setVerdict(null);
    setErr(null);
    setFile(f);
    if (f) {
      const reader = new FileReader();
      reader.onload = () => setPreview(reader.result as string);
      reader.readAsDataURL(f);
    } else {
      setPreview(null);
    }
  };

  const run = async () => {
    if (!file) return;
    setBusy(true);
    setErr(null);
    setVerdict(null);
    try {
      const bytes = await file.arrayBuffer();
      const v = await window.sentinel.checkScreenshot({ name: file.name, bytes });
      setVerdict(v);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <p className="muted">Drop a screenshot of a DM, popup, or social-media post. Sentinel will run on-device OCR, embed-search the scam corpus, and ask the local multimodal LLM for a verdict.</p>
      <label
        className={`dropzone ${dragging ? "dragging" : ""} ${file ? "has-file" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          pick(e.dataTransfer.files[0] ?? null);
        }}
      >
        {file ? (
          <>
            <div>{file.name} ({Math.round(file.size / 1024)} KB)</div>
            {preview && <img src={preview} className="thumb" alt="preview" />}
          </>
        ) : (
          <>
            <div>Drop an image here, or click to pick a file</div>
            <div className="muted" style={{ marginTop: 6 }}>PNG / JPG, on-device only</div>
          </>
        )}
        <input
          type="file"
          accept="image/*"
          style={{ display: "none" }}
          onChange={(e) => pick(e.target.files?.[0] ?? null)}
        />
      </label>
      <div className="row">
        <button className="btn" onClick={run} disabled={busy || !file}>
          {busy ? "Analyzing…" : "Check screenshot"}
        </button>
        {file && (
          <button className="btn" onClick={() => pick(null)} disabled={busy} style={{ background: "var(--panel-2)", color: "var(--text)" }}>
            Clear
          </button>
        )}
      </div>
      {err && <div className="error">{err}</div>}
      {verdict && <VerdictView verdict={verdict} />}
    </div>
  );
}
