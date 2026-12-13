import type { Document } from "@prisma/client";
import { prisma } from "@/lib/banco/prisma";
import { enviarDocumentoParaRepositorio } from "@/lib/gemini/busca-arquivos";
import type {
  DocumentoDto,
  TipoMaterialDisciplina,
} from "@/lib/gemini/tipos";
import { ErroDisciplinaNaoEncontrada } from "./disciplina-servico";

function paraDocumentoDto(documento: Document): DocumentoDto {
  return {
    id: documento.id,
    title: documento.title,
    materialType: documento.materialType,
    fileSizeBytes: documento.fileSizeBytes,
    geminiDocumentName: documento.geminiDocumentName,
    subjectId: documento.subjectId,
    createdAt: documento.createdAt.toISOString(),
  };
}

export async function listarDocumentosPorDisciplina(
  disciplinaId: string
): Promise<DocumentoDto[]> {
  const disciplinaExiste = await prisma.subject.findUnique({
    where: { id: disciplinaId },
    select: { id: true },
  });

  if (!disciplinaExiste) {
    throw new ErroDisciplinaNaoEncontrada(disciplinaId);
  }

  const documentos = await prisma.document.findMany({
    where: { subjectId: disciplinaId },
    orderBy: { createdAt: "desc" },
  });

  return documentos.map(paraDocumentoDto);
}

export async function enviarDocumentosDaDisciplina(dados: {
  disciplinaId: string;
  arquivos: File[];
  tipoMaterial: TipoMaterialDisciplina;
}): Promise<DocumentoDto[]> {
  const disciplina = await prisma.subject.findUnique({
    where: { id: dados.disciplinaId },
    select: {
      id: true,
      name: true,
      fileSearchStoreName: true,
    },
  });

  if (!disciplina) {
    throw new ErroDisciplinaNaoEncontrada(dados.disciplinaId);
  }

  const documentosSalvos: DocumentoDto[] = [];

  for (const arquivo of dados.arquivos) {
    const resultadoUpload = await enviarDocumentoParaRepositorio(
      disciplina.fileSearchStoreName,
      arquivo,
      {
        disciplina: disciplina.name,
        tipo: dados.tipoMaterial.toLowerCase(),
      }
    );

    const criado = await prisma.document.create({
      data: {
        title: arquivo.name,
        materialType: dados.tipoMaterial,
        fileSizeBytes: arquivo.size,
        geminiDocumentName: resultadoUpload.documentName ?? null,
        subjectId: disciplina.id,
      },
    });

    documentosSalvos.push(paraDocumentoDto(criado));
  }

  return documentosSalvos;
}
