import type {
  GroundingMetadata,
  Operation,
  UploadToFileSearchStoreResponse,
} from "@google/genai";
import { getGeminiClient } from "./client";
import type {
  StudyAssistantResponse,
  StudyCitation,
  StudyDocumentMetadata,
  UploadDocumentResult,
} from "./types";

export type StudyModel =
  | "gemini-3.5-flash-lite"
  | "gemini-3.5-flash"
  | "gemini-3.5-pro";

export const DEFAULT_STUDY_MODEL: StudyModel = "gemini-3.5-flash-lite";
const POLL_INTERVAL_MS = 2500;
const UPLOAD_TIMEOUT_MS = 120_000;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractPagesFromText(text?: string): number[] {
  if (!text) {
    return [];
  }

  const matches = text.matchAll(/---\s*PAGE\s+(\d+)\s*---/gi);
  const pages: number[] = [];

  for (const match of matches) {
    const parsed = Number.parseInt(match[1], 10);
    if (Number.isInteger(parsed) && parsed > 0) {
      pages.push(parsed);
    }
  }

  return pages;
}

function cleanExcerpt(text?: string): string | undefined {
  if (!text) {
    return undefined;
  }

  const normalized = text
    .replace(/---\s*PAGE\s+\d+\s*---/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) {
    return undefined;
  }

  return normalized.length > 240
    ? `${normalized.slice(0, 237)}...`
    : normalized;
}

function extractCitations(groundingMetadata?: GroundingMetadata): StudyCitation[] {
  const chunks = groundingMetadata?.groundingChunks;
  if (!chunks?.length) {
    return [];
  }

  const citationsByTitle = new Map<
    string,
    { pages: Set<number>; excerpt?: string }
  >();

  for (const [index, chunk] of chunks.entries()) {
    const context = chunk.retrievedContext;
    if (!context) {
      continue;
    }

    const title = context.title?.trim() || `Fonte ${index + 1}`;
    const existing = citationsByTitle.get(title) ?? { pages: new Set<number>() };

    if (
      typeof context.pageNumber === "number" &&
      Number.isInteger(context.pageNumber) &&
      context.pageNumber > 0
    ) {
      existing.pages.add(context.pageNumber);
    }

    const span = context.ragChunk?.pageSpan;
    if (span?.firstPage && span.firstPage > 0) {
      const endPage =
        span.lastPage && span.lastPage >= span.firstPage
          ? span.lastPage
          : span.firstPage;
      for (let page = span.firstPage; page <= endPage; page += 1) {
        existing.pages.add(page);
      }
    }

    for (const page of extractPagesFromText(context.text)) {
      existing.pages.add(page);
    }

    if (!existing.excerpt) {
      existing.excerpt = cleanExcerpt(context.text);
    }

    citationsByTitle.set(title, existing);
  }

  return Array.from(citationsByTitle.entries()).map(([title, data]) => ({
    title,
    pages: Array.from(data.pages).sort((a, b) => a - b),
    excerpt: data.excerpt,
  }));
}

export async function createStudyStore(displayName: string): Promise<string> {
  const ai = getGeminiClient();
  const store = await ai.fileSearchStores.create({
    config: { displayName: displayName.trim() },
  });

  if (!store.name) {
    throw new Error("A API do Gemini não retornou o identificador do FileSearchStore.");
  }

  return store.name;
}

export async function deleteStudyStore(storeName: string): Promise<void> {
  const ai = getGeminiClient();
  await ai.fileSearchStores.delete({
    name: storeName,
    config: { force: true },
  });
}

export async function uploadDocumentToStore(
  storeName: string,
  file: File,
  metadata: StudyDocumentMetadata
): Promise<UploadDocumentResult> {
  const ai = getGeminiClient();

  let currentOperation: Operation<UploadToFileSearchStoreResponse> =
    await ai.fileSearchStores.uploadToFileSearchStore({
      fileSearchStoreName: storeName,
      file,
      config: {
        displayName: file.name,
        mimeType: file.type || "application/pdf",
        customMetadata: [
          { key: "tipo", stringValue: metadata.tipo },
          { key: "disciplina", stringValue: metadata.disciplina },
        ],
      },
    });

  const startedAt = Date.now();

  while (!currentOperation.done) {
    if (Date.now() - startedAt >= UPLOAD_TIMEOUT_MS) {
      throw new Error("Tempo limite excedido ao indexar o documento no FileSearchStore.");
    }

    await delay(POLL_INTERVAL_MS);
    currentOperation = await ai.operations.get({ operation: currentOperation });
  }

  if (currentOperation.error) {
    throw new Error("Falha ao processar e indexar o documento no FileSearchStore.");
  }

  return {
    storeName,
    documentName: currentOperation.response?.documentName,
    operationName: currentOperation.name,
    done: true,
  };
}

export async function askStudyAssistant(
  storeName: string,
  question: string,
  filter?: string
): Promise<StudyAssistantResponse> {
  const ai = getGeminiClient();
  const trimmedFilter = filter?.trim();

  const response = await ai.models.generateContent({
    model: DEFAULT_STUDY_MODEL,
    contents: question,
    config: {
      systemInstruction:
        "És um assistente académico rigoroso. Responde em português com base nos materiais fornecidos pelo File Search. Se a informação não constar nos documentos, indica isso claramente sem inventar factos.",
      tools: [
        {
          fileSearch: {
            fileSearchStoreNames: [storeName],
            ...(trimmedFilter ? { metadataFilter: trimmedFilter } : {}),
          },
        },
      ],
    },
  });

  const answer =
    response.text?.trim() ||
    "Não foi possível gerar uma resposta a partir do material indexado.";
  const groundingMetadata = response.candidates?.[0]?.groundingMetadata;

  return {
    answer,
    citations: extractCitations(groundingMetadata),
  };
}
