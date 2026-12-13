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
import type { DisciplinaDto } from "@/lib/gemini/tipos";

interface BarraLateralDisciplinasProps {
  disciplinas: DisciplinaDto[];
  disciplinaSelecionadaId: string | null;
  carregandoDisciplinas: boolean;
  aoSelecionarDisciplina: (disciplinaId: string) => void;
  aoCriarDisciplina: (disciplina: DisciplinaDto) => void;
  aoExcluirDisciplina: (disciplinaId: string) => void;
}

function extrairMensagemErro(dados: unknown, padrao: string): string {
  if (
    typeof dados === "object" &&
    dados !== null &&
    "error" in dados &&
    typeof (dados as Record<string, unknown>).error === "string"
  ) {
    return (dados as { error: string }).error;
  }

  return padrao;
}

export function BarraLateralDisciplinas({
  disciplinas,
  disciplinaSelecionadaId,
  carregandoDisciplinas,
  aoSelecionarDisciplina,
  aoCriarDisciplina,
  aoExcluirDisciplina,
}: BarraLateralDisciplinasProps) {
  const [modalAberto, setModalAberto] = useState(false);
  const [nome, setNome] = useState("");
  const [codigo, setCodigo] = useState("");
  const [criando, setCriando] = useState(false);
  const [excluindoId, setExcluindoId] = useState<string | null>(null);
  const [erroFormulario, setErroFormulario] = useState<string | null>(null);

  function fecharModal() {
    if (criando) {
      return;
    }
    setModalAberto(false);
    setNome("");
    setCodigo("");
    setErroFormulario(null);
  }

  async function lidarComCriacao(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErroFormulario(null);
    setCriando(true);

    try {
      const resposta = await fetch("/api/subjects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: nome.trim(),
          code: codigo.trim() || undefined,
        }),
      });

      const dados: unknown = await resposta.json();

      if (!resposta.ok) {
        setErroFormulario(
          extrairMensagemErro(dados, "Não foi possível criar a disciplina.")
        );
        return;
      }

      if (
        typeof dados === "object" &&
        dados !== null &&
        "subject" in dados &&
        typeof (dados as Record<string, unknown>).subject === "object" &&
        (dados as Record<string, unknown>).subject !== null
      ) {
        aoCriarDisciplina((dados as { subject: DisciplinaDto }).subject);
        setModalAberto(false);
        setNome("");
        setCodigo("");
      }
    } catch (erro: unknown) {
      const mensagem =
        erro instanceof Error
          ? "Erro de conexão ao criar a disciplina."
          : "Erro inesperado.";
      setErroFormulario(mensagem);
    } finally {
      setCriando(false);
    }
  }

  async function lidarComExclusao(disciplina: DisciplinaDto) {
    const confirmado = window.confirm(
      `Deseja remover a disciplina "${disciplina.name}" e todos os seus materiais indexados?`
    );
    if (!confirmado) {
      return;
    }

    setExcluindoId(disciplina.id);

    try {
      const resposta = await fetch(`/api/subjects/${disciplina.id}`, {
        method: "DELETE",
      });

      if (resposta.ok) {
        aoExcluirDisciplina(disciplina.id);
      }
    } catch (erro: unknown) {
      const detalhe =
        erro instanceof Error ? erro.message : "Falha na comunicação";
      console.error("Erro ao remover disciplina:", detalhe);
    } finally {
      setExcluindoId(null);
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
            onClick={() => setModalAberto(true)}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          >
            <Plus className="h-4 w-4" />
            <span>Nova Disciplina</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 pb-4">
          <div className="mb-2 px-2 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
            Disciplinas ({disciplinas.length})
          </div>

          {carregandoDisciplinas ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-zinc-400">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
              <span>Carregando disciplinas...</span>
            </div>
          ) : disciplinas.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 px-4 py-8 text-center">
              <BookOpen className="mx-auto mb-2 h-6 w-6 text-zinc-600" />
              <p className="text-xs text-zinc-400">
                Nenhuma disciplina cadastrada ainda.
              </p>
            </div>
          ) : (
            <ul className="space-y-1">
              {disciplinas.map((disciplina) => {
                const selecionada = disciplina.id === disciplinaSelecionadaId;
                const excluindo = excluindoId === disciplina.id;

                return (
                  <li key={disciplina.id} className="group relative">
                    <button
                      type="button"
                      onClick={() => aoSelecionarDisciplina(disciplina.id)}
                      className={`flex w-full cursor-pointer items-start justify-between gap-2 rounded-xl px-3 py-2.5 pr-9 text-left transition ${
                        selecionada
                          ? "bg-zinc-800/90 text-zinc-100 ring-1 ring-zinc-700"
                          : "text-zinc-400 hover:bg-zinc-800/40 hover:text-zinc-200"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          {disciplina.code && (
                            <span className="shrink-0 rounded bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-300">
                              {disciplina.code}
                            </span>
                          )}
                          <span className="truncate text-sm font-medium">
                            {disciplina.name}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-zinc-500">
                          <FileText className="h-3 w-3" />
                          <span>
                            {disciplina.documentCount}{" "}
                            {disciplina.documentCount === 1
                              ? "material"
                              : "materiais"}
                          </span>
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => lidarComExclusao(disciplina)}
                      disabled={excluindo}
                      title="Excluir disciplina"
                      className="absolute top-2.5 right-2 cursor-pointer rounded-lg p-1.5 text-zinc-500 opacity-0 transition hover:bg-red-500/10 hover:text-red-400 focus:opacity-100 group-hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {excluindo ? (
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

      {modalAberto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-zinc-100">
                Nova Disciplina
              </h2>
              <button
                type="button"
                onClick={fecharModal}
                disabled={criando}
                className="cursor-pointer rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200 disabled:cursor-not-allowed"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-1 text-xs text-zinc-400">
              Um repositório semântico exclusivo será inicializado no Gemini
              para indexar os PDFs desta matéria.
            </p>

            <form onSubmit={lidarComCriacao} className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="nome-disciplina"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Nome da Disciplina *
                </label>
                <input
                  id="nome-disciplina"
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  placeholder="Ex.: Pesquisa Operacional"
                  value={nome}
                  onChange={(evento) => setNome(evento.target.value)}
                  disabled={criando}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 placeholder-zinc-600 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="codigo-disciplina"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Código (opcional)
                </label>
                <input
                  id="codigo-disciplina"
                  type="text"
                  maxLength={24}
                  placeholder="Ex.: DCC163"
                  value={codigo}
                  onChange={(evento) => setCodigo(evento.target.value)}
                  disabled={criando}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 placeholder-zinc-600 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              {erroFormulario && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-900/60 bg-red-950/50 px-3.5 py-2.5 text-xs text-red-300"
                >
                  {erroFormulario}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={fecharModal}
                  disabled={criando}
                  className="cursor-pointer rounded-xl border border-zinc-800 px-4 py-2 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={criando}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {criando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>
                    {criando ? "Criando repositório..." : "Salvar Disciplina"}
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
