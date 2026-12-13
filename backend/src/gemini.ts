// =============================================================================
// CatPhish backend — calling the Gemini API (retries and model fallback)
// Owner: Jonathan (Backend)
// Prompt and answer format it sends come from analysis.ts (Elhadji).
// =============================================================================

import { GoogleGenAI } from "@google/genai";
import { RESPONSE_SCHEMA, SYSTEM_INSTRUCTION } from "./analysis.js";

// Jonathan: Gemini's free tier returns 503 "high demand" fairly often. Retry a
// couple of times with backoff, then fall back to the lite model (a separate
// capacity pool) before giving up.
export const MODELS_IN_ORDER = ["gemini-flash-latest", "gemini-flash-lite-latest"];
const RETRY_DELAYS_MS = [500, 1500];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isTransient(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /503|504|UNAVAILABLE|DEADLINE_EXCEEDED|deadline|high demand|overloaded|timeout|timed out|aborted|ETIMEDOUT/i.test(
    message
  );
}

// Jonathan: quota exhaustion is per model, so retrying the same model wastes
// time. Skip straight to the next model in MODELS_IN_ORDER instead.
export function isQuotaExceeded(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /429|RESOURCE_EXHAUSTED|quota/i.test(message);
}

// Jonathan: returns Gemini's raw JSON text for one email.
export type GenerateFn = (userContent: string) => Promise<string | undefined>;

export function createGeminiGenerator(apiKey: string | undefined): GenerateFn {
  const ai = new GoogleGenAI({ apiKey });

  return async function generateWithFallback(userContent: string) {
    let lastError: unknown;

    for (const model of MODELS_IN_ORDER) {
      for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
        try {
          const response = await ai.models.generateContent({
            model,
            contents: userContent,
            config: {
              systemInstruction: SYSTEM_INSTRUCTION,
              responseMimeType: "application/json",
              responseSchema: RESPONSE_SCHEMA,
              httpOptions: { timeout: 15000 },
            },
          });
          return response.text;
        } catch (error) {
          lastError = error;
          if (isQuotaExceeded(error)) break; // move straight to the next model
          if (!isTransient(error)) throw error;
          if (attempt < RETRY_DELAYS_MS.length) await sleep(RETRY_DELAYS_MS[attempt]);
        }
      }
    }

    throw lastError;
  };
}
