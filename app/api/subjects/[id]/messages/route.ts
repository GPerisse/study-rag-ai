import { NextResponse } from "next/server";
import { z } from "zod";
import { ErroDisciplinaNaoEncontrada } from "@/lib/servicos/disciplina-servico";
import {
  limparMensagensDaDisciplina,
  listarMensagensPorDisciplina,
} from "@/lib/servicos/mensagem-chat-servico";

const esquemaIdDisciplina = z
  .string()
  .trim()
  .min(1, "Identificador da disciplina inválido.")
  .max(64, "Identificador da disciplina inválido.");

export async function GET(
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
    const messages = await listarMensagensPorDisciplina(idValidado.data);
    return NextResponse.json({ messages });
  } catch (erro: unknown) {
    if (erro instanceof ErroDisciplinaNaoEncontrada) {
      return NextResponse.json(
        { error: "Disciplina não encontrada." },
        { status: 404 }
      );
    }

    const detalhe = erro instanceof Error ? erro.message : "Erro inesperado";
    console.error(
      "[GET /api/subjects/[id]/messages] Falha ao carregar histórico:",
      detalhe
    );
    return NextResponse.json(
      { error: "Não foi possível carregar o histórico de mensagens." },
      { status: 500 }
    );
  }
}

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
    const deletedCount = await limparMensagensDaDisciplina(idValidado.data);
    return NextResponse.json({ deletedCount });
  } catch (erro: unknown) {
    if (erro instanceof ErroDisciplinaNaoEncontrada) {
      return NextResponse.json(
        { error: "Disciplina não encontrada." },
        { status: 404 }
      );
    }

    const detalhe = erro instanceof Error ? erro.message : "Erro inesperado";
    console.error(
      "[DELETE /api/subjects/[id]/messages] Falha ao limpar histórico:",
      detalhe
    );
    return NextResponse.json(
      { error: "Não foi possível limpar o histórico da conversa." },
      { status: 500 }
    );
  }
}
