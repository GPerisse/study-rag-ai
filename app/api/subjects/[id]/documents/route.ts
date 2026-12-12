import { NextResponse } from "next/server";
import { z } from "zod";
import { SUBJECT_MATERIAL_TYPES } from "@/lib/gemini/types";
import {
  listDocumentsBySubject,
  uploadDocumentsForSubject,
} from "@/lib/services/document-service";
import { SubjectNotFoundError } from "@/lib/services/subject-service";
import { hasValidPdfSignature, pdfFileSchema } from "@/lib/validators/pdf";

const subjectIdSchema = z
  .string()
  .trim()
  .min(1, "Identificador da disciplina inválido.")
  .max(64, "Identificador da disciplina inválido.");

const uploadDocumentsSchema = z.object({
  files: z
    .array(pdfFileSchema)
    .min(1, "Selecione pelo menos um arquivo PDF.")
    .max(10, "Envie no máximo 10 arquivos PDF por vez."),
  materialType: z.enum(SUBJECT_MATERIAL_TYPES, {
    error: "Selecione um tipo de material válido (Slide, Lista, Prova ou Resumo).",
  }),
});

export async function GET(
  _request: Request,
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

  try {
    const documents = await listDocumentsBySubject(parsedId.data);
    return NextResponse.json({ documents });
  } catch (error: unknown) {
    if (error instanceof SubjectNotFoundError) {
      return NextResponse.json(
        { error: "Disciplina não encontrada." },
        { status: 404 }
      );
    }

    const detail = error instanceof Error ? error.message : "Erro inesperado";
    console.error(
      "[GET /api/subjects/[id]/documents] Falha ao listar materiais:",
      detail
    );
    return NextResponse.json(
      { error: "Não foi possível carregar os materiais da disciplina." },
      { status: 500 }
    );
  }
}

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
    const detail =
      error instanceof Error ? error.message : "FormData malformado";
    console.error(
      "[POST /api/subjects/[id]/documents] Erro no formData:",
      detail
    );
    return NextResponse.json(
      { error: "Não foi possível ler os arquivos enviados." },
      { status: 400 }
    );
  }

  const rawFiles = formData.getAll("files");
  const entries = rawFiles.length > 0 ? rawFiles : formData.getAll("file");

  const parsed = uploadDocumentsSchema.safeParse({
    files: entries,
    materialType: formData.get("materialType"),
  });

  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message;
    return NextResponse.json(
      { error: firstIssue ?? "Dados de upload inválidos." },
      { status: 400 }
    );
  }

  try {
    for (const file of parsed.data.files) {
      const validSignature = await hasValidPdfSignature(file);
      if (!validSignature) {
        return NextResponse.json(
          {
            error: `O conteúdo do arquivo "${file.name}" não corresponde a um PDF válido.`,
          },
          { status: 400 }
        );
      }
    }

    const documents = await uploadDocumentsForSubject({
      subjectId: parsedId.data,
      files: parsed.data.files,
      materialType: parsed.data.materialType,
    });

    return NextResponse.json({ documents }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof SubjectNotFoundError) {
      return NextResponse.json(
        { error: "Disciplina não encontrada." },
        { status: 404 }
      );
    }

    const detail = error instanceof Error ? error.message : "Erro inesperado";
    console.error(
      "[POST /api/subjects/[id]/documents] Falha ao indexar PDFs:",
      detail
    );
    return NextResponse.json(
      {
        error:
          "Não foi possível indexar os PDFs na disciplina neste momento. Tente novamente.",
      },
      { status: 500 }
    );
  }
}
