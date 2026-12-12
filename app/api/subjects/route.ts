import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { createSubject, listSubjects } from "@/lib/services/subject-service";

const createSubjectSchema = z.object({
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
    const subjects = await listSubjects();
    return NextResponse.json({ subjects });
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : "Erro inesperado";
    console.error("[GET /api/subjects] Falha ao listar disciplinas:", detail);
    return NextResponse.json(
      { error: "Não foi possível carregar as disciplinas cadastradas." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  let rawBody: unknown;

  try {
    rawBody = await request.json();
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : "JSON inválido";
    console.error("[POST /api/subjects] Corpo inválido:", detail);
    return NextResponse.json(
      { error: "Formato de requisição inválido. Envie um JSON válido." },
      { status: 400 }
    );
  }

  const parsed = createSubjectSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message;
    return NextResponse.json(
      { error: firstIssue ?? "Dados da disciplina inválidos." },
      { status: 400 }
    );
  }

  try {
    const subject = await createSubject({
      name: parsed.data.name,
      code: parsed.data.code || undefined,
    });

    return NextResponse.json({ subject }, { status: 201 });
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : "Erro inesperado";
    console.error("[POST /api/subjects] Falha ao criar disciplina:", detail);
    return NextResponse.json(
      {
        error:
          "Não foi possível criar a disciplina e inicializar seu repositório de busca.",
      },
      { status: 500 }
    );
  }
}
