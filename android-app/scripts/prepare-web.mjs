import { mkdir, copyFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const appDir = resolve(scriptDir, "..");
const source = resolve(appDir, "..", "americanhood.html");
const webDir = resolve(appDir, "www");

await mkdir(webDir, { recursive: true });
await copyFile(source, resolve(webDir, "index.html"));
console.log("Prepared Android web bundle from the current americanhood.html");
