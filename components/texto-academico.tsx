"use client";

import ReactMarkdown, { type Components } from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";

interface TextoAcademicoProps {
  conteudo: string;
  compacto?: boolean;
}

const PADRAO_AMBIENTE_LATEX_SOLTO =
  /\\begin\{(align\*?|aligned|equation\*?|cases|dcases|gather\*?|gathered|multline\*?|bmatrix|pmatrix|vmatrix|Vmatrix|Bmatrix|matrix|array|split)\}[\s\S]*?\\end\{\1\}/g;

const PADRAO_COMANDO_LATEX_EXPLICITO =
  /\\(?:sum|prod|int|oint|frac|dfrac|tfrac|sqrt|forall|exists|nexists|quad|qquad|le|leq|ge|geq|neq|ne|approx|equiv|sim|simeq|cong|propto|in|notin|ni|subset|subseteq|supset|supseteq|cup|cap|setminus|emptyset|varnothing|implies|impliedby|iff|rightarrow|Rightarrow|leftarrow|Leftarrow|leftrightarrow|Leftrightarrow|mapsto|to|times|cdot|div|pm|mp|infty|partial|nabla|max|min|sup|inf|lim|limsup|liminf|log|ln|exp|sin|cos|tan|sec|csc|cot|arcsin|arccos|arctan|det|dim|ker|gcd|bmod|pmod|neg|lnot|land|lor|oplus|otimes|perp|parallel|angle|triangle|mid|nmid|models|vdash|mathbb|mathcal|mathbf|mathrm|mathit|mathsf|text\s*\{|textbf\s*\{|textit\s*\{|operatorname\s*\{|left|right|big|Big|bigg|Bigg|binom|overline|underline|hat|bar|tilde|vec|dot|ddot|dots|ldots|cdots|vdots|ddots|alpha|beta|gamma|delta|epsilon|varepsilon|zeta|eta|theta|vartheta|iota|kappa|lambda|mu|nu|xi|pi|varpi|rho|varrho|sigma|varsigma|tau|upsilon|phi|varphi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Upsilon|Phi|Psi|Omega)(?![a-zA-Z])/;

const PADRAO_OPERADOR_BINARIO_SEGUINTE =
  /^(?:[=+<>-]|\\(?:le|leq|ge|geq|neq|ne|approx|equiv|sim|simeq|in|notin|subset|subseteq|supset|supseteq|cup|cap|times|cdot|pm|mp|implies|iff|to|rightarrow|Rightarrow)(?![a-zA-Z]))/;

const OPERADORES_MATEMATICOS_CURTOS = new Set([
  "max",
  "min",
  "sup",
  "inf",
  "lim",
  "log",
  "sin",
  "cos",
  "tan",
  "sen",
  "det",
  "mod",
  "mdc",
  "mmc",
]);

const CONECTIVOS_PROSA_CURTOS = new Set([
  "e",
  "ou",
  "se",
  "em",
  "de",
  "da",
  "do",
  "na",
  "no",
  "as",
  "os",
  "um",
  "ao",
  "à",
  "às",
  "é",
  "só",
  "já",
]);

function ehExpressaoMatematicaPura(expressao: string): boolean {
  const semBlocosTextoLatex = expressao
    .replace(
      /\\(?:text|textbf|textit|mathrm|mathbf|mathbb|mathcal|operatorname)\s*\{[^{}]*\}/g,
      " "
    )
    .replace(/\\[a-zA-Z]+/g, " ")
    .replace(/\bs\.a\./gi, " ");

  const palavrasRestantes =
    semBlocosTextoLatex.match(/[A-Za-zÀ-ÿ]{3,}/g) ?? [];

  const palavrasProsa = palavrasRestantes.filter(
    (palavra) => !OPERADORES_MATEMATICOS_CURTOS.has(palavra.toLowerCase())
  );

  if (palavrasProsa.some((palavra) => palavra.length >= 4)) {
    return false;
  }

  return palavrasProsa.length <= 1;
}

function ehTokenDeProsaPortugues(token: string): boolean {
  if (/[\\_^={}<>+\d]/.test(token)) {
    return false;
  }

  const limpo = token.replace(/^[.,;:!?()"'[\]]+|[.,;:!?()"'[\]]+$/g, "");
  if (!limpo) {
    return false;
  }

  const minusculo = limpo.toLowerCase();
  if (OPERADORES_MATEMATICOS_CURTOS.has(minusculo) || minusculo === "s.a") {
    return false;
  }

  if (CONECTIVOS_PROSA_CURTOS.has(minusculo)) {
    return true;
  }

  return /^[A-Za-zÀ-ÿ]{3,}$/.test(limpo);
}

function contarCaractere(texto: string, caractere: string): number {
  let total = 0;
  for (const atual of texto) {
    if (atual === caractere) {
      total += 1;
    }
  }
  return total;
}

function formatarTrechoMatematicoEmProsa(trecho: string): string {
  let prefixoExterno = "";
  let sufixoExterno = "";
  let nucleo = trecho.trim();

  const pontuacaoFinal = /[.,;:!?]$/.exec(nucleo);
  if (pontuacaoFinal && !nucleo.endsWith("\\dots")) {
    sufixoExterno = pontuacaoFinal[0] + sufixoExterno;
    nucleo = nucleo.slice(0, -1).trim();
  }

  while (
    nucleo.startsWith("(") &&
    contarCaractere(nucleo, "(") > contarCaractere(nucleo, ")")
  ) {
    prefixoExterno += "(";
    nucleo = nucleo.slice(1).trim();
  }

  while (
    nucleo.endsWith(")") &&
    contarCaractere(nucleo, ")") > contarCaractere(nucleo, "(")
  ) {
    sufixoExterno = `)${sufixoExterno}`;
    nucleo = nucleo.slice(0, -1).trim();
  }

  if (!nucleo) {
    return trecho;
  }

  return `${prefixoExterno}$${nucleo}$${sufixoExterno}`;
}

function envolverFragmentosLatexEmProsa(linha: string): string {
  const tokens =
    linha.match(
      /\\(?:text|textbf|textit|mathrm|mathbf|operatorname)\s*\{[^{}]*\}|\S+/g
    ) ?? [];

  if (tokens.length === 0) {
    return linha;
  }

  const saida: string[] = [];
  let acumuladorMatematico: string[] = [];

  function descarregarAcumulador() {
    if (acumuladorMatematico.length === 0) {
      return;
    }

    const trecho = acumuladorMatematico.join(" ");
    acumuladorMatematico = [];

    if (!PADRAO_COMANDO_LATEX_EXPLICITO.test(trecho)) {
      saida.push(trecho);
      return;
    }

    saida.push(formatarTrechoMatematicoEmProsa(trecho));
  }

  for (let indice = 0; indice < tokens.length; indice += 1) {
    const token = tokens[indice];
    const tokenLimpo = token.replace(/^[.,;:!?()"'[\]]+|[.,;:!?()"'[\]]+$/g, "");
    const proximoToken = tokens[indice + 1] ?? "";
    const ehArtigoOuPreposicaoIsolada =
      /^[aoAO]$/.test(tokenLimpo) &&
      acumuladorMatematico.length === 0 &&
      !PADRAO_OPERADOR_BINARIO_SEGUINTE.test(proximoToken);

    if (ehArtigoOuPreposicaoIsolada || ehTokenDeProsaPortugues(token)) {
      descarregarAcumulador();
      saida.push(token);
    } else {
      acumuladorMatematico.push(token);
    }
  }

  descarregarAcumulador();
  return saida.join(" ");
}

function envolverComandosLatexSemDelimitador(trecho: string): string {
  return trecho
    .split("\n")
    .map((linha) => {
      if (
        !linha.trim() ||
        linha.includes("$") ||
        linha.trimStart().startsWith("|") ||
        !PADRAO_COMANDO_LATEX_EXPLICITO.test(linha)
      ) {
        return linha;
      }

      const correspondenciaPrefixo =
        /^(\s*(?:[-*+]\s+|\d+[.)]\s+|>\s+)?)(.*)$/.exec(linha);
      const prefixo = correspondenciaPrefixo?.[1] ?? "";
      const corpo = (correspondenciaPrefixo?.[2] ?? linha).trim();

      if (!corpo) {
        return linha;
      }

      if (ehExpressaoMatematicaPura(corpo)) {
        const possuiQuebraLinhaLatex = /\\\\(?![a-zA-Z])/.test(corpo);
        return possuiQuebraLinhaLatex
          ? `${prefixo}$$\n\\begin{gathered}\n${corpo}\n\\end{gathered}\n$$`
          : `${prefixo}$${corpo}$`;
      }

      return `${prefixo}${envolverFragmentosLatexEmProsa(corpo)}`;
    })
    .join("\n");
}

function envolverAmbientesLatexSoltos(trechoTexto: string): string {
  const partesComAmbientes = trechoTexto
    .split(/(\$\$[\s\S]*?\$\$|\$(?!\$)[^$\n]+?\$)/g)
    .map((parte, indice) => {
      if (indice % 2 === 1) {
        return parte;
      }

      return parte.replace(PADRAO_AMBIENTE_LATEX_SOLTO, (blocoAmbiente) => {
        return `\n$$\n${blocoAmbiente.trim()}\n$$\n`;
      });
    })
    .join("");

  return partesComAmbientes
    .split(/(\$\$[\s\S]*?\$\$)/g)
    .map((parte, indice) => {
      if (indice % 2 === 1) {
        return parte;
      }

      return envolverComandosLatexSemDelimitador(parte);
    })
    .join("");
}

export function prepararConteudoLatex(texto: string): string {
  const segmentosCodigo = texto.split(/(```[\s\S]*?```|`[^`\n]+`)/g);

  return segmentosCodigo
    .map((segmento, indice) => {
      if (indice % 2 === 1) {
        return segmento;
      }

      const comDelimitadoresPadrao = segmento
        .replace(/\\\[([\s\S]*?)\\\]/g, (_match, equacao: string) => {
          return `\n$$\n${equacao.trim()}\n$$\n`;
        })
        .replace(/\\\(([\s\S]*?)\\\)/g, (_match, equacao: string) => {
          return `$${equacao.trim()}$`;
        });

      return envolverAmbientesLatexSoltos(comDelimitadoresPadrao);
    })
    .join("");
}

const componentesMarkdown: Components = {
  h1: ({ children }) => (
    <h1 className="mt-4 mb-2 text-lg font-semibold tracking-tight text-zinc-100 first:mt-0">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="mt-4 mb-2 text-base font-semibold tracking-tight text-zinc-100 first:mt-0">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mt-3 mb-1.5 text-sm font-semibold text-zinc-200 first:mt-0">
      {children}
    </h3>
  ),
  p: ({ children }) => (
    <p className="mb-3 leading-relaxed text-zinc-200 last:mb-0">{children}</p>
  ),
  ul: ({ children }) => (
    <ul className="mb-3 list-disc space-y-1.5 pl-5 text-zinc-200 last:mb-0">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="mb-3 list-decimal space-y-1.5 pl-5 text-zinc-200 last:mb-0">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="my-3 rounded-r-xl border-l-2 border-indigo-400 bg-indigo-950/25 px-4 py-2.5 text-zinc-300 italic">
      {children}
    </blockquote>
  ),
  strong: ({ children }) => (
    <strong className="font-semibold text-zinc-50">{children}</strong>
  ),
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="cursor-pointer rounded-xs text-indigo-400 underline decoration-indigo-400/50 underline-offset-2 transition hover:text-indigo-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
    >
      {children}
    </a>
  ),
  hr: () => <hr className="my-4 border-zinc-800" />,
  table: ({ children }) => (
    <div className="my-3 overflow-x-auto rounded-xl border border-zinc-800">
      <table className="w-full border-collapse text-left text-xs text-zinc-200">
        {children}
      </table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="border-b border-zinc-800 bg-zinc-900/90 text-zinc-300">
      {children}
    </thead>
  ),
  th: ({ children }) => (
    <th className="px-3.5 py-2.5 font-semibold">{children}</th>
  ),
  td: ({ children }) => (
    <td className="border-t border-zinc-800/70 px-3.5 py-2">{children}</td>
  ),
  pre: ({ children }) => (
    <pre className="my-3 overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-950 p-3.5 font-mono text-xs text-zinc-200">
      {children}
    </pre>
  ),
  code: ({ className, children }) => {
    const ehBloco = Boolean(className?.includes("language-"));
    if (ehBloco) {
      return <code className={className}>{children}</code>;
    }

    return (
      <code className="rounded-md border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 font-mono text-[0.85em] text-indigo-300">
        {children}
      </code>
    );
  },
};

export function TextoAcademico({
  conteudo,
  compacto = false,
}: TextoAcademicoProps) {
  const textoProcessado = prepararConteudoLatex(conteudo);

  return (
    <div
      className={`${
        compacto ? "text-xs sm:text-sm" : "text-sm sm:text-[15px]"
      } min-w-0 max-w-none break-words [&_.katex-display]:my-3 [&_.katex-display]:max-w-full [&_.katex-display]:overflow-x-auto [&_.katex-display]:overflow-y-hidden [&_.katex-display]:py-1.5`}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={componentesMarkdown}
      >
        {textoProcessado}
      </ReactMarkdown>
    </div>
  );
}
