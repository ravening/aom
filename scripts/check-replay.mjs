// Replay check: play a skirmish, give some orders, save, quit to title, then
// watch the replay from the save list and verify the recorded orders play back.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openBrowser } from "./browser.mjs";

const address = process.argv[2] ?? "http://localhost:4173/?debug";
const outputFolder = process.argv[3] ?? "check-output/replay";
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

// Start a quick skirmish.
await page.click("#btn-enter");
await page.waitForSelector("#hud:not(.hidden)", { timeout: 30000 });
await page.waitForTimeout(1500);

// Give a recorded move order and a recorded cheat through the game's own entry points.
const before = await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  const villager = dbg.sim.units.find((u) => u.owner === 0 && u.def.role === "worker");
  const from = { x: villager.x, z: villager.z };
  dbg.sim.moveOrder([villager], villager.x + 12, villager.z + 12);
  dbg.game.onChatSubmit("JUNK FOOD NIGHT");
  return { from, food: dbg.sim.player(0).resources.food, logLength: dbg.sim.actionLog.length };
});
await page.waitForTimeout(3000);

// Save the game through the pause menu.
await page.keyboard.press("Escape");
await page.waitForTimeout(300);
await page.click("#btn-pause-save");
await page.waitForSelector("#save-load-screen:not(.hidden)", { timeout: 5000 });
await page.fill("#save-name", "replay-test");
await page.click("#btn-do-save");
await page.waitForTimeout(400);
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("pantheon-clash.saves.v2") ?? "[]").map((s) => ({ name: s.name, actions: s.match.actions?.length ?? 0 })));
await page.screenshot({ path: join(outputFolder, "1-saved.png") });

// Quit to title and open the load list.
await page.keyboard.press("Escape");
await page.waitForTimeout(300);
await page.click("#btn-pause-quit");
await page.waitForSelector("#title-screen:not(.hidden)", { timeout: 10000 });
await page.click("#btn-load");
await page.waitForSelector("#save-load-screen:not(.hidden)", { timeout: 5000 });
const watchVisible = await page.evaluate(() => {
  const buttons = Array.from(document.querySelectorAll("#save-list button"));
  return buttons.some((b) => b.textContent === "Watch replay");
});
await page.screenshot({ path: join(outputFolder, "2-save-list.png") });

// Watch the replay.
await page.evaluate(() => {
  const button = Array.from(document.querySelectorAll("#save-list button")).find((b) => b.textContent === "Watch replay");
  button.click();
});
await page.waitForSelector("#hud:not(.hidden)", { timeout: 30000 });
await page.waitForTimeout(1000);
const replayState = await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  return {
    replayMode: dbg.game.replayMode,
    inputEnabled: dbg.input.enabled,
    tick: dbg.sim.currentTick,
    food: dbg.sim.player(0).resources.food,
    villager: (() => {
      const v = dbg.sim.units.find((u) => u.owner === 0 && u.def.role === "worker");
      return v ? { x: v.x, z: v.z, state: v.state } : null;
    })(),
  };
});
await page.waitForTimeout(4000);
const replayLater = await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  const v = dbg.sim.units.find((u) => u.owner === 0 && u.def.role === "worker");
  return { tick: dbg.sim.currentTick, food: dbg.sim.player(0).resources.food, villager: v ? { x: v.x, z: v.z, state: v.state } : null };
});
await page.screenshot({ path: join(outputFolder, "3-replay.png") });

writeFileSync(join(outputFolder, "console.log"), messages.join("\n") + "\n");

const result = { before, saved, watchVisible, replayState, replayLater, problems };
console.log(JSON.stringify(result, null, 2));
await browser.close();

const moved = replayLater.villager && Math.hypot(replayLater.villager.x - replayState.villager.x, replayLater.villager.z - replayState.villager.z) > 1;
const ok =
  problems.length === 0 &&
  before.logLength >= 2 &&
  saved.length === 1 &&
  saved[0].actions >= 2 &&
  watchVisible &&
  replayState.replayMode === true &&
  replayState.inputEnabled === false &&
  replayLater.food > 100 && // the JUNK FOOD NIGHT cheat replayed from the log
  replayLater.tick > replayState.tick &&
  moved;
if (!ok) process.exit(1);
