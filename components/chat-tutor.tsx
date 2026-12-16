"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  Bot,
  Eraser,
  FileUp,
  ImagePlus,
  Loader2,
  Send,
  Square,
  X,
} from "lucide-react";
import { ItemMensagemChat } from "@/components/item-mensagem-chat";
import {
  TIPOS_MATERIAL_DISCIPLINA,
  TIPOS_MIME_IMAGEM_CHAT,
  type AnexoImagemChat,
  type CitacaoEstudo,
  type MensagemChatPersistidaDto,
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

interface RespostaApiConsulta {
  answer: string;
  citations: CitacaoEstudo[];
  userMessage?: MensagemChatPersistidaDto;
  assistantMessage?: MensagemChatPersistidaDto;
}

type FiltroMaterial = "TODOS" | TipoMaterialDisciplina;

const LIMITE_CARACTERES_MENSAGEM = 20_000;
const TAMANHO_MAXIMO_IMPORTACAO_BYTES = 100 * 1024;
const TAMANHO_MAXIMO_IMAGEM_BYTES = 5 * 1024 * 1024;
const TAMANHO_MAXIMO_TOTAL_IMAGENS_BYTES = 25 * 1024 * 1024;
const MAXIMO_IMAGENS_ANEXADAS = 10;
const ALTURA_MAXIMA_CAMPO_PX = 220;

const TIPOS_IMAGEM_PERMITIDOS_SET = new Set<string>(TIPOS_MIME_IMAGEM_CHAT);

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

function montarHistoricoApi(
  mensagensAnteriores: MensagemChatTutor[]
): TurnoHistoricoChat[] {
  return mensagensAnteriores
    .slice(-12)
    .filter((msg) => msg.conteudo.trim().length > 0)
    .map((msg) => ({
      role: msg.autor === "usuario" ? "user" : "assistant",
      content: msg.conteudo,
    }));
}

function converterPersistidaParaMensagem(
  persistida: MensagemChatPersistidaDto
): MensagemChatTutor {
  return {
    id: persistida.id,
    autor: persistida.role === "USER" ? "usuario" : "assistente",
    conteudo: persistida.content,
    citacoes:
      persistida.citations.length > 0 ? persistida.citations : undefined,
    metadadosImagens: persistida.imageMeta,
    criadaEm: persistida.createdAt,
  };
}

function ehErroDeCancelamento(erro: unknown, signal: AbortSignal): boolean {
  if (signal.aborted) {
    return true;
  }
  if (erro instanceof DOMException && erro.name === "AbortError") {
    return true;
  }
  if (erro instanceof Error && erro.name === "AbortError") {
    return true;
  }
  return false;
}

function somarBytesAnexos(anexos: readonly AnexoImagemChat[]): number {
  return anexos.reduce((soma, item) => soma + item.arquivo.size, 0);
}

export function ChatTutor({
  disciplinaId,
  nomeDisciplina,
  quantidadeDocumentos,
  aoAbrirAbaMateriais,
}: ChatTutorProps) {
  const [mensagens, setMensagens] = useState<MensagemChatTutor[]>([]);
  const [carregandoHistorico, setCarregandoHistorico] = useState(true);
  const [limpandoConversa, setLimpandoConversa] = useState(false);
  const [entrada, setEntrada] = useState("");
  const [imagensPendentes, setImagensPendentes] = useState<AnexoImagemChat[]>(
    []
  );
  const [filtroMaterial, setFiltroMaterial] =
    useState<FiltroMaterial>("TODOS");
  const [respondendo, setRespondendo] = useState(false);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  const [geracaoInterrompida, setGeracaoInterrompida] = useState(false);

  const fimListaRef = useRef<HTMLDivElement | null>(null);
  const campoTextoRef = useRef<HTMLTextAreaElement | null>(null);
  const inputImportacaoRef = useRef<HTMLInputElement | null>(null);
  const inputImagensRef = useRef<HTMLInputElement | null>(null);
  const controladorAbortRef = useRef<AbortController | null>(null);
  const urlsCriadasRef = useRef<Set<string>>(new Set());

  function registrarAnexoImagem(arquivo: File, indice: number): AnexoImagemChat {
    const urlPreview = URL.createObjectURL(arquivo);
    urlsCriadasRef.current.add(urlPreview);

    const extensao = arquivo.type.split("/")[1] || "png";
    const nome =
      arquivo.name && arquivo.name !== "image.png"
        ? arquivo.name
        : `print-${Date.now()}-${indice + 1}.${extensao}`;

    return {
      id: `img-${Date.now()}-${indice}-${Math.random().toString(36).slice(2, 7)}`,
      arquivo,
      urlPreview,
      nome,
    };
  }

  function revogarListaAnexos(anexos?: AnexoImagemChat[]) {
    if (!anexos?.length) {
      return;
    }

    for (const anexo of anexos) {
      if (urlsCriadasRef.current.has(anexo.urlPreview)) {
        URL.revokeObjectURL(anexo.urlPreview);
        urlsCriadasRef.current.delete(anexo.urlPreview);
      }
    }
  }

  function revogarAnexosDeMensagens(listaMensagens: MensagemChatTutor[]) {
    for (const msg of listaMensagens) {
      revogarListaAnexos(msg.imagens);
    }
  }

  useEffect(() => {
    const conjuntoUrls = urlsCriadasRef.current;

    return () => {
      controladorAbortRef.current?.abort();
      controladorAbortRef.current = null;

      for (const url of conjuntoUrls) {
        URL.revokeObjectURL(url);
      }
      conjuntoUrls.clear();
    };
  }, []);

  useEffect(() => {
    let cancelado = false;

    async function carregarHistoricoPersistido() {
      try {
        const resposta = await fetch(`/api/subjects/${disciplinaId}/messages`);
        const dados: unknown = await resposta.json();

        if (cancelado) {
          return;
        }

        if (
          resposta.ok &&
          typeof dados === "object" &&
          dados !== null &&
          "messages" in dados &&
          Array.isArray((dados as Record<string, unknown>).messages)
        ) {
          const historicoSalvo = (
            dados as { messages: MensagemChatPersistidaDto[] }
          ).messages.map(converterPersistidaParaMensagem);

          setMensagens(historicoSalvo);
        }
      } catch (erro: unknown) {
        if (!cancelado) {
          const detalhe =
            erro instanceof Error
              ? erro.message
              : "Erro ao carregar histórico salvo";
          console.error("[chat-tutor] Falha ao carregar histórico:", detalhe);
        }
      } finally {
        if (!cancelado) {
          setCarregandoHistorico(false);
        }
      }
    }

    void carregarHistoricoPersistido();

    return () => {
      cancelado = true;
    };
  }, [disciplinaId]);

  useEffect(() => {
    if (carregandoHistorico) {
      return;
    }
    fimListaRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [mensagens.length, respondendo, geracaoInterrompida, carregandoHistorico]);

  useEffect(() => {
    const campo = campoTextoRef.current;
    if (!campo) {
      return;
    }

    campo.style.height = "auto";
    campo.style.height = `${Math.min(
      campo.scrollHeight,
      ALTURA_MAXIMA_CAMPO_PX
    )}px`;
  }, [entrada]);

  function adicionarArquivosDeImagem(novosArquivos: File[]) {
    if (novosArquivos.length === 0) {
      return;
    }

    setErroEnvio(null);

    if (
      imagensPendentes.length + novosArquivos.length >
      MAXIMO_IMAGENS_ANEXADAS
    ) {
      setErroEnvio(
        `Você pode anexar no máximo ${MAXIMO_IMAGENS_ANEXADAS} imagens por mensagem.`
      );
      return;
    }

    for (const arquivo of novosArquivos) {
      if (!TIPOS_IMAGEM_PERMITIDOS_SET.has(arquivo.type)) {
        setErroEnvio(
          `Formato inválido em "${arquivo.name || "imagem"}". Utilize PNG, JPEG ou WEBP.`
        );
        return;
      }

      if (arquivo.size > TAMANHO_MAXIMO_IMAGEM_BYTES) {
        setErroEnvio(
          `A imagem "${arquivo.name || "anexada"}" excede o limite de 5 MB.`
        );
        return;
      }
    }

    const bytesPendentes = somarBytesAnexos(imagensPendentes);
    const bytesNovos = novosArquivos.reduce((soma, arq) => soma + arq.size, 0);
    if (bytesPendentes + bytesNovos > TAMANHO_MAXIMO_TOTAL_IMAGENS_BYTES) {
      setErroEnvio(
        "O tamanho total acumulado das imagens na mensagem não pode ultrapassar 25 MB."
      );
      return;
    }

    const novosAnexos = novosArquivos.map((arq, idx) =>
      registrarAnexoImagem(arq, idx)
    );
    setImagensPendentes((atual) => [...atual, ...novosAnexos]);
  }

  function removerImagemPendente(anexoId: string) {
    setImagensPendentes((atual) => {
      const alvo = atual.find((item) => item.id === anexoId);
      if (alvo) {
        revogarListaAnexos([alvo]);
      }
      return atual.filter((item) => item.id !== anexoId);
    });
  }

  function lidarComSelecaoImagens(evento: ChangeEvent<HTMLInputElement>) {
    const selecionados = Array.from(evento.target.files ?? []);
    evento.target.value = "";
    adicionarArquivosDeImagem(selecionados);
  }

  function lidarComColarNoCampo(evento: ClipboardEvent<HTMLTextAreaElement>) {
    if (respondendo || carregandoHistorico || quantidadeDocumentos === 0) {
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

    const textoAreaTransferencia = evento.clipboardData.getData("text/plain");
    if (!textoAreaTransferencia) {
      evento.preventDefault();
    }

    adicionarArquivosDeImagem(arquivosImagem);
  }

  function pararResposta() {
    const controladorAtivo = controladorAbortRef.current;
    if (!controladorAtivo) {
      return;
    }

    controladorAbortRef.current = null;
    controladorAtivo.abort();
  }

  async function solicitarRespostaTutor(opcoes: {
    historicoValido: MensagemChatTutor[];
    perguntaTexto: string;
    idMensagemUsuario: string;
    imagensDoTurno?: AnexoImagemChat[];
    truncarAPartirDeId?: string;
  }) {
    const {
      historicoValido,
      perguntaTexto,
      idMensagemUsuario,
      imagensDoTurno,
      truncarAPartirDeId,
    } = opcoes;

    controladorAbortRef.current?.abort();
    const controlador = new AbortController();
    controladorAbortRef.current = controlador;

    setErroEnvio(null);
    setGeracaoInterrompida(false);
    setRespondendo(true);

    const historicoSerializavel = montarHistoricoApi(historicoValido);
    const tipoSelecionado =
      filtroMaterial === "TODOS" ? undefined : filtroMaterial;
    const quantidadeAnteriorMantida = historicoValido.length;

    try {
      let resposta: Response;

      if (imagensDoTurno && imagensDoTurno.length > 0) {
        const formData = new FormData();
        formData.append("question", perguntaTexto);
        formData.append("keepMessageCount", String(quantidadeAnteriorMantida));
        if (tipoSelecionado) {
          formData.append("materialType", tipoSelecionado);
        }
        if (truncarAPartirDeId) {
          formData.append("truncateFromMessageId", truncarAPartirDeId);
        }
        if (historicoSerializavel.length > 0) {
          formData.append("history", JSON.stringify(historicoSerializavel));
        }
        for (const anexo of imagensDoTurno) {
          formData.append("images", anexo.arquivo, anexo.nome);
        }

        resposta = await fetch(`/api/subjects/${disciplinaId}/ask`, {
          method: "POST",
          body: formData,
          signal: controlador.signal,
        });
      } else {
        resposta = await fetch(`/api/subjects/${disciplinaId}/ask`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question: perguntaTexto,
            materialType: tipoSelecionado,
            history: historicoSerializavel,
            truncateFromMessageId: truncarAPartirDeId,
            keepMessageCount: quantidadeAnteriorMantida,
          }),
          signal: controlador.signal,
        });
      }

      if (controlador.signal.aborted) {
        setGeracaoInterrompida(true);
        return;
      }

      const dados: unknown = await resposta.json();

      if (controlador.signal.aborted) {
        setGeracaoInterrompida(true);
        return;
      }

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
        const resultado = dados as RespostaApiConsulta;

        const idUsuarioDefinitivo =
          resultado.userMessage?.id ?? idMensagemUsuario;
        const idAssistenteDefinitivo =
          resultado.assistantMessage?.id ?? `ast-${Date.now()}`;

        const mensagemAssistente: MensagemChatTutor = {
          id: idAssistenteDefinitivo,
          autor: "assistente",
          conteudo: resultado.answer,
          citacoes: resultado.citations,
          criadaEm:
            resultado.assistantMessage?.createdAt ?? new Date().toISOString(),
        };

        setMensagens((anterior) => [
          ...anterior.map((msg) =>
            msg.id === idMensagemUsuario
              ? {
                  ...msg,
                  id: idUsuarioDefinitivo,
                  metadadosImagens:
                    resultado.userMessage?.imageMeta ?? msg.metadadosImagens,
                  criadaEm: resultado.userMessage?.createdAt ?? msg.criadaEm,
                }
              : msg
          ),
          mensagemAssistente,
        ]);
      }
    } catch (erro: unknown) {
      if (ehErroDeCancelamento(erro, controlador.signal)) {
        setGeracaoInterrompida(true);
        return;
      }

      const detalhe =
        erro instanceof Error
          ? "Falha de conexão ao conversar com o tutor."
          : "Erro inesperado.";
      setErroEnvio(detalhe);
    } finally {
      if (controladorAbortRef.current === controlador) {
        controladorAbortRef.current = null;
      }
      setRespondendo(false);
    }
  }

  const interacaoBloqueada =
    respondendo || carregandoHistorico || limpandoConversa;

  const podeEnviarMensagem =
    !carregandoHistorico &&
    !limpandoConversa &&
    quantidadeDocumentos > 0 &&
    (imagensPendentes.length > 0 || entrada.trim().length > 0);

  async function enviarNovaPergunta() {
    const perguntaLimpa = entrada.trim();
    if (!podeEnviarMensagem || respondendo) {
      return;
    }

    if (perguntaLimpa.length > LIMITE_CARACTERES_MENSAGEM) {
      setErroEnvio(
        `A mensagem ultrapassa o limite de ${LIMITE_CARACTERES_MENSAGEM.toLocaleString(
          "pt-BR"
        )} caracteres.`
      );
      return;
    }

    const historicoAnterior = mensagens;
    const anexosEnviados =
      imagensPendentes.length > 0 ? [...imagensPendentes] : undefined;
    const idTemporario = `usr-${Date.now()}`;

    const mensagemUsuario: MensagemChatTutor = {
      id: idTemporario,
      autor: "usuario",
      conteudo: perguntaLimpa,
      imagens: anexosEnviados,
      criadaEm: new Date().toISOString(),
    };

    setMensagens([...historicoAnterior, mensagemUsuario]);
    setEntrada("");
    setImagensPendentes([]);

    await solicitarRespostaTutor({
      historicoValido: historicoAnterior,
      perguntaTexto: perguntaLimpa,
      idMensagemUsuario: idTemporario,
      imagensDoTurno: anexosEnviados,
    });
  }

  function lidarComEditarEReenviar(
    mensagemId: string,
    novoConteudo: string,
    novasImagens: AnexoImagemChat[]
  ) {
    if (interacaoBloqueada) {
      return;
    }

    const indiceAlvo = mensagens.findIndex((msg) => msg.id === mensagemId);
    if (indiceAlvo === -1 || mensagens[indiceAlvo].autor !== "usuario") {
      return;
    }

    for (const anexo of novasImagens) {
      urlsCriadasRef.current.add(anexo.urlPreview);
    }

    const urlsMantidas = new Set(novasImagens.map((item) => item.urlPreview));
    const imagensOriginaisRemovidas = (
      mensagens[indiceAlvo].imagens ?? []
    ).filter((original) => !urlsMantidas.has(original.urlPreview));
    revogarListaAnexos(imagensOriginaisRemovidas);

    const mensagensDescartadas = mensagens.slice(indiceAlvo + 1);
    revogarAnexosDeMensagens(mensagensDescartadas);

    const historicoAnterior = mensagens.slice(0, indiceAlvo);
    const anexosAtualizados =
      novasImagens.length > 0 ? novasImagens : undefined;
    const idOriginal = mensagens[indiceAlvo].id;

    const mensagemAtualizada: MensagemChatTutor = {
      ...mensagens[indiceAlvo],
      conteudo: novoConteudo,
      imagens: anexosAtualizados,
      metadadosImagens: anexosAtualizados
        ? {
            count: anexosAtualizados.length,
            names: anexosAtualizados.map((item) => item.nome),
          }
        : null,
      criadaEm: new Date().toISOString(),
    };

    setMensagens([...historicoAnterior, mensagemAtualizada]);
    void solicitarRespostaTutor({
      historicoValido: historicoAnterior,
      perguntaTexto: novoConteudo,
      idMensagemUsuario: idOriginal,
      imagensDoTurno: anexosAtualizados,
      truncarAPartirDeId: idOriginal.startsWith("usr-")
        ? undefined
        : idOriginal,
    });
  }

  function lidarComRefazerResposta(mensagemAssistenteId: string) {
    if (interacaoBloqueada) {
      return;
    }

    const indiceAssistente = mensagens.findIndex(
      (msg) => msg.id === mensagemAssistenteId
    );
    if (indiceAssistente <= 0) {
      return;
    }

    let indicePergunta = -1;
    for (let i = indiceAssistente - 1; i >= 0; i -= 1) {
      if (mensagens[i].autor === "usuario") {
        indicePergunta = i;
        break;
      }
    }

    if (indicePergunta === -1) {
      return;
    }

    const mensagensDescartadas = mensagens.slice(indicePergunta + 1);
    revogarAnexosDeMensagens(mensagensDescartadas);

    const perguntaEstudante = mensagens[indicePergunta];
    const historicoAnterior = mensagens.slice(0, indicePergunta);

    setMensagens([...historicoAnterior, perguntaEstudante]);
    void solicitarRespostaTutor({
      historicoValido: historicoAnterior,
      perguntaTexto: perguntaEstudante.conteudo,
      idMensagemUsuario: perguntaEstudante.id,
      imagensDoTurno: perguntaEstudante.imagens,
      truncarAPartirDeId: perguntaEstudante.id.startsWith("usr-")
        ? undefined
        : perguntaEstudante.id,
    });
  }

  async function limparConversaCompleta() {
    if (interacaoBloqueada || mensagens.length === 0) {
      return;
    }

    const confirmado = window.confirm(
      `Deseja limpar todo o histórico de conversa salvo em "${nomeDisciplina}"?`
    );
    if (!confirmado) {
      return;
    }

    setLimpandoConversa(true);
    setErroEnvio(null);

    try {
      const resposta = await fetch(`/api/subjects/${disciplinaId}/messages`, {
        method: "DELETE",
      });

      if (!resposta.ok) {
        const dados: unknown = await resposta.json();
        setErroEnvio(
          extrairMensagemErro(
            dados,
            "Não foi possível limpar o histórico da conversa."
          )
        );
        return;
      }

      revogarAnexosDeMensagens(mensagens);
      revogarListaAnexos(imagensPendentes);
      setMensagens([]);
      setImagensPendentes([]);
      setGeracaoInterrompida(false);
    } catch (erro: unknown) {
      const detalhe =
        erro instanceof Error ? erro.message : "Erro ao limpar conversa";
      console.error("[chat-tutor] Erro ao limpar conversa:", detalhe);
      setErroEnvio("Falha de conexão ao limpar o histórico da conversa.");
    } finally {
      setLimpandoConversa(false);
    }
  }

  async function lidarComImportacaoTexto(
    evento: ChangeEvent<HTMLInputElement>
  ) {
    const arquivo = evento.target.files?.[0];
    evento.target.value = "";

    if (!arquivo) {
      return;
    }

    setErroEnvio(null);

    if (!/\.(txt|md)$/i.test(arquivo.name)) {
      setErroEnvio(
        "Selecione apenas arquivos de texto com extensão .txt ou .md."
      );
      return;
    }

    if (arquivo.size === 0) {
      setErroEnvio("O arquivo selecionado está vazio.");
      return;
    }

    if (arquivo.size > TAMANHO_MAXIMO_IMPORTACAO_BYTES) {
      setErroEnvio("O arquivo excede o tamanho máximo permitido de 100 KB.");
      return;
    }

    try {
      const textoLido = await arquivo.text();
      if (!textoLido.trim()) {
        setErroEnvio("O arquivo selecionado não contém texto válido.");
        return;
      }

      if (textoLido.length > LIMITE_CARACTERES_MENSAGEM) {
        setErroEnvio(
          `O texto importado possui ${textoLido.length.toLocaleString(
            "pt-BR"
          )} caracteres (máximo permitido: ${LIMITE_CARACTERES_MENSAGEM.toLocaleString(
            "pt-BR"
          )}).`
        );
        return;
      }

      setEntrada(textoLido);
      campoTextoRef.current?.focus();
    } catch (erro: unknown) {
      const detalhe =
        erro instanceof Error ? erro.message : "Erro ao ler arquivo local";
      console.error("Falha ao importar arquivo .txt/.md:", detalhe);
      setErroEnvio("Não foi possível ler o arquivo selecionado.");
    }
  }

  function lidarComSubmit(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    void enviarNovaPergunta();
  }

  function lidarComAtalhoTeclado(evento: KeyboardEvent<HTMLTextAreaElement>) {
    if (evento.key === "Enter" && !evento.shiftKey) {
      evento.preventDefault();
      void enviarNovaPergunta();
    }
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-zinc-800/90 bg-zinc-900/60">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 px-4 py-3 sm:px-5">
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
                disabled={interacaoBloqueada}
                aria-pressed={ativo}
                onClick={() => setFiltroMaterial(opcao)}
                className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 ${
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

        {mensagens.length > 0 && !carregandoHistorico && (
          <button
            type="button"
            disabled={interacaoBloqueada}
            onClick={() => void limparConversaCompleta()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {limpandoConversa ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Eraser className="h-3.5 w-3.5" />
            )}
            <span>
              {limpandoConversa ? "Limpando..." : "Limpar conversa"}
            </span>
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-3.5 py-4 sm:px-6 sm:py-5">
        {carregandoHistorico ? (
          <div className="flex h-full min-h-55 items-center justify-center gap-2.5 text-xs text-zinc-400">
            <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
            <span>Carregando histórico da conversa...</span>
          </div>
        ) : quantidadeDocumentos === 0 && mensagens.length === 0 ? (
          <div className="flex h-full min-h-65 flex-col items-center justify-center text-center">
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
              className="mt-4 cursor-pointer rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              Enviar Materiais Agora
            </button>
          </div>
        ) : mensagens.length === 0 ? (
          <div className="flex h-full min-h-65 flex-col items-center justify-center text-center">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30">
              <Bot className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-zinc-200">
              Tutor de {nomeDisciplina} pronto
            </p>
            <p className="mt-1 max-w-md text-xs text-zinc-400">
              Tire dúvidas, cole até 10 prints de questões com Ctrl+V ou importe
              prompts em .txt/.md. Suas conversas ficam salvas automaticamente.
            </p>
          </div>
        ) : (
          mensagens.map((mensagem, indice) => {
            const temPerguntaAnterior = mensagens
              .slice(0, indice)
              .some((anterior) => anterior.autor === "usuario");

            return (
              <ItemMensagemChat
                key={mensagem.id}
                mensagem={mensagem}
                respondendo={interacaoBloqueada}
                podeRefazer={temPerguntaAnterior}
                limiteCaracteres={LIMITE_CARACTERES_MENSAGEM}
                maximoImagens={MAXIMO_IMAGENS_ANEXADAS}
                tamanhoMaximoImagemBytes={TAMANHO_MAXIMO_IMAGEM_BYTES}
                tamanhoMaximoTotalImagensBytes={
                  TAMANHO_MAXIMO_TOTAL_IMAGENS_BYTES
                }
                aoEditarEReenviar={lidarComEditarEReenviar}
                aoRefazerResposta={lidarComRefazerResposta}
              />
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

        {!respondendo && geracaoInterrompida && (
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-zinc-800/80 text-zinc-400 ring-1 ring-zinc-700/60">
              <Bot className="h-4 w-4" />
            </div>
            <div className="inline-flex items-center gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/70 px-4 py-2.5 text-xs text-zinc-400 italic">
              <span>Geração interrompida pelo usuário.</span>
            </div>
          </div>
        )}

        <div ref={fimListaRef} />
      </div>

      <form
        onSubmit={lidarComSubmit}
        className="shrink-0 space-y-2.5 border-t border-zinc-800/80 bg-zinc-950/50 p-3.5 sm:p-4"
      >
        {erroEnvio && (
          <div
            role="alert"
            className="rounded-xl border border-red-900/60 bg-red-950/50 px-3.5 py-2 text-xs text-red-300"
          >
            {erroEnvio}
          </div>
        )}

        {imagensPendentes.length > 0 && (
          <div className="space-y-1.5 pb-1">
            <div className="text-[11px] text-zinc-400">
              {imagensPendentes.length}/{MAXIMO_IMAGENS_ANEXADAS} imagens
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {imagensPendentes.map((anexo) => (
                <div
                  key={anexo.id}
                  className="group relative overflow-hidden rounded-xl border border-zinc-700/80 bg-zinc-900"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={anexo.urlPreview}
                    alt={anexo.nome}
                    className="h-16 w-16 object-cover"
                  />
                  <button
                    type="button"
                    disabled={interacaoBloqueada}
                    onClick={() => removerImagemPendente(anexo.id)}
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

        <div className="flex items-end gap-2.5">
          <textarea
            ref={campoTextoRef}
            rows={2}
            aria-label="Mensagem para o tutor da disciplina"
            maxLength={LIMITE_CARACTERES_MENSAGEM}
            disabled={interacaoBloqueada || quantidadeDocumentos === 0}
            placeholder={
              quantidadeDocumentos === 0
                ? "Indexe ao menos um PDF para habilitar o chat..."
                : "Escreva sua dúvida ou cole prints com Ctrl+V (Enter envia, Shift+Enter quebra linha)..."
            }
            value={entrada}
            onChange={(evento) => setEntrada(evento.target.value)}
            onKeyDown={lidarComAtalhoTeclado}
            onPaste={lidarComColarNoCampo}
            className="max-h-55 min-h-11.5 flex-1 resize-none overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm leading-relaxed text-zinc-100 placeholder-zinc-600 transition focus-visible:border-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
          />

          {respondendo ? (
            <button
              type="button"
              onClick={pararResposta}
              aria-label="Parar resposta"
              title="Parar resposta"
              className="inline-flex h-11.5 shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-red-500/35 bg-red-950/40 px-4 text-xs font-medium text-red-200 transition hover:border-red-500/60 hover:bg-red-950/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              <span className="hidden sm:inline">Parar</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={!podeEnviarMensagem}
              aria-label="Enviar mensagem"
              className="inline-flex h-11.5 shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-indigo-600 px-4 text-xs font-medium text-white transition hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Enviar</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              ref={inputImagensRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              onChange={lidarComSelecaoImagens}
              className="hidden"
            />
            <button
              type="button"
              disabled={
                interacaoBloqueada ||
                quantidadeDocumentos === 0 ||
                imagensPendentes.length >= MAXIMO_IMAGENS_ANEXADAS
              }
              aria-label="Anexar imagem à mensagem"
              onClick={() => inputImagensRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs text-zinc-400 transition hover:bg-zinc-800/80 hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ImagePlus className="h-3.5 w-3.5 text-indigo-400" />
              <span>Anexar imagem</span>
              <span className="text-[11px] text-zinc-500">
                ({imagensPendentes.length}/{MAXIMO_IMAGENS_ANEXADAS})
              </span>
            </button>

            <input
              ref={inputImportacaoRef}
              type="file"
              accept=".txt,.md,text/plain,text/markdown"
              onChange={(evento) => void lidarComImportacaoTexto(evento)}
              className="hidden"
            />
            <button
              type="button"
              disabled={interacaoBloqueada || quantidadeDocumentos === 0}
              aria-label="Importar arquivo .txt ou .md para a mensagem"
              onClick={() => inputImportacaoRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs text-zinc-400 transition hover:bg-zinc-800/80 hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FileUp className="h-3.5 w-3.5 text-indigo-400" />
              <span>Importar .txt/.md</span>
              <span className="text-[11px] text-zinc-500">(máx. 100 KB)</span>
            </button>
          </div>

          {entrada.length > 0 && (
            <span className="text-[11px] text-zinc-500">
              {entrada.length.toLocaleString("pt-BR")} /{" "}
              {LIMITE_CARACTERES_MENSAGEM.toLocaleString("pt-BR")} caracteres
            </span>
          )}
        </div>
      </form>
    </section>
  );
}
