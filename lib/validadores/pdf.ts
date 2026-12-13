import { z } from "zod";

export const TAMANHO_MAXIMO_PDF_BYTES = 15 * 1024 * 1024;
const ASSINATURA_CABECALHO_PDF = "%PDF-";

export const esquemaArquivoPdf = z
  .instanceof(File, { message: "Envie um arquivo PDF válido." })
  .refine((arquivo) => arquivo.size > 0, {
    message: "Um dos arquivos PDF enviados está vazio.",
  })
  .refine((arquivo) => arquivo.size <= TAMANHO_MAXIMO_PDF_BYTES, {
    message: "Cada arquivo PDF deve ter no máximo 15MB.",
  })
  .refine((arquivo) => arquivo.type === "application/pdf", {
    message: "Tipo de arquivo inválido. Apenas application/pdf é permitido.",
  });

export async function possuiAssinaturaPdfValida(arquivo: File): Promise<boolean> {
  if (arquivo.size < ASSINATURA_CABECALHO_PDF.length) {
    return false;
  }

  const bytesIniciais = new Uint8Array(
    await arquivo.slice(0, ASSINATURA_CABECALHO_PDF.length).arrayBuffer()
  );
  const cabecalho = new TextDecoder("ascii").decode(bytesIniciais);
  return cabecalho === ASSINATURA_CABECALHO_PDF;
}
