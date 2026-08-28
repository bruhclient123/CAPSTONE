"use strict";
(() => {
  // src/popup.ts
  function render(result) {
    const el = document.getElementById("content");
    if (!el) return;
    if (!result) {
      el.innerHTML = '<p class="empty">Open an email in Gmail to see its AI risk analysis.</p>';
      return;
    }
    const verdictLabel = {
      safe: "\u2713 Looks safe",
      suspicious: "\u26A0 Suspicious",
      dangerous: "\u26D4 Likely phishing"
    }[result.verdict];
    const linksHtml = result.flaggedLinks.length ? `<ul>${result.flaggedLinks.map((f) => `<li class="link-${f.verdict}">${escapeHtml(f.href)}</li>`).join("")}</ul>` : '<p class="empty">No links in this email.</p>';
    el.innerHTML = `
    <div class="verdict ${result.verdict}">${verdictLabel} \u2014 ${result.score}/100</div>
    <div class="meta">${escapeHtml(result.senderEmail)}<br/>${escapeHtml(result.subject)}</div>
    <p class="explanation">${escapeHtml(result.explanation)}</p>
    ${linksHtml}
  `;
  }
  function escapeHtml(input) {
    const div = document.createElement("div");
    div.textContent = input;
    return div.innerHTML;
  }
  chrome.storage.local.get("lastResult", (data) => {
    render(data.lastResult);
  });
})();
//# sourceMappingURL=popup.js.map
