import { prisma } from "@/lib/banco/prisma";
import {
  criarRepositorioEstudo,
  removerRepositorioEstudo,
} from "@/lib/gemini/busca-arquivos";
import type { DisciplinaDto } from "@/lib/gemini/tipos";

export class ErroDisciplinaNaoEncontrada extends Error {
  constructor(disciplinaId: string) {
    super(`Disciplina não encontrada: ${disciplinaId}`);
    this.name = "ErroDisciplinaNaoEncontrada";
  }
}

interface DisciplinaComContagem {
  id: string;
  name: string;
  code: string | null;
  fileSearchStoreName: string;
  createdAt: Date;
  updatedAt: Date;
  _count: {
    documents: number;
  };
}

function paraDisciplinaDto(disciplina: DisciplinaComContagem): DisciplinaDto {
  return {
    id: disciplina.id,
    name: disciplina.name,
    code: disciplina.code,
    fileSearchStoreName: disciplina.fileSearchStoreName,
    documentCount: disciplina._count.documents,
    createdAt: disciplina.createdAt.toISOString(),
    updatedAt: disciplina.updatedAt.toISOString(),
  };
}

function montarNomeRepositorio(nome: string, codigo?: string): string {
  const prefixo = codigo ? `${codigo.trim()}-` : "";
  const normalizado = `${prefixo}${nome.trim()}`
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);

  return `estudo-${normalizado || "disciplina"}-${Date.now()}`;
}

export async function listarDisciplinas(): Promise<DisciplinaDto[]> {
  const disciplinas = await prisma.subject.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: { documents: true },
      },
    },
  });

  return disciplinas.map(paraDisciplinaDto);
}

export async function buscarDisciplinaPorId(
  id: string
): Promise<DisciplinaDto | null> {
  const disciplina = await prisma.subject.findUnique({
    where: { id },
    include: {
      _count: {
        select: { documents: true },
      },
    },
  });

  return disciplina ? paraDisciplinaDto(disciplina) : null;
}

export async function criarDisciplina(dados: {
  nome: string;
  codigo?: string;
}): Promise<DisciplinaDto> {
  const nomeLimpo = dados.nome.trim();
  const codigoLimpo = dados.codigo?.trim()
    ? dados.codigo.trim().toUpperCase()
    : null;

  const nomeExibicao = montarNomeRepositorio(
    nomeLimpo,
    codigoLimpo ?? undefined
  );
  const fileSearchStoreName = await criarRepositorioEstudo(nomeExibicao);

  try {
    const criada = await prisma.subject.create({
      data: {
        name: nomeLimpo,
        code: codigoLimpo,
        fileSearchStoreName,
      },
      include: {
        _count: {
          select: { documents: true },
        },
      },
    });

    return paraDisciplinaDto(criada);
  } catch (erroBanco: unknown) {
    try {
      await removerRepositorioEstudo(fileSearchStoreName);
    } catch (erroLimpeza: unknown) {
      const mensagem =
        erroLimpeza instanceof Error
          ? erroLimpeza.message
          : "Falha ao remover store órfão";
      console.error("[disciplina-servico] Erro na limpeza compensatória:", mensagem);
    }

    throw erroBanco;
  }
}

export async function excluirDisciplina(id: string): Promise<void> {
  const existente = await prisma.subject.findUnique({
    where: { id },
    select: { id: true, fileSearchStoreName: true },
  });

  if (!existente) {
    throw new ErroDisciplinaNaoEncontrada(id);
  }

  await prisma.subject.delete({
    where: { id: existente.id },
  });

  try {
    await removerRepositorioEstudo(existente.fileSearchStoreName);
  } catch (erroStore: unknown) {
    const mensagem =
      erroStore instanceof Error
        ? erroStore.message
        : "Erro ao excluir FileSearchStore remoto";
    console.warn("[disciplina-servico] Aviso ao excluir store no Gemini:", mensagem);
  }
}
