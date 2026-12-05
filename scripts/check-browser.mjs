// Browser check: opens the game in a headless browser, records every error or warning
// the page prints, presses "Enter the world" and saves screenshots.
//
//   node scripts/check-browser.mjs <address> <output folder>
//
// With GPU=1 it uses the computer's graphics chip instead of a software renderer,
// which gives a frame rate that can be trusted. Exit code 1 if the page reported an error.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openBrowser } from "./browser.mjs";

const address = process.argv[2] ?? "http://localhost:4173/";
const outputFolder = process.argv[3] ?? "check-output";
const useGpu = process.env.GPU === "1";
mkdirSync(outputFolder, { recursive: true });

const browser = await openBrowser(useGpu);
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });

const problems = [];
const messages = [];
page.on("console", (message) => {
  const text = message.text();
  messages.push(`[${message.type()}] ${text}`);
  // "ReadPixels" notes come from taking the screenshot, not from the game.
  const fromScreenshot = text.includes("ReadPixels");
  if ((message.type() === "error" || message.type() === "warning") && !fromScreenshot) {
    problems.push(`console ${message.type()}: ${text}`);
  }
});
page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));

await page.goto(address, { waitUntil: "load" });

// The loading screen must finish and the title screen must appear.
await page.waitForSelector("#title-screen:not(.hidden)", { timeout: 30000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: join(outputFolder, "1-title.png") });

await page.click("#btn-enter");
await page.waitForSelector("#hud:not(.hidden)", { timeout: 10000 });
await page.waitForTimeout(4000);
await page.screenshot({ path: join(outputFolder, "2-entered.png") });

// Move the camera with the keyboard and the mouse, then zoom out.
await page.keyboard.down("ArrowUp");
await page.waitForTimeout(1200);
await page.keyboard.up("ArrowUp");
await page.mouse.move(640, 380);
await page.mouse.wheel(0, -900);
await page.waitForTimeout(2500);
await page.screenshot({ path: join(outputFolder, "3-zoomed.png") });

await page.keyboard.down("ArrowLeft");
await page.mouse.move(300, 500);
await page.waitForTimeout(1500);
await page.keyboard.up("ArrowLeft");
await page.waitForTimeout(1500);
await page.screenshot({ path: join(outputFolder, "4-moved.png") });

const frameRateText = await page.textContent("#fps");
const loadingHidden = await page.evaluate(() => document.getElementById("loading-screen").classList.contains("hidden"));
const errorShown = await page.evaluate(() => !document.getElementById("error-screen").classList.contains("hidden"));
const musicLabel = await page.textContent("#btn-music");
const canvasSize = await page.evaluate(() => {
  const canvas = document.getElementById("scene");
  return { width: canvas.width, height: canvas.height };
});
const graphicsRenderer = await page.evaluate(() => {
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) return "none";
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
});

writeFileSync(join(outputFolder, "console.log"), messages.join("\n") + "\n");

console.log(
  JSON.stringify(
    { address, useGpu, graphicsRenderer, frameRateText, loadingHidden, errorShown, musicLabel, canvasSize, problems },
    null,
    2,
  ),
);

await browser.close();
if (problems.length > 0 || errorShown || !loadingHidden) process.exit(1);
