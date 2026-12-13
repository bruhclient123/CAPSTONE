// =============================================================================
// Tests: the browser extension in other languages, and the Firefox package
// Owner: Abiyag (Frontend) — Firefox manifest test shared with Jonathan
// Run from the project folder: npm test
//
// Uses jsdom (a fake browser page) so no real Gmail/Outlook is needed.
// =============================================================================

import { test, before } from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><body></body></html>");
const g = globalThis as Record<string, unknown>;
g.window = dom.window;
g.document = dom.window.document;
g.NodeFilter = dom.window.NodeFilter;
g.HTMLElement = dom.window.HTMLElement;

type Mods = {
  gmail: typeof import("../src/extractors/gmail");
  outlook: typeof import("../src/extractors/outlook");
  highlighter: typeof import("../src/highlighter");
  popup: typeof import("../src/popup");
};
let m: Mods;

before(async () => {
  // Load after the fake page exists, since the modules use `document`.
  m = {
    gmail: await import("../src/extractors/gmail"),
    outlook: await import("../src/extractors/outlook"),
    highlighter: await import("../src/highlighter"),
    popup: await import("../src/popup"),
  };
});

function page(html: string) {
  document.body.innerHTML = html;
}

// ---------------------------------------------------------------- Gmail ----

const GMAIL_CASES = [
  { lang: "Spanish", name: "Banco Nación", subject: "Su cuenta ha sido suspendida", body: "Verifique su contraseña en 24 horas.", link: "Verificar mi cuenta" },
  { lang: "French", name: "Service Livraison", subject: "Votre colis est en attente", body: "Des frais de douane de 1,99 € n'ont pas été payés.", link: "Payer maintenant" },
  { lang: "Chinese", name: "IT服务中心", subject: "【紧急】您的邮箱即将停用", body: "请立即点击下方链接，输入您的用户名和密码进行验证。", link: "立即验证" },
];

for (const c of GMAIL_CASES) {
  test(`Gmail: reads a ${c.lang} email without changing the text`, () => {
    page(`
      <h2 class="hP">${c.subject}</h2>
      <span class="gD" email="alerts@example-phish.com" name="${c.name}">${c.name}</span>
      <div class="a3s"><p>${c.body}</p><a href="http://example-phish.com/x">${c.link}</a></div>`);
    const email = m.gmail.extractGmailEmail();
    assert.ok(email);
    assert.equal(email.senderName, c.name);
    assert.equal(email.subject, c.subject);
    assert.ok(email.bodyText.includes(c.body));
    assert.deepEqual(email.links, [{ text: c.link, href: "http://example-phish.com/x" }]);
  });
}

// -------------------------------------------------------------- Outlook ----

for (const name of ["José Martínez", "Françoise Lefèvre", "王伟"]) {
  test(`Outlook: finds the sender name "${name}" in plain header text`, () => {
    page(`
      <div role="main">
        <div role="heading">Aviso / Avis / 通知</div>
        <span>${name}&lt;sender@example.com&gt;</span>
        <div data-test-id="MessageBodyContainer">Hola · Bonjour · 你好</div>
      </div>`);
    const email = m.outlook.extractOutlookEmail();
    assert.ok(email);
    assert.equal(email.senderEmail, "sender@example.com");
    assert.equal(email.senderName, name);
    assert.equal(email.bodyText, "Hola · Bonjour · 你好");
  });
}

// ------------------------------------------------------- Banner + popup ----

test("banner shows the language and lets the text set its direction", () => {
  page(`<div id="body">Bonjour</div>`);
  const body = document.getElementById("body")!;
  m.highlighter.renderAiResult(body, {
    verdict: "dangerous",
    score: 90,
    explanation: "Le lien mène vers un faux site.",
    language: "French",
    flaggedLinks: [],
  });
  assert.match(document.body.textContent ?? "", /French/);
  const explanation = Array.from(document.querySelectorAll<HTMLElement>("[dir]")).find((el) =>
    el.textContent?.includes("faux site")
  );
  assert.ok(explanation, "explanation has a dir attribute");
  assert.equal(explanation.dir, "auto");
});

test("language note is hidden when Gemini does not know the language", () => {
  assert.equal(m.highlighter.languageNote("Spanish"), " · Spanish");
  assert.equal(m.highlighter.languageNote("Unknown"), "");
  assert.equal(m.highlighter.languageNote(undefined), "");
});

test("popup shows Chinese results as text, never as HTML", () => {
  page(`<div id="content"></div>`);
  const container = document.getElementById("content")!;
  m.popup.render(container, {
    verdict: "dangerous",
    score: 95,
    explanation: "该邮件要求您输入密码 <img src=x onerror=alert(1)>",
    language: "Chinese",
    senderEmail: "it-support@mail-verify-center.com",
    subject: "【紧急】您的邮箱即将停用",
    flaggedLinks: [{ href: "http://mail-verify-center.com/login", verdict: "dangerous", reason: "假冒网站" }],
    analyzedAt: Date.now(),
  });
  assert.match(container.textContent ?? "", /Language: Chinese/);
  assert.match(container.textContent ?? "", /【紧急】/);
  assert.equal(container.querySelector("img"), null, "email text must not become HTML");
});

// -------------------------------------------------------------- Firefox ----

test("Firefox manifest is built correctly from the Chrome manifest", () => {
  // Run from the project folder (npm test does this).
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { buildFirefoxManifest } = require(resolve("firefox-build.js"));
  const chromeManifest = JSON.parse(readFileSync(resolve("manifest.json"), "utf8"));
  const ff = buildFirefoxManifest(chromeManifest);

  assert.equal(ff.manifest_version, 2);
  assert.deepEqual(ff.background.scripts, [chromeManifest.background.service_worker]);
  assert.ok(ff.browser_action, "toolbar button uses browser_action in MV2");
  assert.equal(ff.action, undefined);
  assert.equal(ff.browser_specific_settings.gecko.id, "catphish@local");
  assert.ok(ff.browser_specific_settings.gecko.data_collection_permissions.required.includes("websiteContent"));
  for (const host of ["https://mail.google.com/*", "http://localhost:8000/*"]) {
    assert.ok(ff.permissions.includes(host), `Firefox needs permission for ${host}`);
  }
  assert.deepEqual(ff.content_scripts, chromeManifest.content_scripts);
});
