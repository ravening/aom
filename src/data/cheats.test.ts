import { describe, expect, it } from "vitest";
import { cheatDef } from "./cheats";

describe("cheatDef lookup", () => {
  it("accepts the canonical AoM spelling with an apostrophe", () => {
    expect(cheatDef("PANDORA'S BOX")?.code).toBe("PANDORAS BOX");
    expect(cheatDef("PANDORA’S BOX")?.code).toBe("PANDORAS BOX");
    expect(cheatDef("LET'S GO! NOW!")?.code).toBe("LETS GO! NOW!");
  });

  it("is case- and spacing-insensitive", () => {
    expect(cheatDef("pandoras box")?.code).toBe("PANDORAS BOX");
    expect(cheatDef("  divine   intervention ")?.code).toBe("DIVINE INTERVENTION");
  });

  it("still rejects ordinary chat text", () => {
    expect(cheatDef("hello team")).toBeUndefined();
    expect(cheatDef("PANDORAS BOXX")).toBeUndefined();
  });
});
