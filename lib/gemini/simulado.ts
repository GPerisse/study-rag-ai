import { Type, type Schema } from "@google/genai";
import { z } from "zod";
import {
  extrairCitacoes,
  MODELO_ESTUDO_PADRAO,
} from "@/lib/gemini/busca-arquivos";
import { obterClienteGemini } from "@/lib/gemini/cliente";
import type {
  NivelDificuldadeSimulado,
  QuantidadeQuestoesSimulado,
  QuestaoSimulado,
} from "@/lib/gemini/tipos";

const DIRETRIZES_DIFICULDADE: Record<NivelDificuldadeSimulado, string> = {
  facil:
    "Nível Fácil: cobre conceitos diretos, definições fundamentais e identificação imediata de propriedades presentes nos materiais, com alternativas claramente distinguíveis.",
  medio:
    "Nível Médio: cobre aplicação padrão dos métodos, formulações e exemplos trabalhados nos slides e listas de exercícios.",
  dificil:
    "Nível Difícil: exija cálculos intermediários, análise de casos de borda, condições de otimalidade/viabilidade e inclua distratores conceituais sutis (pegadinhas comuns de prova).",
  muito_dificil:
    "Nível Muito Difícil (padrão de prova final exigente): elabore questões que combinem múltiplos conceitos, exijam modelagem avançada, raciocínio analítico profundo e domínio rigoroso das restrições teóricas.",
};

const ESQUEMA_SIMULADO_GEMINI: Schema = {
  type: Type.OBJECT,
  properties: {
    questoes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          enunciado: {
            type: Type.STRING,
            description:
              "Enunciado claro e contextualizado da questão, com equações em LaTeX ($...$ ou $$...$$) e barras invertidas devidamente escapadas.",
          },
          alternativas: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              "Lista com exatamente 4 alternativas distintas (sem prefixos A), B), C) ou D)). Toda expressão matemática nas alternativas — inclusive quando a alternativa inteira for uma fórmula — DEVE estar envolvida por $...$.",
          },
          indiceCorreta: {
            type: Type.INTEGER,
            description:
              "Índice inteiro entre 0 e 3 indicando qual das 4 alternativas é a correta.",
          },
          explicacao: {
            type: Type.STRING,
            description:
              "Resolução comentada detalhando por que a resposta está correta e por que as demais falham, utilizando LaTeX ($...$ ou $$...$$) quando houver cálculos.",
          },
          fonte: {
            type: Type.STRING,
            description:
              "Título do arquivo PDF e página ou seção de referência utilizada para elaborar a questão.",
          },
        },
        required: [
          "enunciado",
          "alternativas",
          "indiceCorreta",
          "explicacao",
          "fonte",
        ],
      },
    },
  },
  required: ["questoes"],
};

function limparPrefixoAlternativa(texto: string): string {
  return texto.replace(/^\s*[A-Da-d]\s*[).:-]\s*/, "").trim();
}

const esquemaQuestaoZod = z.object({
  enunciado: z.string().trim().min(5),
  alternativas: z
    .array(z.string().trim().min(1))
    .length(4)
    .transform(
      (lista) =>
        [
          limparPrefixoAlternativa(lista[0]),
          limparPrefixoAlternativa(lista[1]),
          limparPrefixoAlternativa(lista[2]),
          limparPrefixoAlternativa(lista[3]),
        ] as [string, string, string, string]
    ),
  indiceCorreta: z.number().int().min(0).max(3),
  explicacao: z.string().trim().min(5),
  fonte: z.string().trim().min(1),
});

const esquemaRespostaSimuladoZod = z.object({
  questoes: z.array(esquemaQuestaoZod).min(1),
});

function extrairTopicosFoco(foco?: string): string[] {
  if (!foco?.trim()) {
    return [];
  }

  return foco
    .split(/\s*(?:,|;|\+|\be\b|\/)\s*/i)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function montarInstrucaoSistema(dificuldade: NivelDificuldadeSimulado): string {
  return [
    "Você é um professor universitário elaborando uma avaliação rigorosa em português do Brasil com base estrita nos materiais da disciplina disponíveis no File Search.",
    DIRETRIZES_DIFICULDADE[dificuldade],
    "Ao retornar JSON contendo fórmulas LaTeX, envolva obrigatoriamente TODA expressão matemática em $...$ (inclusive quando uma alternativa inteira for uma fórmula, nunca envie comandos LaTeX soltos sem $) e escape todas as barras invertidas com barra dupla (por exemplo: \\\\frac, \\\\le, \\\\ge, \\\\sum, \\\\text, \\\\neq) para manter o JSON estritamente válido.",
  ].join(" ");
}

function montarPromptSimulado(
  nomeDisciplina: string,
  quantidade: QuantidadeQuestoesSimulado,
  dificuldade: NivelDificuldadeSimulado,
  foco?: string
): string {
  const topicos = extrairTopicosFoco(foco);

  let instrucaoFoco =
    "Distribua as questões de forma equilibrada entre os tópicos mais relevantes presentes nos PDFs indexados.";

  if (topicos.length === 1) {
    instrucaoFoco = `Concentre todas as questões especificamente no tópico: "${topicos[0]}".`;
  } else if (topicos.length > 1) {
    const listaFormatada = topicos.map((t) => `"${t}"`).join(", ");
    instrucaoFoco = `O estudante solicitou cobertura de múltiplos tópicos (${listaFormatada}). Cubra OBRIGATORIAMENTE todos esses tópicos, distribuindo as ${quantidade} questões de forma equilibrada entre eles (ou combinando-os quando o nível de dificuldade exigir).`;
  }

  return [
    `Elabore um simulado acadêmico para a disciplina "${nomeDisciplina}" contendo exatamente ${quantidade} questões inéditas de múltipla escolha.`,
    DIRETRIZES_DIFICULDADE[dificuldade],
    instrucaoFoco,
    "Regras obrigatórias de formatação:",
    "1. Baseie todas as definições, dados e fórmulas exclusivamente nos PDFs indexados da disciplina.",
    "2. Cada questão deve possuir exatamente 4 alternativas plausíveis (sem escrever 'A)', 'B)', 'C)' ou 'D)' no início da alternativa) e apenas uma correta (indiceCorreta entre 0 e 3).",
    "3. Use obrigatoriamente delimitadores LaTeX $...$ (inline) e $$...$$ (em bloco) para TODA expressão matemática — inclusive quando uma alternativa inteira for uma fórmula (ex.: \"$\\\\sum_{j=1}^n c_j x_j, \\\\quad x_j \\\\ge 0$\"). NUNCA envie comandos LaTeX soltos sem delimitadores $...$.",
    "4. ATENÇÃO AO JSON + LaTeX: dentro de strings JSON, toda barra invertida do LaTeX DEVE ser duplicada (exemplo: escreva \"\\\\le\", \"\\\\ge\", \"\\\\frac{a}{b}\", \"\\\\sum\", \"\\\\text{s.a.}\").",
    "5. Em 'fonte', cite o título do PDF e a página ou seção de referência.",
  ].join("\n");
}

export function sanitizarJsonSimulado(textoBruto: string): string {
  let limpo = textoBruto
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const inicioObjeto = limpo.indexOf("{");
  const fimObjeto = limpo.lastIndexOf("}");
  if (inicioObjeto !== -1 && fimObjeto > inicioObjeto) {
    limpo = limpo.slice(inicioObjeto, fimObjeto + 1);
  }

  let resultado = "";
  let emString = false;

  for (let i = 0; i < limpo.length; i += 1) {
    const atual = limpo[i];

    if (!emString) {
      if (atual === '"') {
        emString = true;
      }
      resultado += atual;
      continue;
    }

    if (atual === '"') {
      emString = false;
      resultado += atual;
      continue;
    }

    if (atual === "\n") {
      resultado += "\\n";
      continue;
    }

    if (atual === "\r") {
      continue;
    }

    if (atual === "\t") {
      resultado += "\\t";
      continue;
    }

    if (atual !== "\\") {
      resultado += atual;
      continue;
    }

    const proximo = limpo[i + 1];
    const restante = limpo.slice(i + 1);

    if (proximo === undefined) {
      resultado += "\\\\";
      continue;
    }

    if (proximo === '"' || proximo === "\\" || proximo === "/") {
      resultado += `\\${proximo}`;
      i += 1;
      continue;
    }

    if (proximo === "u" && /^u[0-9a-fA-F]{4}/.test(restante)) {
      resultado += `\\${restante.slice(0, 5)}`;
      i += 5;
      continue;
    }

    if (proximo === "b" || proximo === "f") {
      resultado += "\\\\";
      continue;
    }

    if (proximo === "r") {
      if (/^r[a-zA-Z]/.test(restante)) {
        resultado += "\\\\";
        continue;
      }
      resultado += "\\r";
      i += 1;
      continue;
    }

    if (proximo === "t") {
      if (
        /^t(?:ext|imes|heta|au\b|o\b|op\b|an\b|anh\b|ilde|riangle|hick|hin|iny|frac)/.test(
          restante
        )
      ) {
        resultado += "\\\\";
        continue;
      }
      resultado += "\\t";
      i += 1;
      continue;
    }

    if (proximo === "n") {
      if (
        /^n(?:eq\b|e\b|abla|u\b|otin|ot\b|i\b|eg\b|atural|less|gtr|leq|geq|mid|parallel|subset|supset)/.test(
          restante
        )
      ) {
        resultado += "\\\\";
        continue;
      }
      resultado += "\\n";
      i += 1;
      continue;
    }

    resultado += "\\\\";
  }

  return resultado;
}

function interpretarEValidarSimulado(
  textoBruto: string | undefined
): QuestaoSimulado[] {
  if (!textoBruto?.trim()) {
    throw new Error("O modelo retornou resposta vazia ao gerar o simulado.");
  }

  const textoSanitizado = sanitizarJsonSimulado(textoBruto);
  const objetoJson: unknown = JSON.parse(textoSanitizado);
  const validado = esquemaRespostaSimuladoZod.parse(objetoJson);
  return validado.questoes;
}

async function executarChamadaSimulado(dados: {
  storeName: string;
  prompt: string;
  instrucaoSistema: string;
}): Promise<QuestaoSimulado[]> {
  const ai = obterClienteGemini();

  try {
    const respostaDireta = await ai.models.generateContent({
      model: MODELO_ESTUDO_PADRAO,
      contents: dados.prompt,
      config: {
        systemInstruction: dados.instrucaoSistema,
        tools: [
          {
            fileSearch: {
              fileSearchStoreNames: [dados.storeName],
            },
          },
        ],
        responseMimeType: "application/json",
        responseSchema: ESQUEMA_SIMULADO_GEMINI,
      },
    });

    return interpretarEValidarSimulado(respostaDireta.text);
  } catch (erroInicial: unknown) {
    const mensagemErro =
      erroInicial instanceof Error ? erroInicial.message : "";
    const incompatibilidadeToolJson =
      /response_mime_type|response_schema|tool use with a response mime type/i.test(
        mensagemErro
      );

    if (!incompatibilidadeToolJson) {
      throw erroInicial;
    }

    const coletaContexto = await ai.models.generateContent({
      model: MODELO_ESTUDO_PADRAO,
      contents: `${dados.prompt}\n\nElabore cada questão com enunciado, 4 alternativas, indicação da correta, explicação detalhada e o arquivo/página fonte.`,
      config: {
        systemInstruction: dados.instrucaoSistema,
        tools: [
          {
            fileSearch: {
              fileSearchStoreNames: [dados.storeName],
            },
          },
        ],
      },
    });

    const citacoesExtraidas = extrairCitacoes(
      coletaContexto.candidates?.[0]?.groundingMetadata
    );
    const resumoFontes = citacoesExtraidas
      .map((c) =>
        c.pages.length > 0
          ? `${c.title} (págs. ${c.pages.join(", ")})`
          : c.title
      )
      .join("; ");

    const respostaEstruturada = await ai.models.generateContent({
      model: MODELO_ESTUDO_PADRAO,
      contents: [
        "Converta fielmente as questões elaboradas abaixo para o schema JSON solicitado, preservando toda a notação LaTeX ($...$ e $$...$$) com barras invertidas duplicadas.",
        resumoFontes ? `Fontes verificadas no grounding: ${resumoFontes}` : "",
        coletaContexto.text ?? "",
      ].join("\n\n"),
      config: {
        systemInstruction: dados.instrucaoSistema,
        responseMimeType: "application/json",
        responseSchema: ESQUEMA_SIMULADO_GEMINI,
      },
    });

    return interpretarEValidarSimulado(respostaEstruturada.text);
  }
}

function formatarMotivoErro(erro: unknown): string {
  if (erro instanceof z.ZodError) {
    return `Falha de validação Zod: ${erro.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ")}`;
  }

  if (erro instanceof Error) {
    return `${erro.name}: ${erro.message}`;
  }

  return "Erro desconhecido";
}

export async function gerarSimuladoDisciplina(dados: {
  storeName: string;
  nomeDisciplina: string;
  quantidade: QuantidadeQuestoesSimulado;
  dificuldade: NivelDificuldadeSimulado;
  foco?: string;
}): Promise<QuestaoSimulado[]> {
  const promptBase = montarPromptSimulado(
    dados.nomeDisciplina,
    dados.quantidade,
    dados.dificuldade,
    dados.foco
  );
  const instrucaoSistema = montarInstrucaoSistema(dados.dificuldade);
  const totalTentativas = 2;
  let ultimoErro: unknown = null;

  for (let tentativa = 1; tentativa <= totalTentativas; tentativa += 1) {
    const promptTentativa =
      tentativa === 1
        ? promptBase
        : `${promptBase}\n\nREFORÇO CRÍTICO: A tentativa anterior falhou na validação do JSON. Retorne APENAS JSON puro e válido, com exatamente 4 alternativas por questão e todas as barras invertidas de comandos LaTeX escapadas com barra dupla (\\\\).`;

    try {
      return await executarChamadaSimulado({
        storeName: dados.storeName,
        prompt: promptTentativa,
        instrucaoSistema,
      });
    } catch (erroTentativa: unknown) {
      ultimoErro = erroTentativa;
      console.error(
        `[simulado] Falha na tentativa ${tentativa}/${totalTentativas} (disciplina="${dados.nomeDisciplina}", dificuldade="${dados.dificuldade}", foco="${dados.foco ?? "geral"}"):`,
        formatarMotivoErro(erroTentativa)
      );
    }
  }

  throw ultimoErro instanceof Error
    ? ultimoErro
    : new Error("Não foi possível gerar um JSON válido para o simulado.");
}
