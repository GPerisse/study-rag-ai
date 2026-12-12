import { NextResponse } from "next/server";
import { z } from "zod";
import {
  askStudyAssistant,
  createStudyStore,
  uploadDocumentToStore,
} from "@/lib/gemini/file-search";
import { MATERIAL_TYPES } from "@/lib/gemini/types";

const MAX_PDF_SIZE_BYTES = 15 * 1024 * 1024;
const PDF_HEADER_SIGNATURE = "%PDF-";

const pocRagSchema = z.object({
  file: z
    .instanceof(File, { message: "Envie um ficheiro PDF válido." })
    .refine((file) => file.size > 0, {
      message: "O ficheiro PDF enviado está vazio.",
    })
    .refine((file) => file.size <= MAX_PDF_SIZE_BYTES, {
      message: "O ficheiro PDF excede o tamanho máximo permitido de 15MB.",
    })
    .refine((file) => file.type === "application/pdf", {
      message: "Tipo de ficheiro inválido. Apenas application/pdf é permitido.",
    }),
  disciplina: z
    .string({ error: "Informe o nome da disciplina." })
    .trim()
    .min(2, "O nome da disciplina deve ter pelo menos 2 caracteres.")
    .max(120, "O nome da disciplina deve ter no máximo 120 caracteres."),
  tipo: z.enum(MATERIAL_TYPES, {
    error: "O tipo do material deve ser slide, lista ou prova.",
  }),
  question: z
    .string({ error: "Informe a pergunta do estudante." })
    .trim()
    .min(3, "A pergunta deve ter pelo menos 3 caracteres.")
    .max(2000, "A pergunta deve ter no máximo 2000 caracteres."),
  storeName: z
    .string()
    .trim()
    .regex(
      /^fileSearchStores\/[a-zA-Z0-9_-]+$/,
      "Identificador de store inválido."
    )
    .optional(),
});

async function hasValidPdfSignature(file: File): Promise<boolean> {
  const headerBytes = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  const header = new TextDecoder("ascii").decode(headerBytes);
  return header === PDF_HEADER_SIGNATURE;
}

function getOptionalString(value: FormDataEntryValue | null): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export async function POST(request: Request): Promise<NextResponse> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("multipart/form-data")) {
    return NextResponse.json(
      { error: "Formato inválido. Utilize multipart/form-data." },
      { status: 415 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "FormData inválido";
    console.error("[poc-rag] Erro ao ler multipart/form-data:", message);
    return NextResponse.json(
      { error: "Não foi possível processar os dados enviados no formulário." },
      { status: 400 }
    );
  }

  const parsed = pocRagSchema.safeParse({
    file: formData.get("file"),
    disciplina: formData.get("disciplina"),
    tipo: formData.get("tipo"),
    question: formData.get("question"),
    storeName: getOptionalString(formData.get("storeName")),
  });

  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message;
    return NextResponse.json(
      { error: firstIssue ?? "Dados de entrada inválidos." },
      { status: 400 }
    );
  }

  const { file, disciplina, tipo, question, storeName: existingStoreName } =
    parsed.data;

  try {
    const isPdf = await hasValidPdfSignature(file);
    if (!isPdf) {
      return NextResponse.json(
        { error: "O conteúdo do ficheiro não corresponde a um PDF válido." },
        { status: 400 }
      );
    }

    const activeStoreName =
      existingStoreName ??
      (await createStudyStore(`poc-${disciplina.toLowerCase().slice(0, 32)}-${Date.now()}`));

    await uploadDocumentToStore(activeStoreName, file, {
      disciplina,
      tipo,
    });

    const result = await askStudyAssistant(activeStoreName, question);

    return NextResponse.json({
      answer: result.answer,
      citations: result.citations,
      storeName: activeStoreName,
    });
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : "Erro inesperado";
    console.error("[poc-rag] Falha ao processar consulta RAG:", detail);

    return NextResponse.json(
      {
        error:
          "Não foi possível concluir a análise do material neste momento. Verifique a configuração do servidor e tente novamente.",
      },
      { status: 500 }
    );
  }
}
