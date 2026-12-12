"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import {
  MATERIAL_TYPES,
  type MaterialType,
  type StudyCitation,
} from "@/lib/gemini/types";

interface PocRagApiSuccess {
  answer: string;
  citations: StudyCitation[];
  storeName: string;
}

interface PocRagApiError {
  error: string;
}

const MAX_PDF_SIZE_BYTES = 15 * 1024 * 1024;

const MATERIAL_LABELS: Record<MaterialType, string> = {
  slide: "Slides de Aula",
  lista: "Lista de Exercícios",
  prova: "Prova Antiga",
};

function isApiError(payload: unknown): payload is PocRagApiError {
  return (
    typeof payload === "object" &&
    payload !== null &&
    "error" in payload &&
    typeof (payload as Record<string, unknown>).error === "string"
  );
}

function isApiSuccess(payload: unknown): payload is PocRagApiSuccess {
  return (
    typeof payload === "object" &&
    payload !== null &&
    "answer" in payload &&
    typeof (payload as Record<string, unknown>).answer === "string" &&
    "citations" in payload &&
    Array.isArray((payload as Record<string, unknown>).citations) &&
    "storeName" in payload &&
    typeof (payload as Record<string, unknown>).storeName === "string"
  );
}

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [disciplina, setDisciplina] = useState("");
  const [tipo, setTipo] = useState<MaterialType>("slide");
  const [question, setQuestion] = useState("");
  const [storeName, setStoreName] = useState<string | null>(null);
  const [answer, setAnswer] = useState<string | null>(null);
  const [citations, setCitations] = useState<StudyCitation[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null;
    setErrorMessage(null);

    if (!selected) {
      setFile(null);
      return;
    }

    if (selected.type !== "application/pdf") {
      setErrorMessage("Selecione apenas ficheiros no formato PDF.");
      event.target.value = "";
      setFile(null);
      return;
    }

    if (selected.size > MAX_PDF_SIZE_BYTES) {
      setErrorMessage("O ficheiro PDF não pode ultrapassar 15MB.");
      event.target.value = "";
      setFile(null);
      return;
    }

    setFile(selected);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!file) {
      setErrorMessage("Selecione um ficheiro PDF antes de enviar.");
      return;
    }

    setIsLoading(true);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("disciplina", disciplina.trim());
      formData.append("tipo", tipo);
      formData.append("question", question.trim());

      if (storeName) {
        formData.append("storeName", storeName);
      }

      const response = await fetch("/api/poc-rag", {
        method: "POST",
        body: formData,
      });

      const data: unknown = await response.json();

      if (!response.ok) {
        setErrorMessage(
          isApiError(data)
            ? data.error
            : "Ocorreu um erro ao processar o pedido."
        );
        return;
      }

      if (!isApiSuccess(data)) {
        setErrorMessage("Resposta inesperada recebida do servidor.");
        return;
      }

      setAnswer(data.answer);
      setCitations(data.citations);
      setStoreName(data.storeName);
    } catch (error: unknown) {
      const fallbackMessage =
        error instanceof Error && error.message
          ? "Falha de comunicação com o servidor. Tente novamente."
          : "Ocorreu um erro inesperado.";
      setErrorMessage(fallbackMessage);
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-12 sm:px-6">
        <header className="space-y-2">
          <span className="inline-flex items-center rounded-full bg-blue-100 px-3 py-1 text-xs font-medium text-blue-800 dark:bg-blue-950 dark:text-blue-300">
            Prova de Conceito &bull; RAG Multimodal
          </span>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Assistente de Estudo com File Search
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Envie um PDF da disciplina (slides, lista ou prova) e coloque uma
            dúvida para obter uma resposta fundamentada com citações.
          </p>
        </header>

        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="disciplina"
                className="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
              >
                Disciplina
              </label>
              <input
                id="disciplina"
                type="text"
                required
                minLength={2}
                maxLength={120}
                placeholder="Ex.: Estrutura de Dados"
                value={disciplina}
                onChange={(event) => setDisciplina(event.target.value)}
                disabled={isLoading}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="tipo"
                className="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
              >
                Tipo de Material
              </label>
              <select
                id="tipo"
                value={tipo}
                onChange={(event) =>
                  setTipo(event.target.value as MaterialType)
                }
                disabled={isLoading}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950"
              >
                {MATERIAL_TYPES.map((option) => (
                  <option key={option} value={option}>
                    {MATERIAL_LABELS[option]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="pdf-file"
              className="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
            >
              Ficheiro PDF (máx. 15MB)
            </label>
            <input
              id="pdf-file"
              type="file"
              accept="application/pdf"
              required
              onChange={handleFileChange}
              disabled={isLoading}
              className="block w-full cursor-pointer rounded-lg border border-zinc-300 bg-zinc-50 text-sm text-zinc-700 file:mr-4 file:cursor-pointer file:border-0 file:bg-zinc-900 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300 dark:file:bg-zinc-100 dark:file:text-zinc-900"
            />
            {file && (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Selecionado: <span className="font-medium">{file.name}</span> (
                {(file.size / (1024 * 1024)).toFixed(2)} MB)
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="question"
              className="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
            >
              Pergunta
            </label>
            <textarea
              id="question"
              rows={3}
              required
              minLength={3}
              maxLength={2000}
              placeholder="Ex.: Qual é a complexidade no pior caso da árvore AVL explicada nos slides?"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              disabled={isLoading}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>

          {storeName && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
              <span className="truncate">
                Store ativo: <code className="font-mono">{storeName}</code>
              </span>
              <button
                type="button"
                onClick={() => setStoreName(null)}
                disabled={isLoading}
                className="font-medium text-blue-600 hover:underline disabled:opacity-50 dark:text-blue-400"
              >
                Criar novo store
              </button>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
            >
              {errorMessage}
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-600/40 disabled:cursor-not-allowed disabled:bg-blue-600/60"
          >
            {isLoading && (
              <span
                aria-hidden="true"
                className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
              />
            )}
            <span>
              {isLoading
                ? "A indexar PDF e a analisar..."
                : "Analisar Material e Perguntar"}
            </span>
          </button>
        </form>

        {answer && (
          <section className="space-y-5 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <div className="space-y-2">
              <h2 className="text-lg font-semibold">Resposta do Assistente</h2>
              <div className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">
                {answer}
              </div>
            </div>

            <div className="space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                  Fontes Citadas
                </h3>
                <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                  {citations.length}{" "}
                  {citations.length === 1 ? "fonte" : "fontes"}
                </span>
              </div>

              {citations.length === 0 ? (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Nenhuma citação específica foi devolvida nos metadados de
                  grounding para esta resposta.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {citations.map((citation) => (
                    <article
                      key={citation.title}
                      className="flex flex-col justify-between gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            {citation.title}
                          </span>
                          {citation.pages.length > 0 ? (
                            <span className="inline-flex items-center rounded-md bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                              {citation.pages.length === 1
                                ? `Pág. ${citation.pages[0]}`
                                : `Págs. ${citation.pages.join(", ")}`}
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-md bg-zinc-200 px-2 py-0.5 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                              Trecho indexado
                            </span>
                          )}
                        </div>

                        {citation.excerpt && (
                          <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                            &ldquo;{citation.excerpt}&rdquo;
                          </p>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
