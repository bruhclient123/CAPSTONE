// Loads the multilingual test emails. Owner: Elhadji (AI/Security).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { AnalyzeRequestBody } from "../src/analysis.js";

export interface TestEmail extends AnalyzeRequestBody {
  id: string;
  /** Language the email is written in (English name). */
  language: string;
  /** 1 = phishing (should warn), 0 = legitimate (should not). */
  label: 0 | 1;
}

const file = fileURLToPath(new URL("./fixtures/multilingual-emails.json", import.meta.url));
export const TEST_EMAILS: TestEmail[] = JSON.parse(readFileSync(file, "utf8")).emails;
