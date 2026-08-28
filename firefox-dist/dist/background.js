"use strict";
(() => {
  // src/background.ts
  var BACKEND_URL = "http://localhost:8000";
  chrome.runtime.onInstalled.addListener(() => {
    console.log("CatPhish installed");
  });
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.type !== "ANALYZE_AI") return void 0;
    console.log("[CatPhish background] received ANALYZE_AI, fetching backend", message.email);
    fetch(`${BACKEND_URL}/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(message.email)
    }).then(async (res) => {
      const data = await res.json();
      console.log("[CatPhish background] backend responded", res.status, data);
      if (!res.ok) {
        sendResponse({ ok: false, error: data.error ?? `Request failed (${res.status})` });
        return;
      }
      sendResponse({ ok: true, result: data });
    }).catch((err) => {
      const message2 = err instanceof Error ? err.message : "Network error";
      console.log("[CatPhish background] fetch failed", message2);
      sendResponse({ ok: false, error: message2 });
    });
    return true;
  });
})();
//# sourceMappingURL=background.js.map
