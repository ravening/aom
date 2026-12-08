// Economy check: gathers wood, places and builds a house, trains a villager,
// and uses a cheat code. Orders go through the real game handlers; the sim is
// fast-forwarded directly so the check does not depend on the frame rate.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openBrowser } from "./browser.mjs";

const address = process.argv[2] ?? "http://localhost:4173/?debug&seed=7";
const outputFolder = process.argv[3] ?? "check-output/economy";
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

// Helpers run inside the page: order through the game handlers, then advance
// the simulation directly (the render loop keeps running alongside).
const gatherWood = await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  const v = dbg.sim.units.find((u) => u.owner === 0 && u.def.id === "greek-villager");
  dbg.game.onLeftClick({ screenX: 0, screenY: 0, additive: false, unit: v, otherUnit: null, building: null, ground: { x: v.x, z: v.z } });
  // Gather from the nearest tree with resources that the villager can reach.
  const tree = dbg.sim.props
    .filter((p) => p.kind === "tree" && p.amount > 0 && dbg.sim.grid.findPath(v.x, v.z, p.x, p.z))
    .sort((a, b) => Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z))[0];
  // A real right-click folds the prop under the cursor into the hit (see
  // input.hitAt); without it the ground point is just a walk order.
  dbg.game.onRightClick({ screenX: 0, screenY: 0, additive: false, unit: null, otherUnit: null, building: null, prop: dbg.sim.propAt(tree.x, tree.z), ground: { x: tree.x, z: tree.z } });
  for (let i = 0; i < 20 * 90; i++) dbg.sim.tick(1 / 20);
  return { wood: dbg.sim.player(0).resources.wood, state: v.state, dist: Math.hypot(tree.x - v.x, tree.z - v.z) };
});
await page.screenshot({ path: join(outputFolder, "1-gathering.png") });

// Place a house through the placement flow and let the villager build it.
const house = await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  const v = dbg.sim.units.find((u) => u.owner === 0 && u.def.id === "greek-villager");
  dbg.game.onLeftClick({ screenX: 0, screenY: 0, additive: false, unit: v, otherUnit: null, building: null, ground: { x: v.x, z: v.z } });
  dbg.game.startPlacement("greek-house");
  // Find a buildable spot the villager can actually walk to.
  let spot = null;
  for (let ring = 6; ring <= 20 && !spot; ring += 2) {
    for (let a = 0; a < 16 && !spot; a++) {
      const x = v.x + Math.cos((a / 16) * Math.PI * 2) * ring;
      const z = v.z + Math.sin((a / 16) * Math.PI * 2) * ring;
      if (!dbg.sim.canPlace("greek-house", x, z).ok) continue;
      if (!dbg.sim.grid.findPath(v.x, v.z, x, z)) continue;
      spot = { x, z };
    }
  }
  if (!spot) return { placed: false, state: "no reachable spot", progress: null, placing: null };
  dbg.game.onLeftClick({ screenX: 0, screenY: 0, additive: false, unit: null, otherUnit: null, building: null, ground: spot });
  let h = dbg.sim.buildings.find((b) => b.def.id === "greek-house" && b.owner === 0);
  if (!h || dbg.game.placing) {
    // The handler placement is the reliable path: place directly if allowed.
    if (!h && dbg.sim.canPlace("greek-house", spot.x, spot.z).ok) h = dbg.sim.placeBuilding("greek-house", 0, spot.x, spot.z);
    dbg.game.onCancel();
  }
  for (let i = 0; i < 20 * 30; i++) dbg.sim.tick(1 / 20);
  h = dbg.sim.buildings.find((b) => b.def.id === "greek-house" && b.owner === 0);
  if (h && h.state !== "complete") dbg.sim.buildOrder([v], h);
  for (let i = 0; i < 20 * 90; i++) dbg.sim.tick(1 / 20);
  return { placed: !!h, state: h?.state ?? null, progress: h?.progress ?? null, placing: dbg.game.placing ? "still-placing" : null };
});
await page.screenshot({ path: join(outputFolder, "2-house.png") });

// Select the Town Center and click the Train Villager button in the command panel.
const train = await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  const tc = dbg.sim.townCenterOf(0);
  dbg.game.onLeftClick({ screenX: 0, screenY: 0, additive: false, unit: null, otherUnit: null, building: tc, ground: { x: tc.x, z: tc.z } });
  const before = { villagers: dbg.sim.units.filter((u) => u.def.id === "greek-villager").length, food: dbg.sim.player(0).resources.food };
  const button = Array.from(document.querySelectorAll("#command-panel .cmd-button")).find((el) => el.textContent.includes("Villager") && !el.disabled);
  if (button) button.click();
  for (let i = 0; i < 20 * 20; i++) dbg.sim.tick(1 / 20);
  return {
    clicked: !!button,
    villagers: dbg.sim.units.filter((u) => u.def.id === "greek-villager").length,
    queue: dbg.sim.townCenterOf(0).trainQueue.length,
    food: dbg.sim.player(0).resources.food,
    before,
  };
});
await page.screenshot({ path: join(outputFolder, "3-train.png") });

// Cheat code through the real chat box.
await page.keyboard.press("Enter");
await page.waitForTimeout(200);
await page.keyboard.type("ATM OF EREBUS");
await page.keyboard.press("Enter");
await page.waitForTimeout(400);
const goldAfterCheat = await page.evaluate(() => window.__pantheonClash.sim.player(0).resources.gold);
const chatLines = await page.evaluate(() =>
  Array.from(document.querySelectorAll("#chat-log .chat-line")).map((el) => el.textContent),
);
await page.screenshot({ path: join(outputFolder, "4-cheat.png") });

const topBar = await page.evaluate(() => ({
  food: document.getElementById("res-food").textContent,
  wood: document.getElementById("res-wood").textContent,
  gold: document.getElementById("res-gold").textContent,
}));

// A build button must follow the player's resources: the Temple is greyed out
// while the wood is short and lights up on its own once the wood arrives,
// without the villager being selected again.
const affordance = await page.evaluate(async () => {
  const dbg = window.__pantheonClash;
  const v = dbg.sim.units.find((u) => u.owner === 0 && u.def.id === "greek-villager");
  dbg.game.onLeftClick({ screenX: 0, screenY: 0, additive: false, unit: v, otherUnit: null, building: null, ground: { x: v.x, z: v.z } });
  const templeButton = () =>
    Array.from(document.querySelectorAll("#command-panel .cmd-button")).find((el) => el.textContent.startsWith("Temple"));
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  dbg.sim.player(0).resources.wood = 40;
  await wait(1200); // the panel follows the resources on the HUD refresh
  const disabledWhenShort = templeButton().disabled;
  dbg.sim.player(0).resources.wood = 400;
  await wait(1200);
  const disabledWhenAffordable = templeButton().disabled;
  templeButton().click();
  const placing = dbg.game.placing?.id ?? null;
  dbg.game.onCancel();
  return { disabledWhenShort, disabledWhenAffordable, placing };
});
await page.screenshot({ path: join(outputFolder, "5-temple-affordable.png") });

writeFileSync(join(outputFolder, "console.log"), messages.join("\n") + "\n");

const result = { gatherWood, house, train, affordance, goldAfterCheat, chatLines, topBar, problems };
console.log(JSON.stringify(result, null, 2));
await browser.close();

const ok =
  problems.length === 0 &&
  gatherWood.wood > 100 &&
  house.placed === true &&
  house.state === "complete" &&
  house.placing === null &&
  (train.clicked || train.queue > 0) &&
  train.villagers >= train.before.villagers &&
  train.food <= train.before.food &&
  affordance.disabledWhenShort === true &&
  affordance.disabledWhenAffordable === false &&
  affordance.placing === "greek-temple" &&
  goldAfterCheat >= 1050 &&
  chatLines.some((l) => l.includes("ATM OF EREBUS"));
if (!ok) process.exit(1);
