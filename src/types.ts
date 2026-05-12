export type RiskLevel = "safe" | "suspicious" | "dangerous";

export type Capability = "ocr" | "llm" | "rag" | "tx-decode" | "translate" | "stt";

export interface CorpusMatch {
  text: string;
  score: number;
  source: string;
}

export interface Verdict {
  risk: RiskLevel;
  confidence: number;
  summary: string;
  reasons: string[];
  matchedCorpus: CorpusMatch[];
  capabilitiesUsed: Capability[];
}

export interface ScamEntry {
  id: string;
  kind: "drainer-domain" | "lure-phrase" | "impersonation-handle" | "fake-popup";
  text: string;
  source: string;
  severity: RiskLevel;
}

export interface ModelLoadStatus {
  model: "llm" | "ocr" | "embeddings";
  percentage: number;
  done: boolean;
  error?: string;
}

export interface DecodedInstruction {
  program: string;
  kind: string;
  summary: string;
  details: Record<string, string | number | boolean>;
  isDangerous?: boolean;
  dangerReason?: string;
}
