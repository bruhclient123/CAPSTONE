// =============================================================================
// CatPhish extension — toolbar popup (last result)
// Owner: Abiyag (Frontend)
//
// Built with DOM methods instead of innerHTML, so text from an email can never
// be run as HTML (and Firefox's add-on checker stays happy).
// =============================================================================

import { StoredAnalysis } from "./types";

const VERDICT_LABEL: Record<StoredAnalysis["verdict"], string> = {
  safe: "✓ Looks safe",
  suspicious: "⚠ Suspicious",
  dangerous: "⛔ Likely phishing",
};

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function render(container: HTMLElement, result: StoredAnalysis | undefined): void {
  container.replaceChildren();

  if (!result) {
    container.append(el("p", "empty", "Open an email in Gmail or Outlook to see its AI risk analysis."));
    return;
  }

  container.append(el("div", `verdict ${result.verdict}`, `${VERDICT_LABEL[result.verdict]} — ${result.score}/100`));

  // Abiyag: language Gemini read the email in (added for multilingual support).
  if (result.language && result.language !== "Unknown") {
    container.append(el("div", "meta", `Language: ${result.language}`));
  }

  const meta = el("div", "meta");
  meta.append(result.senderEmail, document.createElement("br"), result.subject);
  container.append(meta);

  const explanation = el("p", "explanation", result.explanation);
  explanation.dir = "auto"; // explanation is in the email's own language
  container.append(explanation);

  if (result.flaggedLinks.length) {
    const list = el("ul", "");
    for (const link of result.flaggedLinks) {
      list.append(el("li", `link-${link.verdict}`, link.href));
    }
    container.append(list);
  } else {
    container.append(el("p", "empty", "No links in this email."));
  }
}

if (typeof chrome !== "undefined" && chrome.storage) {
  chrome.storage.local.get("lastResult", (data) => {
    const container = document.getElementById("content");
    if (container) render(container, data.lastResult as StoredAnalysis | undefined);
  });
}
