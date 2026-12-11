import { describe, expect, it } from "vitest";
import { allCultures, culture } from "./cultures";
import { allBuildingDefs, buildingDef } from "./buildings";
import { allUnitDefs, unitDef } from "./units";
import { MAJOR_GODS, MINOR_GODS, majorGodChoices, minorGodChoices } from "./gods";
import { GOD_POWERS, godPower } from "./powers";
import { buildUnitModels } from "../render/models/units";
import { buildBuildingModels } from "../render/models/buildings";
import { AGES } from "../sim/world";

describe("culture data integrity", () => {
  it("has seven cultures with working data", () => {
    expect(allCultures().map((c) => c.id).sort()).toEqual(["atlantean", "aztec", "chinese", "egyptian", "greek", "japanese", "norse"]);
    for (const c of allCultures()) {
      expect(buildingDef(c.townCenter).roles).toContain("settlement");
      for (const w of c.workers) expect(() => unitDef(w)).not.toThrow();
      expect(() => unitDef(c.scout)).not.toThrow();
      for (const b of c.buildMenu) expect(() => buildingDef(b)).not.toThrow();
      expect(majorGodChoices(c.id).length).toBe(3);
      for (const start of c.startUnits) expect(() => unitDef(start.defId)).not.toThrow();
    }
  });

  it("every building's train list names real units", () => {
    for (const def of allBuildingDefs()) {
      for (const unitId of def.trains ?? []) {
        expect(() => unitDef(unitId), `${def.id} trains ${unitId}`).not.toThrow();
      }
    }
  });

  it("every unit and building def has a model", () => {
    const unitModels = buildUnitModels();
    const buildingModels = buildBuildingModels();
    for (const def of allUnitDefs()) {
      expect(unitModels[def.model], `unit model ${def.model} for ${def.id}`).toBeDefined();
    }
    for (const def of allBuildingDefs()) {
      expect(buildingModels[def.model], `building model ${def.model} for ${def.id}`).toBeDefined();
    }
  });

  it("every god's power exists and every minor god offers two choices per age", () => {
    for (const god of MAJOR_GODS) expect(() => godPower(god.power)).not.toThrow();
    for (const god of MINOR_GODS) {
      expect(() => godPower(god.power)).not.toThrow();
      for (const unitId of god.mythUnits) expect(() => unitDef(unitId), `${god.id} myth unit ${unitId}`).not.toThrow();
      expect(god.offeredTo.length).toBeGreaterThan(0);
    }
    // Each major god gets exactly two minor gods offered at each age.
    for (const culture_ of allCultures()) {
      for (const major of majorGodChoices(culture_.id)) {
        for (const age of AGES.slice(1)) {
          const choices = minorGodChoices(major.id, age, []);
          expect(choices.length, `${major.id} at ${age}`).toBe(2);
        }
      }
    }
  });

  it("every power id is defined once", () => {
    const ids = GOD_POWERS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("culture prefix matches its def ids", () => {
    for (const c of allCultures()) {
      expect(c.townCenter.startsWith(c.prefix)).toBe(true);
      for (const b of c.buildMenu) expect(b.startsWith(c.prefix)).toBe(true);
      for (const w of c.workers) expect(w.startsWith(c.prefix)).toBe(true);
    }
    expect(culture("egyptian").name).toBe("Egyptians");
  });
});
