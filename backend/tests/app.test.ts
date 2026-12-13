// =============================================================================
// Tests: the /analyze API with every test language (Gemini is faked here)
// Owner: Jonathan (Backend)
// Run: cd backend && npm test
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { createApp, validateEmailInput } from "../src/app.js";
import type { GenerateFn } from "../src/gemini.js";
import { TEST_EMAILS } from "./fixtures.js";

async function withServer(generate: GenerateFn, run: (url: string) => Promise<void>) {
  const server = createApp(generate).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await run(`http://127.0.0.1:${port}/analyze`);
  } finally {
    server.close();
  }
}

function post(url: string, body: unknown) {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(body),
  });
}

test("every language goes through the API and comes back intact", async () => {
  const seen: string[] = [];
  // Fake Gemini: answers in the email's own language by echoing its subject.
  const fake: GenerateFn = async (content) => {
    seen.push(content);
    const subject = content.split("\n").find((l) => l.startsWith("Subject: "))!.slice(9);
    return JSON.stringify({ verdict: "suspicious", score: 55, explanation: `Asunto/主题: ${subject}`, language: "Test", flaggedLinks: [] });
  };

  await withServer(fake, async (url) => {
    for (const email of TEST_EMAILS) {
      const { id, language, label, ...body } = email;
      void id; void language; void label;
      const res = await post(url, body);
      assert.equal(res.status, 200, `${email.id} should be accepted`);
      const data = await res.json();
      assert.equal(data.explanation, `Asunto/主题: ${email.subject}`, `${email.id} text must survive the round trip`);
    }
  });

  assert.equal(seen.length, TEST_EMAILS.length);
  assert.ok(seen.some((c) => c.includes("尊敬的用户")), "Chinese body reached Gemini");
  assert.ok(seen.some((c) => c.includes("contraseña")), "Spanish body reached Gemini");
  assert.ok(seen.some((c) => c.includes("être livré")), "French body reached Gemini");
});

test("requests without a sender or body are rejected with 400", async () => {
  await withServer(async () => "{}", async (url) => {
    assert.equal((await post(url, { subject: "Hola" })).status, 400);
    assert.equal((await post(url, { senderEmail: "a@b.co" })).status, 400);
  });
  assert.equal(validateEmailInput(null), null);
  assert.deepEqual(validateEmailInput({ senderEmail: "", bodyText: "文本", links: [{ text: 1 }] })?.links, []);
});

test("errors never come back as a 'safe' verdict", async () => {
  const cases: Array<[GenerateFn, number]> = [
    [async () => "not json", 502],
    [async () => undefined, 502],
    [async () => { throw new Error("429 RESOURCE_EXHAUSTED quota"); }, 429],
    [async () => { throw new Error("503 UNAVAILABLE high demand"); }, 503],
    [async () => { throw new Error("API key not valid"); }, 500],
  ];
  for (const [generate, status] of cases) {
    await withServer(generate, async (url) => {
      const res = await post(url, { senderEmail: "x@y.co", bodyText: "Bonjour" });
      assert.equal(res.status, status);
      const data = await res.json();
      assert.ok(data.error, "an error message is returned");
      assert.equal(data.verdict, undefined, "no verdict is guessed on failure");
    });
  }
});
