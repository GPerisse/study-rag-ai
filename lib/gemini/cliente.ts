import { GoogleGenAI } from "@google/genai";

let clienteGemini: GoogleGenAI | null = null;

export function obterClienteGemini(): GoogleGenAI {
  if (clienteGemini) {
    return clienteGemini;
  }

  const chaveApi = process.env.GEMINI_API_KEY?.trim();
  if (!chaveApi) {
    throw new Error("Variável de ambiente GEMINI_API_KEY ausente.");
  }

  clienteGemini = new GoogleGenAI({ apiKey: chaveApi });
  return clienteGemini;
}
