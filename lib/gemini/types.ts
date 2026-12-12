export const MATERIAL_TYPES = ["slide", "lista", "prova", "resumo"] as const;

export type MaterialType = (typeof MATERIAL_TYPES)[number];

export const SUBJECT_MATERIAL_TYPES = [
  "SLIDE",
  "LISTA",
  "PROVA",
  "RESUMO",
] as const;

export type SubjectMaterialType = (typeof SUBJECT_MATERIAL_TYPES)[number];

export interface StudyDocumentMetadata {
  tipo: string;
  disciplina: string;
}

export interface UploadDocumentResult {
  storeName: string;
  documentName?: string;
  operationName?: string;
  done: true;
}

export interface StudyCitation {
  title: string;
  pages: number[];
  excerpt?: string;
}

export interface StudyAssistantResponse {
  answer: string;
  citations: StudyCitation[];
}

export interface SubjectDto {
  id: string;
  name: string;
  code: string | null;
  fileSearchStoreName: string;
  documentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentDto {
  id: string;
  title: string;
  materialType: SubjectMaterialType;
  fileSizeBytes: number;
  geminiDocumentName: string | null;
  subjectId: string;
  createdAt: string;
}
