import React from "react";
import type { Verdict } from "../../types.js";

const RISK_LABEL: Record<Verdict["risk"], string> = {
  safe: "✓ Safe",
  suspicious: "⚠ Suspicious",
  dangerous: "✕ Dangerous",
};

export function VerdictView({ verdict }: { verdict: Verdict }) {
  return (
    <div className="verdict">
      <div className={`verdict-banner ${verdict.risk}`}>
        <span>{RISK_LABEL[verdict.risk]}</span>
        <span className="verdict-confidence">confidence {(verdict.confidence * 100).toFixed(0)}%</span>
      </div>

      <div className="verdict-body">
        <div className="verdict-summary">{verdict.summary}</div>

        <div className="verdict-section-title">Why</div>
        <ul className="verdict-reasons">
          {verdict.reasons.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>

        {verdict.matchedCorpus.length > 0 && (
          <>
            <div className="verdict-section-title">Matched known scams</div>
            <div className="matches">
              {verdict.matchedCorpus.map((m, i) => (
                <div className="match" key={i}>
                  <span className="match-score">{m.score.toFixed(2)}</span>
                  {m.text}
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="verdict-footer">
        <span className="muted" style={{ marginRight: 8 }}>capabilities</span>
        {verdict.capabilitiesUsed.map((c) => (
          <span key={c} className="cap">{c}</span>
        ))}
      </div>
    </div>
  );
}
