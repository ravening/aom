// Gods check: cheats for resources + instant, advances to the classical age,
// picks a minor god in the dialog, then casts the god power. Screenshots + report.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openBrowser } from "./browser.mjs";

const address = process.argv[2] ?? "http://localhost:4173/?debug";
const outputFolder = process.argv[3] ?? "check-output/gods";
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

const chat = async (text) => {
  await page.keyboard.press("Enter");
  await page.waitForTimeout(150);
  await page.keyboard.type(text);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(250);
};

await chat("JUNK FOOD NIGHT");
await chat("L33T SUPA H4X0R");

// Select the Town Center and click "To classical".
await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  const tc = dbg.sim.townCenterOf(0);
  dbg.game.onLeftClick({ screenX: 0, screenY: 0, additive: false, unit: null, otherUnit: null, building: tc, ground: null });
});
await page.waitForTimeout(300);
await page.screenshot({ path: join(outputFolder, "1-tc-selected.png") });
const advanceClicked = await page.evaluate(() => {
  const buttons = Array.from(document.querySelectorAll("#command-panel .cmd-button"));
  const b = buttons.find((el) => el.textContent.toLowerCase().includes("classical"));
  if (b && !b.disabled) {
    b.click();
    return true;
  }
  return false;
});
await page.waitForTimeout(2500);
const ageNow = await page.evaluate(() => window.__pantheonClash.sim.player(0).age);

// The god choice dialog should be up; pick the first god (Athena for Zeus).
await page.waitForSelector("#god-choice:not(.hidden)", { timeout: 10000 });
await page.screenshot({ path: join(outputFolder, "2-god-choice.png") });
const godPicked = await page.evaluate(() => {
  const cards = Array.from(document.querySelectorAll("#god-choice .god-card"));
  if (cards.length === 2) {
    cards[0].click();
    return cards[0].querySelector(".god-name").textContent;
  }
  return null;
});
await page.waitForTimeout(500);
const afterChoice = await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  const p = dbg.sim.player(0);
  return { minorGods: p.minorGods, powers: p.powers, powerButtons: Array.from(document.querySelectorAll("#power-bar .power-button")).map((b) => b.textContent) };
});

// Cast the god power: click the power button with the real mouse (a JS
// .click() would bypass hit-testing and miss dead-button bugs), then click
// the ground near the TC.
await page.click("#power-bar .power-button:not([disabled])");
await page.waitForTimeout(300);
const tcScreen = await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  const tc = dbg.sim.townCenterOf(0);
  const camera = dbg.world.cameraRig.camera;
  const p = new camera.position.constructor(tc.x + 10, dbg.groundY(tc.x + 10, tc.z), tc.z).project(camera);
  return { x: (p.x * 0.5 + 0.5) * window.innerWidth, y: (-p.y * 0.5 + 0.5) * window.innerHeight };
});
await page.mouse.click(tcScreen.x, tcScreen.y);
await page.waitForTimeout(800);
const afterCast = await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  const p = dbg.sim.player(0);
  return { used: p.usedPowers, targeting: dbg.game.powerTargeting };
});
await page.screenshot({ path: join(outputFolder, "3-power-cast.png") });

// The god-power bar always shows exactly four slots (major + three minor).
const slotCount = await page.evaluate(() => document.querySelectorAll("#power-bar .power-slot").length);

// Pandora's Box (canonical AoM spelling, apostrophe and all) opens the
// picker: four random powers to equip into the free slots. At this point
// Bolt is used and Restoration held, so two slots are free to fill.
await chat("PANDORA'S BOX");
await page.waitForSelector("#pandora-box:not(.hidden)", { timeout: 5000 });
const pandoraCards = await page.evaluate(() => document.querySelectorAll(".pandora-card").length);
await page.click(".pandora-card");
await page.waitForTimeout(400);
const pandoraAfter = await page.evaluate(() => ({
  powers: window.__pantheonClash.sim.player(0).powers,
  slots: document.querySelectorAll("#power-bar .power-slot").length,
}));
await page.screenshot({ path: join(outputFolder, "4-pandora-box.png") });
await page.click("#btn-pandora-close");
await page.waitForTimeout(300);
const pandoraClosed = await page.evaluate(() => document.getElementById("pandora-box").classList.contains("hidden"));

const result = { advanceClicked, ageNow, godPicked, afterChoice, afterCast, slotCount, pandoraCards, pandoraAfter, pandoraClosed, problems };
writeFileSync(join(outputFolder, "console.log"), messages.join("\n") + "\n");
console.log(JSON.stringify(result, null, 2));
await browser.close();

const ok =
  problems.length === 0 &&
  advanceClicked &&
  ageNow === "classical" &&
  godPicked !== null &&
  afterChoice.powers.includes("restoration") &&
  afterCast.used.length === 1 &&
  afterCast.targeting === null &&
  slotCount === 4 &&
  pandoraCards === 4 &&
  pandoraAfter.powers.length === 3 &&
  pandoraAfter.slots === 4 &&
  pandoraClosed;
if (!ok) process.exit(1);
