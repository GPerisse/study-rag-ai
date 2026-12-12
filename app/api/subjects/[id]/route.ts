import { NextResponse } from "next/server";
import { z } from "zod";
import {
  removeSubject,
  SubjectNotFoundError,
} from "@/lib/services/subject-service";

const subjectIdSchema = z
  .string()
  .trim()
  .min(1, "Identificador da disciplina inválido.")
  .max(64, "Identificador da disciplina inválido.");

export async function DELETE(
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
    await removeSubject(parsedId.data);
    return NextResponse.json({ deleted: true });
  } catch (error: unknown) {
    if (error instanceof SubjectNotFoundError) {
      return NextResponse.json(
        { error: "Disciplina não encontrada." },
        { status: 404 }
      );
    }

    const detail = error instanceof Error ? error.message : "Erro inesperado";
    console.error("[DELETE /api/subjects/[id]] Falha ao excluir:", detail);
    return NextResponse.json(
      { error: "Não foi possível excluir a disciplina." },
      { status: 500 }
    );
  }
}
