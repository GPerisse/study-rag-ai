"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  BookMarked,
  Bot,
  Eraser,
  Loader2,
  Send,
  User,
} from "lucide-react";
import { TextoAcademico } from "@/components/texto-academico";
import {
  TIPOS_MATERIAL_DISCIPLINA,
  type CitacaoEstudo,
  type MensagemChatTutor,
  type TipoMaterialDisciplina,
  type TurnoHistoricoChat,
} from "@/lib/gemini/tipos";

interface ChatTutorProps {
  disciplinaId: string;
  nomeDisciplina: string;
  quantidadeDocumentos: number;
  aoAbrirAbaMateriais: () => void;
}

type FiltroMaterial = "TODOS" | TipoMaterialDisciplina;

const ROTULOS_FILTRO: Record<FiltroMaterial, string> = {
  TODOS: "Todos",
  SLIDE: "Slide",
  LISTA: "Lista",
  PROVA: "Prova",
  RESUMO: "Resumo",
};

const OPCOES_FILTRO: FiltroMaterial[] = [
  "TODOS",
  ...TIPOS_MATERIAL_DISCIPLINA,
];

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

export function ChatTutor({
  disciplinaId,
  nomeDisciplina,
  quantidadeDocumentos,
  aoAbrirAbaMateriais,
}: ChatTutorProps) {
  const [mensagens, setMensagens] = useState<MensagemChatTutor[]>([]);
  const [entrada, setEntrada] = useState("");
  const [filtroMaterial, setFiltroMaterial] =
    useState<FiltroMaterial>("TODOS");
  const [respondendo, setRespondendo] = useState(false);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  const fimListaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    fimListaRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [mensagens, respondendo]);

  async function enviarPergunta() {
    const perguntaLimpa = entrada.trim();
    if (perguntaLimpa.length < 2 || respondendo) {
      return;
    }

    if (quantidadeDocumentos === 0) {
      setErroEnvio(
        "Envie pelo menos um PDF na aba Materiais antes de iniciar o chat."
      );
      return;
    }

    setErroEnvio(null);

    const historicoRecente: TurnoHistoricoChat[] = mensagens
      .slice(-12)
      .map((msg) => ({
        role: msg.autor === "usuario" ? "user" : "assistant",
        content: msg.conteudo,
      }));

    const mensagemUsuario: MensagemChatTutor = {
      id: `usr-${Date.now()}`,
      autor: "usuario",
      conteudo: perguntaLimpa,
      criadaEm: new Date().toISOString(),
    };

    setMensagens((anterior) => [...anterior, mensagemUsuario]);
    setEntrada("");
    setRespondendo(true);

    try {
      const resposta = await fetch(`/api/subjects/${disciplinaId}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: perguntaLimpa,
          materialType:
            filtroMaterial === "TODOS" ? undefined : filtroMaterial,
          history: historicoRecente,
        }),
      });

      const dados: unknown = await resposta.json();

      if (!resposta.ok) {
        setErroEnvio(
          extrairMensagemErro(
            dados,
            "Não foi possível obter resposta do tutor."
          )
        );
        return;
      }

      if (
        typeof dados === "object" &&
        dados !== null &&
        "answer" in dados &&
        typeof (dados as Record<string, unknown>).answer === "string" &&
        "citations" in dados &&
        Array.isArray((dados as Record<string, unknown>).citations)
      ) {
        const resultado = dados as {
          answer: string;
          citations: CitacaoEstudo[];
        };

        const mensagemAssistente: MensagemChatTutor = {
          id: `ast-${Date.now()}`,
          autor: "assistente",
          conteudo: resultado.answer,
          citacoes: resultado.citations,
          criadaEm: new Date().toISOString(),
        };

        setMensagens((anterior) => [...anterior, mensagemAssistente]);
      }
    } catch (erro: unknown) {
      const detalhe =
        erro instanceof Error
          ? "Falha de conexão ao conversar com o tutor."
          : "Erro inesperado.";
      setErroEnvio(detalhe);
    } finally {
      setRespondendo(false);
    }
  }

  function lidarComSubmit(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    void enviarPergunta();
  }

  function lidarComAtalhoTeclado(evento: KeyboardEvent<HTMLTextAreaElement>) {
    if (evento.key === "Enter" && !evento.shiftKey) {
      evento.preventDefault();
      void enviarPergunta();
    }
  }

  return (
    <section className="flex flex-col rounded-2xl border border-zinc-800/90 bg-zinc-900/60">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 px-5 py-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-medium text-zinc-400">
            Fonte:
          </span>
          {OPCOES_FILTRO.map((opcao) => {
            const ativo = filtroMaterial === opcao;
            return (
              <button
                key={opcao}
                type="button"
                disabled={respondendo}
                onClick={() => setFiltroMaterial(opcao)}
                className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
                  ativo
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "bg-zinc-950/70 text-zinc-400 ring-1 ring-zinc-800 hover:bg-zinc-800/70 hover:text-zinc-200"
                }`}
              >
                {ROTULOS_FILTRO[opcao]}
              </button>
            );
          })}
        </div>

        {mensagens.length > 0 && (
          <button
            type="button"
            disabled={respondendo}
            onClick={() => {
              setMensagens([]);
              setErroEnvio(null);
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-200 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Eraser className="h-3.5 w-3.5" />
            <span>Limpar conversa</span>
          </button>
        )}
      </div>

      <div className="max-h-[58vh] min-h-[340px] flex-1 space-y-5 overflow-y-auto px-5 py-5">
        {quantidadeDocumentos === 0 ? (
          <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center">
            <Bot className="mb-3 h-8 w-8 text-zinc-600" />
            <p className="text-sm font-medium text-zinc-200">
              Nenhum material indexado em {nomeDisciplina}
            </p>
            <p className="mt-1 max-w-sm text-xs text-zinc-400">
              Adicione slides, listas ou provas em PDF para conversar com o
              tutor fundamentado nos seus arquivos.
            </p>
            <button
              type="button"
              onClick={aoAbrirAbaMateriais}
              className="mt-4 cursor-pointer rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-500"
            >
              Enviar Materiais Agora
            </button>
          </div>
        ) : mensagens.length === 0 ? (
          <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30">
              <Bot className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-zinc-200">
              Tutor de {nomeDisciplina} pronto
            </p>
            <p className="mt-1 max-w-md text-xs text-zinc-400">
              Tire dúvidas conceituais, peça demonstrações passo a passo com
              fórmulas LaTeX ou aprofunde tópicos mantendo o contexto da
              conversa.
            </p>
          </div>
        ) : (
          mensagens.map((mensagem) => {
            const ehUsuario = mensagem.autor === "usuario";

            return (
              <div
                key={mensagem.id}
                className={`flex items-start gap-3 ${
                  ehUsuario ? "justify-end" : "justify-start"
                }`}
              >
                {!ehUsuario && (
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30">
                    <Bot className="h-4 w-4" />
                  </div>
                )}

                <div
                  className={`max-w-[88%] space-y-3 rounded-2xl px-4 py-3.5 ${
                    ehUsuario
                      ? "bg-indigo-600 text-white"
                      : "border border-zinc-800/90 bg-zinc-950/75 text-zinc-100"
                  }`}
                >
                  {ehUsuario ? (
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">
                      {mensagem.conteudo}
                    </p>
                  ) : (
                    <TextoAcademico conteudo={mensagem.conteudo} />
                  )}

                  {!ehUsuario &&
                    mensagem.citacoes &&
                    mensagem.citacoes.length > 0 && (
                      <div className="space-y-2 border-t border-zinc-800/80 pt-3">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
                          <BookMarked className="h-3.5 w-3.5 text-indigo-400" />
                          <span>
                            Fontes Consultadas ({mensagem.citacoes.length})
                          </span>
                        </div>

                        <div className="grid gap-2 sm:grid-cols-2">
                          {mensagem.citacoes.map((citacao) => (
                            <article
                              key={citacao.title}
                              className="rounded-xl border border-zinc-800/90 bg-zinc-900/70 p-2.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-1.5">
                                <span className="max-w-[180px] truncate text-xs font-semibold text-zinc-100">
                                  {citacao.title}
                                </span>
                                {citacao.pages.length > 0 ? (
                                  <span className="rounded-md bg-indigo-500/15 px-2 py-0.5 text-[10px] font-medium text-indigo-300 ring-1 ring-indigo-500/30">
                                    {citacao.pages.length === 1
                                      ? `Pág. ${citacao.pages[0]}`
                                      : `Págs. ${citacao.pages.join(", ")}`}
                                  </span>
                                ) : (
                                  <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[10px] font-medium text-zinc-300">
                                    Trecho citado
                                  </span>
                                )}
                              </div>

                              {citacao.excerpt && (
                                <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-zinc-400">
                                  &ldquo;{citacao.excerpt}&rdquo;
                                </p>
                              )}
                            </article>
                          ))}
                        </div>
                      </div>
                    )}
                </div>

                {ehUsuario && (
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-zinc-800 text-zinc-300">
                    <User className="h-4 w-4" />
                  </div>
                )}
              </div>
            );
          })
        )}

        {respondendo && (
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30">
              <Bot className="h-4 w-4" />
            </div>
            <div className="inline-flex items-center gap-2.5 rounded-2xl border border-zinc-800/90 bg-zinc-950/75 px-4 py-3 text-xs text-zinc-300">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" />
              <span>Consultando materiais e formulando explicação...</span>
            </div>
          </div>
        )}

        <div ref={fimListaRef} />
      </div>

      <form
        onSubmit={lidarComSubmit}
        className="space-y-3 border-t border-zinc-800/80 bg-zinc-950/40 p-4"
      >
        {erroEnvio && (
          <div
            role="alert"
            className="rounded-xl border border-red-900/60 bg-red-950/50 px-3.5 py-2 text-xs text-red-300"
          >
            {erroEnvio}
          </div>
        )}

        <div className="flex items-end gap-2.5">
          <textarea
            rows={2}
            maxLength={2000}
            disabled={respondendo || quantidadeDocumentos === 0}
            placeholder={
              quantidadeDocumentos === 0
                ? "Indexe ao menos um PDF para habilitar o chat..."
                : "Escreva sua dúvida (Enter para enviar, Shift+Enter para nova linha)..."
            }
            value={entrada}
            onChange={(evento) => setEntrada(evento.target.value)}
            onKeyDown={lidarComAtalhoTeclado}
            className="min-h-[44px] flex-1 resize-none rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:opacity-60"
          />

          <button
            type="submit"
            disabled={
              respondendo ||
              quantidadeDocumentos === 0 ||
              entrada.trim().length < 2
            }
            className="inline-flex h-[44px] shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-indigo-600 px-4 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {respondendo ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            <span className="hidden sm:inline">Enviar</span>
          </button>
        </div>
      </form>
    </section>
  );
}
