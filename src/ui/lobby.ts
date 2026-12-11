/**
 * The skirmish lobby: map, size, mode, victory conditions, speed, cheats, and
 * one row per player (culture, major god, colour, team, difficulty for the
 * computer). Reads and writes a GameSetup and hands it back on Start.
 */
import { allCultures, culture } from "../data/cultures";
import { allMaps, mapDef } from "../data/maps";
import { GAME_MODES, MAP_SIZES, VICTORY_OPTIONS, type GameMode, type GameSetup, type MapSize, type VictoryCondition } from "../data/setup";
import type { Difficulty } from "../ai/ai";
import { majorGodChoices } from "../data/gods";
import { PLAYER_COLORS } from "../render/UnitsView";

export interface LobbyResult {
  onStart: ((setup: GameSetup) => void) | null;
  onBack: (() => void) | null;
  show(current: GameSetup): void;
  hide(): void;
  get isOpen(): boolean;
}

const DIFFICULTIES: readonly Difficulty[] = ["easy", "moderate", "hard", "titan"];

export function createLobby(): LobbyResult {
  const screen = document.getElementById("lobby-screen")!;
  const mapSelect = document.getElementById("lobby-map") as HTMLSelectElement;
  const sizeSelect = document.getElementById("lobby-size") as HTMLSelectElement;
  const modeSelect = document.getElementById("lobby-mode") as HTMLSelectElement;
  const victoriesDiv = document.getElementById("lobby-victories")!;
  const timelimitInput = document.getElementById("lobby-timelimit") as HTMLInputElement;
  const playersDiv = document.getElementById("lobby-players")!;
  const speedSelect = document.getElementById("lobby-speed") as HTMLSelectElement;
  const cheatsInput = document.getElementById("lobby-cheats") as HTMLInputElement;
  const revealInput = document.getElementById("lobby-reveal") as HTMLInputElement;
  const mapDesc = document.getElementById("lobby-map-desc")!;
  const startButton = document.getElementById("btn-lobby-start") as HTMLButtonElement;
  const backButton = document.getElementById("btn-lobby-back") as HTMLButtonElement;

  let open = false;
  let current: GameSetup | null = null;

  // Fill the static selects once.
  for (const map of allMaps()) {
    const option = document.createElement("option");
    option.value = map.id;
    option.textContent = `${map.name} (${map.type})`;
    mapSelect.appendChild(option);
  }
  // Rebuild the size list from scratch: index.html already carries the
  // options, and appending another set used to duplicate Small/Large/Giant.
  sizeSelect.replaceChildren(
    ...MAP_SIZES.map((size) => {
      const option = document.createElement("option");
      option.value = size;
      option.textContent = size[0]!.toUpperCase() + size.slice(1);
      return option;
    }),
  );
  for (const mode of GAME_MODES) {
    const option = document.createElement("option");
    option.value = mode.id;
    option.textContent = `${mode.name} — ${mode.description}`;
    modeSelect.appendChild(option);
  }
  for (const victory of VICTORY_OPTIONS) {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.name = "victory";
    input.value = victory.id;
    input.checked = victory.id === "conquest";
    const span = document.createElement("span");
    span.textContent = `${victory.name} — ${victory.description}`;
    label.appendChild(input);
    label.appendChild(span);
    victoriesDiv.appendChild(label);
  }

  mapSelect.addEventListener("change", () => {
    mapDesc.textContent = mapDef(mapSelect.value).description;
  });

  /** Rebuilds the player rows from the current setup. */
  function renderPlayers(): void {
    if (!current) return;
    playersDiv.textContent = "";
    for (const player of current.players) {
      const row = document.createElement("div");
      row.className = "lobby-player-row";

      const colorDot = document.createElement("button");
      colorDot.type = "button";
      colorDot.className = "color-dot";
      colorDot.style.background = `#${PLAYER_COLORS[player.color % PLAYER_COLORS.length]!.getHexString()}`;
      colorDot.title = "Click to change colour";
      colorDot.setAttribute("aria-label", `Player ${player.slot + 1} colour`);
      colorDot.addEventListener("click", () => {
        player.color = (player.color + 1) % PLAYER_COLORS.length;
        // Avoid two players sharing a colour.
        while (current!.players.some((p) => p !== player && p.color === player.color)) {
          player.color = (player.color + 1) % PLAYER_COLORS.length;
        }
        colorDot.style.background = `#${PLAYER_COLORS[player.color % PLAYER_COLORS.length]!.getHexString()}`;
      });
      row.appendChild(colorDot);

      const nameInput = document.createElement("input");
      nameInput.type = "text";
      nameInput.name = `player-${player.slot}-name`;
      nameInput.setAttribute("aria-label", `Player ${player.slot + 1} name`);
      nameInput.value = player.name;
      nameInput.disabled = !player.isComputer && player.slot === 0 ? false : !player.isComputer;
      nameInput.addEventListener("change", () => {
        player.name = nameInput.value.trim() || player.name;
      });
      row.appendChild(nameInput);

      const cultureSelect = document.createElement("select");
      cultureSelect.name = `player-${player.slot}-culture`;
      cultureSelect.setAttribute("aria-label", `Player ${player.slot + 1} civilization`);
      for (const c of allCultures()) {
        const option = document.createElement("option");
        option.value = c.id;
        option.textContent = c.name;
        cultureSelect.appendChild(option);
      }
      cultureSelect.value = player.culture;
      cultureSelect.addEventListener("change", () => {
        player.culture = cultureSelect.value;
        // Reset the god to the first of the new culture.
        const gods = majorGodChoices(player.culture);
        player.majorGod = gods[0]?.id ?? player.majorGod;
        renderPlayers();
      });
      row.appendChild(cultureSelect);

      const godSelect = document.createElement("select");
      godSelect.name = `player-${player.slot}-god`;
      godSelect.setAttribute("aria-label", `Player ${player.slot + 1} major god`);
      for (const god of majorGodChoices(player.culture)) {
        const option = document.createElement("option");
        option.value = god.id;
        option.textContent = god.name;
        godSelect.appendChild(option);
      }
      godSelect.value = player.majorGod;
      godSelect.addEventListener("change", () => {
        player.majorGod = godSelect.value;
      });
      row.appendChild(godSelect);

      const teamInput = document.createElement("input");
      teamInput.type = "number";
      teamInput.name = `player-${player.slot}-team`;
      teamInput.setAttribute("aria-label", `Player ${player.slot + 1} team`);
      teamInput.min = "1";
      teamInput.max = "4";
      teamInput.value = String(player.team + 1);
      teamInput.title = "Team";
      teamInput.addEventListener("change", () => {
        player.team = Math.max(0, (Number(teamInput.value) || 1) - 1);
      });
      row.appendChild(teamInput);

      const typeSelect = document.createElement("select");
      typeSelect.name = `player-${player.slot}-type`;
      typeSelect.setAttribute("aria-label", `Player ${player.slot + 1} type`);
      const human = document.createElement("option");
      human.value = "human";
      human.textContent = "Human";
      const computer = document.createElement("option");
      computer.value = "computer";
      computer.textContent = "Computer";
      typeSelect.appendChild(human);
      typeSelect.appendChild(computer);
      typeSelect.value = player.isComputer ? "computer" : "human";
      if (player.slot === 0) typeSelect.disabled = true;
      typeSelect.addEventListener("change", () => {
        player.isComputer = typeSelect.value === "computer";
        renderPlayers();
      });
      row.appendChild(typeSelect);

      const diffSelect = document.createElement("select");
      diffSelect.name = `player-${player.slot}-difficulty`;
      diffSelect.setAttribute("aria-label", `Player ${player.slot + 1} difficulty`);
      for (const d of DIFFICULTIES) {
        const option = document.createElement("option");
        option.value = d;
        option.textContent = d[0]!.toUpperCase() + d.slice(1);
        diffSelect.appendChild(option);
      }
      diffSelect.value = player.difficulty;
      diffSelect.disabled = !player.isComputer;
      diffSelect.addEventListener("change", () => {
        player.difficulty = diffSelect.value as Difficulty;
      });
      row.appendChild(diffSelect);

      playersDiv.appendChild(row);
    }
  }

  startButton.addEventListener("click", () => {
    if (!current) return;
    current.mapId = mapSelect.value;
    current.size = sizeSelect.value as MapSize;
    current.mode = modeSelect.value as GameMode;
    current.victories = VICTORY_OPTIONS.map((v) => v.id).filter((id) => {
      const input = victoriesDiv.querySelector<HTMLInputElement>(`input[value="${id}"]`);
      return input?.checked ?? false;
    }) as VictoryCondition[];
    if (current.victories.length === 0) current.victories = ["conquest"];
    current.timeLimitMinutes = Math.max(5, Math.min(180, Number(timelimitInput.value) || 20));
    current.gameSpeed = Number(speedSelect.value) || 1;
    current.allowCheats = cheatsInput.checked;
    current.revealMap = revealInput.checked;
    result.onStart?.(current);
  });
  backButton.addEventListener("click", () => result.onBack?.());

  const result: LobbyResult = {
    onStart: null,
    onBack: null,
    show(setup) {
      open = true;
      current = setup;
      mapSelect.value = setup.mapId;
      mapDesc.textContent = mapDef(setup.mapId).description;
      sizeSelect.value = setup.size;
      modeSelect.value = setup.mode;
      for (const input of Array.from(victoriesDiv.querySelectorAll<HTMLInputElement>("input"))) {
        input.checked = setup.victories.includes(input.value as VictoryCondition);
      }
      timelimitInput.value = String(setup.timeLimitMinutes);
      speedSelect.value = String(setup.gameSpeed);
      cheatsInput.checked = setup.allowCheats;
      revealInput.checked = setup.revealMap;
      renderPlayers();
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

/** Convenience: the culture's description line for the lobby. */
export function cultureDescription(cultureId: string): string {
  return culture(cultureId).description;
}
