"use client";

import { useEffect, useRef, useState } from "react";
import {
  BookMarked,
  Bot,
  Check,
  Copy,
  Pencil,
  RefreshCw,
  Send,
  User,
  X,
} from "lucide-react";
import { TextoAcademico } from "@/components/texto-academico";
import type { MensagemChatTutor } from "@/lib/gemini/tipos";

interface ItemMensagemChatProps {
  mensagem: MensagemChatTutor;
  respondendo: boolean;
  podeRefazer: boolean;
  limiteCaracteres: number;
  aoEditarEReenviar: (mensagemId: string, novoConteudo: string) => void;
  aoRefazerResposta: (mensagemId: string) => void;
}

export function ItemMensagemChat({
  mensagem,
  respondendo,
  podeRefazer,
  limiteCaracteres,
  aoEditarEReenviar,
  aoRefazerResposta,
}: ItemMensagemChatProps) {
  const ehUsuario = mensagem.autor === "usuario";
  const possuiImagens = Boolean(mensagem.imagens && mensagem.imagens.length > 0);
  const [copiado, setCopiado] = useState(false);
  const [editando, setEditando] = useState(false);
  const [textoEdicao, setTextoEdicao] = useState(mensagem.conteudo);
  const temporizadorCopiaRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  useEffect(() => {
    return () => {
      if (temporizadorCopiaRef.current) {
        clearTimeout(temporizadorCopiaRef.current);
      }
    };
  }, []);

  async function lidarComCopia() {
    try {
      await navigator.clipboard.writeText(mensagem.conteudo);
      setCopiado(true);

      if (temporizadorCopiaRef.current) {
        clearTimeout(temporizadorCopiaRef.current);
      }

      temporizadorCopiaRef.current = setTimeout(() => {
        setCopiado(false);
      }, 2000);
    } catch (erro: unknown) {
      const detalhe =
        erro instanceof Error ? erro.message : "Falha ao acessar clipboard";
      console.error("Erro ao copiar mensagem:", detalhe);
    }
  }

  function iniciarEdicao() {
    if (respondendo) {
      return;
    }
    setTextoEdicao(mensagem.conteudo);
    setEditando(true);
  }

  function cancelarEdicao() {
    setTextoEdicao(mensagem.conteudo);
    setEditando(false);
  }

  const textoEdicaoValido =
    textoEdicao.trim().length <= limiteCaracteres &&
    (possuiImagens || textoEdicao.trim().length >= 2);

  function confirmarEdicao() {
    if (respondendo || !textoEdicaoValido) {
      return;
    }

    setEditando(false);
    aoEditarEReenviar(mensagem.id, textoEdicao.trim());
  }

  return (
    <div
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
        className={`flex max-w-[88%] flex-col gap-1.5 ${
          ehUsuario ? "items-end" : "items-start"
        } ${editando ? "w-full" : ""}`}
      >
        {editando ? (
          <div className="w-full space-y-3 rounded-2xl border border-indigo-500/50 bg-zinc-950/90 p-3.5">
            {mensagem.imagens && mensagem.imagens.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {mensagem.imagens.map((anexo) => (
                  <div
                    key={anexo.id}
                    className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={anexo.urlPreview}
                      alt={anexo.nome}
                      className="h-16 w-16 object-cover"
                    />
                  </div>
                ))}
              </div>
            )}

            <textarea
              rows={5}
              maxLength={limiteCaracteres}
              value={textoEdicao}
              disabled={respondendo}
              onChange={(evento) => setTextoEdicao(evento.target.value)}
              className="max-h-64 min-h-[96px] w-full resize-y rounded-xl border border-zinc-800 bg-zinc-900/90 px-3 py-2 text-sm leading-relaxed text-zinc-100 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-zinc-500">
                {textoEdicao.length.toLocaleString("pt-BR")} /{" "}
                {limiteCaracteres.toLocaleString("pt-BR")} caracteres
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={cancelarEdicao}
                  disabled={respondendo}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Cancelar</span>
                </button>

                <button
                  type="button"
                  onClick={confirmarEdicao}
                  disabled={respondendo || !textoEdicaoValido}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Salvar e Reenviar</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div
            className={`w-full space-y-3 rounded-2xl px-4 py-3.5 ${
              ehUsuario
                ? "bg-indigo-600 text-white"
                : "border border-zinc-800/90 bg-zinc-950/75 text-zinc-100"
            }`}
          >
            {ehUsuario && mensagem.imagens && mensagem.imagens.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {mensagem.imagens.map((anexo) => (
                  <a
                    key={anexo.id}
                    href={anexo.urlPreview}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`Abrir ${anexo.nome}`}
                    className="block cursor-pointer overflow-hidden rounded-xl border border-white/20 bg-black/20 transition hover:opacity-90"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={anexo.urlPreview}
                      alt={anexo.nome}
                      className="max-h-48 max-w-[220px] object-contain"
                    />
                  </a>
                ))}
              </div>
            )}

            {ehUsuario ? (
              mensagem.conteudo ? (
                <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">
                  {mensagem.conteudo}
                </p>
              ) : null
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
        )}

        {!editando && (
          <div className="flex flex-wrap items-center gap-1 px-1">
            {mensagem.conteudo && (
              <button
                type="button"
                onClick={() => void lidarComCopia()}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] text-zinc-400 transition hover:bg-zinc-800/80 hover:text-zinc-200"
              >
                {copiado ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" />
                    <span className="text-emerald-400">Copiado!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>Copiar</span>
                  </>
                )}
              </button>
            )}

            {ehUsuario && (
              <button
                type="button"
                onClick={iniciarEdicao}
                disabled={respondendo}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] text-zinc-400 transition hover:bg-zinc-800/80 hover:text-zinc-200 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Pencil className="h-3 w-3" />
                <span>Editar</span>
              </button>
            )}

            {!ehUsuario && podeRefazer && (
              <button
                type="button"
                onClick={() => aoRefazerResposta(mensagem.id)}
                disabled={respondendo}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] text-zinc-400 transition hover:bg-zinc-800/80 hover:text-zinc-200 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Refazer resposta</span>
              </button>
            )}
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
}
