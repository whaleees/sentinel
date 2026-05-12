import { ocr } from "@qvac/sdk";

export async function runOcr(modelId: string, image: string | Buffer): Promise<string> {
  const { blocks } = ocr({
    modelId,
    image: image as never,
    options: { paragraph: false },
  });
  const result = await blocks;
  return result.map((b) => b.text).join("\n").trim();
}
