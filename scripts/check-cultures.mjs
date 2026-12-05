// All four cultures in real browser skirmishes via the lobby: town center,
// build menu, trained unit and a screenshot of each culture's look.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openBrowser } from "./browser.mjs";

const address = process.argv[2] ?? "http://localhost:4173/?debug";
const outputFolder = process.argv[3] ?? "check-output/cultures";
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

const report = [];
for (const cult of ["greek", "egyptian", "norse", "atlantean"]) {
  await page.click("#btn-custom");
  await page.waitForSelector("#lobby-screen:not(.hidden)", { timeout: 5000 });
  await page.evaluate((c) => {
    const row = document.querySelector(".lobby-player-row");
    const selects = row.querySelectorAll("select");
    selects[0].value = c;
    selects[0].dispatchEvent(new Event("change"));
  }, cult);
  await page.waitForTimeout(300);
  await page.click("#btn-lobby-start");
  await page.waitForSelector("#hud:not(.hidden)", { timeout: 40000 });
  await page.waitForTimeout(2500);

  const state = await page.evaluate(() => {
    const dbg = window.__pantheonClash;
    const sim = dbg.sim;
    const tc = sim.townCenterOf(0);
    // Select a worker and read the build menu from the command panel.
    const w = sim.units.find((u) => u.owner === 0 && u.def.role === "worker");
    dbg.game.onLeftClick({ screenX: 0, screenY: 0, additive: false, unit: w, otherUnit: null, building: null, ground: { x: w.x, z: w.z } });
    return {
      culture: sim.player(0).culture,
      tcDef: tc?.def.id ?? null,
      theme: dbg.terrain.theme,
      workers: sim.units.filter((u) => u.owner === 0 && u.def.role === "worker").map((u) => u.def.id),
      commandLabels: Array.from(document.querySelectorAll("#command-panel .cmd-label, #command-panel .cmd-button")).map((el) => el.textContent),
      units: sim.units.length,
    };
  });
  await page.screenshot({ path: join(outputFolder, `${cult}.png`) });
  report.push({ cult, ...state });

  // Quit back to title for the next culture.
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  await page.click("#btn-pause-quit");
  await page.waitForSelector("#title-screen:not(.hidden)", { timeout: 10000 });
}

writeFileSync(join(outputFolder, "console.log"), messages.join("\n") + "\n");
console.log(JSON.stringify({ report, problems }, null, 1));
await browser.close();

const prefix = { greek: "greek-", egyptian: "egyptian-", norse: "norse-", atlantean: "atlantean-" };
const ok =
  problems.length === 0 &&
  report.every((r) => r.culture === r.cult && r.tcDef === `${prefix[r.cult]}town-center` && r.commandLabels.length >= 4 && r.workers.some((w) => w.startsWith(prefix[r.cult])));
if (!ok) process.exit(1);
