"use client";

import { useState, type FormEvent } from "react";
import {
  BookOpen,
  FileText,
  GraduationCap,
  Loader2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type { SubjectDto } from "@/lib/gemini/types";

interface SubjectSidebarProps {
  subjects: SubjectDto[];
  selectedSubjectId: string | null;
  isLoadingSubjects: boolean;
  onSelectSubject: (subjectId: string) => void;
  onSubjectCreated: (subject: SubjectDto) => void;
  onSubjectDeleted: (subjectId: string) => void;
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

export function SubjectSidebar({
  subjects,
  selectedSubjectId,
  isLoadingSubjects,
  onSelectSubject,
  onSubjectCreated,
  onSubjectDeleted,
}: SubjectSidebarProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  function closeModal() {
    if (isCreating) {
      return;
    }
    setIsModalOpen(false);
    setName("");
    setCode("");
    setFormError(null);
  }

  async function handleCreateSubject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setIsCreating(true);

    try {
      const response = await fetch("/api/subjects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          code: code.trim() || undefined,
        }),
      });

      const data: unknown = await response.json();

      if (!response.ok) {
        setFormError(
          readErrorMessage(data, "Não foi possível criar a disciplina.")
        );
        return;
      }

      if (
        typeof data === "object" &&
        data !== null &&
        "subject" in data &&
        typeof (data as Record<string, unknown>).subject === "object" &&
        (data as Record<string, unknown>).subject !== null
      ) {
        onSubjectCreated((data as { subject: SubjectDto }).subject);
        setIsModalOpen(false);
        setName("");
        setCode("");
      }
    } catch (error: unknown) {
      const fallback =
        error instanceof Error
          ? "Erro de conexão ao criar a disciplina."
          : "Erro inesperado.";
      setFormError(fallback);
    } finally {
      setIsCreating(false);
    }
  }

  async function handleDelete(subject: SubjectDto) {
    const confirmed = window.confirm(
      `Deseja remover a disciplina "${subject.name}" e todos os seus materiais indexados?`
    );
    if (!confirmed) {
      return;
    }

    setDeletingId(subject.id);

    try {
      const response = await fetch(`/api/subjects/${subject.id}`, {
        method: "DELETE",
      });

      if (response.ok) {
        onSubjectDeleted(subject.id);
      }
    } catch (error: unknown) {
      const msg =
        error instanceof Error ? error.message : "Falha na comunicação";
      console.error("Erro ao remover disciplina:", msg);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <>
      <aside className="flex w-full shrink-0 flex-col border-b border-zinc-800/80 bg-zinc-900/60 md:sticky md:top-0 md:h-screen md:w-80 md:border-r md:border-b-0">
        <div className="flex items-center gap-3 border-b border-zinc-800/80 px-5 py-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-zinc-100">
              Study RAG AI
            </h1>
            <p className="text-xs text-zinc-400">Caderno Acadêmico</p>
          </div>
        </div>

        <div className="p-4">
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          >
            <Plus className="h-4 w-4" />
            <span>Nova Disciplina</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 pb-4">
          <div className="mb-2 px-2 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
            Disciplinas ({subjects.length})
          </div>

          {isLoadingSubjects ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-zinc-400">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
              <span>Carregando disciplinas...</span>
            </div>
          ) : subjects.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 px-4 py-8 text-center">
              <BookOpen className="mx-auto mb-2 h-6 w-6 text-zinc-600" />
              <p className="text-xs text-zinc-400">
                Nenhuma disciplina cadastrada ainda.
              </p>
            </div>
          ) : (
            <ul className="space-y-1">
              {subjects.map((subject) => {
                const isSelected = subject.id === selectedSubjectId;
                const isDeleting = deletingId === subject.id;

                return (
                  <li key={subject.id} className="group relative">
                    <button
                      type="button"
                      onClick={() => onSelectSubject(subject.id)}
                      className={`flex w-full cursor-pointer items-start justify-between gap-2 rounded-xl px-3 py-2.5 pr-9 text-left transition ${
                        isSelected
                          ? "bg-zinc-800/90 text-zinc-100 ring-1 ring-zinc-700"
                          : "text-zinc-400 hover:bg-zinc-800/40 hover:text-zinc-200"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          {subject.code && (
                            <span className="shrink-0 rounded bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-300">
                              {subject.code}
                            </span>
                          )}
                          <span className="truncate text-sm font-medium">
                            {subject.name}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-zinc-500">
                          <FileText className="h-3 w-3" />
                          <span>
                            {subject.documentCount}{" "}
                            {subject.documentCount === 1
                              ? "material"
                              : "materiais"}
                          </span>
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDelete(subject)}
                      disabled={isDeleting}
                      title="Excluir disciplina"
                      className="absolute top-2.5 right-2 cursor-pointer rounded-lg p-1.5 text-zinc-500 opacity-0 transition hover:bg-red-500/10 hover:text-red-400 focus:opacity-100 group-hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isDeleting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-zinc-100">
                Nova Disciplina
              </h2>
              <button
                type="button"
                onClick={closeModal}
                disabled={isCreating}
                className="cursor-pointer rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200 disabled:cursor-not-allowed"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-1 text-xs text-zinc-400">
              Um FileSearchStore exclusivo será criado automaticamente no Gemini
              para indexar os materiais desta matéria.
            </p>

            <form onSubmit={handleCreateSubject} className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="subject-name"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Nome da Disciplina *
                </label>
                <input
                  id="subject-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  placeholder="Ex.: Inteligência Artificial"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  disabled={isCreating}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 placeholder-zinc-600 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="subject-code"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Código (opcional)
                </label>
                <input
                  id="subject-code"
                  type="text"
                  maxLength={24}
                  placeholder="Ex.: DCC163"
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  disabled={isCreating}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 placeholder-zinc-600 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              {formError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-900/60 bg-red-950/50 px-3.5 py-2.5 text-xs text-red-300"
                >
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={isCreating}
                  className="cursor-pointer rounded-xl border border-zinc-800 px-4 py-2 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isCreating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>
                    {isCreating ? "Criando store..." : "Salvar Disciplina"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
