import type {
  Content,
  GroundingMetadata,
  Operation,
  Part,
  UploadToFileSearchStoreResponse,
} from "@google/genai";
import { obterClienteGemini } from "./cliente";
import type {
  CitacaoEstudo,
  ImagemInlineGemini,
  MetadadosDocumentoEstudo,
  RespostaTutorEstudo,
  ResultadoUploadDocumento,
  TurnoHistoricoChat,
} from "./tipos";

export type ModeloEstudo =
  | "gemini-3.5-flash-lite"
  | "gemini-3.5-flash"
  | "gemini-3.5-pro";

export const MODELO_ESTUDO_PADRAO: ModeloEstudo = "gemini-3.5-flash-lite";
const INTERVALO_POLLING_MS = 2500;
const TEMPO_LIMITE_UPLOAD_MS = 120_000;

function aguardar(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extrairPaginasDoTexto(texto?: string): number[] {
  if (!texto) {
    return [];
  }

  const ocorrencias = texto.matchAll(/---\s*PAGE\s+(\d+)\s*---/gi);
  const paginas: number[] = [];

  for (const correspondencia of ocorrencias) {
    const numero = Number.parseInt(correspondencia[1], 10);
    if (Number.isInteger(numero) && numero > 0) {
      paginas.push(numero);
    }
  }

  return paginas;
}

function limparTrechoCitado(texto?: string): string | undefined {
  if (!texto) {
    return undefined;
  }

  const normalizado = texto
    .replace(/---\s*PAGE\s+\d+\s*---/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalizado) {
    return undefined;
  }

  return normalizado.length > 240
    ? `${normalizado.slice(0, 237)}...`
    : normalizado;
}

export function extrairCitacoes(
  groundingMetadata?: GroundingMetadata
): CitacaoEstudo[] {
  const blocos = groundingMetadata?.groundingChunks;
  if (!blocos?.length) {
    return [];
  }

  const citacoesPorTitulo = new Map<
    string,
    { paginas: Set<number>; trecho?: string }
  >();

  for (const [indice, bloco] of blocos.entries()) {
    const contexto = bloco.retrievedContext;
    if (!contexto) {
      continue;
    }

    const titulo = contexto.title?.trim() || `Fonte ${indice + 1}`;
    const atual = citacoesPorTitulo.get(titulo) ?? {
      paginas: new Set<number>(),
    };

    if (
      typeof contexto.pageNumber === "number" &&
      Number.isInteger(contexto.pageNumber) &&
      contexto.pageNumber > 0
    ) {
      atual.paginas.add(contexto.pageNumber);
    }

    const intervalo = contexto.ragChunk?.pageSpan;
    if (intervalo?.firstPage && intervalo.firstPage > 0) {
      const paginaFinal =
        intervalo.lastPage && intervalo.lastPage >= intervalo.firstPage
          ? intervalo.lastPage
          : intervalo.firstPage;
      for (
        let pagina = intervalo.firstPage;
        pagina <= paginaFinal;
        pagina += 1
      ) {
        atual.paginas.add(pagina);
      }
    }

    for (const pagina of extrairPaginasDoTexto(contexto.text)) {
      atual.paginas.add(pagina);
    }

    if (!atual.trecho) {
      atual.trecho = limparTrechoCitado(contexto.text);
    }

    citacoesPorTitulo.set(titulo, atual);
  }

  return Array.from(citacoesPorTitulo.entries()).map(([titulo, dados]) => ({
    title: titulo,
    pages: Array.from(dados.paginas).sort((a, b) => a - b),
    excerpt: dados.trecho,
  }));
}

export async function criarRepositorioEstudo(
  nomeExibicao: string
): Promise<string> {
  const ai = obterClienteGemini();
  const repositorio = await ai.fileSearchStores.create({
    config: { displayName: nomeExibicao.trim() },
  });

  if (!repositorio.name) {
    throw new Error(
      "A API do Gemini não retornou o identificador do FileSearchStore."
    );
  }

  return repositorio.name;
}

export async function removerRepositorioEstudo(
  storeName: string
): Promise<void> {
  const ai = obterClienteGemini();
  await ai.fileSearchStores.delete({
    name: storeName,
    config: { force: true },
  });
}

export async function enviarDocumentoParaRepositorio(
  storeName: string,
  arquivo: File,
  metadados: MetadadosDocumentoEstudo
): Promise<ResultadoUploadDocumento> {
  const ai = obterClienteGemini();

  let operacaoAtual: Operation<UploadToFileSearchStoreResponse> =
    await ai.fileSearchStores.uploadToFileSearchStore({
      fileSearchStoreName: storeName,
      file: arquivo,
      config: {
        displayName: arquivo.name,
        mimeType: arquivo.type || "application/pdf",
        customMetadata: [
          { key: "tipo", stringValue: metadados.tipo },
          { key: "disciplina", stringValue: metadados.disciplina },
        ],
      },
    });

  const inicio = Date.now();

  while (!operacaoAtual.done) {
    if (Date.now() - inicio >= TEMPO_LIMITE_UPLOAD_MS) {
      throw new Error(
        "Tempo limite excedido ao indexar o documento no FileSearchStore."
      );
    }

    await aguardar(INTERVALO_POLLING_MS);
    operacaoAtual = await ai.operations.get({ operation: operacaoAtual });
  }

  if (operacaoAtual.error) {
    throw new Error(
      "Falha ao processar e indexar o documento no FileSearchStore."
    );
  }

  return {
    storeName,
    documentName: operacaoAtual.response?.documentName,
    operationName: operacaoAtual.name,
    done: true,
  };
}

export async function consultarTutorEstudo(
  storeName: string,
  pergunta: string,
  filtro?: string,
  historico?: TurnoHistoricoChat[],
  abortSignal?: AbortSignal,
  imagens?: ImagemInlineGemini[]
): Promise<RespostaTutorEstudo> {
  const ai = obterClienteGemini();
  const filtroLimpo = filtro?.trim();

  const partesTurnoAtual: Part[] = [
    ...(imagens ?? []).map((imagem) => ({
      inlineData: {
        mimeType: imagem.mimeType,
        data: imagem.data,
      },
    })),
    { text: pergunta },
  ];

  const conteudos: Content[] = [
    ...(historico ?? []).map((turno) => ({
      role: turno.role === "user" ? "user" : "model",
      parts: [{ text: turno.content }],
    })),
    {
      role: "user",
      parts: partesTurnoAtual,
    },
  ];

  const resposta = await ai.models.generateContent({
    model: MODELO_ESTUDO_PADRAO,
    contents: conteudos,
    config: {
      abortSignal,
      systemInstruction: [
        "Você é um tutor universitário didático, honesto e rigoroso. Responda em português do Brasil.",
        "1. Fundamentação e Citações: Baseie suas respostas prioritariamente nos materiais enviados da disciplina via File Search e cite o nome do arquivo ou página/seção de origem sempre que disponível.",
        "2. Honestidade sobre Limites do Material: Quando os PDFs enviados não contiverem informação suficiente para responder total ou parcialmente à pergunta, avise isso de forma clara e honesta logo no início, sem inventar dados ou falsas citações. Caso apresente uma explicação complementar geral para apoiar o estudo, distinga explicitamente o que consta nos PDFs da disciplina do que é explicação complementar geral.",
        "3. Formatação Acadêmica: Estruture a resposta em Markdown claro e envolva obrigatoriamente toda expressão matemática em delimitadores LaTeX $...$ (inline) ou $$...$$ (em bloco), nunca deixando comandos LaTeX soltos sem $.",
      ].join("\n"),
      tools: [
        {
          fileSearch: {
            fileSearchStoreNames: [storeName],
            ...(filtroLimpo ? { metadataFilter: filtroLimpo } : {}),
          },
        },
      ],
    },
  });

  const textoResposta =
    resposta.text?.trim() ||
    "Não foi possível gerar uma resposta a partir dos materiais indexados.";
  const metadadosGrounding = resposta.candidates?.[0]?.groundingMetadata;

  return {
    answer: textoResposta,
    citations: extrairCitacoes(metadadosGrounding),
  };
}
