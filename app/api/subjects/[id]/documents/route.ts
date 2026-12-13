import { NextResponse } from "next/server";
import { z } from "zod";
import { TIPOS_MATERIAL_DISCIPLINA } from "@/lib/gemini/tipos";
import { ErroDisciplinaNaoEncontrada } from "@/lib/servicos/disciplina-servico";
import {
  enviarDocumentosDaDisciplina,
  listarDocumentosPorDisciplina,
} from "@/lib/servicos/documento-servico";
import {
  esquemaArquivoPdf,
  possuiAssinaturaPdfValida,
} from "@/lib/validadores/pdf";

const esquemaIdDisciplina = z
  .string()
  .trim()
  .min(1, "Identificador da disciplina inválido.")
  .max(64, "Identificador da disciplina inválido.");

const esquemaUploadDocumentos = z.object({
  files: z
    .array(esquemaArquivoPdf)
    .min(1, "Selecione pelo menos um arquivo PDF.")
    .max(10, "Envie no máximo 10 arquivos PDF por vez."),
  materialType: z.enum(TIPOS_MATERIAL_DISCIPLINA, {
    error:
      "Selecione um tipo de material válido (Slide, Lista, Prova ou Resumo).",
  }),
});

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
    const documents = await listarDocumentosPorDisciplina(idValidado.data);
    return NextResponse.json({ documents });
  } catch (erro: unknown) {
    if (erro instanceof ErroDisciplinaNaoEncontrada) {
      return NextResponse.json(
        { error: "Disciplina não encontrada." },
        { status: 404 }
      );
    }

    const detalhe = erro instanceof Error ? erro.message : "Erro inesperado";
    console.error(
      "[GET /api/subjects/[id]/documents] Falha ao listar materiais:",
      detalhe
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

  const idValidado = esquemaIdDisciplina.safeParse(id);
  if (!idValidado.success) {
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
  } catch (erro: unknown) {
    const detalhe =
      erro instanceof Error ? erro.message : "FormData malformado";
    console.error(
      "[POST /api/subjects/[id]/documents] Erro no formData:",
      detalhe
    );
    return NextResponse.json(
      { error: "Não foi possível ler os arquivos enviados." },
      { status: 400 }
    );
  }

  const arquivosLista = formData.getAll("files");
  const entradas =
    arquivosLista.length > 0 ? arquivosLista : formData.getAll("file");

  const validacao = esquemaUploadDocumentos.safeParse({
    files: entradas,
    materialType: formData.get("materialType"),
  });

  if (!validacao.success) {
    const primeiroErro = validacao.error.issues[0]?.message;
    return NextResponse.json(
      { error: primeiroErro ?? "Dados de upload inválidos." },
      { status: 400 }
    );
  }

  try {
    for (const arquivo of validacao.data.files) {
      const assinaturaValida = await possuiAssinaturaPdfValida(arquivo);
      if (!assinaturaValida) {
        return NextResponse.json(
          {
            error: `O conteúdo do arquivo "${arquivo.name}" não corresponde a um PDF válido.`,
          },
          { status: 400 }
        );
      }
    }

    const documents = await enviarDocumentosDaDisciplina({
      disciplinaId: idValidado.data,
      arquivos: validacao.data.files,
      tipoMaterial: validacao.data.materialType,
    });

    return NextResponse.json({ documents }, { status: 201 });
  } catch (erro: unknown) {
    if (erro instanceof ErroDisciplinaNaoEncontrada) {
      return NextResponse.json(
        { error: "Disciplina não encontrada." },
        { status: 404 }
      );
    }

    const detalhe = erro instanceof Error ? erro.message : "Erro inesperado";
    console.error(
      "[POST /api/subjects/[id]/documents] Falha ao indexar PDFs:",
      detalhe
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
