import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const modules = [
  "00-auth-and-runtime.js",
  "01-audio-and-character-customization.js",
  "02-save-and-single-campaign.js",
  "03-world-state-and-core-constants.js",
  "04-ui-controls-and-chat.js",
  "05-owner-monitor.js",
  "06-admin-tools.js",
  "07-cooperative-mode.js",
  "08-shops-spawn-and-world-bootstrap.js",
  "09-world-layout-and-streaming.js",
  "10-world-population-and-city-life.js",
  "11-gameplay-input-collision-and-combat.js",
  "12-gameplay-world-systems-and-effects.js",
  "13-campaign-missions-and-events.js",
  "14-aura-and-environment-rendering.js",
  "15-building-and-map-rendering.js",
  "16-npc-and-character-rendering.js",
  "17-character-animation-and-hud.js",
  "18-owner-diagnostics-and-qa.js"
];
const output = resolve(root, "js/americanhood.js");
const chunks = await Promise.all(modules.map(name => readFile(resolve(root, "js/modules", name))));
const bundle = Buffer.concat(chunks);

if (process.argv.includes("--check")) {
  const current = await readFile(output);
  if (!current.equals(bundle)) {
    console.error("Game bundle is stale. Run: node scripts/build-game.mjs");
    process.exitCode = 1;
  } else {
    console.log("Game bundle matches " + modules.length + " ordered source modules.");
  }
} else {
  await writeFile(output, bundle);
  console.log("Built js/americanhood.js from " + modules.length + " ordered source modules.");
}
