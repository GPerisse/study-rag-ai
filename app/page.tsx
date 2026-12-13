"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  ClipboardCheck,
  Database,
  FolderOpen,
  Layers,
  MessageSquare,
} from "lucide-react";
import { BarraLateralDisciplinas } from "@/components/barra-lateral-disciplinas";
import { ChatTutor } from "@/components/chat-tutor";
import { GeradorSimulado } from "@/components/gerador-simulado";
import { PainelMateriais } from "@/components/painel-materiais";
import type { DisciplinaDto, DocumentoDto } from "@/lib/gemini/tipos";

type AbaDisciplina = "chat" | "simulado" | "materiais";

interface EstadoDocumentosCarregados {
  disciplinaId: string;
  itens: DocumentoDto[];
}

export default function Home() {
  const [disciplinas, setDisciplinas] = useState<DisciplinaDto[]>([]);
  const [disciplinaSelecionadaId, setDisciplinaSelecionadaId] = useState<
    string | null
  >(null);
  const [abaAtiva, setAbaAtiva] = useState<AbaDisciplina>("chat");
  const [documentosCarregados, setDocumentosCarregados] =
    useState<EstadoDocumentosCarregados | null>(null);
  const [carregandoDisciplinas, setCarregandoDisciplinas] = useState(true);
  const [erroCarregamento, setErroCarregamento] = useState<string | null>(null);

  const disciplinaSelecionada = useMemo(
    () =>
      disciplinas.find((item) => item.id === disciplinaSelecionadaId) ?? null,
    [disciplinas, disciplinaSelecionadaId]
  );

  const documentos =
    disciplinaSelecionadaId &&
    documentosCarregados?.disciplinaId === disciplinaSelecionadaId
      ? documentosCarregados.itens
      : [];

  const carregandoDocumentos = Boolean(
    disciplinaSelecionadaId &&
      documentosCarregados?.disciplinaId !== disciplinaSelecionadaId
  );

  useEffect(() => {
    let cancelado = false;

    async function carregarDisciplinasIniciais() {
      try {
        const resposta = await fetch("/api/subjects");
        const dados: unknown = await resposta.json();

        if (cancelado) {
          return;
        }

        if (!resposta.ok) {
          setErroCarregamento("Não foi possível carregar as disciplinas.");
          return;
        }

        if (
          typeof dados === "object" &&
          dados !== null &&
          "subjects" in dados &&
          Array.isArray((dados as Record<string, unknown>).subjects)
        ) {
          const lista = (dados as { subjects: DisciplinaDto[] }).subjects;
          setDisciplinas(lista);
          setDisciplinaSelecionadaId((atual) => {
            if (atual && lista.some((item) => item.id === atual)) {
              return atual;
            }
            return lista[0]?.id ?? null;
          });
        }
      } catch (erro: unknown) {
        if (!cancelado) {
          const mensagem =
            erro instanceof Error
              ? "Erro de conexão ao buscar disciplinas."
              : "Erro inesperado.";
          setErroCarregamento(mensagem);
        }
      } finally {
        if (!cancelado) {
          setCarregandoDisciplinas(false);
        }
      }
    }

    void carregarDisciplinasIniciais();

    return () => {
      cancelado = true;
    };
  }, []);

  useEffect(() => {
    if (!disciplinaSelecionadaId) {
      return;
    }

    const idAtivo = disciplinaSelecionadaId;
    let cancelado = false;

    async function carregarDocumentos() {
      try {
        const resposta = await fetch(`/api/subjects/${idAtivo}/documents`);
        const dados: unknown = await resposta.json();

        if (cancelado) {
          return;
        }

        if (
          resposta.ok &&
          typeof dados === "object" &&
          dados !== null &&
          "documents" in dados &&
          Array.isArray((dados as Record<string, unknown>).documents)
        ) {
          setDocumentosCarregados({
            disciplinaId: idAtivo,
            itens: (dados as { documents: DocumentoDto[] }).documents,
          });
          return;
        }

        setDocumentosCarregados({ disciplinaId: idAtivo, itens: [] });
      } catch (erro: unknown) {
        const detalhe =
          erro instanceof Error ? erro.message : "Erro ao buscar materiais";
        console.error(detalhe);
        if (!cancelado) {
          setDocumentosCarregados({ disciplinaId: idAtivo, itens: [] });
        }
      }
    }

    void carregarDocumentos();

    return () => {
      cancelado = true;
    };
  }, [disciplinaSelecionadaId]);

  function lidarComDisciplinaCriada(criada: DisciplinaDto) {
    setDisciplinas((anterior) => [criada, ...anterior]);
    setDisciplinaSelecionadaId(criada.id);
    setDocumentosCarregados({ disciplinaId: criada.id, itens: [] });
    setAbaAtiva("materiais");
  }

  function lidarComDisciplinaExcluida(excluidaId: string) {
    setDisciplinas((anterior) => {
      const restantes = anterior.filter((item) => item.id !== excluidaId);
      if (disciplinaSelecionadaId === excluidaId) {
        setDisciplinaSelecionadaId(restantes[0]?.id ?? null);
      }
      return restantes;
    });
  }

  function lidarComDocumentosEnviados(novos: DocumentoDto[]) {
    if (!disciplinaSelecionadaId) {
      return;
    }

    setDocumentosCarregados((anterior) => ({
      disciplinaId: disciplinaSelecionadaId,
      itens:
        anterior?.disciplinaId === disciplinaSelecionadaId
          ? [...novos, ...anterior.itens]
          : novos,
    }));

    setDisciplinas((anterior) =>
      anterior.map((disciplina) =>
        disciplina.id === disciplinaSelecionadaId
          ? {
              ...disciplina,
              documentCount: disciplina.documentCount + novos.length,
            }
          : disciplina
      )
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-zinc-950 text-zinc-100 md:flex-row">
      <BarraLateralDisciplinas
        disciplinas={disciplinas}
        disciplinaSelecionadaId={disciplinaSelecionadaId}
        carregandoDisciplinas={carregandoDisciplinas}
        aoSelecionarDisciplina={setDisciplinaSelecionadaId}
        aoCriarDisciplina={lidarComDisciplinaCriada}
        aoExcluirDisciplina={lidarComDisciplinaExcluida}
      />

      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8 sm:px-8">
          {erroCarregamento && (
            <div
              role="alert"
              className="rounded-xl border border-red-900/60 bg-red-950/50 px-4 py-3 text-sm text-red-300"
            >
              {erroCarregamento}
            </div>
          )}

          {!disciplinaSelecionada ? (
            <div className="flex min-h-[60vh] flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-10 text-center">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30">
                <BookOpen className="h-6 w-6" />
              </div>
              <h2 className="text-lg font-semibold text-zinc-100">
                Selecione ou crie uma disciplina
              </h2>
              <p className="mt-1 max-w-md text-sm text-zinc-400">
                Use o botão &ldquo;Nova Disciplina&rdquo; na barra lateral para
                criar um repositório dedicado de materiais acadêmicos e começar
                a estudar.
              </p>
            </div>
          ) : (
            <>
              <header className="space-y-5 rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-6">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    {disciplinaSelecionada.code && (
                      <span className="rounded-lg bg-indigo-500/15 px-2.5 py-1 font-mono text-xs font-semibold text-indigo-300 ring-1 ring-indigo-500/30">
                        {disciplinaSelecionada.code}
                      </span>
                    )}
                    <h2 className="text-xl font-semibold tracking-tight text-zinc-100 sm:text-2xl">
                      {disciplinaSelecionada.name}
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-400">
                    <span className="inline-flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 text-indigo-400" />
                      <span>
                        {disciplinaSelecionada.documentCount}{" "}
                        {disciplinaSelecionada.documentCount === 1
                          ? "material indexado"
                          : "materiais indexados"}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-zinc-500">
                      <Database className="h-3.5 w-3.5 text-zinc-500" />
                      <span>{disciplinaSelecionada.fileSearchStoreName}</span>
                    </span>
                  </div>
                </div>

                <nav
                  aria-label="Abas da disciplina"
                  className="grid grid-cols-3 gap-2 rounded-xl border border-zinc-800/90 bg-zinc-950/80 p-1.5"
                >
                  <button
                    type="button"
                    onClick={() => setAbaAtiva("chat")}
                    className={`flex cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition sm:text-sm ${
                      abaAtiva === "chat"
                        ? "bg-indigo-600 text-white shadow-xs"
                        : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                    }`}
                  >
                    <MessageSquare className="h-4 w-4 shrink-0" />
                    <span>Chat Tutor</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAbaAtiva("simulado")}
                    className={`flex cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition sm:text-sm ${
                      abaAtiva === "simulado"
                        ? "bg-indigo-600 text-white shadow-xs"
                        : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                    }`}
                  >
                    <ClipboardCheck className="h-4 w-4 shrink-0" />
                    <span>Simulado</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAbaAtiva("materiais")}
                    className={`flex cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition sm:text-sm ${
                      abaAtiva === "materiais"
                        ? "bg-indigo-600 text-white shadow-xs"
                        : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                    }`}
                  >
                    <FolderOpen className="h-4 w-4 shrink-0" />
                    <span>Materiais</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                        abaAtiva === "materiais"
                          ? "bg-white/20 text-white"
                          : "bg-zinc-800 text-zinc-300"
                      }`}
                    >
                      {disciplinaSelecionada.documentCount}
                    </span>
                  </button>
                </nav>
              </header>

              <div className={abaAtiva === "chat" ? "block" : "hidden"}>
                <ChatTutor
                  key={`chat-${disciplinaSelecionada.id}`}
                  disciplinaId={disciplinaSelecionada.id}
                  nomeDisciplina={disciplinaSelecionada.name}
                  quantidadeDocumentos={disciplinaSelecionada.documentCount}
                  aoAbrirAbaMateriais={() => setAbaAtiva("materiais")}
                />
              </div>

              <div className={abaAtiva === "simulado" ? "block" : "hidden"}>
                <GeradorSimulado
                  key={`simulado-${disciplinaSelecionada.id}`}
                  disciplinaId={disciplinaSelecionada.id}
                  nomeDisciplina={disciplinaSelecionada.name}
                  quantidadeDocumentos={disciplinaSelecionada.documentCount}
                  aoAbrirAbaMateriais={() => setAbaAtiva("materiais")}
                />
              </div>

              <div className={abaAtiva === "materiais" ? "block" : "hidden"}>
                <PainelMateriais
                  key={`materiais-${disciplinaSelecionada.id}`}
                  disciplinaId={disciplinaSelecionada.id}
                  documentos={documentos}
                  carregandoDocumentos={carregandoDocumentos}
                  aoEnviarDocumentos={lidarComDocumentosEnviados}
                />
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
