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
import type { TriggerAction, TriggerCondition, TriggerDef } from "../sim/triggers";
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
  const lockDiplomacyInput = document.getElementById("ed-lock-diplomacy") as HTMLInputElement;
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
  const trigList = document.getElementById("ed-triggers")!;
  const trigCond = document.getElementById("ed-trig-cond") as HTMLSelectElement;
  const trigAction = document.getElementById("ed-trig-action") as HTMLSelectElement;
  const trigOnce = document.getElementById("ed-trig-once") as HTMLInputElement;
  const trigAdd = document.getElementById("ed-trig-add") as HTMLButtonElement;
  const trigNums = [1, 2, 3, 4].map((n) => document.getElementById(`ed-trig-n${n}`) as HTMLInputElement);
  const trigNumRows = [1, 2, 3, 4].map((n) => document.getElementById(`ed-trig-n${n}-row`)!);
  const trigNumLabels = [1, 2, 3, 4].map((n) => document.getElementById(`ed-trig-n${n}-label`)!);
  const trigText = document.getElementById("ed-trig-text") as HTMLInputElement;
  const trigText2 = document.getElementById("ed-trig-text2") as HTMLInputElement;
  const trigTextRow = document.getElementById("ed-trig-text-row")!;
  const trigText2Row = document.getElementById("ed-trig-text2-row")!;
  const trigTextLabel = document.getElementById("ed-trig-text-label")!;
  const trigText2Label = document.getElementById("ed-trig-text2-label")!;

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
    input.name = "victory";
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
      cultureSelect.name = `player-${i}-culture`;
      cultureSelect.setAttribute("aria-label", `Player ${i + 1} civilization`);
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
      godSelect.name = `player-${i}-god`;
      godSelect.setAttribute("aria-label", `Player ${i + 1} major god`);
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
      teamInput.name = `player-${i}-team`;
      teamInput.setAttribute("aria-label", `Player ${i + 1} team`);
      teamInput.min = "0";
      teamInput.max = "7";
      teamInput.value = String(player.team);
      teamInput.title = "Team";
      teamInput.disabled = current.lockDiplomacy ?? false;
      teamInput.addEventListener("change", () => (player.team = Number(teamInput.value) || 0));
      const colorInput = document.createElement("input");
      colorInput.type = "number";
      colorInput.name = `player-${i}-colour`;
      colorInput.setAttribute("aria-label", `Player ${i + 1} colour`);
      colorInput.min = "0";
      colorInput.max = "7";
      colorInput.value = String(player.color);
      colorInput.title = "Colour";
      colorInput.addEventListener("change", () => (player.color = Number(colorInput.value) || 0));
      const humanSelect = document.createElement("select");
      humanSelect.name = `player-${i}-type`;
      humanSelect.setAttribute("aria-label", `Player ${i + 1} type`);
      humanSelect.innerHTML = '<option value="human">Human</option><option value="computer">Computer</option>';
      humanSelect.value = player.isComputer ? "computer" : "human";
      humanSelect.addEventListener("change", () => (player.isComputer = humanSelect.value === "computer"));
      const diffSelect = document.createElement("select");
      diffSelect.name = `player-${i}-difficulty`;
      diffSelect.setAttribute("aria-label", `Player ${i + 1} difficulty`);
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
      remove.setAttribute("aria-label", `Remove player ${i + 1}`);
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

  /** Which numeric/text fields each condition and action type needs. */
  const COND_LABELS: Record<string, readonly string[]> = {
    timer: ["Seconds", "", "", ""],
    unitKilled: ["Count", "Owner (-1 any)", "", ""],
    buildingDestroyed: ["Count", "Owner (-1 any)", "", ""],
    unitEntersArea: ["X", "Z", "Radius", "Owner (-1 any)"],
  };
  const ACTION_LABELS: Record<string, { nums: readonly string[]; text: string; text2: string }> = {
    dialogue: { nums: ["", "", "", ""], text: "Line", text2: "Speaker" },
    chat: { nums: ["", "", "", ""], text: "Message", text2: "" },
    setObjective: { nums: ["", "", "", ""], text: "Objective", text2: "" },
    spawnUnit: { nums: ["Owner", "X", "Z", ""], text: "", text2: "Unit def id" },
    giveResources: { nums: ["Owner", "Food", "Wood", "Gold"], text: "", text2: "" },
    moveCamera: { nums: ["X", "Z", "", ""], text: "", text2: "" },
    cameraTrack: { nums: ["", "", "", ""], text: "Points x,z;x,z", text2: "" },
    playerSwitch: { nums: ["From owner", "To owner", "", ""], text: "", text2: "Unit def id" },
    transformUnit: { nums: ["Owner (-1 any)", "", "", ""], text: "To def id", text2: "From def id" },
    winPlayer: { nums: ["Owner", "", "", ""], text: "", text2: "" },
    losePlayer: { nums: ["Owner", "", "", ""], text: "", text2: "" },
  };

  function refreshTrigLabels(): void {
    const condLabels = COND_LABELS[trigCond.value] ?? [];
    const actLabels = ACTION_LABELS[trigAction.value] ?? { nums: [], text: "", text2: "" };
    const nums = trigNums.map((_, i) => condLabels[i] || actLabels.nums[i] || "");
    nums.forEach((label, i) => {
      trigNumLabels[i]!.textContent = label || `Value ${i + 1}`;
      trigNumRows[i]!.classList.toggle("hidden", label === "");
    });
    trigTextLabel.textContent = actLabels.text || "Text";
    trigTextRow.classList.toggle("hidden", actLabels.text === "");
    trigText2Label.textContent = actLabels.text2 === "Unit def id" ? "Unit def id" : actLabels.text2 || "Speaker / killed def";
    trigText2Row.classList.toggle("hidden", actLabels.text2 === "");
  }

  function optNum(input: HTMLInputElement): number | undefined {
    const value = input.value.trim();
    if (value === "") return undefined;
    const num = Number(value);
    return Number.isFinite(num) ? num : undefined;
  }

  function buildTriggerFromForm(): TriggerDef {
    const [n1, n2, n3, n4] = trigNums.map(optNum);
    const text = trigText.value.trim();
    const text2 = trigText2.value.trim();
    let condition: TriggerCondition;
    switch (trigCond.value) {
      case "unitKilled":
        condition = {
          type: "unitKilled",
          count: n1 ?? 1,
          ...(text2 ? { defId: text2 } : {}),
          ...(n2 !== undefined && n2 >= 0 ? { owner: n2 } : {}),
        };
        break;
      case "buildingDestroyed":
        condition = { type: "buildingDestroyed", count: n1 ?? 1, ...(n2 !== undefined && n2 >= 0 ? { owner: n2 } : {}) };
        break;
      case "unitEntersArea":
        condition = {
          type: "unitEntersArea",
          x: n1 ?? 0,
          z: n2 ?? 0,
          radius: n3 ?? 5,
          ...(n4 !== undefined && n4 >= 0 ? { owner: n4 } : {}),
          ...(text2 ? { defId: text2 } : {}),
        };
        break;
      default:
        condition = { type: "timer", afterSeconds: n1 ?? 30 };
    }
    let action: TriggerAction;
    switch (trigAction.value) {
      case "chat":
        action = { type: "chat", text: text || "A raven brings tidings…" };
        break;
      case "setObjective":
        action = { type: "setObjective", text: text || "Complete the objective." };
        break;
      case "spawnUnit":
        action = { type: "spawnUnit", defId: text2 || "greek-hoplite", owner: n1 ?? 1, x: n2 ?? 0, z: n3 ?? 0 };
        break;
      case "giveResources":
        action = { type: "giveResources", owner: n1 ?? 0, food: n2, wood: n3, gold: n4 };
        break;
      case "moveCamera":
        action = { type: "moveCamera", x: n1 ?? 0, z: n2 ?? 0 };
        break;
      case "cameraTrack": {
        const points = text
          .split(";")
          .map((part) => part.split(",").map((v) => Number(v.trim())))
          .filter((p) => p.length === 2 && p.every(Number.isFinite))
          .map(([x, z]) => ({ x: x!, z: z! }));
        action = { type: "cameraTrack", points: points.length > 0 ? points : [{ x: n1 ?? 0, z: n2 ?? 0 }] };
        break;
      }
      case "playerSwitch":
        action = {
          type: "playerSwitch",
          fromOwner: n1 ?? 1,
          toOwner: n2 ?? 0,
          ...(text2 ? { defId: text2 } : {}),
        };
        break;
      case "transformUnit":
        action = {
          type: "transformUnit",
          fromDefId: text2 || "greek-jason",
          toDefId: text || "greek-ajax",
          ...(n1 !== undefined && n1 >= 0 ? { owner: n1 } : {}),
        };
        break;
      case "winPlayer":
        action = { type: "winPlayer", owner: n1 ?? 0 };
        break;
      case "losePlayer":
        action = { type: "losePlayer", owner: n1 ?? 0 };
        break;
      default:
        action = { type: "dialogue", speaker: text2 || "Bromios", text: text || "…" };
    }
    return { id: `trig-${Date.now()}`, once: trigOnce.checked, condition, actions: [action] };
  }

  function describeTrigger(trigger: TriggerDef): string {
    const c = trigger.condition;
    const cond =
      c.type === "timer"
        ? `after ${c.afterSeconds}s`
        : c.type === "unitKilled"
          ? `${c.count ?? 1} kill(s)${c.defId ? ` of ${c.defId}` : ""}`
          : c.type === "buildingDestroyed"
            ? `${c.count ?? 1} building(s) destroyed`
            : `enters (${c.x.toFixed(0)},${c.z.toFixed(0)}) r${c.radius}`;
    const a = trigger.actions[0];
    const act = a
      ? a.type === "dialogue"
        ? `dialogue: ${a.speaker}`
        : a.type === "spawnUnit"
          ? `spawn ${a.defId}`
          : a.type
      : "nothing";
    return `${cond} → ${act}${trigger.once ? "" : " (repeats)"}`;
  }

  function renderTriggers(): void {
    trigList.textContent = "";
    const triggers = current.triggers ?? [];
    if (triggers.length === 0) {
      const empty = document.createElement("p");
      empty.className = "hint";
      empty.textContent = "No triggers yet.";
      trigList.appendChild(empty);
      return;
    }
    triggers.forEach((trigger, index) => {
      const row = document.createElement("div");
      row.className = "ed-scenario-row";
      const label = document.createElement("span");
      label.className = "save-name";
      label.textContent = describeTrigger(trigger);
      const del = document.createElement("button");
      del.type = "button";
      del.className = "pc-button small";
      del.textContent = "Delete";
      del.setAttribute("aria-label", `Delete trigger ${index + 1}`);
      del.addEventListener("click", () => {
        current.triggers?.splice(index, 1);
        renderTriggers();
      });
      row.appendChild(label);
      row.appendChild(del);
      trigList.appendChild(row);
    });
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
    lockDiplomacyInput.checked = current.lockDiplomacy ?? false;
    for (const input of Array.from(victoriesDiv.querySelectorAll<HTMLInputElement>("input"))) {
      input.checked = current.victories.includes(input.value as never);
    }
    renderPlayers();
    renderPalette();
    renderTriggers();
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
    current.lockDiplomacy = lockDiplomacyInput.checked;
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
  lockDiplomacyInput.addEventListener("change", () => {
    readInputs();
    renderPlayers();
  });
  victoriesDiv.addEventListener("change", readInputs);
  ownerSelect.addEventListener("change", renderPalette);
  trigCond.addEventListener("change", refreshTrigLabels);
  trigAction.addEventListener("change", refreshTrigLabels);
  trigAdd.addEventListener("click", () => {
    readInputs();
    current.triggers = [...(current.triggers ?? []), buildTriggerFromForm()];
    trigText.value = "";
    trigText2.value = "";
    renderTriggers();
  });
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
