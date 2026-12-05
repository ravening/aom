/**
 * The scenario editor: pick a map, players and victory conditions, then click
 * on the map preview to place units, buildings and props for any player.
 * Scenarios save to localStorage and can be played straight away.
 */
import { allCultures, culture } from "../data/cultures";
import { allMaps, mapDef } from "../data/maps";
import { majorGodChoices } from "../data/gods";
import { GAME_MODES, MAP_SIZES, VICTORY_OPTIONS, type MapSize } from "../data/setup";
import { heightAt, type Terrain } from "../sim/terrain";
import { World } from "../sim/world";
import { PLAYER_COLORS } from "../render/UnitsView";
import type { Difficulty } from "../ai/ai";
import {
  defaultScenario,
  deleteScenario,
  listScenarios,
  placeableBuildings,
  placeableUnits,
  PROP_KINDS,
  saveScenario,
  type Scenario,
} from "../editor/scenario";

export interface EditorUi {
  onPlay: ((scenario: Scenario) => void) | null;
  onBack: (() => void) | null;
  show(): void;
  hide(): void;
  get isOpen(): boolean;
}

const DIFFICULTIES: readonly Difficulty[] = ["easy", "moderate", "hard", "titan"];

type Tab = "units" | "buildings" | "props" | "erase";

export function createEditor(): EditorUi {
  const screen = document.getElementById("editor-screen")!;
  const nameInput = document.getElementById("ed-name") as HTMLInputElement;
  const mapSelect = document.getElementById("ed-map") as HTMLSelectElement;
  const sizeSelect = document.getElementById("ed-size") as HTMLSelectElement;
  const seedInput = document.getElementById("ed-seed") as HTMLInputElement;
  const modeSelect = document.getElementById("ed-mode") as HTMLSelectElement;
  const victoriesDiv = document.getElementById("ed-victories")!;
  const timelimitInput = document.getElementById("ed-timelimit") as HTMLInputElement;
  const cheatsInput = document.getElementById("ed-cheats") as HTMLInputElement;
  const revealInput = document.getElementById("ed-reveal") as HTMLInputElement;
  const playersDiv = document.getElementById("ed-players")!;
  const addPlayerButton = document.getElementById("ed-add-player") as HTMLButtonElement;
  const canvas = document.getElementById("ed-canvas") as HTMLCanvasElement;
  const ownerSelect = document.getElementById("ed-owner") as HTMLSelectElement;
  const paletteDiv = document.getElementById("ed-palette")!;
  const scenariosDiv = document.getElementById("ed-scenarios")!;
  const saveButton = document.getElementById("ed-save") as HTMLButtonElement;
  const playButton = document.getElementById("ed-play") as HTMLButtonElement;
  const backButton = document.getElementById("ed-back") as HTMLButtonElement;
  const tabButtons: Record<Tab, HTMLButtonElement> = {
    units: document.getElementById("ed-tab-units") as HTMLButtonElement,
    buildings: document.getElementById("ed-tab-buildings") as HTMLButtonElement,
    props: document.getElementById("ed-tab-props") as HTMLButtonElement,
    erase: document.getElementById("ed-tab-erase") as HTMLButtonElement,
  };
  const context = canvas.getContext("2d")!;

  let open = false;
  let current = defaultScenario();
  let tab: Tab = "units";
  let selectedDef = "";
  let previewTerrain: Terrain | null = null;
  let previewSettlements: { x: number; z: number }[] = [];

  // Static selects.
  for (const map of allMaps()) {
    const option = document.createElement("option");
    option.value = map.id;
    option.textContent = map.name;
    mapSelect.appendChild(option);
  }
  for (const size of MAP_SIZES) {
    const option = document.createElement("option");
    option.value = size;
    option.textContent = size[0]!.toUpperCase() + size.slice(1);
    sizeSelect.appendChild(option);
  }
  for (const mode of GAME_MODES) {
    const option = document.createElement("option");
    option.value = mode.id;
    option.textContent = mode.name;
    modeSelect.appendChild(option);
  }
  for (const victory of VICTORY_OPTIONS) {
    const label = document.createElement("label");
    label.className = "check-line";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = victory.id;
    label.appendChild(input);
    label.appendChild(document.createTextNode(victory.name));
    victoriesDiv.appendChild(label);
  }

  function ownerCulture(): string {
    return current.players[Number(ownerSelect.value) ?? 0]?.culture ?? "greek";
  }

  /** Regenerates the map preview when map, size or seed changes. */
  function regenerate(): void {
    const seed = Number(seedInput.value) || 1;
    const gen = mapDef(current.mapId).generate(current.size, Math.max(2, current.players.length), seed);
    previewTerrain = gen.terrain;
    const world = new World(gen.terrain, gen.props);
    previewSettlements = world.settlements.map((s) => ({ x: s.x, z: s.z }));
    draw();
  }

  function draw(): void {
    const terrain = previewTerrain;
    if (!terrain) return;
    const size = canvas.width;
    const image = context.createImageData(size, size);
    const data = image.data;
    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        const x = terrain.minX + (px / size) * (terrain.maxX - terrain.minX);
        const z = terrain.minZ + (py / size) * (terrain.maxZ - terrain.minZ);
        const h = heightAt(terrain, x, z);
        let r: number, g: number, b: number;
        if (h < terrain.waterLevel) {
          const depth = Math.min(1, (terrain.waterLevel - h) / 2.5);
          r = 46 + depth * 20; g = 96 + depth * 40; b = 150 + depth * 60;
        } else if (h < terrain.waterLevel + 0.9) {
          r = 214; g = 196; b = 138;
        } else {
          const t = Math.min(1, (h - terrain.waterLevel) / 7);
          r = 96 + t * 60; g = 140 - t * 40; b = 60 - t * 10;
        }
        const index = (py * size + px) * 4;
        data[index] = r; data[index + 1] = g; data[index + 2] = b; data[index + 3] = 255;
      }
    }
    context.putImageData(image, 0, 0);
    const toPx = (x: number, z: number): [number, number] => [
      ((x - terrain.minX) / (terrain.maxX - terrain.minX)) * size,
      ((z - terrain.minZ) / (terrain.maxZ - terrain.minZ)) * size,
    ];
    context.fillStyle = "#e8d9a0";
    for (const spot of previewSettlements) {
      const [px, py] = toPx(spot.x, spot.z);
      context.fillRect(px - 2, py - 2, 4, 4);
    }
    // Placements.
    for (const p of current.placements) {
      const [px, py] = toPx(p.x, p.z);
      if (p.kind === "prop") {
        context.fillStyle = p.defId === "gold" ? "#e0b35a" : p.defId === "berries" ? "#c46a8a" : p.defId === "relic" ? "#b48ae0" : p.defId === "fish" ? "#5ac8e0" : "#4a8a4a";
        context.fillRect(px - 1.5, py - 1.5, 3, 3);
      } else if (p.kind === "building") {
        context.fillStyle = PLAYER_COLORS[p.owner % PLAYER_COLORS.length]!.getStyle();
        context.fillRect(px - 4, py - 4, 8, 8);
      } else {
        context.fillStyle = PLAYER_COLORS[p.owner % PLAYER_COLORS.length]!.getStyle();
        context.beginPath();
        context.arc(px, py, 3, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  function toWorld(event: PointerEvent): { x: number; z: number } {
    const rect = canvas.getBoundingClientRect();
    const terrain = previewTerrain!;
    return {
      x: terrain.minX + ((event.clientX - rect.left) / rect.width) * (terrain.maxX - terrain.minX),
      z: terrain.minZ + ((event.clientY - rect.top) / rect.height) * (terrain.maxZ - terrain.minZ),
    };
  }

  canvas.addEventListener("pointerdown", (event) => {
    const p = toWorld(event);
    if (tab === "erase") {
      let best = -1;
      let bestDistance = 8;
      current.placements.forEach((placement, i) => {
        const d = Math.hypot(placement.x - p.x, placement.z - p.z);
        if (d < bestDistance) {
          bestDistance = d;
          best = i;
        }
      });
      if (best >= 0) current.placements.splice(best, 1);
    } else if (selectedDef) {
      current.placements.push({ kind: tab === "props" ? "prop" : tab === "units" ? "unit" : "building", defId: selectedDef, owner: Number(ownerSelect.value) || 0, x: p.x, z: p.z });
    }
    draw();
  });

  /** Rebuilds the palette for the current tab and owner culture. */
  function renderPalette(): void {
    paletteDiv.textContent = "";
    const addButton = (defId: string, label: string) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "pc-button small" + (selectedDef === defId && tab !== "erase" ? " selected" : "");
      button.textContent = label;
      button.addEventListener("click", () => {
        selectedDef = defId;
        renderPalette();
      });
      paletteDiv.appendChild(button);
    };
    if (tab === "units") for (const d of placeableUnits(ownerCulture())) addButton(d.id, d.name);
    else if (tab === "buildings") for (const b of placeableBuildings(ownerCulture())) addButton(b.id, b.name);
    else if (tab === "props") for (const kind of PROP_KINDS) addButton(kind, kind);
    else paletteDiv.innerHTML = '<span class="hint">Click near a placement on the map to remove it.</span>';
    for (const t of Object.keys(tabButtons) as Tab[]) {
      tabButtons[t].classList.toggle("selected", t === tab);
    }
  }

  function renderPlayers(): void {
    playersDiv.textContent = "";
    ownerSelect.textContent = "";
    current.players.forEach((player, i) => {
      const row = document.createElement("div");
      row.className = "ed-player-row";
      const cultureSelect = document.createElement("select");
      for (const c of allCultures()) {
        const option = document.createElement("option");
        option.value = c.id;
        option.textContent = `${i + 1}: ${c.name}`;
        cultureSelect.appendChild(option);
      }
      cultureSelect.value = player.culture;
      cultureSelect.addEventListener("change", () => {
        player.culture = cultureSelect.value;
        player.majorGod = majorGodChoices(player.culture)[0]!.id;
        renderPlayers();
        renderPalette();
      });
      const godSelect = document.createElement("select");
      for (const god of majorGodChoices(player.culture)) {
        const option = document.createElement("option");
        option.value = god.id;
        option.textContent = god.name;
        godSelect.appendChild(option);
      }
      godSelect.value = player.majorGod;
      godSelect.addEventListener("change", () => (player.majorGod = godSelect.value));
      const teamInput = document.createElement("input");
      teamInput.type = "number";
      teamInput.min = "0";
      teamInput.max = "7";
      teamInput.value = String(player.team);
      teamInput.title = "Team";
      teamInput.addEventListener("change", () => (player.team = Number(teamInput.value) || 0));
      const colorInput = document.createElement("input");
      colorInput.type = "number";
      colorInput.min = "0";
      colorInput.max = "7";
      colorInput.value = String(player.color);
      colorInput.title = "Colour";
      colorInput.addEventListener("change", () => (player.color = Number(colorInput.value) || 0));
      const humanSelect = document.createElement("select");
      humanSelect.innerHTML = '<option value="human">Human</option><option value="computer">Computer</option>';
      humanSelect.value = player.isComputer ? "computer" : "human";
      humanSelect.addEventListener("change", () => (player.isComputer = humanSelect.value === "computer"));
      const diffSelect = document.createElement("select");
      for (const d of DIFFICULTIES) {
        const option = document.createElement("option");
        option.value = d;
        option.textContent = d;
        diffSelect.appendChild(option);
      }
      diffSelect.value = player.difficulty;
      diffSelect.addEventListener("change", () => (player.difficulty = diffSelect.value as Difficulty));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "pc-button small";
      remove.textContent = "✕";
      remove.disabled = current.players.length <= 2;
      remove.addEventListener("click", () => {
        current.players.splice(i, 1);
        renderPlayers();
      });
      row.append(cultureSelect, godSelect, teamInput, colorInput, humanSelect, diffSelect, remove);
      playersDiv.appendChild(row);

      const ownerOption = document.createElement("option");
      ownerOption.value = String(i);
      ownerOption.textContent = `Player ${i + 1} (${culture(player.culture).name})`;
      ownerSelect.appendChild(ownerOption);
    });
    ownerSelect.value = "0";
  }

  function renderScenarios(): void {
    scenariosDiv.textContent = "";
    const all = listScenarios();
    if (all.length === 0) {
      scenariosDiv.innerHTML = '<span class="hint">No saved scenarios yet.</span>';
      return;
    }
    for (const entry of all) {
      const row = document.createElement("div");
      row.className = "ed-scenario-row";
      const name = document.createElement("span");
      name.className = "save-name";
      name.textContent = entry.name;
      row.appendChild(name);
      const load = document.createElement("button");
      load.type = "button";
      load.className = "pc-button small";
      load.textContent = "Load";
      load.addEventListener("click", () => {
        current = JSON.parse(JSON.stringify(entry.scenario)) as Scenario;
        syncInputs();
        regenerate();
      });
      const play = document.createElement("button");
      play.type = "button";
      play.className = "pc-button small";
      play.textContent = "Play";
      play.addEventListener("click", () => result.onPlay?.(entry.scenario));
      const del = document.createElement("button");
      del.type = "button";
      del.className = "pc-button small";
      del.textContent = "Delete";
      del.addEventListener("click", () => {
        deleteScenario(entry.id);
        renderScenarios();
      });
      row.append(load, play, del);
      scenariosDiv.appendChild(row);
    }
  }

  /** Pushes the current scenario into the input fields. */
  function syncInputs(): void {
    nameInput.value = current.name;
    mapSelect.value = current.mapId;
    sizeSelect.value = current.size;
    seedInput.value = String(current.seed);
    modeSelect.value = current.mode;
    timelimitInput.value = String(current.timeLimitMinutes);
    cheatsInput.checked = current.allowCheats;
    revealInput.checked = current.revealMap;
    for (const input of Array.from(victoriesDiv.querySelectorAll<HTMLInputElement>("input"))) {
      input.checked = current.victories.includes(input.value as never);
    }
    renderPlayers();
    renderPalette();
  }

  /** Pulls the input fields into the current scenario. */
  function readInputs(): void {
    current.name = nameInput.value.trim() || "My scenario";
    current.mapId = mapSelect.value;
    current.size = sizeSelect.value as MapSize;
    current.seed = Number(seedInput.value) || 0;
    current.mode = modeSelect.value as Scenario["mode"];
    current.timeLimitMinutes = Number(timelimitInput.value) || 20;
    current.allowCheats = cheatsInput.checked;
    current.revealMap = revealInput.checked;
    current.victories = Array.from(victoriesDiv.querySelectorAll<HTMLInputElement>("input"))
      .filter((i) => i.checked)
      .map((i) => i.value as never);
    if (current.victories.length === 0) current.victories = ["conquest"];
  }

  mapSelect.addEventListener("change", () => {
    readInputs();
    regenerate();
  });
  sizeSelect.addEventListener("change", () => {
    readInputs();
    regenerate();
  });
  seedInput.addEventListener("change", () => {
    readInputs();
    regenerate();
  });
  modeSelect.addEventListener("change", readInputs);
  timelimitInput.addEventListener("change", readInputs);
  cheatsInput.addEventListener("change", readInputs);
  revealInput.addEventListener("change", readInputs);
  victoriesDiv.addEventListener("change", readInputs);
  ownerSelect.addEventListener("change", renderPalette);
  for (const t of Object.keys(tabButtons) as Tab[]) {
    tabButtons[t].addEventListener("click", () => {
      tab = t;
      if (t !== "erase" && !selectedDef) {
        if (t === "units") selectedDef = placeableUnits(ownerCulture())[0]?.id ?? "";
        else if (t === "buildings") selectedDef = placeableBuildings(ownerCulture())[0]?.id ?? "";
        else selectedDef = PROP_KINDS[0] ?? "tree";
      }
      renderPalette();
    });
  }
  addPlayerButton.addEventListener("click", () => {
    if (current.players.length >= 8) return;
    readInputs();
    current.players.push({
      culture: "greek",
      majorGod: "zeus",
      color: current.players.length % 8,
      team: current.players.length % 2,
      isComputer: true,
      difficulty: "moderate",
    });
    renderPlayers();
  });
  saveButton.addEventListener("click", () => {
    readInputs();
    saveScenario(current.name, current);
    renderScenarios();
  });
  playButton.addEventListener("click", () => {
    readInputs();
    result.onPlay?.(current);
  });
  backButton.addEventListener("click", () => result.onBack?.());

  const result: EditorUi = {
    onPlay: null,
    onBack: null,
    show() {
      open = true;
      syncInputs();
      regenerate();
      renderScenarios();
      screen.classList.remove("hidden");
    },
    hide() {
      open = false;
      screen.classList.add("hidden");
    },
    get isOpen() {
      return open;
    },
  };

  return result;
}
