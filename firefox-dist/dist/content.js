"use strict";
(() => {
  // src/extractors/gmail.ts
  var SENDER_SELECTOR = "span.gD";
  var SUBJECT_SELECTOR = "h2.hP";
  var BODY_SELECTOR = "div.a3s";
  function findGmailBody() {
    return document.querySelector(BODY_SELECTOR);
  }
  function extractGmailEmail() {
    const senderEl = document.querySelector(SENDER_SELECTOR);
    const subjectEl = document.querySelector(SUBJECT_SELECTOR);
    const bodyEl = findGmailBody();
    if (!senderEl || !bodyEl) return null;
    const senderEmail = senderEl.getAttribute("email") ?? "";
    const senderName = senderEl.getAttribute("name") ?? senderEl.textContent ?? "";
    const subject = subjectEl?.textContent?.trim() ?? "";
    const bodyText = bodyEl.textContent ?? "";
    const links = Array.from(bodyEl.querySelectorAll("a[href]")).map((a) => ({
      text: a.textContent?.trim() ?? "",
      href: a.getAttribute("href") ?? ""
    })).filter((link) => link.href.startsWith("http"));
    if (!senderEmail) return null;
    return {
      senderName: senderName.trim(),
      senderEmail: senderEmail.trim(),
      replyTo: null,
      subject,
      bodyText,
      links
    };
  }

  // src/extractors/outlook.ts
  var BODY_SELECTORS = [
    '[data-test-id="MessageBodyContainer"]',
    '[id^="UniqueMessageBody"]',
    'div[role="main"] div[aria-label="Message body"]'
  ];
  function findOutlookBody() {
    for (const selector of BODY_SELECTORS) {
      const el = document.querySelector(selector);
      if (el) return el;
    }
    return null;
  }
  var EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
  function getHeaderText(readingPane, bodyEl) {
    const walker = document.createTreeWalker(readingPane, NodeFilter.SHOW_TEXT);
    let text = "";
    let node;
    while (node = walker.nextNode()) {
      if (bodyEl.contains(node)) break;
      text += node.textContent + " ";
    }
    return text;
  }
  function findSenderInfo(bodyEl) {
    const readingPane = bodyEl.closest('div[role="main"]') ?? document.body;
    let name = null;
    const fromLabelEl = readingPane.querySelector('[aria-label^="From:"]');
    if (fromLabelEl) {
      name = fromLabelEl.getAttribute("aria-label").replace(/^From:\s*/, "").trim() || null;
    }
    const mailtoLink = readingPane.querySelector('a[href^="mailto:"]');
    if (mailtoLink) {
      const email = mailtoLink.getAttribute("href")?.replace(/^mailto:/, "").split("?")[0] ?? "";
      if (email) return { name: name ?? mailtoLink.textContent?.trim() ?? email, email };
    }
    const candidates = readingPane.querySelectorAll("[title], [aria-label]");
    for (const el of Array.from(candidates)) {
      const attr = el.getAttribute("title") ?? el.getAttribute("aria-label") ?? "";
      const match2 = attr.match(EMAIL_REGEX);
      if (match2) {
        return { name: name ?? el.textContent?.trim() ?? match2[0], email: match2[0] };
      }
    }
    const headerText = getHeaderText(readingPane, bodyEl);
    const match = headerText.match(EMAIL_REGEX);
    if (match) {
      const before = headerText.slice(Math.max(0, match.index - 80), match.index);
      const nameMatch = before.match(new RegExp("(\\p{L}[\\p{L}\\p{M}\\d .,'\u2019-]{0,60})\\s*<\\s*$", "u"));
      return { name: name ?? (nameMatch ? nameMatch[1].trim() : match[0]), email: match[0] };
    }
    if (name) return { name, email: "" };
    return null;
  }
  function findSubject(bodyEl) {
    const readingPane = bodyEl.closest('div[role="main"]') ?? document.body;
    const heading = readingPane.querySelector('[role="heading"]');
    return heading?.textContent?.trim() ?? "";
  }
  function extractOutlookEmail() {
    const bodyEl = findOutlookBody();
    if (!bodyEl) return null;
    const sender = findSenderInfo(bodyEl);
    if (!sender) return null;
    const subject = findSubject(bodyEl);
    const bodyText = bodyEl.textContent ?? "";
    const links = Array.from(bodyEl.querySelectorAll("a[href]")).map((a) => ({
      text: a.textContent?.trim() ?? "",
      href: a.getAttribute("href") ?? ""
    })).filter((link) => link.href.startsWith("http"));
    return {
      senderName: sender.name,
      senderEmail: sender.email,
      replyTo: null,
      subject,
      bodyText,
      links
    };
  }

  // src/extractor.ts
  function detectClient() {
    const host = location.hostname;
    if (host === "mail.google.com") return "gmail";
    if (host.endsWith("outlook.live.com") || host.endsWith("outlook.office.com") || host.endsWith("outlook.office365.com") || host.endsWith("outlook.cloud.microsoft")) {
      return "outlook";
    }
    return "unknown";
  }
  function findOpenMessageBody() {
    switch (detectClient()) {
      case "gmail":
        return findGmailBody();
      case "outlook":
        return findOutlookBody();
      default:
        return null;
    }
  }
  function extractOpenEmail() {
    switch (detectClient()) {
      case "gmail":
        return extractGmailEmail();
      case "outlook":
        return extractOutlookEmail();
      default:
        return null;
    }
  }

  // src/highlighter.ts
  var BANNER_ID = "phishguard-banner";
  var VERDICT_LABEL = {
    safe: "\u2713 Looks safe",
    suspicious: "\u26A0 Suspicious email",
    dangerous: "\u26D4 Likely phishing"
  };
  function getOrCreateBanner(bodyEl) {
    let banner = document.getElementById(BANNER_ID);
    if (!banner) {
      banner = document.createElement("div");
      banner.id = BANNER_ID;
      if (bodyEl.parentElement) {
        bodyEl.parentElement.insertBefore(banner, bodyEl);
      } else {
        console.log("[CatPhish] bodyEl has no parentElement \u2014 inserting before bodyEl itself failed, appending to document.body instead", bodyEl);
        document.body.prepend(banner);
      }
      console.log("[CatPhish] banner inserted", {
        connected: banner.isConnected,
        rect: banner.getBoundingClientRect(),
        parent: banner.parentElement
      });
    }
    return banner;
  }
  function languageNote(language) {
    if (!language || language === "Unknown") return "";
    return ` \xB7 ${language}`;
  }
  function renderAiLoading(bodyEl) {
    const banner = getOrCreateBanner(bodyEl);
    banner.className = "phishguard-banner phishguard-loading";
    banner.textContent = "\u{1F916} CatPhish: analyzing with AI...";
  }
  function renderAiResult(bodyEl, result) {
    const banner = getOrCreateBanner(bodyEl);
    banner.className = `phishguard-banner phishguard-${result.verdict}`;
    banner.innerHTML = "";
    const header = document.createElement("div");
    header.className = "phishguard-header";
    header.textContent = `${VERDICT_LABEL[result.verdict]} \u2014 AI risk score ${result.score}/100${languageNote(result.language)}`;
    banner.appendChild(header);
    const explanation = document.createElement("div");
    explanation.className = "phishguard-explanation";
    explanation.dir = "auto";
    explanation.textContent = result.explanation;
    banner.appendChild(explanation);
  }
  function renderAiError(bodyEl, message) {
    const banner = getOrCreateBanner(bodyEl);
    banner.className = "phishguard-banner phishguard-error";
    banner.textContent = `\u{1F916} CatPhish: AI analysis unavailable \u2014 ${message}`;
  }
  function highlightLinks(bodyEl, flaggedLinks) {
    const verdictByHref = new Map(flaggedLinks.map((f) => [f.href, f]));
    bodyEl.querySelectorAll("a[href]").forEach((a) => {
      a.classList.remove(
        "phishguard-link-safe",
        "phishguard-link-suspicious",
        "phishguard-link-dangerous"
      );
      a.removeAttribute("title");
      const flag = verdictByHref.get(a.getAttribute("href") ?? "");
      if (!flag) return;
      a.classList.add(`phishguard-link-${flag.verdict}`);
      a.title = `CatPhish: ${flag.verdict} \u2014 ${flag.reason}`;
    });
  }

  // src/content.ts
  var lastAnalyzedKey = null;
  var awaitingKey = null;
  var extensionContextLost = false;
  function requestAiAnalysis(bodyEl, email, key) {
    awaitingKey = key;
    renderAiLoading(bodyEl);
    const message = { type: "ANALYZE_AI", email };
    try {
      chrome.runtime.sendMessage(message, (response) => {
        if (key !== lastAnalyzedKey) return;
        awaitingKey = null;
        const currentBodyEl = findOpenMessageBody();
        if (!currentBodyEl) return;
        if (chrome.runtime.lastError) {
          renderAiError(currentBodyEl, chrome.runtime.lastError.message ?? "extension error");
          return;
        }
        if (!response || !response.ok || !response.result) {
          renderAiError(currentBodyEl, response?.error ?? "no response");
          return;
        }
        renderAiResult(currentBodyEl, response.result);
        highlightLinks(currentBodyEl, response.result.flaggedLinks);
        const stored = {
          ...response.result,
          senderEmail: email.senderEmail,
          subject: email.subject,
          analyzedAt: Date.now()
        };
        chrome.storage.local.set({ lastResult: stored });
      });
    } catch {
      awaitingKey = null;
      extensionContextLost = true;
      observer.disconnect();
      renderAiError(bodyEl, "extension was updated \u2014 refresh this page");
    }
  }
  var lastLoggedFailure = "";
  function scanAndRender() {
    if (extensionContextLost) return;
    const bodyEl = findOpenMessageBody();
    if (!bodyEl) {
      if (lastLoggedFailure !== "no-body") {
        lastLoggedFailure = "no-body";
        console.log("[CatPhish] no message body container found on this page");
      }
      return;
    }
    const email = extractOpenEmail();
    if (!email) {
      if (lastLoggedFailure !== "no-sender") {
        lastLoggedFailure = "no-sender";
        console.log("[CatPhish] found message body, but sender/subject extraction failed", bodyEl);
      }
      return;
    }
    lastLoggedFailure = "";
    const key = `${email.senderEmail}::${email.subject}`;
    if (key === lastAnalyzedKey) return;
    lastAnalyzedKey = key;
    console.log("[CatPhish] extracted email, requesting AI analysis", email);
    requestAiAnalysis(bodyEl, email, key);
  }
  var observer = new MutationObserver(() => {
    scanAndRender();
  });
  observer.observe(document.body, { childList: true, subtree: true });
  scanAndRender();
  setInterval(() => {
    if (!awaitingKey || extensionContextLost) return;
    const bodyEl = findOpenMessageBody();
    if (bodyEl) renderAiLoading(bodyEl);
  }, 500);
})();
//# sourceMappingURL=content.js.map
