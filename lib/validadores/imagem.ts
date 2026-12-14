import { z } from "zod";
import {
  TIPOS_MIME_IMAGEM_CHAT,
  type TipoMimeImagemChat,
} from "@/lib/gemini/tipos";

export const TAMANHO_MAXIMO_IMAGEM_BYTES = 5 * 1024 * 1024;
export const TAMANHO_MAXIMO_TOTAL_IMAGENS_BYTES = 25 * 1024 * 1024;
export const MAXIMO_IMAGENS_POR_MENSAGEM = 10;

const tiposPermitidosSet = new Set<string>(TIPOS_MIME_IMAGEM_CHAT);

export class ErroValidacaoImagem extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "ErroValidacaoImagem";
  }
}

export interface ImagemValidadaBase64 {
  mimeType: TipoMimeImagemChat;
  base64: string;
}

export function somarTamanhoArquivos(arquivos: readonly File[]): number {
  return arquivos.reduce((soma, arquivo) => soma + arquivo.size, 0);
}

export const esquemaArquivoImagemChat = z
  .instanceof(File, { message: "Envie um arquivo de imagem válido." })
  .refine((arquivo) => arquivo.size > 0, {
    message: "Uma das imagens enviadas está vazia.",
  })
  .refine((arquivo) => arquivo.size <= TAMANHO_MAXIMO_IMAGEM_BYTES, {
    message: "Cada imagem enviada deve ter no máximo 5 MB.",
  })
  .refine((arquivo) => tiposPermitidosSet.has(arquivo.type), {
    message:
      "Formato de imagem não suportado. Utilize apenas PNG, JPEG ou WEBP.",
  });

export const esquemaListaImagensChat = z
  .array(esquemaArquivoImagemChat)
  .max(
    MAXIMO_IMAGENS_POR_MENSAGEM,
    `Envie no máximo ${MAXIMO_IMAGENS_POR_MENSAGEM} imagens por mensagem.`
  )
  .refine(
    (arquivos) =>
      somarTamanhoArquivos(arquivos) <= TAMANHO_MAXIMO_TOTAL_IMAGENS_BYTES,
    {
      message:
        "O tamanho total acumulado das imagens na mensagem não pode ultrapassar 25 MB.",
    }
  );

function detectarMimePorMagicBytes(
  bytes: Uint8Array
): TipoMimeImagemChat | null {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }

  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

export async function validarEConverterImagemChat(
  arquivo: File
): Promise<ImagemValidadaBase64> {
  const validacaoZod = esquemaArquivoImagemChat.safeParse(arquivo);
  if (!validacaoZod.success) {
    const motivo =
      validacaoZod.error.issues[0]?.message ?? "Imagem enviada inválida.";
    throw new ErroValidacaoImagem(motivo);
  }

  const buffer = await arquivo.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const mimeReal = detectarMimePorMagicBytes(bytes);

  if (!mimeReal) {
    throw new ErroValidacaoImagem(
      `A assinatura binária de "${arquivo.name || "imagem"}" não corresponde a PNG, JPEG ou WEBP válido.`
    );
  }

  if (mimeReal !== arquivo.type) {
    throw new ErroValidacaoImagem(
      `O tipo declarado de "${arquivo.name || "imagem"}" não corresponde ao conteúdo binário real do arquivo.`
    );
  }

  return {
    mimeType: mimeReal,
    base64: Buffer.from(buffer).toString("base64"),
  };
}
