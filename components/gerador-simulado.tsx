"use client";

import { useState, type FormEvent } from "react";
import {
  Award,
  BookMarked,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { TextoAcademico } from "@/components/texto-academico";
import {
  NIVEIS_DIFICULDADE_SIMULADO,
  QUANTIDADES_QUESTOES_SIMULADO,
  type NivelDificuldadeSimulado,
  type QuantidadeQuestoesSimulado,
  type QuestaoSimulado,
} from "@/lib/gemini/tipos";

interface GeradorSimuladoProps {
  disciplinaId: string;
  nomeDisciplina: string;
  quantidadeDocumentos: number;
  aoAbrirAbaMateriais: () => void;
}

const LETRAS_ALTERNATIVA = ["A", "B", "C", "D"] as const;

const ROTULOS_DIFICULDADE: Record<NivelDificuldadeSimulado, string> = {
  facil: "Fácil",
  medio: "Médio",
  dificil: "Difícil",
  muito_dificil: "Muito Difícil",
};

const DESCRICOES_DIFICULDADE: Record<NivelDificuldadeSimulado, string> = {
  facil: "Conceitos diretos e definições fundamentais dos materiais.",
  medio: "Aplicação padrão dos métodos e exemplos vistos nos slides.",
  dificil: "Cálculos, casos de borda e pegadinhas conceituais.",
  muito_dificil: "Nível prova final combinando conceitos e modelagem avançada.",
};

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

export function GeradorSimulado({
  disciplinaId,
  nomeDisciplina,
  quantidadeDocumentos,
  aoAbrirAbaMateriais,
}: GeradorSimuladoProps) {
  const [quantidade, setQuantidade] = useState<QuantidadeQuestoesSimulado>(5);
  const [dificuldade, setDificuldade] =
    useState<NivelDificuldadeSimulado>("medio");
  const [foco, setFoco] = useState("");
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [questoes, setQuestoes] = useState<QuestaoSimulado[]>([]);
  const [respostasAluno, setRespostasAluno] = useState<Record<number, number>>(
    {}
  );
  const [finalizado, setFinalizado] = useState(false);

  const totalRespondidas = Object.keys(respostasAluno).length;
  const todasRespondidas =
    questoes.length > 0 && totalRespondidas === questoes.length;

  const totalAcertos = questoes.reduce((soma, questao, indice) => {
    return respostasAluno[indice] === questao.indiceCorreta ? soma + 1 : soma;
  }, 0);

  const percentualAcerto =
    questoes.length > 0
      ? Math.round((totalAcertos / questoes.length) * 100)
      : 0;

  async function lidarComGeracao(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErro(null);

    if (quantidadeDocumentos === 0) {
      setErro(
        "Envie pelo menos um PDF na aba Materiais antes de gerar um simulado."
      );
      return;
    }

    setGerando(true);

    try {
      const resposta = await fetch(`/api/subjects/${disciplinaId}/quiz`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          count: quantidade,
          difficulty: dificuldade,
          focus: foco.trim() || undefined,
        }),
      });

      const dados: unknown = await resposta.json();

      if (!resposta.ok) {
        setErro(
          extrairMensagemErro(
            dados,
            "Não foi possível gerar o simulado neste momento."
          )
        );
        return;
      }

      if (
        typeof dados === "object" &&
        dados !== null &&
        "questions" in dados &&
        Array.isArray((dados as Record<string, unknown>).questions)
      ) {
        const lista = (dados as { questions: QuestaoSimulado[] }).questions;
        setQuestoes(lista);
        setRespostasAluno({});
        setFinalizado(false);
      }
    } catch (erroRede: unknown) {
      const mensagem =
        erroRede instanceof Error
          ? "Falha de conexão ao solicitar o simulado."
          : "Erro inesperado.";
      setErro(mensagem);
    } finally {
      setGerando(false);
    }
  }

  function selecionarAlternativa(
    indiceQuestao: number,
    indiceAlternativa: number
  ) {
    if (finalizado) {
      return;
    }

    setRespostasAluno((anterior) => ({
      ...anterior,
      [indiceQuestao]: indiceAlternativa,
    }));
  }

  function reiniciarRespostas() {
    setRespostasAluno({});
    setFinalizado(false);
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-zinc-100">
              Gerador de Simulado
            </h3>
            <p className="text-xs text-zinc-400">
              Elabore questões inéditas de múltipla escolha fundamentadas nos
              PDFs de {nomeDisciplina}.
            </p>
          </div>
        </div>

        {quantidadeDocumentos === 0 ? (
          <div className="mt-5 flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-800 py-8 text-center">
            <ClipboardCheck className="mb-2 h-7 w-7 text-zinc-600" />
            <p className="text-xs text-zinc-400">
              Esta disciplina ainda não possui PDFs para elaborar questões.
            </p>
            <button
              type="button"
              onClick={aoAbrirAbaMateriais}
              className="mt-3 cursor-pointer rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              Adicionar Materiais
            </button>
          </div>
        ) : (
          <form onSubmit={lidarComGeracao} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-zinc-300">
                  Quantidade de Questões
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {QUANTIDADES_QUESTOES_SIMULADO.map((opcao) => {
                    const selecionada = quantidade === opcao;
                    return (
                      <button
                        key={opcao}
                        type="button"
                        disabled={gerando}
                        aria-pressed={selecionada}
                        onClick={() => setQuantidade(opcao)}
                        className={`cursor-pointer rounded-xl px-3 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 ${
                          selecionada
                            ? "bg-indigo-600 text-white"
                            : "border border-zinc-800 bg-zinc-950 text-zinc-400 hover:bg-zinc-800/70 hover:text-zinc-200"
                        }`}
                      >
                        {opcao}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="foco-simulado"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Foco ou Tópicos (opcional — separe por vírgula ou &ldquo;e&rdquo;)
                </label>
                <input
                  id="foco-simulado"
                  type="text"
                  maxLength={200}
                  disabled={gerando}
                  placeholder="Ex.: Forma Padrão e Método Gráfico"
                  value={foco}
                  onChange={(evento) => setFoco(evento.target.value)}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-xs text-zinc-100 placeholder-zinc-600 transition focus-visible:border-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-60"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-zinc-300">
                  Nível de Dificuldade
                </span>
                <span className="text-[11px] text-zinc-400">
                  {DESCRICOES_DIFICULDADE[dificuldade]}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {NIVEIS_DIFICULDADE_SIMULADO.map((nivel) => {
                  const ativo = dificuldade === nivel;
                  return (
                    <button
                      key={nivel}
                      type="button"
                      disabled={gerando}
                      aria-pressed={ativo}
                      onClick={() => setDificuldade(nivel)}
                      className={`cursor-pointer rounded-xl px-3 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 ${
                        ativo
                          ? "bg-indigo-600 text-white"
                          : "border border-zinc-800 bg-zinc-950 text-zinc-400 hover:bg-zinc-800/70 hover:text-zinc-200"
                      }`}
                    >
                      {ROTULOS_DIFICULDADE[nivel]}
                    </button>
                  );
                })}
              </div>
            </div>

            {erro && (
              <div
                role="alert"
                className="rounded-xl border border-red-900/60 bg-red-950/50 px-3.5 py-2.5 text-xs text-red-300"
              >
                {erro}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={gerando}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {gerando ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ClipboardCheck className="h-3.5 w-3.5" />
                )}
                <span>
                  {gerando
                    ? "Elaborando questões a partir dos PDFs..."
                    : questoes.length > 0
                      ? "Gerar Novo Simulado"
                      : "Gerar Simulado"}
                </span>
              </button>
            </div>
          </form>
        )}
      </section>

      {questoes.length > 0 && (
        <section className="space-y-5">
          {finalizado && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-indigo-500/30 bg-indigo-950/25 p-5">
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/30">
                  <Award className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-zinc-100">
                    Resultado: {totalAcertos} de {questoes.length} acertos (
                    {percentualAcerto}%)
                  </p>
                  <p className="text-xs text-zinc-400">
                    Confira abaixo a correção detalhada e a fonte de cada
                    questão nos materiais.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={reiniciarRespostas}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Refazer este simulado</span>
              </button>
            </div>
          )}

          {questoes.map((questao, indiceQuestao) => {
            const marcada = respostasAluno[indiceQuestao];
            const acertou = marcada === questao.indiceCorreta;

            return (
              <article
                key={`questao-${indiceQuestao}`}
                className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-6"
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="rounded-lg bg-zinc-800 px-2.5 py-1 text-xs font-semibold text-zinc-200">
                    Questão {indiceQuestao + 1} de {questoes.length}
                  </span>

                  {finalizado && (
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium ${
                        acertou
                          ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
                          : "bg-red-500/15 text-red-300 ring-1 ring-red-500/30"
                      }`}
                    >
                      {acertou ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Correta</span>
                        </>
                      ) : (
                        <>
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Incorreta</span>
                        </>
                      )}
                    </span>
                  )}
                </div>

                <div className="mb-4 text-zinc-100">
                  <TextoAcademico conteudo={questao.enunciado} />
                </div>

                <div className="space-y-2.5">
                  {questao.alternativas.map(
                    (alternativa, indiceAlternativa) => {
                      const selecionada = marcada === indiceAlternativa;
                      const ehCorreta =
                        questao.indiceCorreta === indiceAlternativa;

                      let estiloCartao =
                        "border-zinc-800 bg-zinc-950/60 hover:border-zinc-700 hover:bg-zinc-900";
                      let estiloLetra = "bg-zinc-800 text-zinc-300";

                      if (!finalizado && selecionada) {
                        estiloCartao =
                          "border-indigo-500 bg-indigo-950/30 ring-1 ring-indigo-500/40";
                        estiloLetra = "bg-indigo-600 text-white";
                      } else if (finalizado && ehCorreta) {
                        estiloCartao =
                          "border-emerald-500/60 bg-emerald-950/25 ring-1 ring-emerald-500/30";
                        estiloLetra = "bg-emerald-600 text-white";
                      } else if (finalizado && selecionada && !ehCorreta) {
                        estiloCartao =
                          "border-red-500/60 bg-red-950/25 ring-1 ring-red-500/30";
                        estiloLetra = "bg-red-600 text-white";
                      }

                      return (
                        <button
                          key={`alt-${indiceQuestao}-${indiceAlternativa}`}
                          type="button"
                          disabled={finalizado}
                          aria-pressed={selecionada}
                          onClick={() =>
                            selecionarAlternativa(
                              indiceQuestao,
                              indiceAlternativa
                            )
                          }
                          className={`flex w-full cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-default ${estiloCartao}`}
                        >
                          <span
                            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${estiloLetra}`}
                          >
                            {LETRAS_ALTERNATIVA[indiceAlternativa]}
                          </span>
                          <div className="min-w-0 flex-1 text-zinc-200">
                            <TextoAcademico conteudo={alternativa} compacto />
                          </div>
                        </button>
                      );
                    }
                  )}
                </div>

                {finalizado && (
                  <div className="mt-5 space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/80 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold tracking-wider text-indigo-300 uppercase">
                        Gabarito Comentado (Alternativa{" "}
                        {LETRAS_ALTERNATIVA[questao.indiceCorreta]})
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-md bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-300 ring-1 ring-zinc-800">
                        <BookMarked className="h-3 w-3 text-indigo-400" />
                        <span>{questao.fonte}</span>
                      </span>
                    </div>

                    <TextoAcademico conteudo={questao.explicacao} compacto />
                  </div>
                )}
              </article>
            );
          })}

          {!finalizado && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800/90 bg-zinc-900/60 px-5 py-4">
              <span className="text-xs text-zinc-400">
                Questões respondidas:{" "}
                <strong className="text-zinc-200">{totalRespondidas}</strong> de{" "}
                <strong className="text-zinc-200">{questoes.length}</strong>
              </span>

              <button
                type="button"
                disabled={!todasRespondidas}
                onClick={() => setFinalizado(true)}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Finalizar e Ver Gabarito</span>
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
