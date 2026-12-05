// Combat check: spawns a hoplite and an enemy, orders the attack by clicking,
// verifies the enemy dies, and fires the WUV WOO cheat. Screenshots + report.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openBrowser } from "./browser.mjs";

const address = process.argv[2] ?? "http://localhost:4173/?debug";
const outputFolder = process.argv[3] ?? "check-output/combat";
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

// Add a second player, a hoplite for the player, and an enemy villager nearby.
const setup = await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  if (dbg.sim.players.length < 2) dbg.sim.addPlayer();
  const start = dbg.start;
  const hoplite = dbg.sim.spawn("greek-hoplite", 0, start.x + 2, start.z - 8);
  const enemy = dbg.sim.spawn("greek-villager", 1, start.x + 8, start.z - 8);
  return { hopliteId: hoplite.id, enemyId: enemy.id, hx: hoplite.x, hz: hoplite.z, ex: enemy.x, ez: enemy.z };
});

const project = (wx, wy, wz) =>
  page.evaluate(([x, y, z]) => {
    const dbg = window.__pantheonClash;
    const camera = dbg.world.cameraRig.camera;
    const p = new camera.position.constructor(x, y ?? dbg.groundY(x, z), z).project(camera);
    return { x: (p.x * 0.5 + 0.5) * window.innerWidth, y: (-p.y * 0.5 + 0.5) * window.innerHeight };
  }, [wx, wy, wz]);

// Select the hoplite through the game's click handler at its exact position.
await page.evaluate(([hid]) => {
  const dbg = window.__pantheonClash;
  const hoplite = dbg.sim.units.find((u) => u.id === hid);
  dbg.game.onLeftClick({ screenX: 0, screenY: 0, additive: false, unit: hoplite, otherUnit: null, building: null, ground: null });
}, [setup.hopliteId]);
await page.waitForTimeout(300);
const selText = await page.textContent("#selection-panel");

// Order the attack through the game's right-click handler on the enemy.
await page.evaluate(([eid]) => {
  const dbg = window.__pantheonClash;
  const enemy = dbg.sim.units.find((u) => u.id === eid);
  dbg.game.onRightClick({ screenX: 0, screenY: 0, additive: false, unit: null, otherUnit: enemy, building: null, ground: { x: enemy.x, z: enemy.z } });
}, [setup.enemyId]);
// Also a real mouse right-click on the enemy's screen position.
const es = await project(setup.ex, 1, setup.ez);
await page.mouse.click(es.x, es.y, { button: "right" });
await page.waitForTimeout(1000);
const midFight = await page.evaluate(([eid]) => {
  const dbg = window.__pantheonClash;
  const e = dbg.sim.units.find((u) => u.id === eid);
  const h = dbg.sim.units.find((u) => u.def.id === "greek-hoplite");
  return { enemyHp: e.hp, enemyAlive: e.alive, hopliteState: h.state, damageEvents: dbg.sim.damageEvents };
}, [setup.enemyId]);
await page.screenshot({ path: join(outputFolder, "1-fighting.png") });
await page.waitForTimeout(12000);
const afterFight = await page.evaluate(([eid]) => {
  const dbg = window.__pantheonClash;
  const e = dbg.sim.units.find((u) => u.id === eid);
  return { enemyAlive: e.alive, enemyHp: e.hp };
}, [setup.enemyId]);
await page.screenshot({ path: join(outputFolder, "2-after-fight.png") });

// Cheat: WUV WOO spawns the flying purple hippo.
await page.keyboard.press("Enter");
await page.waitForTimeout(200);
await page.keyboard.type("WUV WOO");
await page.keyboard.press("Enter");
await page.waitForTimeout(600);
const hippo = await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  const h = dbg.sim.units.find((u) => u.def.id === "hippo");
  return h ? { alive: h.alive, owner: h.owner } : null;
});
await page.screenshot({ path: join(outputFolder, "3-hippo.png") });

// Build a tower via the command panel (cheat resources first, then place).
await page.keyboard.press("Enter");
await page.keyboard.type("TROJAN HORSE FOR SALE");
await page.keyboard.press("Enter");
await page.waitForTimeout(300);

const result = { selText, midFight, afterFight, hippo, problems };
writeFileSync(join(outputFolder, "console.log"), messages.join("\n") + "\n");
console.log(JSON.stringify(result, null, 2));
await browser.close();

const ok =
  problems.length === 0 &&
  (selText ?? "").includes("Hoplite") &&
  midFight.damageEvents > 0 &&
  !afterFight.enemyAlive &&
  hippo !== null;
if (!ok) process.exit(1);
