import { completion } from "@qvac/sdk";
import { z } from "zod";
import type { CorpusMatch, RiskLevel, Verdict } from "../types.js";

export const SENTINEL_SYSTEM_PROMPT = `You are Sentinel, an on-device security analyst for Solana wallet users.
You analyze messages, screenshots, URLs, and transaction summaries for scam
and phishing indicators. You are conservative: when in doubt, flag as
"suspicious", not "safe". You are not a financial advisor and you never
recommend any token or action other than "do not proceed" or "verify with
the official source".

You always reply with a single JSON object matching this schema, no prose
before or after, no markdown fences:

{
  "risk": "safe" | "suspicious" | "dangerous",
  "confidence": <number 0..1>,
  "summary": <string, one sentence>,
  "reasons": [<string>, ...]   // 2 to 5 entries
}`;

const VerdictJsonSchema = z.object({
  risk: z.enum(["safe", "suspicious", "dangerous"]),
  confidence: z.number().min(0).max(1),
  summary: z.string().min(1),
  reasons: z.array(z.string().min(1)).min(1).max(8),
});

export interface AnalyzeInput {
  llmModelId: string;
  text: string;
  imagePath?: string;
  ragHits: CorpusMatch[];
  context?: string;
}

export async function analyze(input: AnalyzeInput): Promise<Omit<Verdict, "matchedCorpus" | "capabilitiesUsed">> {
  const { llmModelId, text, imagePath, ragHits, context } = input;

  const ragBlock =
    ragHits.length > 0
      ? `\n\nSimilar known scams retrieved from the local corpus (higher score = closer match):\n` +
        ragHits
          .map((h, i) => `  ${i + 1}. (score=${h.score.toFixed(2)}) ${h.text}`)
          .join("\n")
      : `\n\nNo close matches found in the local scam corpus.`;

  const ctxBlock = context ? `\n\nAdditional context:\n${context}` : "";

  const userMsg = `Analyze the following for scam, phishing, or social-engineering indicators targeting a Solana wallet user.

Content under review:
"""
${text || "(no text — analyze the attached image only)"}
"""${ctxBlock}${ragBlock}

Reply ONLY with the JSON object specified by your system instructions.`;

  const history: Array<{
    role: "system" | "user";
    content: string;
    attachments?: Array<{ path: string }>;
  }> = [
    { role: "system", content: SENTINEL_SYSTEM_PROMPT },
    {
      role: "user",
      content: userMsg,
      ...(imagePath ? { attachments: [{ path: imagePath }] } : {}),
    },
  ];

  const run = completion({
    modelId: llmModelId,
    history,
    stream: true,
  });

  let raw = "";
  for await (const event of run.events) {
    if (event.type === "contentDelta") raw += event.text;
  }
  const final = await run.final;
  if (!raw) raw = final.contentText ?? final.raw?.fullText ?? "";

  return parseVerdictJson(raw, ragHits);
}

function parseVerdictJson(
  raw: string,
  ragHits: CorpusMatch[],
): Omit<Verdict, "matchedCorpus" | "capabilitiesUsed"> {
  const cleaned = stripFences(raw).trim();
  let parsed: unknown;
  const jsonStart = cleaned.indexOf("{");
  const jsonEnd = cleaned.lastIndexOf("}");
  const candidate = jsonStart >= 0 && jsonEnd > jsonStart ? cleaned.slice(jsonStart, jsonEnd + 1) : cleaned;
  try {
    parsed = JSON.parse(candidate);
  } catch {
    return fallback(ragHits, "Model output could not be parsed as JSON.");
  }
  const result = VerdictJsonSchema.safeParse(parsed);
  if (!result.success) {
    return fallback(ragHits, "Model output did not match the verdict schema.");
  }
  return {
    risk: result.data.risk as RiskLevel,
    confidence: result.data.confidence,
    summary: result.data.summary,
    reasons: result.data.reasons,
  };
}

function stripFences(s: string): string {
  return s.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "");
}

function fallback(
  ragHits: CorpusMatch[],
  note: string,
): Omit<Verdict, "matchedCorpus" | "capabilitiesUsed"> {
  const elevated = ragHits.some((h) => h.score >= 0.7);
  return {
    risk: elevated ? "suspicious" : "safe",
    confidence: 0.4,
    summary: elevated
      ? "Sentinel could not parse the model's reply, but the local scam corpus has near matches — treat as suspicious."
      : "Sentinel could not parse the model's reply and the local corpus shows no close match.",
    reasons: [
      note,
      ragHits.length > 0
        ? `Top corpus score: ${Math.max(...ragHits.map((h) => h.score)).toFixed(2)}`
        : "No corpus matches above threshold.",
    ],
  };
}
