// Shared by the check scripts: finds a browser that is already on this computer
// (so nothing has to be downloaded) and opens it.
import { existsSync, readdirSync } from "node:fs";
import { homedir, platform } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

const arch = process.arch === "arm64" ? "arm64" : "x64";
const dirName =
  platform() === "darwin"
    ? `mac-${arch}`
    : `linux${process.arch === "x64" ? "64" : ""}`;

function browserCache() {
  const candidates = [
    join(homedir(), ".cache", "ms-playwright"),
    join(homedir(), "Library", "Caches", "ms-playwright"),
  ];
  const fromEnv = process.env.PLAYWRIGHT_BROWSERS_PATH;
  if (fromEnv) candidates.unshift(fromEnv);
  return candidates.find((dir) => existsSync(dir)) ?? candidates[0];
}

/**
 * Opens a browser. With graphics=true it uses the computer's graphics chip, which
 * gives a frame rate that can be trusted; otherwise a software renderer, which is
 * slower but behaves the same on every machine.
 */
export async function openBrowser(graphics = false) {
  const cache = browserCache();
  const folders = readdirSync(cache).sort();
  let executablePath;
  let args;
  if (graphics) {
    const full = folders.filter((name) => name.startsWith("chromium-")).at(-1);
    if (full === undefined) {
      executablePath = undefined;
    } else if (platform() === "darwin") {
      executablePath = join(cache, full, `chrome-mac-${arch}`, "Google Chrome for Testing.app", "Contents", "MacOS", "Google Chrome for Testing");
    } else {
      executablePath = join(cache, full, `chrome-${dirName}`, "chrome");
    }
    args = ["--ignore-gpu-blocklist", "--enable-gpu"];
  } else {
    const shells = folders
      .filter((name) => name.startsWith("chromium_headless_shell-"))
      .map((name) => join(cache, name, `chrome-headless-shell-${dirName}`, "chrome-headless-shell"));
    executablePath = shells.length > 0 ? shells[shells.length - 1] : undefined;
    args = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
  }
  return chromium.launch({ executablePath, args });
}
