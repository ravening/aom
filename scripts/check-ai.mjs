// AI check: lets the computer opponent play for a while, verifies it built and
// gathered, then fires THRILL OF VICTORY and checks the victory screen.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openBrowser } from "./browser.mjs";

const address = process.argv[2] ?? "http://localhost:4173/?debug";
const outputFolder = process.argv[3] ?? "check-output/ai";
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
await page.waitForTimeout(2000);

// Speed the game up so the AI has time to act.
await page.keyboard.press("Enter");
await page.keyboard.type("LETS GO! NOW!");
await page.keyboard.press("Enter");
await page.waitForTimeout(300);

// Watch the AI for a while (game runs at 2x).
await page.waitForTimeout(45000);
const aiState = await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  const aiBuildings = dbg.sim.buildings.filter((b) => b.owner === 1);
  const aiUnits = dbg.sim.units.filter((u) => u.owner === 1);
  const p = dbg.sim.player(1);
  return {
    aiBuildings: aiBuildings.map((b) => `${b.def.id}:${b.state}`),
    aiUnits: aiUnits.length,
    aiResources: { food: Math.round(p.resources.food), wood: Math.round(p.resources.wood), gold: Math.round(p.resources.gold) },
    aiPop: dbg.sim.popUsed(1),
    aiAge: p.age,
  };
});

// Fly the camera to the AI town.
await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  dbg.world.cameraRig.focusOn(dbg.aiStart.x, dbg.aiStart.z);
});
await page.waitForTimeout(3000);
await page.screenshot({ path: join(outputFolder, "1-ai-town.png") });

// THRILL OF VICTORY -> victory screen.
await page.keyboard.press("Enter");
await page.keyboard.type("THRILL OF VICTORY");
await page.keyboard.press("Enter");
await page.waitForTimeout(800);
const endShown = await page.evaluate(() => ({
  visible: !document.getElementById("end-screen").classList.contains("hidden"),
  title: document.getElementById("end-title").textContent,
}));
await page.screenshot({ path: join(outputFolder, "2-victory.png") });

writeFileSync(join(outputFolder, "console.log"), messages.join("\n") + "\n");
console.log(JSON.stringify({ aiState, endShown, problems }, null, 2));
await browser.close();

const ok =
  problems.length === 0 &&
  (aiState.aiBuildings.length > 1 || aiState.aiUnits > 3 || aiState.aiResources.wood > 20) &&
  endShown.visible && endShown.title === "Victory";
if (!ok) process.exit(1);
