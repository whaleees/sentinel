import React, { useState } from "react";
import type { Verdict } from "../../types.js";
import { VerdictView } from "../components/VerdictView.js";

export function TxCheck() {
  const [payload, setPayload] = useState("");
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const run = async () => {
    if (!payload.trim()) return;
    setBusy(true);
    setErr(null);
    setVerdict(null);
    try {
      const v = await window.sentinel.checkTx(payload.trim());
      setVerdict(v);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <p className="muted">Paste a base64-encoded Solana transaction (the exact bytes your wallet would sign). Sentinel decodes System Program and SPL Token instructions, flags unlimited approvals before the LLM even sees it, then asks the local model to explain the rest.</p>
      <textarea
        className="textarea"
        placeholder="Paste serialized transaction (base64)…"
        value={payload}
        onChange={(e) => setPayload(e.target.value)}
        disabled={busy}
      />
      <div className="row">
        <button className="btn" onClick={run} disabled={busy || !payload.trim()}>
          {busy ? "Analyzing…" : "Check transaction"}
        </button>
      </div>
      {err && <div className="error">{err}</div>}
      {verdict && <VerdictView verdict={verdict} />}
    </div>
  );
}
