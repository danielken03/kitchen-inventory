// ------------------------------------------------------------------
// Builds the hosted test copy as ONE file: hosted/kitchen-inventory.html
//
//   npm run build:hosted
//
// Steps:
//   1. Vite builds the app with the hosted backend into dist-hosted/
//      (an index.html plus separate .js and .css files).
//   2. This script reads those files and puts the CSS and JavaScript
//      directly inside one HTML file, because a page published on
//      claude.ai can't load scripts from other places.
//
// The output is one complete HTML document, ready to publish on claude.ai.
// ------------------------------------------------------------------
import { execSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const distFolder = join(root, "dist-hosted");

// 1. Build with the hosted backend.
execSync("npx vite build --mode hosted", { cwd: root, stdio: "inherit" });

// 2. Find the built files that Vite linked from its index.html.
const builtHtml = readFileSync(join(distFolder, "index.html"), "utf8");
const scriptPath = builtHtml.match(/<script[^>]+src="\/?([^"]+\.js)"/)?.[1];
const stylePaths = [...builtHtml.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="\/?(assets\/[^"]+\.css)"/g)].map((m) => m[1]);
if (!scriptPath) throw new Error("Couldn't find the built JavaScript file.");

const javascript = readFileSync(join(distFolder, scriptPath), "utf8")
  // "</script" inside the code would end the <script> tag early. Escape it.
  .replace(/<\/script/gi, "<\\/script");
const css = stylePaths.map((path) => readFileSync(join(distFolder, path), "utf8")).join("\n");

// 3. Put it all together in one complete page.
const page = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#2d6a4f">
<title>Kitchen Inventory</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700&display=swap">
<style>
${css}
</style>
</head>
<body>
<div id="root"></div>
<script type="module">
${javascript}
</script>
</body>
</html>
`;

mkdirSync(join(root, "hosted"), { recursive: true });
const outputPath = join(root, "hosted", "kitchen-inventory.html");
writeFileSync(outputPath, page);
console.log(`\nHosted copy written to ${outputPath} (${Math.round(page.length / 1024)} KB)`);
