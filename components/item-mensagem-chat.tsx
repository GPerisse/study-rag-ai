"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
} from "react";
import {
  BookMarked,
  Bot,
  Check,
  Copy,
  Image as ImageIcon,
  ImagePlus,
  Pencil,
  RefreshCw,
  Send,
  User,
  X,
} from "lucide-react";
import { TextoAcademico } from "@/components/texto-academico";
import {
  TIPOS_MIME_IMAGEM_CHAT,
  type AnexoImagemChat,
  type MensagemChatTutor,
} from "@/lib/gemini/tipos";

interface ItemMensagemChatProps {
  mensagem: MensagemChatTutor;
  respondendo: boolean;
  podeRefazer: boolean;
  limiteCaracteres: number;
  maximoImagens: number;
  tamanhoMaximoImagemBytes: number;
  tamanhoMaximoTotalImagensBytes: number;
  aoEditarEReenviar: (
    mensagemId: string,
    novoConteudo: string,
    novasImagens: AnexoImagemChat[]
  ) => void;
  aoRefazerResposta: (mensagemId: string) => void;
}

const TIPOS_IMAGEM_PERMITIDOS_SET = new Set<string>(TIPOS_MIME_IMAGEM_CHAT);

function calcularTotalBytesAnexos(anexos: readonly AnexoImagemChat[]): number {
  return anexos.reduce((soma, item) => soma + item.arquivo.size, 0);
}

export function ItemMensagemChat({
  mensagem,
  respondendo,
  podeRefazer,
  limiteCaracteres,
  maximoImagens,
  tamanhoMaximoImagemBytes,
  tamanhoMaximoTotalImagensBytes,
  aoEditarEReenviar,
  aoRefazerResposta,
}: ItemMensagemChatProps) {
  const ehUsuario = mensagem.autor === "usuario";
  const [copiado, setCopiado] = useState(false);
  const [editando, setEditando] = useState(false);
  const [textoEdicao, setTextoEdicao] = useState(mensagem.conteudo);
  const [imagensEdicao, setImagensEdicao] = useState<AnexoImagemChat[]>([]);
  const [erroEdicao, setErroEdicao] = useState<string | null>(null);

  const temporizadorCopiaRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const inputAdicionarImagemRef = useRef<HTMLInputElement | null>(null);
  const urlsNovasCriadasNaEdicaoRef = useRef<Set<string>>(new Set());

  function revogarUrlsNovasDaEdicao() {
    const urlsNovas = urlsNovasCriadasNaEdicaoRef.current;
    for (const url of urlsNovas) {
      URL.revokeObjectURL(url);
    }
    urlsNovas.clear();
  }

  useEffect(() => {
    const urlsNovas = urlsNovasCriadasNaEdicaoRef.current;

    return () => {
      if (temporizadorCopiaRef.current) {
        clearTimeout(temporizadorCopiaRef.current);
      }

      for (const url of urlsNovas) {
        URL.revokeObjectURL(url);
      }
      urlsNovas.clear();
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

    revogarUrlsNovasDaEdicao();
    setTextoEdicao(mensagem.conteudo);
    setImagensEdicao(mensagem.imagens ? [...mensagem.imagens] : []);
    setErroEdicao(null);
    setEditando(true);
  }

  function cancelarEdicao() {
    revogarUrlsNovasDaEdicao();
    setTextoEdicao(mensagem.conteudo);
    setImagensEdicao([]);
    setErroEdicao(null);
    setEditando(false);
  }

  function criarAnexoTemporarioEdicao(
    arquivo: File,
    indice: number
  ): AnexoImagemChat {
    const urlPreview = URL.createObjectURL(arquivo);
    urlsNovasCriadasNaEdicaoRef.current.add(urlPreview);

    const extensao = arquivo.type.split("/")[1] || "png";
    const nome =
      arquivo.name && arquivo.name !== "image.png"
        ? arquivo.name
        : `print-editado-${Date.now()}-${indice + 1}.${extensao}`;

    return {
      id: `img-ed-${Date.now()}-${indice}-${Math.random().toString(36).slice(2, 7)}`,
      arquivo,
      urlPreview,
      nome,
    };
  }

  function adicionarImagensNaEdicao(novosArquivos: File[]) {
    if (novosArquivos.length === 0) {
      return;
    }

    setErroEdicao(null);

    if (imagensEdicao.length + novosArquivos.length > maximoImagens) {
      setErroEdicao(
        `Você pode manter no máximo ${maximoImagens} imagens por mensagem.`
      );
      return;
    }

    for (const arquivo of novosArquivos) {
      if (!TIPOS_IMAGEM_PERMITIDOS_SET.has(arquivo.type)) {
        setErroEdicao(
          `Formato inválido em "${arquivo.name || "imagem"}". Utilize PNG, JPEG ou WEBP.`
        );
        return;
      }

      if (arquivo.size > tamanhoMaximoImagemBytes) {
        setErroEdicao(
          `A imagem "${arquivo.name || "anexada"}" excede o limite de 5 MB.`
        );
        return;
      }
    }

    const bytesAtuais = calcularTotalBytesAnexos(imagensEdicao);
    const bytesNovos = novosArquivos.reduce((soma, arq) => soma + arq.size, 0);
    if (bytesAtuais + bytesNovos > tamanhoMaximoTotalImagensBytes) {
      setErroEdicao(
        "O tamanho total acumulado das imagens na mensagem não pode ultrapassar 25 MB."
      );
      return;
    }

    const novosAnexos = novosArquivos.map((arq, idx) =>
      criarAnexoTemporarioEdicao(arq, idx)
    );
    setImagensEdicao((atual) => [...atual, ...novosAnexos]);
  }

  function removerImagemDaEdicao(anexoId: string) {
    setErroEdicao(null);
    setImagensEdicao((atual) => {
      const alvo = atual.find((item) => item.id === anexoId);
      if (alvo && urlsNovasCriadasNaEdicaoRef.current.has(alvo.urlPreview)) {
        URL.revokeObjectURL(alvo.urlPreview);
        urlsNovasCriadasNaEdicaoRef.current.delete(alvo.urlPreview);
      }
      return atual.filter((item) => item.id !== anexoId);
    });
  }

  function lidarComInputImagemEdicao(evento: ChangeEvent<HTMLInputElement>) {
    const selecionados = Array.from(evento.target.files ?? []);
    evento.target.value = "";
    adicionarImagensNaEdicao(selecionados);
  }

  function lidarComColarNaEdicao(evento: ClipboardEvent<HTMLTextAreaElement>) {
    if (respondendo) {
      return;
    }

    const itens = Array.from(evento.clipboardData?.items ?? []);
    const arquivosImagem: File[] = [];

    for (const item of itens) {
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const arquivo = item.getAsFile();
        if (arquivo) {
          arquivosImagem.push(arquivo);
        }
      }
    }

    if (arquivosImagem.length === 0) {
      return;
    }

    const textoColado = evento.clipboardData.getData("text/plain");
    if (!textoColado) {
      evento.preventDefault();
    }

    adicionarImagensNaEdicao(arquivosImagem);
  }

  const podeSalvarEdicao =
    textoEdicao.trim().length <= limiteCaracteres &&
    (textoEdicao.trim().length > 0 || imagensEdicao.length > 0);

  function confirmarEdicao() {
    if (respondendo || !podeSalvarEdicao) {
      return;
    }

    urlsNovasCriadasNaEdicaoRef.current.clear();
    const imagensFinais = [...imagensEdicao];
    setEditando(false);
    setErroEdicao(null);
    aoEditarEReenviar(mensagem.id, textoEdicao.trim(), imagensFinais);
  }

  return (
    <div
      className={`flex items-start gap-2.5 sm:gap-3 ${
        ehUsuario ? "justify-end" : "justify-start"
      }`}
    >
      {!ehUsuario && (
        <div
          aria-hidden="true"
          className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30"
        >
          <Bot className="h-4 w-4" />
        </div>
      )}

      <div
        className={`flex min-w-0 flex-col gap-1.5 ${
          editando
            ? "w-full max-w-[95%]"
            : ehUsuario
              ? "max-w-[90%] items-end sm:max-w-[82%]"
              : "flex-1 max-w-[96%] items-start sm:max-w-[94%]"
        }`}
      >
        {editando ? (
          <div className="w-full space-y-3 rounded-2xl border border-indigo-500/50 bg-zinc-950/90 p-3.5 sm:p-4">
            {imagensEdicao.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-zinc-400">
                  <span>
                    {imagensEdicao.length}/{maximoImagens} imagens
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {imagensEdicao.map((anexo) => (
                    <div
                      key={anexo.id}
                      className="relative overflow-hidden rounded-xl border border-zinc-700/80 bg-zinc-900"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={anexo.urlPreview}
                        alt={anexo.nome}
                        className="h-16 w-16 object-cover"
                      />
                      <button
                        type="button"
                        disabled={respondendo}
                        onClick={() => removerImagemDaEdicao(anexo.id)}
                        aria-label={`Remover imagem ${anexo.nome}`}
                        title="Remover imagem"
                        className="absolute top-1 right-1 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-black/75 text-zinc-200 transition hover:bg-red-600 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <textarea
              rows={5}
              aria-label="Editar texto da mensagem"
              maxLength={limiteCaracteres}
              value={textoEdicao}
              disabled={respondendo}
              placeholder="Edite sua pergunta ou cole prints com Ctrl+V..."
              onChange={(evento) => setTextoEdicao(evento.target.value)}
              onPaste={lidarComColarNaEdicao}
              className="max-h-64 min-h-[96px] w-full resize-y rounded-xl border border-zinc-800 bg-zinc-900/90 px-3 py-2 text-sm leading-relaxed text-zinc-100 placeholder-zinc-600 transition focus-visible:border-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            />

            {erroEdicao && (
              <div
                role="alert"
                className="rounded-xl border border-red-900/60 bg-red-950/50 px-3 py-2 text-xs text-red-300"
              >
                {erroEdicao}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={inputAdicionarImagemRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  onChange={lidarComInputImagemEdicao}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={
                    respondendo || imagensEdicao.length >= maximoImagens
                  }
                  onClick={() => inputAdicionarImagemRef.current?.click()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/80 px-2.5 py-1.5 text-xs text-zinc-300 transition hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ImagePlus className="h-3.5 w-3.5 text-indigo-400" />
                  <span>Adicionar imagem</span>
                </button>

                <span className="text-[11px] text-zinc-500">
                  {textoEdicao.length.toLocaleString("pt-BR")} /{" "}
                  {limiteCaracteres.toLocaleString("pt-BR")} caracteres
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={cancelarEdicao}
                  disabled={respondendo}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Cancelar</span>
                </button>

                <button
                  type="button"
                  onClick={confirmarEdicao}
                  disabled={respondendo || !podeSalvarEdicao}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Salvar e Reenviar</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div
            className={`min-w-0 space-y-3 rounded-2xl px-4 py-3.5 sm:px-5 sm:py-4 ${
              ehUsuario
                ? "bg-indigo-600 text-white"
                : "w-full border border-zinc-800/90 bg-zinc-950/75 text-zinc-100"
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
                    aria-label={`Abrir imagem ${anexo.nome} em nova aba`}
                    title={`Abrir ${anexo.nome}`}
                    className="block cursor-pointer overflow-hidden rounded-xl border border-white/20 bg-black/20 transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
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

            {ehUsuario &&
              (!mensagem.imagens || mensagem.imagens.length === 0) &&
              mensagem.metadadosImagens &&
              mensagem.metadadosImagens.count > 0 && (
                <div className="inline-flex flex-wrap items-center gap-1.5 rounded-xl bg-white/15 px-2.5 py-1 text-xs text-indigo-100">
                  <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {mensagem.metadadosImagens.count === 1
                      ? `1 imagem enviada (${mensagem.metadadosImagens.names[0] ?? "anexo"})`
                      : `${mensagem.metadadosImagens.count} imagens enviadas (${mensagem.metadadosImagens.names.join(", ")})`}
                  </span>
                </div>
              )}

            {ehUsuario ? (
              mensagem.conteudo ? (
                <p className="text-sm leading-relaxed break-words whitespace-pre-wrap sm:text-[15px]">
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

                  <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                    {mensagem.citacoes.map((citacao) => (
                      <article
                        key={citacao.title}
                        className="min-w-0 rounded-xl border border-zinc-800/90 bg-zinc-900/70 p-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="max-w-[220px] truncate text-xs font-semibold text-zinc-100">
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
                className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] text-zinc-400 transition hover:bg-zinc-800/80 hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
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
                className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] text-zinc-400 transition hover:bg-zinc-800/80 hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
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
                className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] text-zinc-400 transition hover:bg-zinc-800/80 hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Refazer resposta</span>
              </button>
            )}
          </div>
        )}
      </div>

      {ehUsuario && (
        <div
          aria-hidden="true"
          className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-zinc-800 text-zinc-300"
        >
          <User className="h-4 w-4" />
        </div>
      )}
    </div>
  );
}
