"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  CheckCircle2,
  FileText,
  FolderOpen,
  Loader2,
  Upload,
} from "lucide-react";
import {
  TIPOS_MATERIAL_DISCIPLINA,
  type DocumentoDto,
  type TipoMaterialDisciplina,
} from "@/lib/gemini/tipos";

interface PainelMateriaisProps {
  disciplinaId: string;
  documentos: DocumentoDto[];
  carregandoDocumentos: boolean;
  aoEnviarDocumentos: (novosDocumentos: DocumentoDto[]) => void;
}

const TAMANHO_MAXIMO_PDF_BYTES = 15 * 1024 * 1024;

const ROTULOS_TIPO_MATERIAL: Record<TipoMaterialDisciplina, string> = {
  SLIDE: "Slide",
  LISTA: "Lista",
  PROVA: "Prova",
  RESUMO: "Resumo",
};

const ESTILOS_SELO_MATERIAL: Record<TipoMaterialDisciplina, string> = {
  SLIDE: "bg-sky-500/15 text-sky-300 ring-sky-500/30",
  LISTA: "bg-amber-500/15 text-amber-300 ring-amber-500/30",
  PROVA: "bg-rose-500/15 text-rose-300 ring-rose-500/30",
  RESUMO: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30",
};

function formatarTamanhoArquivo(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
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

export function PainelMateriais({
  disciplinaId,
  documentos,
  carregandoDocumentos,
  aoEnviarDocumentos,
}: PainelMateriaisProps) {
  const referenciaInputArquivo = useRef<HTMLInputElement | null>(null);
  const [arquivosSelecionados, setArquivosSelecionados] = useState<File[]>([]);
  const [tipoMaterial, setTipoMaterial] =
    useState<TipoMaterialDisciplina>("SLIDE");
  const [enviando, setEnviando] = useState(false);
  const [textoProgresso, setTextoProgresso] = useState<string | null>(null);
  const [percentualProgresso, setPercentualProgresso] = useState(0);
  const [mensagemErro, setMensagemErro] = useState<string | null>(null);
  const [mensagemSucesso, setMensagemSucesso] = useState<string | null>(null);

  function lidarComSelecaoArquivos(evento: ChangeEvent<HTMLInputElement>) {
    const lista = Array.from(evento.target.files ?? []);
    setMensagemErro(null);
    setMensagemSucesso(null);

    if (lista.length === 0) {
      setArquivosSelecionados([]);
      return;
    }

    if (lista.length > 10) {
      setMensagemErro("Selecione no máximo 10 arquivos PDF por envio.");
      evento.target.value = "";
      setArquivosSelecionados([]);
      return;
    }

    for (const arquivo of lista) {
      if (arquivo.type !== "application/pdf") {
        setMensagemErro(`O arquivo "${arquivo.name}" não é um PDF válido.`);
        evento.target.value = "";
        setArquivosSelecionados([]);
        return;
      }

      if (arquivo.size > TAMANHO_MAXIMO_PDF_BYTES) {
        setMensagemErro(`O arquivo "${arquivo.name}" excede o limite de 15MB.`);
        evento.target.value = "";
        setArquivosSelecionados([]);
        return;
      }
    }

    setArquivosSelecionados(lista);
  }

  async function lidarComEnvio(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setMensagemErro(null);
    setMensagemSucesso(null);

    if (arquivosSelecionados.length === 0) {
      setMensagemErro("Selecione pelo menos um arquivo PDF.");
      return;
    }

    setEnviando(true);
    setPercentualProgresso(5);

    const loteEnviado: DocumentoDto[] = [];

    try {
      for (const [indice, arquivoAtual] of arquivosSelecionados.entries()) {
        setTextoProgresso(
          `Indexando ${indice + 1} de ${arquivosSelecionados.length}: ${arquivoAtual.name}`
        );
        setPercentualProgresso(
          Math.round(((indice + 0.35) / arquivosSelecionados.length) * 100)
        );

        const formData = new FormData();
        formData.append("files", arquivoAtual);
        formData.append("materialType", tipoMaterial);

        const resposta = await fetch(
          `/api/subjects/${disciplinaId}/documents`,
          {
            method: "POST",
            body: formData,
          }
        );

        const dados: unknown = await resposta.json();

        if (!resposta.ok) {
          throw new Error(
            extrairMensagemErro(
              dados,
              `Falha ao indexar o arquivo "${arquivoAtual.name}".`
            )
          );
        }

        if (
          typeof dados === "object" &&
          dados !== null &&
          "documents" in dados &&
          Array.isArray((dados as Record<string, unknown>).documents)
        ) {
          const criados = (dados as { documents: DocumentoDto[] }).documents;
          loteEnviado.push(...criados);
          aoEnviarDocumentos(criados);
        }

        setPercentualProgresso(
          Math.round(((indice + 1) / arquivosSelecionados.length) * 100)
        );
      }

      setArquivosSelecionados([]);
      if (referenciaInputArquivo.current) {
        referenciaInputArquivo.current.value = "";
      }

      setMensagemSucesso(
        loteEnviado.length === 1
          ? "1 material indexado com sucesso."
          : `${loteEnviado.length} materiais indexados com sucesso.`
      );
    } catch (erro: unknown) {
      const detalhe =
        erro instanceof Error
          ? erro.message
          : "Erro inesperado durante o envio dos PDFs.";
      setMensagemErro(detalhe);
    } finally {
      setEnviando(false);
      setTextoProgresso(null);
    }
  }

  return (
    <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-6">
      <div>
        <h3 className="text-base font-semibold text-zinc-100">
          Materiais da Disciplina
        </h3>
        <p className="text-xs text-zinc-400">
          Envie múltiplos PDFs (máx. 15MB cada) para alimentar o Chat Tutor e os
          Simulados desta matéria.
        </p>
      </div>

      <form
        onSubmit={lidarComEnvio}
        className="mt-5 space-y-4 rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-4"
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5 sm:col-span-2">
            <label
              htmlFor="pdfs-disciplina"
              className="block text-xs font-medium text-zinc-300"
            >
              Arquivos PDF (múltipla seleção)
            </label>
            <input
              ref={referenciaInputArquivo}
              id="pdfs-disciplina"
              type="file"
              accept="application/pdf"
              multiple
              disabled={enviando}
              onChange={lidarComSelecaoArquivos}
              className="block w-full cursor-pointer rounded-xl border border-zinc-800 bg-zinc-900 text-xs text-zinc-300 transition file:mr-3 file:cursor-pointer file:border-0 file:bg-zinc-800 file:px-3.5 file:py-2 file:text-xs file:font-medium file:text-zinc-100 hover:file:bg-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="tipo-material"
              className="block text-xs font-medium text-zinc-300"
            >
              Tipo de Material
            </label>
            <select
              id="tipo-material"
              value={tipoMaterial}
              disabled={enviando}
              onChange={(evento) =>
                setTipoMaterial(evento.target.value as TipoMaterialDisciplina)
              }
              className="w-full cursor-pointer rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 transition focus-visible:border-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {TIPOS_MATERIAL_DISCIPLINA.map((opcao) => (
                <option key={opcao} value={opcao}>
                  {ROTULOS_TIPO_MATERIAL[opcao]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {arquivosSelecionados.length > 0 && !enviando && (
          <div className="flex flex-wrap gap-1.5">
            {arquivosSelecionados.map((arquivo) => (
              <span
                key={`${arquivo.name}-${arquivo.size}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300"
              >
                <FileText className="h-3 w-3 text-indigo-400" />
                <span className="max-w-48 truncate">{arquivo.name}</span>
                <span className="text-zinc-500">
                  ({formatarTamanhoArquivo(arquivo.size)})
                </span>
              </span>
            ))}
          </div>
        )}

        {enviando && (
          <div className="space-y-2 rounded-xl border border-indigo-500/20 bg-indigo-950/20 p-3">
            <div className="flex items-center justify-between gap-2 text-xs text-indigo-300">
              <span className="flex items-center gap-2 truncate">
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                <span className="truncate">
                  {textoProgresso ?? "Enviando materiais..."}
                </span>
              </span>
              <span className="shrink-0 font-mono">{percentualProgresso}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full rounded-full bg-indigo-500 transition-all duration-300"
                style={{ width: `${percentualProgresso}%` }}
              />
            </div>
          </div>
        )}

        {mensagemErro && (
          <div
            role="alert"
            className="rounded-xl border border-red-900/60 bg-red-950/50 px-3.5 py-2.5 text-xs text-red-300"
          >
            {mensagemErro}
          </div>
        )}

        {mensagemSucesso && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-900/60 bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{mensagemSucesso}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={enviando || arquivosSelecionados.length === 0}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>
              {enviando
                ? "Indexando no Gemini..."
                : arquivosSelecionados.length > 1
                  ? `Enviar ${arquivosSelecionados.length} PDFs`
                  : "Enviar e Indexar PDF"}
            </span>
          </button>
        </div>
      </form>

      <div className="mt-6">
        <h4 className="mb-3 text-xs font-semibold tracking-wider text-zinc-400 uppercase">
          Arquivos Salvos ({documentos.length})
        </h4>

        {carregandoDocumentos ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-zinc-400">
            <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
            <span>Carregando materiais da disciplina...</span>
          </div>
        ) : documentos.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-800 py-8 text-center">
            <FolderOpen className="mx-auto mb-2 h-6 w-6 text-zinc-600" />
            <p className="text-xs text-zinc-400">
              Nenhum PDF indexado nesta disciplina até o momento.
            </p>
          </div>
        ) : (
          <ul className="grid gap-2.5 lg:grid-cols-2">
            {documentos.map((doc) => (
              <li
                key={doc.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800/80 bg-zinc-950/50 px-4 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-900 text-zinc-400 ring-1 ring-zinc-800">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-200">
                      {doc.title}
                    </p>
                    <p className="text-xs text-zinc-500">
                      {formatarTamanhoArquivo(doc.fileSizeBytes)} &bull;{" "}
                      {new Date(doc.createdAt).toLocaleDateString("pt-BR")}
                    </p>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-medium ring-1 ${ESTILOS_SELO_MATERIAL[doc.materialType]}`}
                >
                  {ROTULOS_TIPO_MATERIAL[doc.materialType]}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
