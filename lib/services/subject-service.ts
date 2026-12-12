import { prisma } from "@/lib/db/prisma";
import { createStudyStore, deleteStudyStore } from "@/lib/gemini/file-search";
import type { SubjectDto } from "@/lib/gemini/types";

export class SubjectNotFoundError extends Error {
  constructor(subjectId: string) {
    super(`Disciplina não encontrada: ${subjectId}`);
    this.name = "SubjectNotFoundError";
  }
}

interface SubjectWithCount {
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

function toSubjectDto(subject: SubjectWithCount): SubjectDto {
  return {
    id: subject.id,
    name: subject.name,
    code: subject.code,
    fileSearchStoreName: subject.fileSearchStoreName,
    documentCount: subject._count.documents,
    createdAt: subject.createdAt.toISOString(),
    updatedAt: subject.updatedAt.toISOString(),
  };
}

function buildStoreDisplayName(name: string, code?: string): string {
  const prefix = code ? `${code.trim()}-` : "";
  const normalized = `${prefix}${name.trim()}`
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);

  return `study-${normalized || "subject"}-${Date.now()}`;
}

export async function listSubjects(): Promise<SubjectDto[]> {
  const subjects = await prisma.subject.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: { documents: true },
      },
    },
  });

  return subjects.map(toSubjectDto);
}

export async function getSubjectById(id: string): Promise<SubjectDto | null> {
  const subject = await prisma.subject.findUnique({
    where: { id },
    include: {
      _count: {
        select: { documents: true },
      },
    },
  });

  return subject ? toSubjectDto(subject) : null;
}

export async function createSubject(input: {
  name: string;
  code?: string;
}): Promise<SubjectDto> {
  const cleanName = input.name.trim();
  const cleanCode = input.code?.trim() ? input.code.trim().toUpperCase() : null;

  const storeDisplayName = buildStoreDisplayName(
    cleanName,
    cleanCode ?? undefined
  );
  const fileSearchStoreName = await createStudyStore(storeDisplayName);

  try {
    const created = await prisma.subject.create({
      data: {
        name: cleanName,
        code: cleanCode,
        fileSearchStoreName,
      },
      include: {
        _count: {
          select: { documents: true },
        },
      },
    });

    return toSubjectDto(created);
  } catch (dbError: unknown) {
    try {
      await deleteStudyStore(fileSearchStoreName);
    } catch (cleanupError: unknown) {
      const msg =
        cleanupError instanceof Error
          ? cleanupError.message
          : "Falha ao limpar store órfão";
      console.error("[subject-service] Erro na limpeza compensatória:", msg);
    }

    throw dbError;
  }
}

export async function removeSubject(id: string): Promise<void> {
  const existing = await prisma.subject.findUnique({
    where: { id },
    select: { id: true, fileSearchStoreName: true },
  });

  if (!existing) {
    throw new SubjectNotFoundError(id);
  }

  await prisma.subject.delete({
    where: { id: existing.id },
  });

  try {
    await deleteStudyStore(existing.fileSearchStoreName);
  } catch (storeError: unknown) {
    const msg =
      storeError instanceof Error
        ? storeError.message
        : "Erro ao remover FileSearchStore remoto";
    console.warn("[subject-service] Aviso ao remover store no Gemini:", msg);
  }
}
