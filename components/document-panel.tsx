"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  CheckCircle2,
  FileText,
  FolderOpen,
  Loader2,
  Upload,
} from "lucide-react";
import {
  SUBJECT_MATERIAL_TYPES,
  type DocumentDto,
  type SubjectMaterialType,
} from "@/lib/gemini/types";

interface DocumentPanelProps {
  subjectId: string;
  documents: DocumentDto[];
  isLoadingDocuments: boolean;
  onDocumentsUploaded: (newDocs: DocumentDto[]) => void;
}

const MAX_PDF_SIZE_BYTES = 15 * 1024 * 1024;

const MATERIAL_LABELS: Record<SubjectMaterialType, string> = {
  SLIDE: "Slide",
  LISTA: "Lista",
  PROVA: "Prova",
  RESUMO: "Resumo",
};

const MATERIAL_BADGE_STYLES: Record<SubjectMaterialType, string> = {
  SLIDE: "bg-sky-500/15 text-sky-300 ring-sky-500/30",
  LISTA: "bg-amber-500/15 text-amber-300 ring-amber-500/30",
  PROVA: "bg-rose-500/15 text-rose-300 ring-rose-500/30",
  RESUMO: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30",
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readErrorMessage(payload: unknown, fallback: string): string {
  if (
    typeof payload === "object" &&
    payload !== null &&
    "error" in payload &&
    typeof (payload as Record<string, unknown>).error === "string"
  ) {
    return (payload as { error: string }).error;
  }

  return fallback;
}

export function DocumentPanel({
  subjectId,
  documents,
  isLoadingDocuments,
  onDocumentsUploaded,
}: DocumentPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [materialType, setMaterialType] =
    useState<SubjectMaterialType>("SLIDE");
  const [isUploading, setIsUploading] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [progressPercent, setProgressPercent] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  function handleFileSelection(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    setErrorMessage(null);
    setSuccessMessage(null);

    if (files.length === 0) {
      setSelectedFiles([]);
      return;
    }

    if (files.length > 10) {
      setErrorMessage("Selecione no máximo 10 arquivos PDF por envio.");
      event.target.value = "";
      setSelectedFiles([]);
      return;
    }

    for (const file of files) {
      if (file.type !== "application/pdf") {
        setErrorMessage(`O arquivo "${file.name}" não é um PDF válido.`);
        event.target.value = "";
        setSelectedFiles([]);
        return;
      }

      if (file.size > MAX_PDF_SIZE_BYTES) {
        setErrorMessage(`O arquivo "${file.name}" excede o limite de 15MB.`);
        event.target.value = "";
        setSelectedFiles([]);
        return;
      }
    }

    setSelectedFiles(files);
  }

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (selectedFiles.length === 0) {
      setErrorMessage("Selecione pelo menos um arquivo PDF.");
      return;
    }

    setIsUploading(true);
    setProgressPercent(5);

    const uploadedBatch: DocumentDto[] = [];

    try {
      for (const [index, currentFile] of selectedFiles.entries()) {
        setProgressText(
          `Indexando ${index + 1} de ${selectedFiles.length}: ${currentFile.name}`
        );
        setProgressPercent(
          Math.round(((index + 0.35) / selectedFiles.length) * 100)
        );

        const formData = new FormData();
        formData.append("files", currentFile);
        formData.append("materialType", materialType);

        const response = await fetch(`/api/subjects/${subjectId}/documents`, {
          method: "POST",
          body: formData,
        });

        const data: unknown = await response.json();

        if (!response.ok) {
          throw new Error(
            readErrorMessage(
              data,
              `Falha ao indexar o arquivo "${currentFile.name}".`
            )
          );
        }

        if (
          typeof data === "object" &&
          data !== null &&
          "documents" in data &&
          Array.isArray((data as Record<string, unknown>).documents)
        ) {
          const createdDocs = (data as { documents: DocumentDto[] }).documents;
          uploadedBatch.push(...createdDocs);
          onDocumentsUploaded(createdDocs);
        }

        setProgressPercent(
          Math.round(((index + 1) / selectedFiles.length) * 100)
        );
      }

      setSelectedFiles([]);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      setSuccessMessage(
        uploadedBatch.length === 1
          ? "1 material indexado com sucesso."
          : `${uploadedBatch.length} materiais indexados com sucesso.`
      );
    } catch (error: unknown) {
      const msg =
        error instanceof Error
          ? error.message
          : "Erro inesperado durante o envio dos PDFs.";
      setErrorMessage(msg);
    } finally {
      setIsUploading(false);
      setProgressText(null);
    }
  }

  return (
    <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-zinc-100">
            Materiais da Disciplina
          </h2>
          <p className="text-xs text-zinc-400">
            Envie um ou mais PDFs (máx. 15MB cada) para o repositório semântico
            da matéria.
          </p>
        </div>
      </div>

      <form
        onSubmit={handleUpload}
        className="mt-5 space-y-4 rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-4"
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5 sm:col-span-2">
            <label
              htmlFor="subject-pdfs"
              className="block text-xs font-medium text-zinc-300"
            >
              Arquivos PDF (múltipla seleção)
            </label>
            <input
              ref={fileInputRef}
              id="subject-pdfs"
              type="file"
              accept="application/pdf"
              multiple
              disabled={isUploading}
              onChange={handleFileSelection}
              className="block w-full cursor-pointer rounded-xl border border-zinc-800 bg-zinc-900 text-xs text-zinc-300 file:mr-3 file:cursor-pointer file:border-0 file:bg-zinc-800 file:px-3.5 file:py-2 file:text-xs file:font-medium file:text-zinc-100 hover:file:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-60"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="material-type"
              className="block text-xs font-medium text-zinc-300"
            >
              Tipo de Material
            </label>
            <select
              id="material-type"
              value={materialType}
              disabled={isUploading}
              onChange={(event) =>
                setMaterialType(event.target.value as SubjectMaterialType)
              }
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-60"
            >
              {SUBJECT_MATERIAL_TYPES.map((option) => (
                <option key={option} value={option}>
                  {MATERIAL_LABELS[option]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {selectedFiles.length > 0 && !isUploading && (
          <div className="flex flex-wrap gap-1.5">
            {selectedFiles.map((file) => (
              <span
                key={`${file.name}-${file.size}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300"
              >
                <FileText className="h-3 w-3 text-indigo-400" />
                <span className="max-w-48 truncate">{file.name}</span>
                <span className="text-zinc-500">
                  ({formatFileSize(file.size)})
                </span>
              </span>
            ))}
          </div>
        )}

        {isUploading && (
          <div className="space-y-2 rounded-xl border border-indigo-500/20 bg-indigo-950/20 p-3">
            <div className="flex items-center justify-between gap-2 text-xs text-indigo-300">
              <span className="flex items-center gap-2 truncate">
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                <span className="truncate">
                  {progressText ?? "Enviando materiais..."}
                </span>
              </span>
              <span className="shrink-0 font-mono">{progressPercent}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full rounded-full bg-indigo-500 transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-red-900/60 bg-red-950/50 px-3.5 py-2.5 text-xs text-red-300"
          >
            {errorMessage}
          </div>
        )}

        {successMessage && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-900/60 bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isUploading || selectedFiles.length === 0}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>
              {isUploading
                ? "Indexando no Gemini..."
                : selectedFiles.length > 1
                  ? `Enviar ${selectedFiles.length} PDFs`
                  : "Enviar e Indexar PDF"}
            </span>
          </button>
        </div>
      </form>

      <div className="mt-6">
        <h3 className="mb-3 text-xs font-semibold tracking-wider text-zinc-400 uppercase">
          Arquivos Salvos ({documents.length})
        </h3>

        {isLoadingDocuments ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-zinc-400">
            <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
            <span>Carregando materiais da disciplina...</span>
          </div>
        ) : documents.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-800 py-8 text-center">
            <FolderOpen className="mx-auto mb-2 h-6 w-6 text-zinc-600" />
            <p className="text-xs text-zinc-400">
              Nenhum PDF indexado nesta disciplina até o momento.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-zinc-800/70 rounded-xl border border-zinc-800/80 bg-zinc-950/40">
            {documents.map((doc) => (
              <li
                key={doc.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-900 text-zinc-400 ring-1 ring-zinc-800">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-200">
                      {doc.title}
                    </p>
                    <p className="text-xs text-zinc-500">
                      {formatFileSize(doc.fileSizeBytes)} &bull;{" "}
                      {new Date(doc.createdAt).toLocaleDateString("pt-BR")}
                    </p>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-medium ring-1 ${MATERIAL_BADGE_STYLES[doc.materialType]}`}
                >
                  {MATERIAL_LABELS[doc.materialType]}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
