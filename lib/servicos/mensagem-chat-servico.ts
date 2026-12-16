import { Prisma, type ChatMessage } from "@prisma/client";
import { prisma } from "@/lib/banco/prisma";
import type {
  CitacaoEstudo,
  MensagemChatPersistidaDto,
  MetadadosImagemPersistida,
  TipoMaterialDisciplina,
} from "@/lib/gemini/tipos";
import { ErroDisciplinaNaoEncontrada } from "./disciplina-servico";

function interpretarCitacoes(valor: Prisma.JsonValue | null): CitacaoEstudo[] {
  if (!Array.isArray(valor)) {
    return [];
  }

  const resultado: CitacaoEstudo[] = [];

  for (const item of valor) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      continue;
    }

    const registro = item as Record<string, Prisma.JsonValue | undefined>;
    if (typeof registro.title !== "string") {
      continue;
    }

    const paginasBrutas = Array.isArray(registro.pages) ? registro.pages : [];
    const paginas = paginasBrutas.filter(
      (p): p is number => typeof p === "number" && Number.isInteger(p) && p > 0
    );

    resultado.push({
      title: registro.title,
      pages: paginas,
      excerpt:
        typeof registro.excerpt === "string" ? registro.excerpt : undefined,
    });
  }

  return resultado;
}

function interpretarMetadadosImagem(
  valor: Prisma.JsonValue | null
): MetadadosImagemPersistida | null {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) {
    return null;
  }

  const registro = valor as Record<string, Prisma.JsonValue | undefined>;
  if (typeof registro.count !== "number" || !Array.isArray(registro.names)) {
    return null;
  }

  const nomes = registro.names.filter(
    (nome): nome is string => typeof nome === "string"
  );

  return {
    count: registro.count,
    names: nomes,
  };
}

function paraMensagemPersistidaDto(
  mensagem: ChatMessage
): MensagemChatPersistidaDto {
  return {
    id: mensagem.id,
    subjectId: mensagem.subjectId,
    role: mensagem.role,
    content: mensagem.content,
    citations: interpretarCitacoes(mensagem.citations),
    materialFilter: mensagem.materialFilter,
    imageMeta: interpretarMetadadosImagem(mensagem.imageMeta),
    createdAt: mensagem.createdAt.toISOString(),
  };
}

export async function listarMensagensPorDisciplina(
  disciplinaId: string
): Promise<MensagemChatPersistidaDto[]> {
  const disciplinaExiste = await prisma.subject.findUnique({
    where: { id: disciplinaId },
    select: { id: true },
  });

  if (!disciplinaExiste) {
    throw new ErroDisciplinaNaoEncontrada(disciplinaId);
  }

  const mensagens = await prisma.chatMessage.findMany({
    where: { subjectId: disciplinaId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });

  return mensagens.map(paraMensagemPersistidaDto);
}

export async function limparMensagensDaDisciplina(
  disciplinaId: string
): Promise<number> {
  const disciplinaExiste = await prisma.subject.findUnique({
    where: { id: disciplinaId },
    select: { id: true },
  });

  if (!disciplinaExiste) {
    throw new ErroDisciplinaNaoEncontrada(disciplinaId);
  }

  const removidas = await prisma.chatMessage.deleteMany({
    where: { subjectId: disciplinaId },
  });

  return removidas.count;
}

export async function registrarPerguntaUsuarioNoBanco(dados: {
  disciplinaId: string;
  conteudo: string;
  filtroMaterial?: TipoMaterialDisciplina;
  nomesImagens?: string[];
  truncarAPartirDeId?: string;
  manterQuantidadeAnterior?: number;
}): Promise<{ dto: MensagemChatPersistidaDto; dataCriacao: Date }> {
  const criada = await prisma.$transaction(async (tx) => {
    if (dados.truncarAPartirDeId) {
      const mensagemAlvo = await tx.chatMessage.findFirst({
        where: {
          id: dados.truncarAPartirDeId,
          subjectId: dados.disciplinaId,
        },
        select: { createdAt: true },
      });

      if (mensagemAlvo) {
        await tx.chatMessage.deleteMany({
          where: {
            subjectId: dados.disciplinaId,
            createdAt: { gte: mensagemAlvo.createdAt },
          },
        });
      }
    }

    if (typeof dados.manterQuantidadeAnterior === "number") {
      const excedentes = await tx.chatMessage.findMany({
        where: { subjectId: dados.disciplinaId },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        skip: dados.manterQuantidadeAnterior,
        select: { id: true },
      });

      if (excedentes.length > 0) {
        await tx.chatMessage.deleteMany({
          where: {
            id: { in: excedentes.map((item) => item.id) },
          },
        });
      }
    }

    const ultimaMensagem = await tx.chatMessage.findFirst({
      where: { subjectId: dados.disciplinaId },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });

    const dataMonotonica = ultimaMensagem
      ? new Date(Math.max(Date.now(), ultimaMensagem.createdAt.getTime() + 1))
      : new Date();

    const metadadosImagens: Prisma.InputJsonValue | typeof Prisma.DbNull =
      dados.nomesImagens && dados.nomesImagens.length > 0
        ? {
            count: dados.nomesImagens.length,
            names: dados.nomesImagens,
          }
        : Prisma.DbNull;

    return tx.chatMessage.create({
      data: {
        subjectId: dados.disciplinaId,
        role: "USER",
        content: dados.conteudo,
        materialFilter: dados.filtroMaterial ?? null,
        imageMeta: metadadosImagens,
        createdAt: dataMonotonica,
      },
    });
  });

  return {
    dto: paraMensagemPersistidaDto(criada),
    dataCriacao: criada.createdAt,
  };
}

export async function registrarRespostaAssistenteNoBanco(dados: {
  disciplinaId: string;
  conteudo: string;
  citacoes: CitacaoEstudo[];
  filtroMaterial?: TipoMaterialDisciplina;
  aposData: Date;
}): Promise<MensagemChatPersistidaDto> {
  const dataResposta = new Date(
    Math.max(Date.now(), dados.aposData.getTime() + 1)
  );

  const citacoesJson: Prisma.InputJsonValue = dados.citacoes.map((item) => ({
    title: item.title,
    pages: item.pages,
    ...(item.excerpt ? { excerpt: item.excerpt } : {}),
  }));

  const criada = await prisma.chatMessage.create({
    data: {
      subjectId: dados.disciplinaId,
      role: "ASSISTANT",
      content: dados.conteudo,
      citations: citacoesJson,
      materialFilter: dados.filtroMaterial ?? null,
      createdAt: dataResposta,
    },
  });

  return paraMensagemPersistidaDto(criada);
}
