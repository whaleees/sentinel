import type { Capability, Verdict } from "../types.js";
import { getCachedModels } from "./models.js";
import { runOcr } from "./ocr.js";
import { searchCorpus } from "./rag.js";
import { analyze } from "./llm.js";
import { decodeTransaction } from "./tx-decode.js";

function requireModels() {
  const m = getCachedModels();
  if (!m) {
    throw new Error("Models not loaded yet. Call loadAllModels first.");
  }
  return m;
}

export async function checkLink(url: string, fetchedText?: string): Promise<Verdict> {
  const models = requireModels();
  const surface = (fetchedText ?? "").trim();
  const ragQuery = `${url}\n${surface}`.slice(0, 1500);
  const ragHits = await searchCorpus(models.embeddings, ragQuery, 5);

  const verdictCore = await analyze({
    llmModelId: models.llm,
    text: `URL: ${url}\n\nVisible page content (if fetched):\n${surface || "(not fetched)"}`,
    ragHits,
    context: "The user pasted this URL into Sentinel before clicking. Evaluate the domain, any visible content, and similarity to known drainer/lure patterns.",
  });

  const capabilitiesUsed: Capability[] = ["rag", "llm"];
  return { ...verdictCore, matchedCorpus: ragHits, capabilitiesUsed };
}

export async function checkScreenshot(imagePath: string): Promise<Verdict> {
  const models = requireModels();
  const ocrText = await runOcr(models.ocr, imagePath);

  const ragHits = ocrText
    ? await searchCorpus(models.embeddings, ocrText, 5)
    : [];

  const verdictCore = await analyze({
    llmModelId: models.llm,
    text: ocrText,
    imagePath,
    ragHits,
    context: "This is OCR-extracted text from a screenshot the user received (likely a DM, email, popup, or social-media post). Look for impersonation, urgency, lure phrases, and seed-phrase requests.",
  });

  const capabilitiesUsed: Capability[] = ["ocr", "rag", "llm"];
  return { ...verdictCore, matchedCorpus: ragHits, capabilitiesUsed };
}

export async function checkTransaction(payload: string): Promise<Verdict> {
  const models = requireModels();

  let decoded;
  try {
    decoded = decodeTransaction(payload);
  } catch (err) {
    return {
      risk: "suspicious",
      confidence: 0.5,
      summary: "Sentinel could not parse this transaction payload.",
      reasons: [
        `Decode error: ${(err as Error).message}`,
        "Do not sign a transaction whose contents you cannot read.",
      ],
      matchedCorpus: [],
      capabilitiesUsed: ["tx-decode"],
    };
  }

  if (decoded.hasDangerous) {
    const reasons = decoded.steps
      .filter((s) => s.isDangerous)
      .map((s) => s.dangerReason ?? `${s.kind} flagged by static analysis.`);
    return {
      risk: "dangerous",
      confidence: 0.92,
      summary: "This transaction contains an instruction matching a known drainer pattern. Do not sign.",
      reasons: [
        ...reasons,
        ...decoded.steps.map((s, i) => `Step ${i + 1}: ${s.summary}`),
      ],
      matchedCorpus: [],
      capabilitiesUsed: ["tx-decode", "llm"],
    };
  }

  const humanSteps = decoded.steps
    .map((s, i) => `${i + 1}. [${s.program} / ${s.kind}] ${s.summary}`)
    .join("\n");

  const verdictCore = await analyze({
    llmModelId: models.llm,
    text:
      `Decoded Solana transaction steps:\n${humanSteps}\n\n` +
      `Payer: ${decoded.payer}\nProgram IDs touched: ${decoded.programIds.join(", ")}`,
    ragHits: [],
    context: "Evaluate whether this set of Solana instructions matches a benign user action (a transfer the user initiated) or a drainer pattern (unlimited approvals, authority transfers, hidden bundled approvals).",
  });

  return {
    ...verdictCore,
    matchedCorpus: [],
    capabilitiesUsed: ["tx-decode", "llm"],
  };
}
