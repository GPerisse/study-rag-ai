import { NextResponse } from "next/server";
import { z } from "zod";
import { gerarSimuladoDisciplina } from "@/lib/gemini/simulado";
import { NIVEIS_DIFICULDADE_SIMULADO } from "@/lib/gemini/tipos";
import { buscarDisciplinaPorId } from "@/lib/servicos/disciplina-servico";

const esquemaIdDisciplina = z
  .string()
  .trim()
  .min(1, "Identificador da disciplina inválido.")
  .max(64, "Identificador da disciplina inválido.");

const esquemaGerarSimulado = z.object({
  count: z.union([z.literal(3), z.literal(5), z.literal(10)], {
    error: "A quantidade de questões deve ser 3, 5 ou 10.",
  }),
  difficulty: z
    .enum(NIVEIS_DIFICULDADE_SIMULADO, {
      error: "Nível de dificuldade inválido.",
    })
    .default("medio"),
  focus: z
    .string()
    .trim()
    .max(200, "O foco do simulado deve ter no máximo 200 caracteres.")
    .optional(),
});

export async function POST(
  request: Request,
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

  let corpoBruto: unknown;
  try {
    corpoBruto = await request.json();
  } catch (erro: unknown) {
    const detalhe = erro instanceof Error ? erro.message : "JSON inválido";
    console.error("[POST /api/subjects/[id]/quiz] Corpo inválido:", detalhe);
    return NextResponse.json(
      { error: "Formato de requisição inválido." },
      { status: 400 }
    );
  }

  const validacao = esquemaGerarSimulado.safeParse(corpoBruto);
  if (!validacao.success) {
    const primeiroErro = validacao.error.issues[0]?.message;
    return NextResponse.json(
      { error: primeiroErro ?? "Parâmetros do simulado inválidos." },
      { status: 400 }
    );
  }

  try {
    const disciplina = await buscarDisciplinaPorId(idValidado.data);
    if (!disciplina) {
      return NextResponse.json(
        { error: "Disciplina não encontrada." },
        { status: 404 }
      );
    }

    if (disciplina.documentCount === 0) {
      return NextResponse.json(
        {
          error:
            "Indexe pelo menos um PDF na disciplina antes de gerar um simulado.",
        },
        { status: 400 }
      );
    }

    const questions = await gerarSimuladoDisciplina({
      storeName: disciplina.fileSearchStoreName,
      nomeDisciplina: disciplina.name,
      quantidade: validacao.data.count,
      dificuldade: validacao.data.difficulty,
      foco: validacao.data.focus || undefined,
    });

    return NextResponse.json({ questions });
  } catch (erro: unknown) {
    const motivoReal =
      erro instanceof Error
        ? `${erro.name}: ${erro.message}`
        : String(erro);
    console.error(
      `[POST /api/subjects/${idValidado.data}/quiz] Falha ao elaborar simulado (count=${validacao.data.count}, difficulty=${validacao.data.difficulty}, focus="${validacao.data.focus ?? ""}"):`,
      motivoReal
    );

    return NextResponse.json(
      {
        error:
          "Não foi possível elaborar o simulado a partir dos materiais neste momento. Tente novamente.",
      },
      { status: 500 }
    );
  }
}
