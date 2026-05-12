import {
  loadModel,
  unloadModel,
  SMOLVLM2_500M_MULTIMODAL_Q8_0,
  MMPROJ_SMOLVLM2_500M_MULTIMODAL_Q8_0,
  EMBEDDINGGEMMA_300M_Q4_0,
  OCR_LATIN_RECOGNIZER_1,
} from "@qvac/sdk";

export interface ModelIds {
  llm: string;
  embeddings: string;
  ocr: string;
}

export type LoadProgressKind = "llm" | "embeddings" | "ocr";
export type LoadProgressCb = (kind: LoadProgressKind, percentage: number) => void;

let cached: ModelIds | null = null;

export async function loadAllModels(onProgress: LoadProgressCb): Promise<ModelIds> {
  if (cached) return cached;

  const llm = await loadModel({
    modelSrc: SMOLVLM2_500M_MULTIMODAL_Q8_0,
    modelType: "llm",
    modelConfig: {
      ctx_size: 4096,
      projectionModelSrc: MMPROJ_SMOLVLM2_500M_MULTIMODAL_Q8_0,
    },
    onProgress: (p) => onProgress("llm", p.percentage),
  });
  onProgress("llm", 100);

  const embeddings = await loadModel({
    modelSrc: EMBEDDINGGEMMA_300M_Q4_0,
    modelType: "embeddings",
    onProgress: (p) => onProgress("embeddings", p.percentage),
  });
  onProgress("embeddings", 100);

  const ocrId = await loadModel({
    modelSrc: OCR_LATIN_RECOGNIZER_1,
    modelType: "ocr",
    modelConfig: {
      langList: ["en"],
      useGPU: true,
      timeout: 30000,
      magRatio: 1.5,
      defaultRotationAngles: [90, 180, 270],
      contrastRetry: false,
      lowConfidenceThreshold: 0.5,
      recognizerBatchSize: 1,
    },
    onProgress: (p) => onProgress("ocr", p.percentage),
  });
  onProgress("ocr", 100);

  cached = { llm, embeddings, ocr: ocrId };
  return cached;
}

export async function unloadAll(): Promise<void> {
  if (!cached) return;
  const ids = cached;
  cached = null;
  await Promise.allSettled([
    unloadModel({ modelId: ids.llm }),
    unloadModel({ modelId: ids.embeddings }),
    unloadModel({ modelId: ids.ocr }),
  ]);
}

export function getCachedModels(): ModelIds | null {
  return cached;
}
