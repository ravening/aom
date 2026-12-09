// Full campaign playthrough through the real UI: every one of the 20 missions is
// selected, briefed, started, dialogue clicked through, and won; the unlock
// chain in localStorage is verified after each mission. Also exercises a loss
// and retry on the first mission.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openBrowser } from "./browser.mjs";

const address = process.argv[2] ?? "http://localhost:4173/?debug";
const outputFolder = process.argv[3] ?? "check-output/campaign-full";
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
// Clean slate for the campaign progress.
await page.evaluate(() => localStorage.removeItem("pantheon-clash.campaign"));

const unlocked = () => page.evaluate(() => JSON.parse(localStorage.getItem("pantheon-clash.campaign") ?? "{}").unlocked ?? 0);
const report = [];

async function clickThroughDialogue() {
  for (let i = 0; i < 16; i++) {
    const visible = await page.evaluate(() => !document.getElementById("dialogue-box").classList.contains("hidden"));
    if (!visible) return;
    await page.click("#btn-dialogue-next");
    await page.waitForTimeout(120);
  }
}

/** After a win the outro cutscene plays first; click through it to the end card. */
async function dismissOutro() {
  for (let i = 0; i < 60; i++) {
    const endVisible = await page.evaluate(() => !document.getElementById("mission-end-screen").classList.contains("hidden"));
    if (endVisible) return;
    const dlgVisible = await page.evaluate(() => !document.getElementById("dialogue-box").classList.contains("hidden"));
    if (dlgVisible) await page.click("#btn-dialogue-next").catch(() => {});
    await page.waitForTimeout(200);
  }
}

// ---- Mission 1: lose once, then retry and win ----
await page.click("#btn-campaign");
await page.waitForSelector("#campaign-screen:not(.hidden)", { timeout: 5000 });
await page.click(".campaign-mission:not([disabled])");
await page.waitForSelector("#briefing-screen:not(.hidden)", { timeout: 5000 });
await page.click("#btn-briefing-start");
await page.waitForSelector("#hud:not(.hidden)", { timeout: 30000 });
await page.waitForSelector("#dialogue-box:not(.hidden)", { timeout: 10000 });
await clickThroughDialogue();
await page.waitForTimeout(500);
// Lose: the mission-end card must offer a retry.
await page.evaluate(() => window.__pantheonClash.game.endMatch(false, "debug loss"));
await page.waitForSelector("#mission-end-screen:not(.hidden)", { timeout: 5000 });
const lossTitle = await page.evaluate(() => document.getElementById("mission-end-title").textContent);
await page.screenshot({ path: join(outputFolder, "00-loss.png") });
await page.click("#btn-mission-retry");
await page.waitForSelector("#hud:not(.hidden)", { timeout: 30000 });
await page.waitForSelector("#dialogue-box:not(.hidden)", { timeout: 10000 });
await clickThroughDialogue();
report.push({ mission: 1, lossTitle });

// ---- Win all 20 missions in order ----
for (let i = 0; i < 20; i++) {
  // We are in mission i+1's world now (after retry for i=0).
  const state = await page.evaluate(() => {
    const dbg = window.__pantheonClash;
    return {
      mapId: dbg.match.setup.mapId,
      culture: dbg.sim.player(0).culture,
      god: dbg.sim.player(0).majorGod,
      players: dbg.sim.players.length,
      heroes: dbg.sim.units.filter((u) => u.owner === 0 && u.def.role === "hero").map((u) => u.def.id),
      units: dbg.sim.units.length,
      buildings: dbg.sim.buildings.length,
      tick: dbg.sim.currentTick,
    };
  });
  if (i % 5 === 0) await page.screenshot({ path: join(outputFolder, `mission-${i + 1}.png`) });
  await page.evaluate(() => window.__pantheonClash.game.endMatch(true, "debug win"));
  await dismissOutro();
  await page.waitForSelector("#mission-end-screen:not(.hidden)", { timeout: 5000 });
  const end = await page.evaluate(() => ({
    title: document.getElementById("mission-end-title").textContent,
    nextVisible: document.getElementById("btn-mission-next").style.display !== "none",
  }));
  const unlockedNow = await unlocked();
  report.push({ mission: i + 1, ...state, end, unlockedNow });
  if (i === 19) break;
  await page.click("#btn-mission-next");
  await page.waitForSelector("#hud:not(.hidden)", { timeout: 30000 });
  await page.waitForSelector("#dialogue-box:not(.hidden)", { timeout: 10000 });
  await clickThroughDialogue();
  await page.waitForTimeout(400);
}

const finalProgress = await unlocked();
await page.screenshot({ path: join(outputFolder, "20-final.png") });

writeFileSync(join(outputFolder, "console.log"), messages.join("\n") + "\n");
console.log(JSON.stringify({ report, finalProgress, problems }, null, 1));
await browser.close();

const ok =
  problems.length === 0 &&
  report[0].lossTitle === "Mission failed" &&
  report.slice(1).every((r) => r.end.title === "Mission complete") &&
  report.slice(1).every((r, idx) => r.unlockedNow === Math.min(idx + 1, 19)) &&
  finalProgress === 19 &&
  report.slice(1).every((r) => r.units > 0 && r.buildings > 0 && r.players >= 2);
if (!ok) process.exit(1);
