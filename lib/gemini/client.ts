import { GoogleGenAI } from "@google/genai";

let geminiClient: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  if (geminiClient) {
    return geminiClient;
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("Variável de ambiente GEMINI_API_KEY ausente.");
  }

  geminiClient = new GoogleGenAI({ apiKey });
  return geminiClient;
}
