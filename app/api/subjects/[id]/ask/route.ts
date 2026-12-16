import { NextResponse } from "next/server";
import { z } from "zod";
import { consultarTutorEstudo } from "@/lib/gemini/busca-arquivos";
import {
  TIPOS_MATERIAL_DISCIPLINA,
  type ImagemInlineGemini,
} from "@/lib/gemini/tipos";
import { buscarDisciplinaPorId } from "@/lib/servicos/disciplina-servico";
import {
  registrarPerguntaUsuarioNoBanco,
  registrarRespostaAssistenteNoBanco,
} from "@/lib/servicos/mensagem-chat-servico";
import {
  ErroValidacaoImagem,
  esquemaListaImagensChat,
  TAMANHO_MAXIMO_TOTAL_IMAGENS_BYTES,
  validarEConverterImagemChat,
} from "@/lib/validadores/imagem";

const esquemaIdDisciplina = z
  .string()
  .trim()
  .min(1, "Identificador da disciplina inválido.")
  .max(64, "Identificador da disciplina inválido.");

const LIMITE_MAXIMO_PERGUNTA = 20_000;
const LIMITE_MAXIMO_HISTORICO = 30_000;
const MARGEM_MULTIPART_BYTES = 2 * 1024 * 1024;
const PERGUNTA_PADRAO_COM_IMAGEM =
  "Analise a imagem enviada e explique seu conteúdo com base nos materiais da disciplina.";

const esquemaTurnoHistorico = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(LIMITE_MAXIMO_HISTORICO),
});

const esquemaConsultaTutor = z
  .object({
    question: z
      .string({ error: "Informe a sua pergunta." })
      .trim()
      .max(
        LIMITE_MAXIMO_PERGUNTA,
        "A pergunta deve ter no máximo 20.000 caracteres."
      ),
    materialType: z.enum(TIPOS_MATERIAL_DISCIPLINA).optional(),
    history: z.array(esquemaTurnoHistorico).max(16).optional(),
    truncateFromMessageId: z.string().trim().min(1).max(64).optional(),
    keepMessageCount: z.number().int().min(0).max(5000).optional(),
    images: esquemaListaImagensChat.default([]),
  })
  .superRefine((dados, ctx) => {
    if (dados.images.length === 0 && dados.question.length < 1) {
      ctx.addIssue({
        code: "custom",
        path: ["question"],
        message: "Informe uma pergunta ou anexe pelo menos uma imagem.",
      });
    }
  });

function obterTextoOpcionalForm(
  valor: FormDataEntryValue | null
): string | undefined {
  if (typeof valor !== "string") {
    return undefined;
  }

  const limpo = valor.trim();
  return limpo.length > 0 ? limpo : undefined;
}

async function extrairEntradaRequisicao(request: Request): Promise<unknown> {
  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const campoPergunta = formData.get("question");
    const perguntaBruta =
      typeof campoPergunta === "string" ? campoPergunta : "";
    const tipoMaterialBruto = obterTextoOpcionalForm(
      formData.get("materialType")
    );
    const historicoTexto = obterTextoOpcionalForm(formData.get("history"));
    const truncarId = obterTextoOpcionalForm(
      formData.get("truncateFromMessageId")
    );
    const manterQtdTexto = obterTextoOpcionalForm(
      formData.get("keepMessageCount")
    );
    const manterQtd =
      manterQtdTexto !== undefined ? Number(manterQtdTexto) : undefined;

    let historicoInterpretado: unknown = undefined;
    if (historicoTexto) {
      historicoInterpretado = JSON.parse(historicoTexto);
    }

    const entradasImagens = formData.getAll("images");
    const arquivosImagem =
      entradasImagens.length > 0 ? entradasImagens : formData.getAll("image");

    return {
      question: perguntaBruta,
      materialType: tipoMaterialBruto,
      history: historicoInterpretado,
      truncateFromMessageId: truncarId,
      keepMessageCount: manterQtd,
      images: arquivosImagem,
    };
  }

  const corpoJson: unknown = await request.json();
  if (typeof corpoJson === "object" && corpoJson !== null) {
    return {
      ...(corpoJson as Record<string, unknown>),
      images: [],
    };
  }

  return corpoJson;
}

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

  const contentLengthCabecalho = request.headers.get("content-length");
  if (contentLengthCabecalho) {
    const tamanhoDeclarado = Number.parseInt(contentLengthCabecalho, 10);
    if (
      Number.isFinite(tamanhoDeclarado) &&
      tamanhoDeclarado >
        TAMANHO_MAXIMO_TOTAL_IMAGENS_BYTES + MARGEM_MULTIPART_BYTES
    ) {
      return NextResponse.json(
        {
          error:
            "O tamanho total acumulado das imagens na mensagem não pode ultrapassar 25 MB.",
        },
        { status: 413 }
      );
    }
  }

  let entradaBruta: unknown;
  try {
    entradaBruta = await extrairEntradaRequisicao(request);
  } catch (erro: unknown) {
    const detalhe =
      erro instanceof Error ? erro.message : "Corpo da requisição inválido";
    console.error("[POST /api/subjects/[id]/ask] Entrada inválida:", detalhe);
    return NextResponse.json(
      { error: "Formato de requisição inválido." },
      { status: 400 }
    );
  }

  const corpoValidado = esquemaConsultaTutor.safeParse(entradaBruta);
  if (!corpoValidado.success) {
    const primeiroErro = corpoValidado.error.issues[0]?.message;
    return NextResponse.json(
      { error: primeiroErro ?? "Dados da consulta inválidos." },
      { status: 400 }
    );
  }

  let imagensInline: ImagemInlineGemini[] = [];
  const nomesImagens = corpoValidado.data.images.map(
    (arq, idx) => arq.name?.trim() || `print-${idx + 1}.png`
  );

  if (corpoValidado.data.images.length > 0) {
    try {
      const convertidas = await Promise.all(
        corpoValidado.data.images.map((arquivo) =>
          validarEConverterImagemChat(arquivo)
        )
      );

      imagensInline = convertidas.map((img) => ({
        mimeType: img.mimeType,
        data: img.base64,
      }));
    } catch (erroImagem: unknown) {
      if (erroImagem instanceof ErroValidacaoImagem) {
        return NextResponse.json(
          { error: erroImagem.message },
          { status: 400 }
        );
      }

      const detalhe =
        erroImagem instanceof Error
          ? erroImagem.message
          : "Falha ao ler imagem";
      console.error(
        "[POST /api/subjects/[id]/ask] Erro ao validar imagem:",
        detalhe
      );
      return NextResponse.json(
        { error: "Não foi possível processar as imagens anexadas." },
        { status: 400 }
      );
    }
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

    const perguntaPersistida = await registrarPerguntaUsuarioNoBanco({
      disciplinaId: disciplina.id,
      conteudo: corpoValidado.data.question,
      filtroMaterial: corpoValidado.data.materialType,
      nomesImagens,
      truncarAPartirDeId: corpoValidado.data.truncateFromMessageId,
      manterQuantidadeAnterior: corpoValidado.data.keepMessageCount,
    });

    const filtro = corpoValidado.data.materialType
      ? `tipo="${corpoValidado.data.materialType.toLowerCase()}"`
      : undefined;

    const perguntaFinal =
      corpoValidado.data.question || PERGUNTA_PADRAO_COM_IMAGEM;

    const resposta = await consultarTutorEstudo(
      disciplina.fileSearchStoreName,
      perguntaFinal,
      filtro,
      corpoValidado.data.history,
      request.signal,
      imagensInline.length > 0 ? imagensInline : undefined
    );

    if (request.signal.aborted) {
      return new NextResponse(null, { status: 499 });
    }

    const respostaPersistida = await registrarRespostaAssistenteNoBanco({
      disciplinaId: disciplina.id,
      conteudo: resposta.answer,
      citacoes: resposta.citations,
      filtroMaterial: corpoValidado.data.materialType,
      aposData: perguntaPersistida.dataCriacao,
    });

    return NextResponse.json({
      answer: resposta.answer,
      citations: resposta.citations,
      userMessage: perguntaPersistida.dto,
      assistantMessage: respostaPersistida,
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
