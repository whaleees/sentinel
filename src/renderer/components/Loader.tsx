import React from "react";

interface Props {
  label: string;
  percentage?: number;
  error?: string;
}

export function Loader({ label, percentage, error }: Props) {
  return (
    <div className="loader">
      <div className={`status-line ${error ? "err" : ""}`}>{error ? `Error: ${error}` : label}</div>
      {typeof percentage === "number" && !error && (
        <div className="loader-bar">
          <div className="loader-bar-fill" style={{ width: `${Math.min(100, Math.max(0, percentage))}%` }} />
        </div>
      )}
    </div>
  );
}
