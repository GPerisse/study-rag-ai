import { NextResponse } from "next/server";
import { z } from "zod";
import {
  consultarTutorEstudo,
  criarRepositorioEstudo,
  enviarDocumentoParaRepositorio,
} from "@/lib/gemini/busca-arquivos";
import { TIPOS_MATERIAL_POC } from "@/lib/gemini/tipos";
import {
  esquemaArquivoPdf,
  possuiAssinaturaPdfValida,
} from "@/lib/validadores/pdf";

const esquemaPocRag = z.object({
  file: esquemaArquivoPdf,
  disciplina: z
    .string({ error: "Informe o nome da disciplina." })
    .trim()
    .min(2, "O nome da disciplina deve ter pelo menos 2 caracteres.")
    .max(120, "O nome da disciplina deve ter no máximo 120 caracteres."),
  tipo: z.enum(TIPOS_MATERIAL_POC, {
    error: "O tipo do material deve ser slide, lista, prova ou resumo.",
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

function obterTextoOpcional(
  valor: FormDataEntryValue | null
): string | undefined {
  if (typeof valor !== "string") {
    return undefined;
  }

  const limpo = valor.trim();
  return limpo.length > 0 ? limpo : undefined;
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
  } catch (erro: unknown) {
    const detalhe = erro instanceof Error ? erro.message : "FormData inválido";
    console.error("[poc-rag] Erro ao ler multipart/form-data:", detalhe);
    return NextResponse.json(
      { error: "Não foi possível processar os dados enviados no formulário." },
      { status: 400 }
    );
  }

  const validacao = esquemaPocRag.safeParse({
    file: formData.get("file"),
    disciplina: formData.get("disciplina"),
    tipo: formData.get("tipo"),
    question: formData.get("question"),
    storeName: obterTextoOpcional(formData.get("storeName")),
  });

  if (!validacao.success) {
    const primeiroErro = validacao.error.issues[0]?.message;
    return NextResponse.json(
      { error: primeiroErro ?? "Dados de entrada inválidos." },
      { status: 400 }
    );
  }

  const {
    file,
    disciplina,
    tipo,
    question,
    storeName: storeExistente,
  } = validacao.data;

  try {
    const assinaturaValida = await possuiAssinaturaPdfValida(file);
    if (!assinaturaValida) {
      return NextResponse.json(
        { error: "O conteúdo do arquivo não corresponde a um PDF válido." },
        { status: 400 }
      );
    }

    const storeAtivo =
      storeExistente ??
      (await criarRepositorioEstudo(
        `poc-${disciplina.toLowerCase().slice(0, 32)}-${Date.now()}`
      ));

    await enviarDocumentoParaRepositorio(storeAtivo, file, {
      disciplina,
      tipo,
    });

    const resultado = await consultarTutorEstudo(storeAtivo, question);

    return NextResponse.json({
      answer: resultado.answer,
      citations: resultado.citations,
      storeName: storeAtivo,
    });
  } catch (erro: unknown) {
    const detalhe = erro instanceof Error ? erro.message : "Erro inesperado";
    console.error("[poc-rag] Falha ao processar consulta RAG:", detalhe);

    return NextResponse.json(
      {
        error:
          "Não foi possível concluir a análise do material neste momento. Verifique a configuração do servidor e tente novamente.",
      },
      { status: 500 }
    );
  }
}
