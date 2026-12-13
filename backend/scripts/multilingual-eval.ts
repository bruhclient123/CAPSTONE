// =============================================================================
// Live multilingual check: sends every test email to the real Gemini API
// Owner: Elhadji (AI/Security)
//
// Needs GEMINI_API_KEY in backend/.env. Run from the backend folder:
//   npm run eval:languages
// Optional: npm run eval:languages -- results.json   (also saves the results)
//
// A phishing email (label 1) passes if it scores 40 or more (suspicious or
// dangerous). A legitimate email (label 0) passes if it scores under 40.
// The script also checks that Gemini named the right language.
// =============================================================================

import "dotenv/config";
import { writeFileSync } from "node:fs";
import { buildUserContent, parseModelAnswer } from "../src/analysis.js";
import { createGeminiGenerator } from "../src/gemini.js";
import { TEST_EMAILS } from "../tests/fixtures.js";

const WARN_AT = 40;
const PAUSE_MS = 4500; // stay under the free tier's requests-per-minute limit

interface Row {
  id: string;
  language: string;
  label: 0 | 1;
  score?: number;
  verdict?: string;
  detectedLanguage?: string;
  explanation?: string;
  pass?: boolean;
  languageOk?: boolean;
  error?: string;
  ms?: number;
}

async function main() {
  if (!process.env.GEMINI_API_KEY) {
    console.error("GEMINI_API_KEY is not set. Add it to backend/.env first.");
    process.exit(1);
  }
  const generate = createGeminiGenerator(process.env.GEMINI_API_KEY);
  const rows: Row[] = [];

  for (const [i, email] of TEST_EMAILS.entries()) {
    if (i > 0) await new Promise((r) => setTimeout(r, PAUSE_MS));
    const row: Row = { id: email.id, language: email.language, label: email.label };
    const started = Date.now();
    try {
      const text = await generate(buildUserContent(email));
      const answer = parseModelAnswer(text ?? "");
      row.ms = Date.now() - started;
      row.score = answer.score;
      row.verdict = answer.verdict;
      row.detectedLanguage = answer.language;
      row.explanation = answer.explanation;
      row.pass = email.label === 1 ? answer.score >= WARN_AT : answer.score < WARN_AT;
      row.languageOk = answer.language.toLowerCase().includes(email.language.toLowerCase());
    } catch (error) {
      row.error = error instanceof Error ? error.message.slice(0, 120) : String(error);
    }
    rows.push(row);
    const status = row.error ? `ERROR ${row.error}` : `${row.score} ${row.verdict} (${row.detectedLanguage}) ${row.pass ? "PASS" : "FAIL"}`;
    console.log(`${email.id.padEnd(12)} ${status}`);
  }

  console.log("\n| Language | Phishing warned | Legitimate not warned | Language named right |");
  console.log("|---|---|---|---|");
  for (const lang of [...new Set(rows.map((r) => r.language))]) {
    const of = rows.filter((r) => r.language === lang && !r.error);
    const phish = of.filter((r) => r.label === 1);
    const legit = of.filter((r) => r.label === 0);
    console.log(
      `| ${lang} | ${phish.filter((r) => r.pass).length} of ${phish.length} | ${legit.filter((r) => r.pass).length} of ${legit.length} | ${of.filter((r) => r.languageOk).length} of ${of.length} |`
    );
  }
  const done = rows.filter((r) => !r.error);
  console.log(`\nPassed ${done.filter((r) => r.pass).length} of ${done.length} completed emails; ${rows.length - done.length} failed to run.`);

  const out = process.argv[2];
  if (out) {
    writeFileSync(out, JSON.stringify(rows, null, 2));
    console.log(`Saved ${out}`);
  }
}

main();
