// Lobby and cultures check: opens the title, opens the custom-game lobby,
// switches the map to a sea map and the player culture to Egyptian, starts,
// and verifies the match runs with an Egyptian town and a dock in the build menu.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openBrowser } from "./browser.mjs";

const address = process.argv[2] ?? "http://localhost:4173/?debug";
const outputFolder = process.argv[3] ?? "check-output/lobby";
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

// Open the lobby.
await page.click("#btn-custom");
await page.waitForSelector("#lobby-screen:not(.hidden)", { timeout: 5000 });
await page.screenshot({ path: join(outputFolder, "1-lobby.png") });

// Switch map to Mediterranean and the human culture to Egyptian.
await page.selectOption("#lobby-map", "mediterranean");
await page.selectOption("#lobby-size", "normal");
// The first player row is the human: its culture select is the first select in the row.
await page.evaluate(() => {
  const row = document.querySelector(".lobby-player-row");
  const selects = row.querySelectorAll("select");
  selects[0].value = "egyptian";
  selects[0].dispatchEvent(new Event("change"));
});
await page.waitForTimeout(300);
await page.screenshot({ path: join(outputFolder, "2-lobby-egyptian.png") });

// Start the game.
await page.click("#btn-lobby-start");
await page.waitForSelector("#hud:not(.hidden)", { timeout: 30000 });
await page.waitForTimeout(2500);
await page.screenshot({ path: join(outputFolder, "3-sea-map.png") });

const state = await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  const sim = dbg.sim;
  const player = sim.player(0);
  const tc = sim.townCenterOf(0);
  return {
    culture: player.culture,
    majorGod: player.majorGod,
    tcDef: tc ? tc.def.id : null,
    fish: sim.props.filter((p) => p.kind === "fish").length,
    settlements: sim.settlements.length,
    units: sim.units.map((u) => u.def.id),
    mapTheme: dbg.terrain.theme,
    mapCells: dbg.terrain.cells,
  };
});

// Select a laborer and check the build menu has Egyptian buildings (via command panel after selecting).
const laborerScreen = await page.evaluate(() => {
  const dbg = window.__pantheonClash;
  const laborer = dbg.sim.units.find((u) => u.def.id === "egyptian-laborer");
  if (!laborer) return null;
  const camera = dbg.world.cameraRig.camera;
  const p = new camera.position.constructor(laborer.x, dbg.groundY(laborer.x, laborer.z) + 1, laborer.z).project(camera);
  return { x: (p.x * 0.5 + 0.5) * window.innerWidth, y: (-p.y * 0.5 + 0.5) * window.innerHeight };
});
let commandLabels = [];
if (laborerScreen) {
  await page.mouse.click(laborerScreen.x, laborerScreen.y);
  await page.waitForTimeout(500);
  commandLabels = await page.evaluate(() =>
    Array.from(document.querySelectorAll("#command-panel .cmd-label")).map((el) => el.textContent),
  );
  await page.screenshot({ path: join(outputFolder, "4-build-menu.png") });
}

// Pause menu and score screen.
await page.keyboard.press("Escape");
await page.waitForTimeout(400);
await page.screenshot({ path: join(outputFolder, "5-pause.png") });
const pauseVisible = await page.evaluate(() => !document.getElementById("pause-menu").classList.contains("hidden"));
await page.keyboard.press("Escape");
await page.waitForTimeout(200);
await page.keyboard.press("Tab");
await page.waitForTimeout(400);
await page.screenshot({ path: join(outputFolder, "6-score.png") });
const scoreVisible = await page.evaluate(() => !document.getElementById("score-screen").classList.contains("hidden"));
await page.keyboard.press("Tab");

writeFileSync(join(outputFolder, "console.log"), messages.join("\n") + "\n");

const result = { state, commandLabels, pauseVisible, scoreVisible, problems };
console.log(JSON.stringify(result, null, 2));
await browser.close();

const ok =
  problems.length === 0 &&
  state.culture === "egyptian" &&
  state.tcDef === "egyptian-town-center" &&
  state.fish > 0 &&
  state.mapTheme === "greek" && // mediterranean map keeps the greek theme
  commandLabels.some((l) => l === "Dock") &&
  commandLabels.some((l) => l === "Monument") &&
  pauseVisible &&
  scoreVisible;
if (!ok) process.exit(1);
