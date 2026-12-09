import { mkdir, copyFile, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const appDir = resolve(scriptDir, "..");
const source = resolve(appDir, "..", "americanhood.html");
const webDir = resolve(appDir, "www");

await mkdir(webDir, { recursive: true });
await copyFile(source, resolve(webDir, "index.html"));
await copyFile(resolve(appDir, "scripts/updater.js"), resolve(webDir, "updater.js"));
const indexPath = resolve(webDir, "index.html");
let html = await readFile(indexPath, "utf8");
if (!html.includes("src=\"./updater.js\"")) {
  const scriptTag = '\n<script src="./updater.js"></script>\n';
  html = html.includes("</body>") ? html.replace("</body>", scriptTag + "</body>") : html + scriptTag;
  await writeFile(indexPath, html);
}
console.log("Prepared shared game source and native-only updater for Android");
