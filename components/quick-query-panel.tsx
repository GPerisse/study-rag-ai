"use client";

import { useState, type FormEvent } from "react";
import { BookMarked, Loader2, Send, Sparkles } from "lucide-react";
import {
  SUBJECT_MATERIAL_TYPES,
  type StudyCitation,
  type SubjectMaterialType,
} from "@/lib/gemini/types";

interface QuickQueryPanelProps {
  subjectId: string;
  subjectName: string;
  documentCount: number;
}

const FILTER_LABELS: Record<SubjectMaterialType, string> = {
  SLIDE: "Apenas Slides",
  LISTA: "Apenas Listas",
  PROVA: "Apenas Provas",
  RESUMO: "Apenas Resumos",
};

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

export function QuickQueryPanel({
  subjectId,
  subjectName,
  documentCount,
}: QuickQueryPanelProps) {
  const [question, setQuestion] = useState("");
  const [materialFilter, setMaterialFilter] = useState<
    SubjectMaterialType | "ALL"
  >("ALL");
  const [isAsking, setIsAsking] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [citations, setCitations] = useState<StudyCitation[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleAsk(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (documentCount === 0) {
      setErrorMessage(
        "Indexe pelo menos um PDF na disciplina antes de fazer perguntas."
      );
      return;
    }

    setIsAsking(true);

    try {
      const response = await fetch(`/api/subjects/${subjectId}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: question.trim(),
          materialType: materialFilter === "ALL" ? undefined : materialFilter,
        }),
      });

      const data: unknown = await response.json();

      if (!response.ok) {
        setErrorMessage(
          readErrorMessage(data, "Não foi possível obter resposta do assistente.")
        );
        return;
      }

      if (
        typeof data === "object" &&
        data !== null &&
        "answer" in data &&
        typeof (data as Record<string, unknown>).answer === "string" &&
        "citations" in data &&
        Array.isArray((data as Record<string, unknown>).citations)
      ) {
        const typed = data as { answer: string; citations: StudyCitation[] };
        setAnswer(typed.answer);
        setCitations(typed.citations);
      }
    } catch (error: unknown) {
      const fallback =
        error instanceof Error
          ? "Falha de conexão ao consultar o assistente."
          : "Erro inesperado.";
      setErrorMessage(fallback);
    } finally {
      setIsAsking(false);
    }
  }

  return (
    <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-zinc-100">
              Consulta Rápida na Disciplina
            </h2>
            <p className="text-xs text-zinc-400">
              Pergunte diretamente sobre os PDFs indexados em {subjectName}.
            </p>
          </div>
        </div>

        <select
          aria-label="Filtrar por tipo de material"
          value={materialFilter}
          disabled={isAsking}
          onChange={(event) =>
            setMaterialFilter(
              event.target.value as SubjectMaterialType | "ALL"
            )
          }
          className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-300 outline-none transition focus:border-indigo-500"
        >
          <option value="ALL">Todos os tipos de material</option>
          {SUBJECT_MATERIAL_TYPES.map((option) => (
            <option key={option} value={option}>
              {FILTER_LABELS[option]}
            </option>
          ))}
        </select>
      </div>

      <form onSubmit={handleAsk} className="mt-4 space-y-3">
        <textarea
          rows={3}
          required
          minLength={3}
          maxLength={2000}
          disabled={isAsking || documentCount === 0}
          placeholder={
            documentCount === 0
              ? "Adicione pelo menos um PDF acima para habilitar consultas..."
              : "Ex.: Explique o teorema principal da aula e indique em quais páginas ele aparece."
          }
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-3 text-sm text-zinc-100 placeholder-zinc-600 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:opacity-60"
        />

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-red-900/60 bg-red-950/50 px-3.5 py-2.5 text-xs text-red-300"
          >
            {errorMessage}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isAsking || documentCount === 0 || question.trim().length < 3}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isAsking ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            <span>
              {isAsking ? "Consultando materiais..." : "Perguntar ao Assistente"}
            </span>
          </button>
        </div>
      </form>

      {answer && (
        <div className="mt-6 space-y-5 border-t border-zinc-800/80 pt-5">
          <div className="space-y-2">
            <h3 className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
              Resposta Fundamentada
            </h3>
            <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-4 text-sm leading-relaxed whitespace-pre-wrap text-zinc-200">
              {answer}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-zinc-400 uppercase">
                <BookMarked className="h-3.5 w-3.5 text-indigo-400" />
                <span>Fontes Citadas ({citations.length})</span>
              </h4>
            </div>

            {citations.length === 0 ? (
              <p className="text-xs text-zinc-500">
                Nenhuma citação específica retornada nos metadados desta
                consulta.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {citations.map((citation) => (
                  <article
                    key={citation.title}
                    className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-zinc-100">
                        {citation.title}
                      </span>
                      {citation.pages.length > 0 ? (
                        <span className="rounded-md bg-indigo-500/15 px-2 py-0.5 text-[11px] font-medium text-indigo-300 ring-1 ring-indigo-500/30">
                          {citation.pages.length === 1
                            ? `Pág. ${citation.pages[0]}`
                            : `Págs. ${citation.pages.join(", ")}`}
                        </span>
                      ) : (
                        <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] font-medium text-zinc-300">
                          Trecho citado
                        </span>
                      )}
                    </div>

                    {citation.excerpt && (
                      <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                        &ldquo;{citation.excerpt}&rdquo;
                      </p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
