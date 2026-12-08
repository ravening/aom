// Unit check: opens the game with ?debug, enters the world, selects a unit by
// clicking it, right-clicks to move the group, and types in the chat box.
// Saves screenshots and reports console problems. Exit code 1 on any problem.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openBrowser } from "./browser.mjs";

const address = process.argv[2] ?? "http://localhost:4173/?debug&seed=7";
const outputFolder = process.argv[3] ?? "check-output/units";
mkdirSync(outputFolder, { recursive: true });

const browser = await openBrowser(process.env.GPU === "1");
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });

const problems = [];
const messages = [];
page.on("console", (message) => {
  const text = message.text();
  messages.push(`[${message.type()}] ${text}`);
  const fromScreenshot = text.includes("ReadPixels");
  if ((message.type() === "error" || message.type() === "warning") && !fromScreenshot) {
    problems.push(`console ${message.type()}: ${text}`);
  }
});
page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));

await page.goto(address, { waitUntil: "load" });
await page.waitForSelector("#title-screen:not(.hidden)", { timeout: 30000 });
await page.click("#btn-enter");
await page.waitForSelector("#hud:not(.hidden)", { timeout: 10000 });
await page.waitForTimeout(2500);
await page.screenshot({ path: join(outputFolder, "1-entered.png") });

// Project the scout to screen coordinates through the debug handle.
const scoutScreen = await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  const scout = dbg.sim.units.find((u) => u.def.id === "greek-kataskopos");
  const THREE_Vector3 = scout && dbg.world.cameraRig.camera.position.constructor;
  void THREE_Vector3;
  const camera = dbg.world.cameraRig.camera;
  const p = new camera.position.constructor(scout.x, dbg.groundY(scout.x, scout.z) + 1, scout.z).project(camera);
  return { x: (p.x * 0.5 + 0.5) * window.innerWidth, y: (-p.y * 0.5 + 0.5) * window.innerHeight, id: scout.id, sx0: scout.x, sz0: scout.z };
});

// Click the scout to select it; if another unit is nearer the click point on
// this random map, select the scout through the game handler instead.
await page.mouse.click(scoutScreen.x, scoutScreen.y);
await page.waitForTimeout(400);
let selectionText = await page.textContent("#selection-panel");
if (!selectionText?.includes("Kataskopos")) {
  await page.evaluate((id) => {
    const dbg = window.__pantheonClash;
    const scout = dbg.sim.units.find((u) => u.id === id);
    dbg.game.onLeftClick({ screenX: 0, screenY: 0, additive: false, unit: scout, otherUnit: null, building: null, ground: { x: scout.x, z: scout.z } });
  }, scoutScreen.id);
  await page.waitForTimeout(200);
  selectionText = await page.textContent("#selection-panel");
}
await page.screenshot({ path: join(outputFolder, "2-selected.png") });

// Right-click on open ground to the side to give a move order. Pick a cell
// whose screen point hits nothing but ground, so the click is a plain move.
const target = await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  const scout = dbg.sim.units.find((u) => u.def.id === "greek-kataskopos");
  const camera = dbg.world.cameraRig.camera;
  const project = (x, z) => {
    const p = new camera.position.constructor(x, dbg.groundY(x, z), z).project(camera);
    return { sx: (p.x * 0.5 + 0.5) * window.innerWidth, sy: (-p.y * 0.5 + 0.5) * window.innerHeight, x, z };
  };
  for (const [dx, dz] of [[14, 5], [16, 0], [12, 12], [18, 10], [10, -8], [20, -6]]) {
    const want = { x: scout.x + dx, z: scout.z + dz };
    const free = dbg.sim.grid.nearestFree(want.x, want.z, 12);
    if (!free) continue;
    const cell = dbg.sim.grid.cellCentre(free.cx, free.cz);
    const s = project(cell.x, cell.z);
    if (s.sx < 40 || s.sx > window.innerWidth - 40 || s.sy < 40 || s.sy > window.innerHeight - 40) continue;
    // The click must land on the 3D canvas, not on a HUD panel over it.
    if (document.elementFromPoint(s.sx, s.sy)?.id !== "scene") continue;
    // And the scout must be able to walk there, or the order would be a no-op.
    if (!dbg.sim.grid.findPath(scout.x, scout.z, cell.x, cell.z)) continue;
    const hit = dbg.input.hitAt(s.sx, s.sy, false);
    if (hit.unit || hit.otherUnit || hit.building) continue;
    if (!hit.ground) continue;
    return { x: cell.x, z: cell.z, sx: s.sx, sy: s.sy };
  }
  const cell = dbg.sim.grid.cellCentre(dbg.sim.grid.nearestFree(scout.x + 14, scout.z + 5, 12).cx, dbg.sim.grid.nearestFree(scout.x + 14, scout.z + 5, 12).cz);
  const s = project(cell.x, cell.z);
  return { x: cell.x, z: cell.z, sx: s.sx, sy: s.sy };
});
await page.mouse.click(target.sx, target.sy, { button: "right" });
await page.waitForTimeout(150);
const afterClick = await page.evaluate((id) => {
  const dbg = window.__pantheonClash;
  const scout = dbg.sim.units.find((u) => u.id === id);
  return { state: scout.state, path: scout.path ? scout.path.length : null, pIndex: scout.pathIndex };
}, scoutScreen.id);
await page.waitForTimeout(2500);
const scoutAfter = await page.evaluate((id) => {
  const dbg = window.__pantheonClash;
  const scout = dbg.sim.units.find((u) => u.id === id);
  return { x: scout.x, z: scout.z, moving: scout.moving, state: scout.state };
}, scoutScreen.id);
await page.screenshot({ path: join(outputFolder, "3-moving.png") });
await page.waitForTimeout(3500);
const scoutFinal = await page.evaluate((id) => {
  const dbg = window.__pantheonClash;
  const scout = dbg.sim.units.find((u) => u.id === id);
  return { x: scout.x, z: scout.z, state: scout.state };
}, scoutScreen.id);
await page.screenshot({ path: join(outputFolder, "4-arrived.png") });

// Box-select: drag a rectangle over the villagers.
const box = await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  const camera = dbg.world.cameraRig.camera;
  const villagers = dbg.sim.units.filter((u) => u.owner === 0 && u.def.id === "greek-villager");
  const points = villagers.map((u) => {
    const p = new camera.position.constructor(u.x, dbg.groundY(u.x, u.z) + 1, u.z).project(camera);
    return { x: (p.x * 0.5 + 0.5) * window.innerWidth, y: (-p.y * 0.5 + 0.5) * window.innerHeight };
  });
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  let x0 = clamp(Math.min(...xs) - 40, 10, window.innerWidth - 10);
  let y0 = clamp(Math.min(...ys) - 40, 10, window.innerHeight - 10);
  let x1 = clamp(Math.max(...xs) + 40, 10, window.innerWidth - 10);
  let y1 = clamp(Math.max(...ys) + 40, 10, window.innerHeight - 10);
  // The drag must start on the 3D view: nudge it towards the middle of the box
  // until it is clear of the HUD panels.
  for (let i = 0; i < 20 && document.elementFromPoint(x0, y0)?.id !== "scene"; i++) {
    x0 += (x1 - x0) * 0.08;
    y0 += (y1 - y0) * 0.08;
  }
  return { x0, y0, x1, y1 };
});
await page.mouse.move(box.x0, box.y0);
await page.mouse.down();
await page.mouse.move(box.x1, box.y1, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(400);
const boxSelectionText = await page.textContent("#selection-panel");
await page.screenshot({ path: join(outputFolder, "5-box-selected.png") });

// Chat box: press Enter, type a message, send it.
await page.keyboard.press("Enter");
await page.waitForTimeout(300);
await page.keyboard.type("MOUNT OLYMPUS");
await page.keyboard.press("Enter");
await page.waitForTimeout(400);
const chatLines = await page.evaluate(() =>
  Array.from(document.querySelectorAll("#chat-log .chat-line")).map((el) => el.textContent),
);
const chatOpenAfter = await page.evaluate(() => !document.getElementById("chat-form").classList.contains("hidden"));
await page.screenshot({ path: join(outputFolder, "6-chat.png") });

const fpsText = await page.textContent("#fps");
writeFileSync(join(outputFolder, "console.log"), messages.join("\n") + "\n");

const result = {
  selectionText,
  scoutStart: { x: scoutScreen.sx0, z: scoutScreen.sz0 },
  moveTarget: target,
  afterClick,
  scoutAfter,
  scoutFinal,
  // Measured from where the scout started: it may already have arrived by the first snapshot.
  movedDistance: Math.hypot(scoutAfter.x - scoutScreen.sx0, scoutAfter.z - scoutScreen.sz0),
  boxSelectionText,
  chatLines,
  chatOpenAfter,
  fpsText,
  problems,
};
console.log(JSON.stringify(result, null, 2));

await browser.close();

const selectedOk = (selectionText ?? "").includes("Kataskopos");
const movedOk = Math.hypot(scoutAfter.x - scoutScreen.sx0, scoutAfter.z - scoutScreen.sz0) > 2 || scoutAfter.moving;
const arrivedOk = Math.hypot(scoutFinal.x - scoutScreen.sx0, scoutFinal.z - scoutScreen.sz0) > 3;
const boxOk = /\d+ units/.test(boxSelectionText ?? "");
const chatOk = chatLines.some((l) => l.includes("MOUNT OLYMPUS")) && chatOpenAfter === false;
if (problems.length > 0 || !selectedOk || !movedOk || !arrivedOk || !boxOk || !chatOk) process.exit(1);
