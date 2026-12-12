import { z } from "zod";

export const MAX_PDF_SIZE_BYTES = 15 * 1024 * 1024;
const PDF_HEADER_SIGNATURE = "%PDF-";

export const pdfFileSchema = z
  .instanceof(File, { message: "Envie um arquivo PDF válido." })
  .refine((file) => file.size > 0, {
    message: "Um dos arquivos PDF enviados está vazio.",
  })
  .refine((file) => file.size <= MAX_PDF_SIZE_BYTES, {
    message: "Cada arquivo PDF deve ter no máximo 15MB.",
  })
  .refine((file) => file.type === "application/pdf", {
    message: "Tipo de arquivo inválido. Apenas application/pdf é permitido.",
  });

export async function hasValidPdfSignature(file: File): Promise<boolean> {
  if (file.size < PDF_HEADER_SIGNATURE.length) {
    return false;
  }

  const headerBytes = new Uint8Array(
    await file.slice(0, PDF_HEADER_SIGNATURE.length).arrayBuffer()
  );
  const header = new TextDecoder("ascii").decode(headerBytes);
  return header === PDF_HEADER_SIGNATURE;
}
