// =============================================================================
// Tests: AI prompt, answer format and answer checks (no API key needed)
// Owner: Elhadji (AI/Security)
// Run: cd backend && npm test
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  InvalidModelAnswerError,
  MAX_BODY_CHARS,
  RESPONSE_SCHEMA,
  SYSTEM_INSTRUCTION,
  buildUserContent,
  parseModelAnswer,
} from "../src/analysis.js";
import { TEST_EMAILS } from "./fixtures.js";

test("test set covers English, Spanish, French, Portuguese, Italian and Chinese", () => {
  const languages = new Set(TEST_EMAILS.map((e) => e.language));
  for (const lang of ["English", "Spanish", "French", "Portuguese", "Italian", "Chinese"]) {
    assert.ok(languages.has(lang), `missing ${lang} test emails`);
    const ofLang = TEST_EMAILS.filter((e) => e.language === lang);
    assert.ok(ofLang.some((e) => e.label === 1), `${lang} needs a phishing example`);
    assert.ok(ofLang.some((e) => e.label === 0), `${lang} needs a legitimate example`);
  }
});

test("prompt tells Gemini to judge every language by the same standard", () => {
  for (const word of ["Spanish", "French", "Chinese", "same standard", "same language as the email"]) {
    assert.ok(SYSTEM_INSTRUCTION.includes(word), `prompt should mention "${word}"`);
  }
  assert.ok(RESPONSE_SCHEMA.required.includes("language"));
});

for (const email of TEST_EMAILS) {
  test(`${email.id}: accents and characters reach Gemini unchanged`, () => {
    const content = buildUserContent(email);
    assert.ok(content.includes(email.subject), "subject must be passed through as-is");
    assert.ok(content.includes(email.bodyText), "body must be passed through as-is");
    for (const link of email.links) {
      assert.ok(content.includes(`text: "${link.text}" href: "${link.href}"`));
    }
  });
}

test("body is cut by characters, never in the middle of a character", () => {
  const chinese = "验证".repeat(MAX_BODY_CHARS); // 2 x 4000 characters
  const emoji = "🔒".repeat(MAX_BODY_CHARS + 10); // each emoji is 2 UTF-16 units
  for (const bodyText of [chinese, emoji]) {
    const content = buildUserContent({ senderName: "", senderEmail: "a@b.co", subject: "", bodyText, links: [] });
    const body = content.split("Body:\n")[1].split("\nLinks:")[0];
    assert.equal(Array.from(body).length, MAX_BODY_CHARS);
    assert.ok(!/[\uD800-\uDBFF]$/.test(body), "no broken surrogate pair at the end");
  }
});

test("missing sender address is marked as unknown, not left blank", () => {
  const content = buildUserContent({ senderName: "王伟", senderEmail: "", subject: "你好", bodyText: "测试", links: [] });
  assert.match(content, /Sender email: \(not visible in the UI/);
  assert.match(content, /Sender name: 王伟/);
});

test("a Spanish answer is accepted and kept in Spanish", () => {
  const answer = parseModelAnswer(
    JSON.stringify({
      verdict: "dangerous",
      score: 92,
      explanation: "El correo pide su contraseña con urgencia y el enlace no pertenece al banco.",
      language: "Spanish",
      flaggedLinks: [{ href: "http://banco-seguridad-alerta.com/verificar", verdict: "dangerous", reason: "Dominio falso" }],
    })
  );
  assert.equal(answer.language, "Spanish");
  assert.match(answer.explanation, /contraseña/);
  assert.equal(answer.flaggedLinks[0].reason, "Dominio falso");
});

test("score is kept between 0 and 100 and rounded", () => {
  const base = { verdict: "suspicious", explanation: "x", language: "French", flaggedLinks: [] };
  assert.equal(parseModelAnswer(JSON.stringify({ ...base, score: 140 })).score, 100);
  assert.equal(parseModelAnswer(JSON.stringify({ ...base, score: -5 })).score, 0);
  assert.equal(parseModelAnswer(JSON.stringify({ ...base, score: 64.6 })).score, 65);
});

test("missing language becomes 'Unknown'; bad links are dropped", () => {
  const answer = parseModelAnswer(
    JSON.stringify({
      verdict: "safe",
      score: 3,
      explanation: "好的",
      flaggedLinks: [{ href: "http://ok.example", verdict: "safe", reason: "fine" }, { href: 5 }, { verdict: "evil" }],
    })
  );
  assert.equal(answer.language, "Unknown");
  assert.equal(answer.flaggedLinks.length, 1);
});

test("broken answers are rejected, never turned into 'safe'", () => {
  for (const bad of ["not json", "{}", '{"verdict":"maybe","score":1,"explanation":""}', '{"verdict":"safe","explanation":"x"}']) {
    assert.throws(() => parseModelAnswer(bad), InvalidModelAnswerError);
  }
});
