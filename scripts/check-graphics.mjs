// Graphics and smoothness on the real GPU (GPU=1): screenshots of every culture's
// units and buildings up close, terrain themes on several maps, lighting modes
// and quality levels; then a heavy battle (300 units + god powers) while the
// HUD frame rate is measured.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openBrowser } from "./browser.mjs";

const address = process.argv[2] ?? "http://localhost:4173/?debug&seed=7";
const outputFolder = process.argv[3] ?? "check-output/graphics";
mkdirSync(outputFolder, { recursive: true });

const browser = await openBrowser(true); // real graphics chip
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

// --- Looks: spawn one of every culture's key units and buildings near the camera ---
await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  const tc = dbg.sim.townCenterOf(0);
  const cx = tc.x + 12;
  const cz = tc.z + 12;
  const defs = [
    "greek-villager", "greek-hoplite", "greek-toxotes", "greek-hippeus", "greek-kataskopos", "greek-achilles", "greek-pegasus", "greek-centaur", "greek-minotaur", "greek-cyclops", "greek-hoplite",
    "egyptian-laborer", "egyptian-spearman", "egyptian-chariot", "egyptian-priest", "egyptian-pharaoh", "egyptian-anubite", "egyptian-sphinx", "egyptian-scorpion-man",
    "norse-villager", "norse-axe-thrower", "norse-hersir", "norse-godi", "norse-dwarf", "norse-fire-giant", "norse-fenris-wolf", "norse-longboat", "norse-dragon",
    "atlantean-worker", "atlantean-lancer", "atlantean-hero", "atlantean-katapeltes", "atlantean-promethean", "atlantean-destroyer", "atlantean-leviathan", "titan",
  ];
  defs.forEach((id, i) => {
    try {
      dbg.sim.spawn(id, 0, cx + (i % 8) * 2.2, cz + Math.floor(i / 8) * 2.2);
    } catch { /* some ids may not exist; the cultures test covers those */ }
  });
  for (const b of ["greek-house", "greek-barracks", "greek-temple", "greek-tower", "greek-wonder", "greek-wall", "greek-farm"]) {
    const free = dbg.sim.grid.nearestFree(cx - 14, cz + (Math.random() * 10), 20);
    if (free && dbg.sim.canPlace(b, ...Object.values(dbg.sim.grid.cellCentre(free.cx, free.cz))).ok) {
      const c = dbg.sim.grid.cellCentre(free.cx, free.cz);
      const bb = dbg.sim.placeBuilding(b, 0, c.x, c.z);
      bb.state = "complete"; bb.progress = 1;
    }
  }
  // Move the camera close to the group.
  dbg.world.cameraRig.focusOn(cx + 6, cz + 6);
  const cam = dbg.world.cameraRig.camera;
  cam.position.set(cx + 6, dbg.groundY(cx + 6, cz + 6) + 14, cz + 6 + 18);
  cam.lookAt(cx + 6, dbg.groundY(cx + 6, cz + 6), cz + 6);
});
await page.waitForTimeout(1200);
await shot("01-army-closeup");
await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  const cam = dbg.world.cameraRig.camera;
  cam.position.set(dbg.world.cameraRig.targetPoint.x, 60, dbg.world.cameraRig.targetPoint.z + 70);
  cam.lookAt(dbg.world.cameraRig.targetPoint.x, 0, dbg.world.cameraRig.targetPoint.z);
});
await page.waitForTimeout(800);
await shot("02-army-high");

// --- Terrain themes: start skirmishes on themed maps and screenshot ---
async function mapShot(mapId, name) {
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  await page.click("#btn-pause-quit");
  await page.waitForSelector("#title-screen:not(.hidden)", { timeout: 10000 });
  await page.click("#btn-custom");
  await page.waitForSelector("#lobby-screen:not(.hidden)", { timeout: 5000 });
  await page.selectOption("#lobby-map", mapId);
  await page.waitForTimeout(200);
  await page.click("#btn-lobby-start");
  await page.waitForSelector("#hud:not(.hidden)", { timeout: 40000 });
  await page.waitForTimeout(2500);
  await shot(name);
  const theme = await page.evaluate(() => window.__pantheonClash.terrain.theme);
  return theme;
}
const themes = {};
themes.elysium = await mapShot("elysium", "03-elysium");
themes.tundra = await mapShot("tundra", "04-tundra");
themes.savannah = await mapShot("savannah", "05-savannah");
themes.mediterranean = await mapShot("mediterranean", "06-mediterranean-sea");

// --- Lighting modes (IN DARKEST NIGHT cycles them) ---
await page.evaluate(() => window.__pantheonClash.game.onChatSubmit("IN DARKEST NIGHT"));
await page.waitForTimeout(600);
await shot("07-lighting-1");
await page.evaluate(() => window.__pantheonClash.game.onChatSubmit("IN DARKEST NIGHT"));
await page.waitForTimeout(600);
await shot("08-lighting-2");

// --- Quality levels ---
await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  dbg.world.setQuality("low");
});
await page.waitForTimeout(800);
await shot("09-quality-low");
await page.evaluate(() => window.__pantheonClash.world.setQuality("high"));
await page.waitForTimeout(800);
await shot("10-quality-high");

// --- Smoothness: heavy battle, 300 units + god powers, measure the HUD fps ---
await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  const sim = dbg.sim;
  const tc = sim.townCenterOf(0);
  const cx = tc.x, cz = tc.z;
  const a = [], b = [];
  for (let i = 0; i < 150; i++) {
    const ang = (i / 150) * Math.PI * 2;
    a.push(sim.spawn("greek-hoplite", 0, cx + Math.cos(ang) * 10, cz + Math.sin(ang) * 10));
    b.push(sim.spawn("greek-toxotes", 1, cx + 30 + Math.cos(ang) * 10, cz + Math.sin(ang) * 10));
  }
  sim.moveOrder(a, cx + 30, cz);
  sim.moveOrder(b, cx, cz);
  sim.player(0).powers.push("meteor", "lightning-storm");
  sim.castPower(0, "meteor", cx + 15, cz);
  sim.castPower(0, "lightning-storm", cx + 20, cz + 5);
  // Zoom out to see it all.
  const cam = dbg.world.cameraRig.camera;
  cam.position.set(cx, 90, cz + 110);
  cam.lookAt(cx, 0, cz);
});
await page.waitForTimeout(1000);
const fpsSamples = [];
for (let i = 0; i < 20; i++) {
  await page.waitForTimeout(1000);
  const fpsText = await page.textContent("#fps");
  fpsSamples.push(fpsText);
}
await shot("11-heavy-battle");
const state = await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  return { units: dbg.sim.units.filter((u) => u.alive).length, tick: dbg.sim.currentTick };
});

writeFileSync(join(outputFolder, "console.log"), messages.join("\n") + "\n");
const result = { themes, fpsSamples, state, problems };
console.log(JSON.stringify(result, null, 1));
await browser.close();

const fpsNumbers = fpsSamples.map((t) => Number(t.match(/(\d+)\s*fps/)?.[1] ?? 0));
const worstText = fpsSamples.map((t) => t.match(/slowest frame ([\d.]+)/)?.[1] ?? "0");
const minFps = Math.min(...fpsNumbers);
const maxWorst = Math.max(...worstText.map(Number));
const ok =
  problems.length === 0 &&
  Object.keys(themes).length === 4 &&
  minFps >= 30 && // real GPU should hold well above this even in a 300-unit battle
  state.units > 100 && state.tick > 400;
console.log(`minFps=${minFps} maxWorstFrameMs=${maxWorst}`);
if (!ok) process.exit(1);
