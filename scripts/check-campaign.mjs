// Campaign check: title -> campaign select -> briefing -> mission 1 starts,
// briefing dialogue plays, objectives show on the score screen, the mission-end
// card appears when the match ends, and CHANNEL SURFING skips to mission 2.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openBrowser } from "./browser.mjs";

const address = process.argv[2] ?? "http://localhost:4173/?debug";
const outputFolder = process.argv[3] ?? "check-output/campaign";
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

// Open the campaign select.
await page.click("#btn-campaign");
await page.waitForSelector("#campaign-screen:not(.hidden)", { timeout: 5000 });
const selectState = await page.evaluate(() => {
  const buttons = Array.from(document.querySelectorAll(".campaign-mission"));
  return {
    total: buttons.length,
    disabled: buttons.filter((b) => b.disabled).length,
    firstLabel: buttons[0]?.textContent ?? "",
    progress: document.getElementById("campaign-progress").textContent,
  };
});
await page.screenshot({ path: join(outputFolder, "1-campaign-select.png") });

// First mission should be unlocked, the rest locked.
if (selectState.total !== 20 || selectState.disabled !== 19) {
  problems.push(`campaign select: expected 20 missions with 19 locked, got ${JSON.stringify(selectState)}`);
}

// Open the briefing for mission 1.
await page.click(".campaign-mission:not([disabled])");
await page.waitForSelector("#briefing-screen:not(.hidden)", { timeout: 5000 });
const briefing = await page.evaluate(() => ({
  title: document.getElementById("briefing-title").textContent,
  map: document.getElementById("briefing-map").textContent,
  objectives: Array.from(document.querySelectorAll("#briefing-objectives li")).map((li) => li.textContent),
}));
await page.screenshot({ path: join(outputFolder, "2-briefing.png") });

// Start the mission.
await page.click("#btn-briefing-start");
await page.waitForSelector("#hud:not(.hidden)", { timeout: 30000 });
await page.waitForSelector("#dialogue-box:not(.hidden)", { timeout: 10000 });
const dialogue = await page.evaluate(() => ({
  speaker: document.getElementById("dialogue-speaker").textContent,
  text: document.getElementById("dialogue-text").textContent,
}));
await page.screenshot({ path: join(outputFolder, "3-dialogue.png") });

// Click through the briefing lines.
for (let i = 0; i < 6; i++) {
  const visible = await page.evaluate(() => !document.getElementById("dialogue-box").classList.contains("hidden"));
  if (!visible) break;
  await page.click("#btn-dialogue-next");
  await page.waitForTimeout(150);
}
const dialogueHidden = await page.evaluate(() => document.getElementById("dialogue-box").classList.contains("hidden"));

// The mission is running: player 0 is Greek with the mission hero, cheats on.
const state = await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  const sim = dbg.sim;
  const p0 = sim.player(0);
  return {
    culture: p0.culture,
    majorGod: p0.majorGod,
    cheatsAllowed: p0.cheatsAllowed,
    campaignMode: dbg.game.campaignMode,
    heroes: sim.units.filter((u) => u.owner === 0 && u.def.id.startsWith("greek-") && u.def.role === "hero").map((u) => u.def.id),
    enemies: sim.players.length - 1,
    objectives: dbg.game.setup.objectives,
  };
});
await page.waitForTimeout(1500);
await page.screenshot({ path: join(outputFolder, "4-mission-running.png") });

// Cheats are always enabled, including mid-campaign: a resource code lands at once.
const cheatFoodGain = await page.evaluate(() => {
  const p0 = window.__pantheonClash.sim.player(0);
  const before = p0.resources.food;
  window.__pantheonClash.game.onChatSubmit("JUNK FOOD NIGHT");
  return p0.resources.food - before;
});

// Score screen shows the mission objectives.
await page.keyboard.press("Tab");
await page.waitForTimeout(400);
const scoreObjectives = await page.evaluate(() =>
  Array.from(document.querySelectorAll("#objectives-list li")).map((li) => li.textContent),
);
await page.screenshot({ path: join(outputFolder, "5-score-objectives.png") });
await page.keyboard.press("Tab");
await page.waitForTimeout(200);

// End the match as a win through the game API and check the mission-end card.
// A win first plays the outro cutscene (typed lines that auto-advance);
// click through it like a player would.
await page.evaluate(() => {
  window.__pantheonClash.game.endMatch(true, "debug win");
});
for (let i = 0; i < 60; i++) {
  const endVisible = await page.evaluate(() => !document.getElementById("mission-end-screen").classList.contains("hidden"));
  if (endVisible) break;
  const dlgVisible = await page.evaluate(() => !document.getElementById("dialogue-box").classList.contains("hidden"));
  if (dlgVisible) {
    await page.click("#btn-dialogue-next").catch(() => {});
  }
  await page.waitForTimeout(200);
}
await page.waitForSelector("#mission-end-screen:not(.hidden)", { timeout: 5000 });
const endState = await page.evaluate(() => ({
  title: document.getElementById("mission-end-title").textContent,
  nextVisible: document.getElementById("btn-mission-next").style.display !== "none",
  progress: localStorage.getItem("pantheon-clash.campaign"),
}));
await page.screenshot({ path: join(outputFolder, "6-mission-end.png") });

// Next mission button starts mission 2.
await page.click("#btn-mission-next");
await page.waitForSelector("#hud:not(.hidden)", { timeout: 30000 });
await page.waitForSelector("#dialogue-box:not(.hidden)", { timeout: 10000 });
const mission2 = await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  return {
    mapId: dbg.match.setup.mapId,
    culture: dbg.sim.player(0).culture,
    majorGod: dbg.sim.player(0).majorGod,
    hero: dbg.sim.units.find((u) => u.owner === 0 && u.def.id === "greek-ajax") ? "greek-ajax" : null,
  };
});
await page.screenshot({ path: join(outputFolder, "7-mission-2.png") });

// CHANNEL SURFING cheat skips a mission in campaign mode.
await page.evaluate(() => {
  // Close the dialogue first.
  const box = document.getElementById("dialogue-box");
  if (!box.classList.contains("hidden")) document.getElementById("btn-dialogue-next").click();
});
await page.evaluate(() => window.__pantheonClash.game.onChatSubmit("CHANNEL SURFING"));
// The next mission loads asynchronously (and big maps take a moment).
await page
  .waitForFunction(() => window.__pantheonClash?.match?.setup?.mapId === "mediterranean", null, { timeout: 30000 })
  .catch(() => {});
const afterSkip = await page.evaluate(() => ({
  mapId: window.__pantheonClash.match.setup.mapId,
  progress: localStorage.getItem("pantheon-clash.campaign"),
}));
await page.screenshot({ path: join(outputFolder, "8-after-channel-surfing.png") });

writeFileSync(join(outputFolder, "console.log"), messages.join("\n") + "\n");

const result = { selectState, briefing, dialogue, dialogueHidden, state, cheatFoodGain, scoreObjectives, endState, mission2, afterSkip, problems };
console.log(JSON.stringify(result, null, 2));
await browser.close();

const ok =
  problems.length === 0 &&
  selectState.total === 20 &&
  briefing.objectives.length > 0 &&
  dialogueHidden &&
  state.culture === "greek" &&
  state.cheatsAllowed === true &&
  cheatFoodGain >= 1000 &&
  state.campaignMode === true &&
  state.heroes.includes("greek-jason") &&
  scoreObjectives.some((l) => l.includes("Barracks")) &&
  endState.title === "Mission complete" &&
  endState.nextVisible &&
  mission2.mapId === "anatolia" &&
  mission2.hero === "greek-ajax" &&
  afterSkip.mapId === "mediterranean" &&
  JSON.parse(afterSkip.progress ?? "{}").unlocked >= 2;
if (!ok) process.exit(1);
