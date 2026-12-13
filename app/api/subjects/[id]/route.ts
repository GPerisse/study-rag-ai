import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ErroDisciplinaNaoEncontrada,
  excluirDisciplina,
} from "@/lib/servicos/disciplina-servico";

const esquemaIdDisciplina = z
  .string()
  .trim()
  .min(1, "Identificador da disciplina inválido.")
  .max(64, "Identificador da disciplina inválido.");

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await params;

  const idValidado = esquemaIdDisciplina.safeParse(id);
  if (!idValidado.success) {
    return NextResponse.json(
      { error: "Identificador da disciplina inválido." },
      { status: 400 }
    );
  }

  try {
    await excluirDisciplina(idValidado.data);
    return NextResponse.json({ deleted: true });
  } catch (erro: unknown) {
    if (erro instanceof ErroDisciplinaNaoEncontrada) {
      return NextResponse.json(
        { error: "Disciplina não encontrada." },
        { status: 404 }
      );
    }

    const detalhe = erro instanceof Error ? erro.message : "Erro inesperado";
    console.error("[DELETE /api/subjects/[id]] Falha ao excluir:", detalhe);
    return NextResponse.json(
      { error: "Não foi possível excluir a disciplina." },
      { status: 500 }
    );
  }
}
