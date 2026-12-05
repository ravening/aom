// Scenario editor check: open the editor from the title, place a unit on the
// map canvas, save the scenario, play it, and verify the placed unit spawns.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openBrowser } from "./browser.mjs";

const address = process.argv[2] ?? "http://localhost:4173/?debug";
const outputFolder = process.argv[3] ?? "check-output/editor";
mkdirSync(outputFolder, { recursive: true });

const browser = await openBrowser(process.env.GPU === "1");
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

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

// Open the editor.
await page.click("#btn-editor");
await page.waitForSelector("#editor-screen:not(.hidden)", { timeout: 5000 });
await page.waitForTimeout(600);

// The map preview must actually be drawn (not a blank canvas).
const canvasPainted = await page.evaluate(() => {
  const canvas = document.getElementById("ed-canvas");
  const ctx = canvas.getContext("2d");
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  let nonBlank = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] !== 10 || data[i + 1] !== 15 || data[i + 2] !== 22) nonBlank++;
  }
  return nonBlank;
});
await page.screenshot({ path: join(outputFolder, "1-editor.png") });

// Pick the Hoplite in the units palette, then click the map to place it.
await page.evaluate(() => {
  const button = Array.from(document.querySelectorAll("#ed-palette .pc-button")).find((b) => b.textContent === "Hoplite");
  button?.click();
});
await page.waitForTimeout(200);
const canvasBox = await page.locator("#ed-canvas").boundingBox();
await page.mouse.click(canvasBox.x + canvasBox.width / 2, canvasBox.height / 2);
await page.waitForTimeout(200);
await page.screenshot({ path: join(outputFolder, "2-placed.png") });

// Also place a gold prop via the props tab.
await page.click("#ed-tab-props");
await page.waitForTimeout(150);
await page.evaluate(() => {
  const button = Array.from(document.querySelectorAll("#ed-palette .pc-button")).find((b) => b.textContent === "gold");
  button?.click();
});
await page.mouse.click(canvasBox.x + canvasBox.width * 0.3, canvasBox.height * 0.3);
await page.waitForTimeout(200);

// Name and save the scenario.
await page.fill("#ed-name", "editor-test");
await page.click("#ed-save");
await page.waitForTimeout(300);
const savedList = await page.evaluate(() => Array.from(document.querySelectorAll("#ed-scenarios .save-name")).map((s) => s.textContent));
await page.screenshot({ path: join(outputFolder, "3-saved.png") });

// Play it.
await page.click("#ed-play");
await page.waitForSelector("#hud:not(.hidden)", { timeout: 30000 });
await page.waitForTimeout(2000);
const state = await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  return {
    hoplites: dbg.sim.units.filter((u) => u.def.id === "greek-hoplite").length,
    goldProps: dbg.sim.props.filter((p) => p.kind === "gold").length,
    players: dbg.sim.players.length,
    tc0: dbg.sim.townCenterOf(0)?.def.id ?? null,
  };
});
await page.screenshot({ path: join(outputFolder, "4-playing.png") });

writeFileSync(join(outputFolder, "console.log"), messages.join("\n") + "\n");

const result = { canvasPainted, savedList, state, problems };
console.log(JSON.stringify(result, null, 2));
await browser.close();

const ok =
  problems.length === 0 &&
  canvasPainted > 50000 &&
  savedList.includes("editor-test") &&
  state.hoplites === 1 &&
  state.goldProps >= 1 &&
  state.tc0 === "greek-town-center";
if (!ok) process.exit(1);
