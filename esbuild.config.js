// CatPhish extension build (TypeScript → dist/). Owner: Abiyag (Frontend).
const esbuild = require("esbuild");
const path = require("path");

const watch = process.argv.includes("--watch");

const entryPoints = ["src/content.ts", "src/background.ts", "src/popup.ts"].map((entry) =>
  path.join(__dirname, entry)
);

const options = {
  entryPoints,
  bundle: true,
  outdir: path.join(__dirname, "dist"),
  // Abiyag: one bundle that runs in both Chrome and Firefox.
  target: ["chrome110", "firefox140"],
  format: "iife",
  sourcemap: true,
  logLevel: "info",
};

async function run() {
  if (watch) {
    const ctx = await esbuild.context(options);
    await ctx.watch();
    console.log("Watching for changes...");
  } else {
    await esbuild.build(options);
  }
}

run().catch(() => process.exit(1));
