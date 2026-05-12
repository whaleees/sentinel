import { ragIngest, ragSearch, ragListWorkspaces, ragCloseWorkspace } from "@qvac/sdk";
import type { CorpusMatch, ScamEntry } from "../types.js";
import seedScams from "../corpus/seed-scams.json" with { type: "json" };

const WORKSPACE = "sentinel-scams";
const MATCH_THRESHOLD = 0.55;

let bootstrapped = false;

export async function bootstrapCorpus(embeddingModelId: string): Promise<void> {
  if (bootstrapped) return;
  const workspaces = await ragListWorkspaces();
  if (workspaces.some((w) => w.name === WORKSPACE)) {
    bootstrapped = true;
    return;
  }

  const entries = seedScams as ScamEntry[];
  const docs = entries.map(
    (s) => `[${s.kind}] ${s.text} (source: ${s.source})`,
  );

  await ragIngest({
    modelId: embeddingModelId,
    workspace: WORKSPACE,
    documents: docs,
    chunk: false,
  });

  bootstrapped = true;
}

export async function searchCorpus(
  embeddingModelId: string,
  query: string,
  topK = 5,
): Promise<CorpusMatch[]> {
  if (!query.trim()) return [];
  const hits = await ragSearch({
    modelId: embeddingModelId,
    workspace: WORKSPACE,
    query,
    topK,
  });
  return hits
    .filter((h) => (h.score ?? 0) >= MATCH_THRESHOLD)
    .map((h) => ({
      text: h.content,
      score: h.score ?? 0,
      source: extractSource(h.content),
    }));
}

function extractSource(content: string): string {
  const m = content.match(/\(source: ([^)]+)\)$/);
  return m ? m[1] : "sentinel-corpus";
}

export async function closeCorpus(): Promise<void> {
  if (!bootstrapped) return;
  await ragCloseWorkspace({ workspace: WORKSPACE }).catch(() => {});
  bootstrapped = false;
}
