// Gameplay and interface matrix in one skirmish: selection, control groups,
// score screen, pause menu, idle-worker key, delete key, garrison, rally point,
// age advance with the god-choice dialog, building placement, minimap jump,
// save from the pause menu, hotkey screen, help screen. Screenshots throughout.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openBrowser } from "./browser.mjs";

const address = process.argv[2] ?? "http://localhost:4173/?debug&seed=7";
const outputFolder = process.argv[3] ?? "check-output/gameplay";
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
await page.waitForTimeout(2500);

const shot = (name) => page.screenshot({ path: join(outputFolder, `${name}.png`) });
const ev = (fn, arg) => page.evaluate(fn, arg);

// 1. Select a villager through the game handler; selection panel shows it.
const sel = await ev(() => {
  const dbg = window.__pantheonClash;
  const v = dbg.sim.units.find((u) => u.owner === 0 && u.def.role === "worker");
  dbg.game.onLeftClick({ screenX: 0, screenY: 0, additive: false, unit: v, otherUnit: null, building: null, ground: { x: v.x, z: v.z } });
  return document.getElementById("selection-panel").textContent;
});
await shot("01-selection");

// 2. Control group: Ctrl+1 assigns, 1 recalls.
await page.keyboard.down("Control");
await page.keyboard.press("1");
await page.keyboard.up("Control");
await page.waitForTimeout(200);
await ev(() => {
  const dbg = window.__pantheonClash;
  dbg.game.onLeftClick({ screenX: 0, screenY: 0, additive: false, unit: null, otherUnit: null, building: null, ground: { x: 0, z: 0 } });
});
await page.keyboard.press("1");
await page.waitForTimeout(200);
const groupRecall = await ev(() => document.getElementById("selection-panel").textContent);

// 3. Score screen (Tab), help, hotkeys screens.
await page.keyboard.press("Tab");
await page.waitForTimeout(300);
const scoreOpen = await ev(() => !document.getElementById("score-screen").classList.contains("hidden"));
const scoreRows = await ev(() => document.querySelectorAll("#score-rows tr").length);
await shot("02-score");
await page.keyboard.press("Tab");
await page.keyboard.press("Escape");
await page.waitForTimeout(300);
const pauseOpen = await ev(() => !document.getElementById("pause-menu").classList.contains("hidden"));
await shot("03-pause");
await page.click("#btn-pause-hotkeys");
await page.waitForTimeout(300);
const hotkeysOpen = await ev(() => !document.getElementById("hotkeys-screen").classList.contains("hidden"));
await shot("04-hotkeys");
await page.click("#btn-close-hotkeys");
await page.click("#btn-pause-help");
await page.waitForTimeout(300);
const helpOpen = await ev(() => !document.getElementById("help-screen").classList.contains("hidden"));
await shot("05-help");
await page.click("#btn-close-help");

// 4. Save from the pause menu.
await page.click("#btn-pause-save");
await page.waitForSelector("#save-load-screen:not(.hidden)", { timeout: 5000 });
await page.fill("#save-name", "gameplay-matrix");
await page.click("#btn-do-save");
await page.waitForTimeout(400);
const saveCount = await ev(() => JSON.parse(localStorage.getItem("pantheon-clash.saves.v2") ?? "[]").length);
// Saving closes the dialog and resumes; re-pause then resume to be sure.
await page.waitForTimeout(300);
await page.keyboard.press("Escape");
await page.waitForTimeout(300);
await page.keyboard.press("Escape");
await page.waitForTimeout(300);

// 5. Idle worker key (H) selects an idle worker; Delete removes the selection.
await page.keyboard.press("h");
await page.waitForTimeout(200);
const idleSel = await ev(() => document.getElementById("selection-panel").textContent);
const beforeDelete = await ev(() => window.__pantheonClash.sim.units.filter((u) => u.owner === 0).length);
await page.keyboard.press("Delete");
await page.waitForTimeout(300);
const afterDelete = await ev(() => window.__pantheonClash.sim.units.filter((u) => u.owner === 0 && u.alive).length);

// 6. Garrison a soldier into the Town Center and unload again.
const garrison = await ev(() => {
  const dbg = window.__pantheonClash;
  const s = dbg.sim.units.find((u) => u.owner === 0 && u.def.attack && u.def.role !== "worker");
  const tc = dbg.sim.townCenterOf(0);
  if (!s || !tc) return { ok: false, why: "no soldier or tc" };
  dbg.sim.moveOrder([s], tc.x + tc.def.radius + 1, tc.z);
  const n = dbg.sim.garrisonOrder([s], tc);
  const inside = s.garrisonedIn === tc.id;
  const m = dbg.sim.unloadOrder(tc, tc.x + tc.def.radius + 2, tc.z);
  return { ok: n > 0 && inside && m > 0, n, inside, m, out: s.garrisonedIn === null };
});

// 7. Rally point on the Town Center.
const rally = await ev(() => {
  const dbg = window.__pantheonClash;
  const tc = dbg.sim.townCenterOf(0);
  dbg.game.onLeftClick({ screenX: 0, screenY: 0, additive: false, unit: null, otherUnit: null, building: tc, ground: { x: tc.x, z: tc.z } });
  dbg.game.onRightClick({ screenX: 0, screenY: 0, additive: false, unit: null, otherUnit: null, building: null, ground: { x: tc.x + 10, z: tc.z + 10 } });
  return { rally: tc.rally };
});

// 8. Age advance opens the god-choice dialog; pick a god.
const age = await ev(() => {
  const dbg = window.__pantheonClash;
  dbg.sim.player(0).resources.food = 5000;
  dbg.sim.player(0).resources.gold = 5000;
  return dbg.sim.startAgeAdvance(0);
});
for (let i = 0; i < 20 * 45; i++) await ev(() => window.__pantheonClash.sim.tick(1 / 20));
// The god-choice dialog opens via the frame loop after the age-up event: wait for it.
for (let i = 0; i < 40; i++) {
  const open = await ev(() => !document.getElementById("god-choice").classList.contains("hidden"));
  if (open) break;
  await page.waitForTimeout(250);
}
const godChoice = await ev(() => {
  const dbg = window.__pantheonClash;
  const open = !document.getElementById("god-choice").classList.contains("hidden");
  const options = Array.from(document.querySelectorAll("#god-choice-options .god-card")).map((b) => b.textContent);
  const first = document.querySelector("#god-choice-options .god-card");
  if (first) (first).click();
  return { open, options, age: dbg.sim.player(0).age, minorGods: dbg.sim.player(0).minorGods };
});
await shot("06-god-choice");

// 9. Building placement ghost: start placing a house, screenshot, cancel.
await ev(() => {
  const dbg = window.__pantheonClash;
  const v = dbg.sim.units.find((u) => u.owner === 0 && u.def.role === "worker" && u.alive);
  dbg.game.onLeftClick({ screenX: 0, screenY: 0, additive: false, unit: v, otherUnit: null, building: null, ground: { x: v.x, z: v.z } });
  dbg.game.startPlacement("greek-house");
});
await page.waitForTimeout(300);
await shot("07-placement-ghost");
const placed = await ev(() => {
  const dbg = window.__pantheonClash;
  const v = dbg.sim.units.find((u) => u.owner === 0 && u.def.role === "worker" && u.alive);
  const free = dbg.sim.grid.nearestFree(v.x + 8, v.z + 6, 12);
  const spot = dbg.sim.grid.cellCentre(free.cx, free.cz);
  dbg.game.onLeftClick({ screenX: 0, screenY: 0, additive: false, unit: null, otherUnit: null, building: null, ground: spot });
  return dbg.sim.buildings.filter((b) => b.def.id === "greek-house").length;
});

// 10. Minimap click jumps the camera. Close any overlay left open first.
const overlays = await ev(() => ({
  godChoice: !document.getElementById("god-choice").classList.contains("hidden"),
  pause: !document.getElementById("pause-menu").classList.contains("hidden"),
  score: !document.getElementById("score-screen").classList.contains("hidden"),
  hud: !document.getElementById("hud").classList.contains("hidden"),
}));
// The god-choice dialog opens via the frame loop after the age-up event.
for (let i = 0; i < 40; i++) {
  const open = await ev(() => !document.getElementById("god-choice").classList.contains("hidden"));
  if (open) break;
  await page.waitForTimeout(250);
}
await ev(() => document.querySelector("#god-choice-options .god-card")?.click());
await page.waitForTimeout(300);
if (overlays.pause) await page.keyboard.press("Escape");
if (overlays.score) await page.keyboard.press("Tab");
await page.waitForTimeout(400);
const camBefore = await ev(() => ({ ...window.__pantheonClash.world.cameraRig.targetPoint }));
await page.locator("#minimap").click({ position: { x: 30, y: 150 } });
await page.waitForTimeout(400);
const camAfter = await ev(() => ({ ...window.__pantheonClash.world.cameraRig.targetPoint }));
const minimapJumped = Math.hypot(camAfter.x - camBefore.x, camAfter.z - camBefore.z) > 5;
await shot("08-minimap-jump");

// 11. Quality switch from the settings panel.
await page.click("#btn-settings");
await page.waitForTimeout(200);
await page.selectOption("#sel-quality", "low");
await page.waitForTimeout(300);
const qualityLow = await ev(() => window.__pantheonClash.world.currentQuality);
await page.selectOption("#sel-quality", "high");
await page.waitForTimeout(300);
const qualityHigh = await ev(() => window.__pantheonClash.world.currentQuality);
await page.click("#btn-settings");
await shot("09-settings");

writeFileSync(join(outputFolder, "console.log"), messages.join("\n") + "\n");
const result = {
  sel: sel?.slice(0, 40), groupRecall: groupRecall?.slice(0, 40), scoreOpen, scoreRows, pauseOpen, hotkeysOpen, helpOpen,
  saveCount, idleSel: idleSel?.slice(0, 40), beforeDelete, afterDelete, garrison, rally, age, godChoice, placed,
  minimapJumped, qualityLow, qualityHigh, overlays, problems,
};
console.log(JSON.stringify(result, null, 1));
await browser.close();

const ok =
  problems.length === 0 &&
  sel?.includes("Villager") &&
  groupRecall?.includes("Villager") &&
  scoreOpen && scoreRows >= 2 &&
  pauseOpen && hotkeysOpen && helpOpen &&
  saveCount >= 1 &&
  idleSel?.includes("Villager") &&
  afterDelete < beforeDelete &&
  garrison.ok &&
  rally.rally &&
  age === true &&
  godChoice.age === "classical" && godChoice.minorGods.length >= 1 &&
  placed >= 1 &&
  minimapJumped &&
  qualityLow === "low" && qualityHigh === "high";
if (!ok) process.exit(1);
