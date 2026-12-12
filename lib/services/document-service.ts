import type { Document } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { uploadDocumentToStore } from "@/lib/gemini/file-search";
import type { DocumentDto, SubjectMaterialType } from "@/lib/gemini/types";
import { SubjectNotFoundError } from "./subject-service";

function toDocumentDto(doc: Document): DocumentDto {
  return {
    id: doc.id,
    title: doc.title,
    materialType: doc.materialType,
    fileSizeBytes: doc.fileSizeBytes,
    geminiDocumentName: doc.geminiDocumentName,
    subjectId: doc.subjectId,
    createdAt: doc.createdAt.toISOString(),
  };
}

export async function listDocumentsBySubject(
  subjectId: string
): Promise<DocumentDto[]> {
  const subjectExists = await prisma.subject.findUnique({
    where: { id: subjectId },
    select: { id: true },
  });

  if (!subjectExists) {
    throw new SubjectNotFoundError(subjectId);
  }

  const documents = await prisma.document.findMany({
    where: { subjectId },
    orderBy: { createdAt: "desc" },
  });

  return documents.map(toDocumentDto);
}

export async function uploadDocumentsForSubject(input: {
  subjectId: string;
  files: File[];
  materialType: SubjectMaterialType;
}): Promise<DocumentDto[]> {
  const subject = await prisma.subject.findUnique({
    where: { id: input.subjectId },
    select: {
      id: true,
      name: true,
      fileSearchStoreName: true,
    },
  });

  if (!subject) {
    throw new SubjectNotFoundError(input.subjectId);
  }

  const savedDocuments: DocumentDto[] = [];

  for (const file of input.files) {
    const uploadResult = await uploadDocumentToStore(
      subject.fileSearchStoreName,
      file,
      {
        disciplina: subject.name,
        tipo: input.materialType.toLowerCase(),
      }
    );

    const created = await prisma.document.create({
      data: {
        title: file.name,
        materialType: input.materialType,
        fileSizeBytes: file.size,
        geminiDocumentName: uploadResult.documentName ?? null,
        subjectId: subject.id,
      },
    });

    savedDocuments.push(toDocumentDto(created));
  }

  return savedDocuments;
}
