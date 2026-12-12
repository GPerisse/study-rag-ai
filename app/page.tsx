"use client";

import { useEffect, useMemo, useState } from "react";
import { BookOpen, Database, Layers } from "lucide-react";
import { DocumentPanel } from "@/components/document-panel";
import { QuickQueryPanel } from "@/components/quick-query-panel";
import { SubjectSidebar } from "@/components/subject-sidebar";
import type { DocumentDto, SubjectDto } from "@/lib/gemini/types";

interface LoadedDocumentsState {
  subjectId: string;
  items: DocumentDto[];
}

export default function Home() {
  const [subjects, setSubjects] = useState<SubjectDto[]>([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(
    null
  );
  const [loadedDocuments, setLoadedDocuments] =
    useState<LoadedDocumentsState | null>(null);
  const [isLoadingSubjects, setIsLoadingSubjects] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const selectedSubject = useMemo(
    () =>
      subjects.find((subject) => subject.id === selectedSubjectId) ?? null,
    [subjects, selectedSubjectId]
  );

  const documents =
    selectedSubjectId && loadedDocuments?.subjectId === selectedSubjectId
      ? loadedDocuments.items
      : [];

  const isLoadingDocuments = Boolean(
    selectedSubjectId && loadedDocuments?.subjectId !== selectedSubjectId
  );

  useEffect(() => {
    let cancelled = false;

    async function loadInitialSubjects() {
      try {
        const response = await fetch("/api/subjects");
        const data: unknown = await response.json();

        if (cancelled) {
          return;
        }

        if (!response.ok) {
          setLoadError("Não foi possível carregar as disciplinas.");
          return;
        }

        if (
          typeof data === "object" &&
          data !== null &&
          "subjects" in data &&
          Array.isArray((data as Record<string, unknown>).subjects)
        ) {
          const list = (data as { subjects: SubjectDto[] }).subjects;
          setSubjects(list);
          setSelectedSubjectId((current) => {
            if (current && list.some((item) => item.id === current)) {
              return current;
            }
            return list[0]?.id ?? null;
          });
        }
      } catch (error: unknown) {
        if (!cancelled) {
          const msg =
            error instanceof Error
              ? "Erro de conexão ao buscar disciplinas."
              : "Erro inesperado.";
          setLoadError(msg);
        }
      } finally {
        if (!cancelled) {
          setIsLoadingSubjects(false);
        }
      }
    }

    void loadInitialSubjects();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedSubjectId) {
      return;
    }

    const activeId = selectedSubjectId;
    let cancelled = false;

    async function fetchDocuments() {
      try {
        const response = await fetch(`/api/subjects/${activeId}/documents`);
        const data: unknown = await response.json();

        if (cancelled) {
          return;
        }

        if (
          response.ok &&
          typeof data === "object" &&
          data !== null &&
          "documents" in data &&
          Array.isArray((data as Record<string, unknown>).documents)
        ) {
          setLoadedDocuments({
            subjectId: activeId,
            items: (data as { documents: DocumentDto[] }).documents,
          });
          return;
        }

        setLoadedDocuments({ subjectId: activeId, items: [] });
      } catch (error: unknown) {
        const msg =
          error instanceof Error ? error.message : "Erro ao buscar materiais";
        console.error(msg);
        if (!cancelled) {
          setLoadedDocuments({ subjectId: activeId, items: [] });
        }
      }
    }

    void fetchDocuments();

    return () => {
      cancelled = true;
    };
  }, [selectedSubjectId]);

  function handleSubjectCreated(created: SubjectDto) {
    setSubjects((prev) => [created, ...prev]);
    setSelectedSubjectId(created.id);
    setLoadedDocuments({ subjectId: created.id, items: [] });
  }

  function handleSubjectDeleted(deletedId: string) {
    setSubjects((prev) => {
      const remaining = prev.filter((item) => item.id !== deletedId);
      if (selectedSubjectId === deletedId) {
        setSelectedSubjectId(remaining[0]?.id ?? null);
      }
      return remaining;
    });
  }

  function handleDocumentsUploaded(newDocs: DocumentDto[]) {
    if (!selectedSubjectId) {
      return;
    }

    setLoadedDocuments((prev) => ({
      subjectId: selectedSubjectId,
      items:
        prev?.subjectId === selectedSubjectId
          ? [...newDocs, ...prev.items]
          : newDocs,
    }));

    setSubjects((prev) =>
      prev.map((subject) =>
        subject.id === selectedSubjectId
          ? {
              ...subject,
              documentCount: subject.documentCount + newDocs.length,
            }
          : subject
      )
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-zinc-950 text-zinc-100 md:flex-row">
      <SubjectSidebar
        subjects={subjects}
        selectedSubjectId={selectedSubjectId}
        isLoadingSubjects={isLoadingSubjects}
        onSelectSubject={setSelectedSubjectId}
        onSubjectCreated={handleSubjectCreated}
        onSubjectDeleted={handleSubjectDeleted}
      />

      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8 sm:px-8">
          {loadError && (
            <div
              role="alert"
              className="rounded-xl border border-red-900/60 bg-red-950/50 px-4 py-3 text-sm text-red-300"
            >
              {loadError}
            </div>
          )}

          {!selectedSubject ? (
            <div className="flex min-h-[60vh] flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-10 text-center">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30">
                <BookOpen className="h-6 w-6" />
              </div>
              <h2 className="text-lg font-semibold text-zinc-100">
                Selecione ou crie uma disciplina
              </h2>
              <p className="mt-1 max-w-md text-sm text-zinc-400">
                Use o botão &ldquo;Nova Disciplina&rdquo; na barra lateral
                para criar um repositório dedicado de materiais acadêmicos e
                indexar seus PDFs.
              </p>
            </div>
          ) : (
            <>
              <header className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-6">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    {selectedSubject.code && (
                      <span className="rounded-lg bg-indigo-500/15 px-2.5 py-1 font-mono text-xs font-semibold text-indigo-300 ring-1 ring-indigo-500/30">
                        {selectedSubject.code}
                      </span>
                    )}
                    <h2 className="text-xl font-semibold tracking-tight text-zinc-100 sm:text-2xl">
                      {selectedSubject.name}
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-400">
                    <span className="inline-flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 text-indigo-400" />
                      <span>
                        {selectedSubject.documentCount}{" "}
                        {selectedSubject.documentCount === 1
                          ? "material indexado"
                          : "materiais indexados"}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-zinc-500">
                      <Database className="h-3.5 w-3.5 text-zinc-500" />
                      <span>{selectedSubject.fileSearchStoreName}</span>
                    </span>
                  </div>
                </div>
              </header>

              <DocumentPanel
                key={`docs-${selectedSubject.id}`}
                subjectId={selectedSubject.id}
                documents={documents}
                isLoadingDocuments={isLoadingDocuments}
                onDocumentsUploaded={handleDocumentsUploaded}
              />

              <QuickQueryPanel
                key={`ask-${selectedSubject.id}`}
                subjectId={selectedSubject.id}
                subjectName={selectedSubject.name}
                documentCount={selectedSubject.documentCount}
              />
            </>
          )}
        </div>
      </main>
    </div>
  );
}
