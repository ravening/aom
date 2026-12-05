// Looks at the two water sheets one at a time, to tell which one causes an artefact.
//   node scripts/water-debug.mjs http://localhost:4173/?debug check-output
import { openBrowser } from "./browser.mjs";

const address = process.argv[2] ?? "http://localhost:4173/?debug";
const outputFolder = process.argv[3] ?? "check-output";

const browser = await openBrowser();
const page = await browser.newPage({ viewport: { width: 960, height: 560 } });
await page.goto(address, { waitUntil: "load" });
await page.waitForSelector("#title-screen:not(.hidden)", { timeout: 30000 });
await page.click("#btn-enter");
await page.mouse.move(480, 280);
await page.mouse.wheel(0, -900);
await page.waitForTimeout(2500);

const info = await page.evaluate(() => {
  const world = window.__pantheonClash.world;
  const result = {};
  for (const name of ["mesh", "outerMesh"]) {
    const mesh = world.water[name];
    const geometry = mesh.geometry;
    const positions = geometry.getAttribute("position");
    result[name] = {
      triangles: geometry.index ? geometry.index.count / 3 : positions.count / 3,
      vertices: positions.count,
      first: [positions.getX(0), positions.getY(0), positions.getZ(0)],
      visible: mesh.visible,
      side: mesh.material.side,
    };
  }
  return result;
});
console.log(JSON.stringify(info));

for (const [label, show] of [
  ["inner-only", ["mesh"]],
  ["outer-only", ["outerMesh"]],
]) {
  await page.evaluate((shown) => {
    const water = window.__pantheonClash.world.water;
    water.mesh.visible = shown.includes("mesh");
    water.outerMesh.visible = shown.includes("outerMesh");
  }, show);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${outputFolder}/water-${label}.png` });
}

await browser.close();
