import React, { useState } from "react";
import type { Verdict } from "../../types.js";
import { VerdictView } from "../components/VerdictView.js";

export function LinkCheck() {
  const [url, setUrl] = useState("");
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const run = async () => {
    if (!url.trim()) return;
    setBusy(true);
    setErr(null);
    setVerdict(null);
    try {
      const v = await window.sentinel.checkLink(url.trim());
      setVerdict(v);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <p className="muted">Paste a suspicious link below. Sentinel will fetch the page locally, run RAG against the on-device scam corpus, and ask the local LLM for a verdict.</p>
      <input
        className="input"
        placeholder="https://claim-phantom.app/..."
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && run()}
        disabled={busy}
      />
      <div className="row">
        <button className="btn" onClick={run} disabled={busy || !url.trim()}>
          {busy ? "Analyzing…" : "Check link"}
        </button>
        <span className="muted">All analysis runs locally via @qvac/sdk.</span>
      </div>
      {err && <div className="error">{err}</div>}
      {verdict && <VerdictView verdict={verdict} />}
    </div>
  );
}
