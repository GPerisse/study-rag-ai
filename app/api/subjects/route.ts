import { connection, NextResponse } from "next/server";
import { z } from "zod";
import {
  criarDisciplina,
  listarDisciplinas,
} from "@/lib/servicos/disciplina-servico";

const esquemaCriarDisciplina = z.object({
  name: z
    .string({ error: "Informe o nome da disciplina." })
    .trim()
    .min(2, "O nome da disciplina deve ter pelo menos 2 caracteres.")
    .max(120, "O nome da disciplina deve ter no máximo 120 caracteres."),
  code: z
    .string()
    .trim()
    .max(24, "O código da disciplina deve ter no máximo 24 caracteres.")
    .optional(),
});

export async function GET(): Promise<NextResponse> {
  await connection();

  try {
    const subjects = await listarDisciplinas();
    return NextResponse.json({ subjects });
  } catch (erro: unknown) {
    const detalhe = erro instanceof Error ? erro.message : "Erro inesperado";
    console.error("[GET /api/subjects] Falha ao listar disciplinas:", detalhe);
    return NextResponse.json(
      { error: "Não foi possível carregar as disciplinas cadastradas." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  let corpoBruto: unknown;

  try {
    corpoBruto = await request.json();
  } catch (erro: unknown) {
    const detalhe = erro instanceof Error ? erro.message : "JSON inválido";
    console.error("[POST /api/subjects] Corpo inválido:", detalhe);
    return NextResponse.json(
      { error: "Formato de requisição inválido. Envie um JSON válido." },
      { status: 400 }
    );
  }

  const validacao = esquemaCriarDisciplina.safeParse(corpoBruto);
  if (!validacao.success) {
    const primeiroErro = validacao.error.issues[0]?.message;
    return NextResponse.json(
      { error: primeiroErro ?? "Dados da disciplina inválidos." },
      { status: 400 }
    );
  }

  try {
    const subject = await criarDisciplina({
      nome: validacao.data.name,
      codigo: validacao.data.code || undefined,
    });

    return NextResponse.json({ subject }, { status: 201 });
  } catch (erro: unknown) {
    const detalhe = erro instanceof Error ? erro.message : "Erro inesperado";
    console.error("[POST /api/subjects] Falha ao criar disciplina:", detalhe);
    return NextResponse.json(
      {
        error:
          "Não foi possível criar a disciplina e inicializar seu repositório de busca.",
      },
      { status: 500 }
    );
  }
}
