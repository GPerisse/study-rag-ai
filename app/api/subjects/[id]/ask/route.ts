import { NextResponse } from "next/server";
import { z } from "zod";
import { consultarTutorEstudo } from "@/lib/gemini/busca-arquivos";
import { TIPOS_MATERIAL_DISCIPLINA } from "@/lib/gemini/tipos";
import { buscarDisciplinaPorId } from "@/lib/servicos/disciplina-servico";

const esquemaIdDisciplina = z
  .string()
  .trim()
  .min(1, "Identificador da disciplina inválido.")
  .max(64, "Identificador da disciplina inválido.");

const LIMITE_MAXIMO_PERGUNTA = 20_000;
const LIMITE_MAXIMO_HISTORICO = 30_000;

const esquemaTurnoHistorico = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(LIMITE_MAXIMO_HISTORICO),
});

const esquemaConsultaTutor = z.object({
  question: z
    .string({ error: "Informe a sua pergunta." })
    .trim()
    .min(2, "A pergunta deve ter pelo menos 2 caracteres.")
    .max(
      LIMITE_MAXIMO_PERGUNTA,
      "A pergunta deve ter no máximo 20.000 caracteres."
    ),
  materialType: z.enum(TIPOS_MATERIAL_DISCIPLINA).optional(),
  history: z.array(esquemaTurnoHistorico).max(16).optional(),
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
    console.error("[POST /api/subjects/[id]/ask] Corpo inválido:", detalhe);
    return NextResponse.json(
      { error: "Formato de requisição inválido." },
      { status: 400 }
    );
  }

  const corpoValidado = esquemaConsultaTutor.safeParse(corpoBruto);
  if (!corpoValidado.success) {
    const primeiroErro = corpoValidado.error.issues[0]?.message;
    return NextResponse.json(
      { error: primeiroErro ?? "Pergunta inválida." },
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
            "Adicione pelo menos um PDF à disciplina antes de conversar com o tutor.",
        },
        { status: 400 }
      );
    }

    const filtro = corpoValidado.data.materialType
      ? `tipo="${corpoValidado.data.materialType.toLowerCase()}"`
      : undefined;

    const resposta = await consultarTutorEstudo(
      disciplina.fileSearchStoreName,
      corpoValidado.data.question,
      filtro,
      corpoValidado.data.history,
      request.signal
    );

    return NextResponse.json({
      answer: resposta.answer,
      citations: resposta.citations,
    });
  } catch (erro: unknown) {
    const requisicaoCancelada =
      request.signal.aborted ||
      (erro instanceof DOMException && erro.name === "AbortError") ||
      (erro instanceof Error && erro.name === "AbortError");

    if (requisicaoCancelada) {
      return new NextResponse(null, { status: 499 });
    }

    const detalhe = erro instanceof Error ? erro.message : "Erro inesperado";
    console.error("[POST /api/subjects/[id]/ask] Falha na consulta:", detalhe);
    return NextResponse.json(
      {
        error:
          "Não foi possível obter resposta do tutor neste momento. Tente novamente.",
      },
      { status: 500 }
    );
  }
}
