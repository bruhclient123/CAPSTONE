// =============================================================================
// CatPhish — Firefox build (writes firefox-dist/)
// Owner: Abiyag (Frontend)
//
// Firefox runs the same bundled scripts as Chrome. Only the manifest differs:
// Firefox uses Manifest V2 here, a background script instead of a service
// worker, and needs an add-on id under browser_specific_settings.gecko.
// The content scripts and host list are copied from the Chrome manifest.json,
// so the two browsers can't drift apart.
//
// Usage: npm run build:firefox   (builds dist/ first, then this script)
// Load:  Firefox → about:debugging → This Firefox → Load Temporary Add-on →
//        pick firefox-dist/manifest.json
// =============================================================================

const fs = require("fs");
const path = require("path");

const root = __dirname;
const output = path.join(root, "firefox-dist");
const chromeManifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));

function buildFirefoxManifest(source) {
  // Host access: the backend URL plus every page the content scripts run on.
  const pageMatches = [...new Set(source.content_scripts.flatMap((cs) => cs.matches))];

  return {
    manifest_version: 2,
    name: source.name,
    version: source.version,
    description: source.description,
    permissions: [...source.permissions, ...source.host_permissions, ...pageMatches],
    browser_action: { default_popup: source.action.default_popup },
    icons: source.icons,
    background: { scripts: [source.background.service_worker] },
    content_scripts: source.content_scripts,
    browser_specific_settings: {
      gecko: {
        id: "catphish@local",
        strict_min_version: "140.0", // first version with data_collection_permissions
        // Abiyag + Elhadji: Firefox asks add-ons to declare what they send.
        // CatPhish sends the open email (a personal message the page shows)
        // to the backend to be checked.
        data_collection_permissions: {
          required: ["personalCommunications", "websiteContent"],
        },
      },
      gecko_android: { strict_min_version: "142.0" },
    },
  };
}

function main() {
  if (!fs.existsSync(path.join(root, "dist", "content.js"))) {
    console.error("dist/ is missing. Run `npm run build` first (npm run build:firefox does both).");
    process.exit(1);
  }

  fs.rmSync(output, { recursive: true, force: true });
  fs.mkdirSync(output, { recursive: true });

  for (const directory of ["dist", "icons"]) {
    fs.cpSync(path.join(root, directory), path.join(output, directory), { recursive: true });
  }

  fs.copyFileSync(path.join(root, "popup.html"), path.join(output, "popup.html"));
  fs.mkdirSync(path.join(output, "src"), { recursive: true });
  fs.copyFileSync(path.join(root, "src", "content.css"), path.join(output, "src", "content.css"));

  const manifest = buildFirefoxManifest(chromeManifest);
  fs.writeFileSync(path.join(output, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Firefox build written to ${path.relative(root, output)}/ (version ${manifest.version})`);
}

if (require.main === module) main();

module.exports = { buildFirefoxManifest };
