"use strict";
(() => {
  // src/popup.ts
  var VERDICT_LABEL = {
    safe: "\u2713 Looks safe",
    suspicious: "\u26A0 Suspicious",
    dangerous: "\u26D4 Likely phishing"
  };
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== void 0) node.textContent = text;
    return node;
  }
  function render(container, result) {
    container.replaceChildren();
    if (!result) {
      container.append(el("p", "empty", "Open an email in Gmail or Outlook to see its AI risk analysis."));
      return;
    }
    container.append(el("div", `verdict ${result.verdict}`, `${VERDICT_LABEL[result.verdict]} \u2014 ${result.score}/100`));
    if (result.language && result.language !== "Unknown") {
      container.append(el("div", "meta", `Language: ${result.language}`));
    }
    const meta = el("div", "meta");
    meta.append(result.senderEmail, document.createElement("br"), result.subject);
    container.append(meta);
    const explanation = el("p", "explanation", result.explanation);
    explanation.dir = "auto";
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
      if (container) render(container, data.lastResult);
    });
  }
})();
//# sourceMappingURL=popup.js.map
