export const MATERIAL_TYPES = ["slide", "lista", "prova"] as const;

export type MaterialType = (typeof MATERIAL_TYPES)[number];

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
