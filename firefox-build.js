const fs = require("fs");
const path = require("path");

const root = __dirname;
const output = path.join(root, "firefox-dist");

fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });

for (const directory of ["dist", "icons"]) {
  fs.cpSync(path.join(root, directory), path.join(output, directory), {
    recursive: true,
  });
}

fs.copyFileSync(path.join(root, "popup.html"), path.join(output, "popup.html"));
fs.mkdirSync(path.join(output, "src"), { recursive: true });
fs.copyFileSync(
  path.join(root, "src", "content.css"),
  path.join(output, "src", "content.css")
);

const manifest = {
  manifest_version: 2,
  name: "CatPhish",
  version: "0.1.0",
  description:
    "Uses AI to highlight phishing risk signals and suspicious links directly in Gmail and Outlook.",
  permissions: [
    "storage",
    "http://localhost:8000/*",
    "https://mail.google.com/*",
    "https://outlook.live.com/*",
    "https://outlook.office.com/*",
    "https://outlook.office365.com/*",
    "https://outlook.cloud.microsoft/*",
  ],
  browser_action: { default_popup: "popup.html" },
  icons: {
    16: "icons/icon16.png",
    48: "icons/icon48.png",
    128: "icons/icon128.png",
  },
  background: { scripts: ["dist/background.js"] },
  content_scripts: [
    {
      matches: ["https://mail.google.com/*"],
      js: ["dist/content.js"],
      css: ["src/content.css"],
      run_at: "document_idle",
    },
    {
      matches: [
        "https://outlook.live.com/*",
        "https://outlook.office.com/*",
        "https://outlook.office365.com/*",
        "https://outlook.cloud.microsoft/*",
      ],
      js: ["dist/content.js"],
      css: ["src/content.css"],
      run_at: "document_idle",
      all_frames: true,
    },
  ],
  browser_specific_settings: {
    gecko: { id: "catphish@local" },
  },
};

fs.writeFileSync(
  path.join(output, "manifest.json"),
  `${JSON.stringify(manifest, null, 2)}\n`
);
