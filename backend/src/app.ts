// =============================================================================
// CatPhish backend — the /analyze API: input checks and error messages
// Owner: Jonathan (Backend)
// Uses buildUserContent / parseModelAnswer from analysis.ts (Elhadji).
// =============================================================================

import express from "express";
import cors from "cors";
import {
  AnalyzeRequestBody,
  InvalidModelAnswerError,
  buildUserContent,
  parseModelAnswer,
} from "./analysis.js";
import { GenerateFn, isTransient } from "./gemini.js";

// Jonathan: reject requests the extension should never send. Text in any
// language is allowed; only the shape is checked.
export function validateEmailInput(body: unknown): AnalyzeRequestBody | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Partial<AnalyzeRequestBody>;
  if (typeof b.senderEmail !== "string" || typeof b.bodyText !== "string") return null;

  const links = Array.isArray(b.links)
    ? b.links.filter(
        (l) => !!l && typeof l.text === "string" && typeof l.href === "string"
      )
    : [];

  return {
    senderName: typeof b.senderName === "string" ? b.senderName : "",
    senderEmail: b.senderEmail,
    subject: typeof b.subject === "string" ? b.subject : "",
    bodyText: b.bodyText,
    links,
  };
}

// Jonathan: the generator is passed in so tests can replace Gemini with a fake.
export function createApp(generate: GenerateFn) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "1mb" }));

  app.post("/analyze", async (req, res) => {
    const email = validateEmailInput(req.body);
    if (!email) {
      res.status(400).json({ error: "Missing required email fields" });
      return;
    }

    try {
      const text = await generate(buildUserContent(email));
      if (!text) {
        res.status(502).json({ error: "Model returned no text" });
        return;
      }
      res.json(parseModelAnswer(text));
    } catch (error) {
      if (error instanceof InvalidModelAnswerError) {
        res.status(502).json({ error: error.message });
        return;
      }

      const message = error instanceof Error ? error.message : String(error);
      console.error(error);

      if (/api key|api_key|unauthorized|permission/i.test(message)) {
        res.status(500).json({ error: "Invalid API key" });
      } else if (/rate limit|quota|resource_exhausted|429/i.test(message)) {
        res.status(429).json({ error: "Rate limited, try again shortly" });
      } else if (isTransient(error)) {
        res.status(503).json({ error: "Gemini is overloaded right now — retried and gave up, try again shortly" });
      } else {
        res.status(502).json({ error: `Gemini API error: ${message}` });
      }
    }
  });

  return app;
}
