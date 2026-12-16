export const TIPOS_MATERIAL_POC = ["slide", "lista", "prova", "resumo"] as const;

export type TipoMaterialPoc = (typeof TIPOS_MATERIAL_POC)[number];

export const TIPOS_MATERIAL_DISCIPLINA = [
  "SLIDE",
  "LISTA",
  "PROVA",
  "RESUMO",
] as const;

export type TipoMaterialDisciplina = (typeof TIPOS_MATERIAL_DISCIPLINA)[number];

export const QUANTIDADES_QUESTOES_SIMULADO = [3, 5, 10] as const;

export type QuantidadeQuestoesSimulado =
  (typeof QUANTIDADES_QUESTOES_SIMULADO)[number];

export const NIVEIS_DIFICULDADE_SIMULADO = [
  "facil",
  "medio",
  "dificil",
  "muito_dificil",
] as const;

export type NivelDificuldadeSimulado =
  (typeof NIVEIS_DIFICULDADE_SIMULADO)[number];

export const TIPOS_MIME_IMAGEM_CHAT = [
  "image/png",
  "image/jpeg",
  "image/webp",
] as const;

export type TipoMimeImagemChat = (typeof TIPOS_MIME_IMAGEM_CHAT)[number];

export interface ImagemInlineGemini {
  mimeType: TipoMimeImagemChat;
  data: string;
}

export interface AnexoImagemChat {
  id: string;
  arquivo: File;
  urlPreview: string;
  nome: string;
}

export interface MetadadosImagemPersistida {
  count: number;
  names: string[];
}

export interface MensagemChatPersistidaDto {
  id: string;
  subjectId: string;
  role: "USER" | "ASSISTANT";
  content: string;
  citations: CitacaoEstudo[];
  materialFilter: TipoMaterialDisciplina | null;
  imageMeta: MetadadosImagemPersistida | null;
  createdAt: string;
}

export interface MetadadosDocumentoEstudo {
  tipo: string;
  disciplina: string;
}

export interface ResultadoUploadDocumento {
  storeName: string;
  documentName?: string;
  operationName?: string;
  done: true;
}

export interface CitacaoEstudo {
  title: string;
  pages: number[];
  excerpt?: string;
}

export interface RespostaTutorEstudo {
  answer: string;
  citations: CitacaoEstudo[];
}

export interface TurnoHistoricoChat {
  role: "user" | "assistant";
  content: string;
}

export interface MensagemChatTutor {
  id: string;
  autor: "usuario" | "assistente";
  conteudo: string;
  imagens?: AnexoImagemChat[];
  metadadosImagens?: MetadadosImagemPersistida | null;
  citacoes?: CitacaoEstudo[];
  criadaEm: string;
}

export interface DisciplinaDto {
  id: string;
  name: string;
  code: string | null;
  fileSearchStoreName: string;
  documentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentoDto {
  id: string;
  title: string;
  materialType: TipoMaterialDisciplina;
  fileSizeBytes: number;
  geminiDocumentName: string | null;
  subjectId: string;
  createdAt: string;
}

export interface QuestaoSimulado {
  enunciado: string;
  alternativas: [string, string, string, string];
  indiceCorreta: number;
  explicacao: string;
  fonte: string;
}
