// =============================================================================
// CatPhish backend — AI prompt, answer format and answer checks
// Owner: Elhadji (AI/Security)
//
// Everything Gemini is told, and every check on what Gemini sends back, lives
// here. Nothing in this file calls the network, so it can be unit-tested
// without an API key (see backend/tests/analysis.test.ts).
// =============================================================================

export interface EmailLink {
  text: string;
  href: string;
}

export interface AnalyzeRequestBody {
  senderName: string;
  senderEmail: string;
  subject: string;
  bodyText: string;
  links: EmailLink[];
}

export type Verdict = "safe" | "suspicious" | "dangerous";

export interface FlaggedLink {
  href: string;
  verdict: Verdict;
  reason: string;
}

export interface AiAnalysis {
  verdict: Verdict;
  score: number;
  explanation: string;
  language: string;
  flaggedLinks: FlaggedLink[];
}

// Elhadji: the email body is cut at this many characters before it goes to
// Gemini. Counted in characters (not bytes), so Chinese text gets the same
// allowance as English.
export const MAX_BODY_CHARS = 4000;

// Elhadji: the instructions sent with every request. The multilingual rules
// were added so Spanish, French, Portuguese, Italian, Chinese (Mandarin) and
// other non-English emails are judged by the same standard as English ones.
export const SYSTEM_INSTRUCTION = `You are a phishing detection assistant. Analyze the given email and judge how likely it is to be a phishing attempt.

Languages:
- The email can be written in any language (for example English, Spanish, French, Portuguese, Italian or Chinese/Mandarin), or a mix of languages. Read it in its original language. Do not translate the links.
- Judge every language by the same standard. Never raise or lower the risk score just because an email is not in English or mixes languages.
- Look for the same warning signs in every language: requests for passwords, codes or payment details; urgent deadlines or threats; prizes or money you did not expect; impersonation of a bank, school, employer or service; and links whose text does not match their real address.
- Write the explanation and every link reason in the same language as the email, so the person reading it can understand it. If the email mixes languages, use its main language.
- Set "language" to the English name of the email's main language, for example "English", "Spanish", "French" or "Chinese".

Scoring:
- "score" is a whole number from 0 to 100: 0-39 means safe, 40-69 suspicious, 70-100 dangerous. It is a risk estimate, not a probability.
- If the sender email is missing, treat it as unknown. A missing detail is not by itself a sign of phishing.
- You cannot visit links. Never call a link address safe just because its text looks trustworthy.

Links:
- Classify every link listed under "Links" individually: how risky that specific destination is (safe, suspicious, or dangerous) and a short reason. Use the exact href string given so it can be matched back to the link in the email. If there are no links, return an empty array for flaggedLinks.`;

// Elhadji: Gemini must answer in exactly this shape (structured output).
export const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    verdict: { type: "string", enum: ["safe", "suspicious", "dangerous"] },
    score: { type: "integer" },
    explanation: { type: "string" },
    language: { type: "string" },
    flaggedLinks: {
      type: "array",
      items: {
        type: "object",
        properties: {
          href: { type: "string" },
          verdict: { type: "string", enum: ["safe", "suspicious", "dangerous"] },
          reason: { type: "string" },
        },
        required: ["href", "verdict", "reason"],
      },
    },
  },
  required: ["verdict", "score", "explanation", "language", "flaggedLinks"],
};

// Elhadji: turns the email into the text Gemini reads. Text is passed through
// unchanged (no ASCII stripping), so accents and Chinese characters reach the
// model exactly as the user saw them.
export function buildUserContent(email: AnalyzeRequestBody): string {
  const linksSummary =
    (email.links ?? []).map((l) => `- text: "${l.text}" href: "${l.href}"`).join("\n") ||
    "(no links)";

  return [
    `Sender name: ${email.senderName ?? ""}`,
    `Sender email: ${email.senderEmail || "(not visible in the UI — judge from display name only)"}`,
    `Subject: ${email.subject ?? ""}`,
    `Body:\n${Array.from(email.bodyText).slice(0, MAX_BODY_CHARS).join("")}`,
    `Links:\n${linksSummary}`,
  ].join("\n");
}

const VERDICTS: Verdict[] = ["safe", "suspicious", "dangerous"];

export class InvalidModelAnswerError extends Error {}

// Elhadji: never trust the model's JSON blindly. Anything malformed is
// rejected (the extension then shows "analysis unavailable", never "safe"),
// and the score is kept inside 0-100.
export function parseModelAnswer(text: string): AiAnalysis {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new InvalidModelAnswerError("Model returned invalid JSON");
  }
  if (!raw || typeof raw !== "object") {
    throw new InvalidModelAnswerError("Model returned an empty answer");
  }
  const r = raw as Record<string, unknown>;

  if (!VERDICTS.includes(r.verdict as Verdict)) {
    throw new InvalidModelAnswerError("Model returned an unknown verdict");
  }
  if (typeof r.score !== "number" || !Number.isFinite(r.score)) {
    throw new InvalidModelAnswerError("Model returned no score");
  }
  if (typeof r.explanation !== "string") {
    throw new InvalidModelAnswerError("Model returned no explanation");
  }

  const flaggedLinks: FlaggedLink[] = Array.isArray(r.flaggedLinks)
    ? r.flaggedLinks
        .filter(
          (l): l is FlaggedLink =>
            !!l &&
            typeof (l as FlaggedLink).href === "string" &&
            VERDICTS.includes((l as FlaggedLink).verdict) &&
            typeof (l as FlaggedLink).reason === "string"
        )
        .map((l) => ({ href: l.href, verdict: l.verdict, reason: l.reason }))
    : [];

  return {
    verdict: r.verdict as Verdict,
    score: Math.min(100, Math.max(0, Math.round(r.score))),
    explanation: r.explanation,
    language: typeof r.language === "string" && r.language.trim() ? r.language.trim() : "Unknown",
    flaggedLinks,
  };
}
