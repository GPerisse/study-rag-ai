import { NextResponse } from "next/server";
import { z } from "zod";
import { askStudyAssistant } from "@/lib/gemini/file-search";
import { SUBJECT_MATERIAL_TYPES } from "@/lib/gemini/types";
import { getSubjectById } from "@/lib/services/subject-service";

const subjectIdSchema = z
  .string()
  .trim()
  .min(1, "Identificador da disciplina inválido.")
  .max(64, "Identificador da disciplina inválido.");

const askSubjectSchema = z.object({
  question: z
    .string({ error: "Informe a sua pergunta." })
    .trim()
    .min(3, "A pergunta deve ter pelo menos 3 caracteres.")
    .max(2000, "A pergunta deve ter no máximo 2000 caracteres."),
  materialType: z.enum(SUBJECT_MATERIAL_TYPES).optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await params;

  const parsedId = subjectIdSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json(
      { error: "Identificador da disciplina inválido." },
      { status: 400 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : "JSON inválido";
    console.error("[POST /api/subjects/[id]/ask] Corpo inválido:", detail);
    return NextResponse.json(
      { error: "Formato de requisição inválido." },
      { status: 400 }
    );
  }

  const parsedBody = askSubjectSchema.safeParse(rawBody);
  if (!parsedBody.success) {
    const firstIssue = parsedBody.error.issues[0]?.message;
    return NextResponse.json(
      { error: firstIssue ?? "Pergunta inválida." },
      { status: 400 }
    );
  }

  try {
    const subject = await getSubjectById(parsedId.data);
    if (!subject) {
      return NextResponse.json(
        { error: "Disciplina não encontrada." },
        { status: 404 }
      );
    }

    if (subject.documentCount === 0) {
      return NextResponse.json(
        {
          error:
            "Adicione pelo menos um PDF à disciplina antes de realizar uma consulta.",
        },
        { status: 400 }
      );
    }

    const filter = parsedBody.data.materialType
      ? `tipo="${parsedBody.data.materialType.toLowerCase()}"`
      : undefined;

    const response = await askStudyAssistant(
      subject.fileSearchStoreName,
      parsedBody.data.question,
      filter
    );

    return NextResponse.json({
      answer: response.answer,
      citations: response.citations,
    });
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : "Erro inesperado";
    console.error("[POST /api/subjects/[id]/ask] Falha na consulta:", detail);
    return NextResponse.json(
      {
        error:
          "Não foi possível consultar o assistente de estudo neste momento.",
      },
      { status: 500 }
    );
  }
}
