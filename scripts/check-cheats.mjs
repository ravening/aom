// All cheat codes through the real chat entry point: every code must be accepted
// (not "off" and not "not part of this build") and the game must stay healthy.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openBrowser } from "./browser.mjs";

// The cheat list is read from the game's own data file.
const cheatsSource = readFileSync(new URL("../src/data/cheats.ts", import.meta.url), "utf8");
const CODES = [...cheatsSource.matchAll(/code: "([^"]+)"/g)].map((m) => m[1]);

const address = process.argv[2] ?? "http://localhost:4173/?debug&seed=7";
const outputFolder = process.argv[3] ?? "check-output/cheats";
mkdirSync(outputFolder, { recursive: true });

const browser = await openBrowser(process.env.GPU === "1");
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
const problems = [];
const messages = [];
page.on("console", (message) => {
  const text = message.text();
  messages.push(`[${message.type()}] ${text}`);
  if ((message.type() === "error" || message.type() === "warning") && !text.includes("ReadPixels")) {
    problems.push(`console ${message.type()}: ${text}`);
  }
});
page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));

await page.goto(address, { waitUntil: "load" });
await page.waitForSelector("#title-screen:not(.hidden)", { timeout: 30000 });
await page.click("#btn-enter");
await page.waitForSelector("#hud:not(.hidden)", { timeout: 30000 });
await page.waitForTimeout(1500);

const codes = CODES;

// THRILL OF VICTORY ends the match, so it goes last.
const ordered = [...codes.filter((c) => c !== "THRILL OF VICTORY"), "THRILL OF VICTORY"];
const results = [];
for (const code of ordered) {
  const r = await page.evaluate((c) => {
    const dbg = window.__pantheonClash;
    dbg.game.onChatSubmit(c);
    const lines = Array.from(document.querySelectorAll("#chat-log .chat-line")).map((el) => el.textContent ?? "");
    const last = lines.filter((l) => l.includes(c)).at(-1) ?? "";
    return { accepted: !last.includes("not part of this build") && !last.includes("off for this game"), last: last.slice(0, 90) };
  }, code);
  results.push({ code, ...r });
  await page.waitForTimeout(120);
}

const state = await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  return {
    units: dbg.sim.units.length,
    tick: dbg.sim.currentTick,
    food: dbg.sim.player(0).resources.food,
    gold: dbg.sim.player(0).resources.gold,
  };
});
await page.screenshot({ path: join(outputFolder, "after-cheats.png") });
writeFileSync(join(outputFolder, "console.log"), messages.join("\n") + "\n");
console.log(JSON.stringify({ count: codes.length, results, state, problems }, null, 1));
await browser.close();

const ok = problems.length === 0 && results.length >= 32 && results.every((r) => r.accepted) && state.units > 0;
if (!ok) process.exit(1);
