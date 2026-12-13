// =============================================================================
// CatPhish backend — entry point (starts the server)
// Owner: Jonathan (Backend)
//
//   analysis.ts  prompt, answer format, answer checks ........ Elhadji
//   gemini.ts    Gemini calls, retries, model fallback ....... Jonathan
//   app.ts       /analyze API, input checks, error messages .. Jonathan
// =============================================================================

import "dotenv/config";
import { createApp } from "./app.js";
import { createGeminiGenerator } from "./gemini.js";

// Jonathan: the API key is read from backend/.env (never committed) and stays
// on the server; the extension never sees it.
const app = createApp(createGeminiGenerator(process.env.GEMINI_API_KEY));

const PORT = Number(process.env.PORT ?? 8000);
app.listen(PORT, () => {
  console.log(`CatPhish AI backend listening on http://localhost:${PORT}`);
});
