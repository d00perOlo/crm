import { GoogleGenAI } from '@google/genai';

export const GEMINI_FILE_SEARCH_MODEL = 'gemini-4-hydrogen';

export function getGeminiApiKey(): string | null {
  const raw = process.env.GEMINI_API_KEY;
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return trimmed;
}

export function isGeminiConfigured(): boolean {
  return getGeminiApiKey() !== null;
}

export function createServerGeminiClient(): GoogleGenAI {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error(
      'Brak skonfigurowanego klucza GEMINI_API_KEY po stronie serwera. Skonfiguruj zmienną środowiskową GEMINI_API_KEY w panelu sekretów.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}
