// Shared by the check scripts: finds a browser that is already on this computer
// (so nothing has to be downloaded) and opens it.
import { readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

/**
 * Opens a browser. With graphics=true it uses the computer's graphics chip, which
 * gives a frame rate that can be trusted; otherwise a software renderer, which is
 * slower but behaves the same on every machine.
 */
export async function openBrowser(graphics = false) {
  const cache = join(homedir(), "Library", "Caches", "ms-playwright");
  const folders = readdirSync(cache).sort();
  let executablePath;
  let args;
  if (graphics) {
    const full = folders.filter((name) => name.startsWith("chromium-")).at(-1);
    executablePath =
      full === undefined
        ? undefined
        : join(cache, full, "chrome-mac-arm64", "Google Chrome for Testing.app", "Contents", "MacOS", "Google Chrome for Testing");
    args = ["--ignore-gpu-blocklist", "--enable-gpu"];
  } else {
    const shells = folders
      .filter((name) => name.startsWith("chromium_headless_shell-"))
      .map((name) => join(cache, name, "chrome-headless-shell-mac-arm64", "chrome-headless-shell"));
    executablePath = shells.length > 0 ? shells[shells.length - 1] : undefined;
    args = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
  }
  return chromium.launch({ executablePath, args });
}
