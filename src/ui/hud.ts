/**
 * The interface elements shown over the 3D picture: loading screen, title screen,
 * the top bar with resources, the command panel, the selection panel, the settings
 * panel with volume sliders, and the chat box.
 */

/** One button in the command panel at the bottom right. */
export interface CommandButton {
  id: string;
  label: string;
  /** A second line, for example the cost, or why the button is greyed out. */
  sub?: string;
  enabled: boolean;
  /** Shift-clicking a training button queues five at once, as in the original game. */
  onClick: (shift: boolean) => void;
}

/** One button currently in the command panel, kept so a redraw can reuse it. */
interface CommandButtonSlot {
  id: string;
  el: HTMLButtonElement;
  label: HTMLElement;
  sub: HTMLElement | null;
  /** The command this element runs right now, replaced on every redraw. */
  command: CommandButton;
}

export interface TopBarState {
  food: number;
  wood: number;
  gold: number;
  favor: number;
  pop: number;
  popCap: number;
  age: string;
}

export interface Hud {
  setProgress(fraction: number, label: string): void;
  showLoading(): void;
  hideLoading(): void;
  showTitle(): void;
  hideTitle(): void;
  showGame(): void;
  hideGame(): void;
  showError(message: string): void;
  setFrameRate(fps: number, slowestFrameMs: number): void;
  setMusicEnabled(enabled: boolean): void;
  /** Updates the resources and population display (only writes when values change). */
  setTopBar(state: TopBarState): void;
  /** Rebuilds the command panel buttons. */
  renderCommandPanel(buttons: readonly CommandButton[]): void;
  /** Shows what is selected, or hides the panel when nothing is selected. */
  setSelectionPanel(lines: readonly string[] | null): void;
  /** Shows the production queue of the selected building, with an optional 0-1 progress bar. */
  setQueueInfo(text: string | null, progress?: number): void;
  /** Shows the drag-selection rectangle between two screen points. */
  showSelectBox(x0: number, y0: number, x1: number, y1: number): void;
  hideSelectBox(): void;
  /** Flashes a red edge around the screen when the player's own is hit. */
  pulseUnderAttack(): void;
  /** Opens the chat box and focuses it. */
  openChat(): void;
  closeChat(): void;
  get isChatOpen(): boolean;
  /** Adds a line to the chat log. Kind "system" is shown dimmer. */
  addChatMessage(text: string, kind?: "player" | "system"): void;
  /** Empties the chat log (a new match starts with a clean log). */
  clearChat(): void;
  /** Shows the full-screen minor-god choice; onPick receives the chosen god id. */
  showGodChoice(
    title: string,
    options: readonly { id: string; name: string; description: string; power: string }[],
    onPick: (godId: string) => void,
  ): void;
  hideGodChoice(): void;
  /** Shows the victory or defeat screen. */
  showEnd(win: boolean, message: string, onContinue: () => void): void;
  /** Hides the end screen (keep watching the map). */
  hideEnd(): void;
  /** Shows the god-power buttons in the top bar. */
  renderPowerBar(powers: readonly { id: string; name: string; available: boolean; targeting: boolean; instant: boolean }[], onClick: (powerId: string) => void): void;
  /** Shows Pandora's Box: the powers on offer, what to do, and the callbacks. */
  showPandoraBox(
    candidates: readonly { id: string; name: string; description: string; targeting: boolean }[],
    hint: string,
    onPick: (powerId: string) => void,
    onClose: () => void,
  ): void;
  hidePandoraBox(): void;
  /** Called when the player enters the world from the title screen. */
  onEnter: (() => void) | null;
  /** Called when the player turns the music on or off. */
  onToggleMusic: (() => void) | null;
  /** Called when the player sends a chat message (cheat codes included). */
  onChatSubmit: ((text: string) => void) | null;
  /** Called when a volume slider moves, with music and sound volumes from 0 to 1. */
  onVolumeChange: ((music: number, sound: number) => void) | null;

  // ---- Pause menu, score, help, hotkeys, saves (milestone 7) ----
  showPause(cheatsAllowed: boolean, quality: string): void;
  hidePause(): void;
  get isPauseOpen(): boolean;
  onResume: (() => void) | null;
  onOpenPause: (() => void) | null;
  onSaveGame: (() => void) | null;
  onLoadGame: (() => void) | null;
  onOpenHelp: (() => void) | null;
  onOpenHotkeys: (() => void) | null;
  onQuitToTitle: (() => void) | null;
  onEndQuit: (() => void) | null;
  onQualityChange: ((level: string) => void) | null;
  onCheatsToggle: ((allowed: boolean) => void) | null;

  showScore(rows: (readonly (string | number)[])[], objectives: readonly string[]): void;
  hideScore(): void;
  get isScoreOpen(): boolean;
  onCloseScore: (() => void) | null;

  showHelp(): void;
  hideHelp(): void;
  get isHelpOpen(): boolean;
  onCloseHelp: (() => void) | null;

  showHotkeys(rows: readonly { action: string; label: string; key: string }[]): void;
  hideHotkeys(): void;
  get isHotkeysOpen(): boolean;
  onCloseHotkeys: (() => void) | null;
  onHotkeyChange: ((action: string, key: string) => void) | null;

  showSaveLoad(mode: "save" | "load", saves: readonly { id: string; name: string; date: string; hasReplay?: boolean }[]): void;
  hideSaveLoad(): void;
  get isSaveLoadOpen(): boolean;
  onSaveNamed: ((name: string) => void) | null;
  onLoadPicked: ((id: string) => void) | null;
  onWatchReplay: ((id: string) => void) | null;
  onDeleteSave: ((id: string) => void) | null;
  onCloseSaveLoad: (() => void) | null;

  onIdleWorker: (() => void) | null;
  onIdleSoldier: (() => void) | null;
  setQuality(level: string): void;
  setCheatsAllowed(allowed: boolean): void;
}

const AGE_NAMES: Record<string, string> = {
  archaic: "Archaic Age",
  classical: "Classical Age",
  heroic: "Heroic Age",
  mythic: "Mythic Age",
};

export function ageName(age: string): string {
  return AGE_NAMES[age] ?? age;
}

export function createHud(): Hud {
  const loading = element("loading-screen");
  const title = element("title-screen");
  const hud = element("hud");
  const error = element("error-screen");
  const progressBar = element("progress-bar");
  const progressLabel = element("progress-label");
  const errorMessage = element("error-message");
  const fps = element("fps");
  const enterButton = element<HTMLButtonElement>("btn-enter");
  const musicButton = element<HTMLButtonElement>("btn-music");
  const settingsButton = element<HTMLButtonElement>("btn-settings");
  const settingsPanel = element("settings-panel");
  const volMusic = element<HTMLInputElement>("vol-music");
  const volSound = element<HTMLInputElement>("vol-sound");
  const resFood = element("res-food");
  const resWood = element("res-wood");
  const resGold = element("res-gold");
  const resFavor = element("res-favor");
  const resPop = element("res-pop");
  const resAge = element("res-age");
  const selectionPanel = element("selection-panel");
  const commandPanel = element("command-panel");
  const queueInfo = element("queue-info");
  const selectBox = element("select-box");
  const underAttack = element("under-attack");
  const chatLog = element("chat-log");
  const chatForm = element<HTMLFormElement>("chat-form");
  const chatInput = element<HTMLInputElement>("chat-input");
  const godChoice = element("god-choice");
  const godChoiceTitle = element("god-choice-title");
  const godChoiceOptions = element("god-choice-options");
  const pandoraBox = element("pandora-box");
  const pandoraHint = element("pandora-hint");
  const pandoraOptions = element("pandora-options");
  const btnPandoraClose = element<HTMLButtonElement>("btn-pandora-close");
  const powerBar = element("power-bar");
  const endScreen = element("end-screen");
  const endTitle = element("end-title");
  const endMessage = element("end-message");
  const btnContinue = element<HTMLButtonElement>("btn-continue");
  const btnEndQuit = element<HTMLButtonElement>("btn-end-quit");
  const pauseMenu = element("pause-menu");
  const btnPause = element<HTMLButtonElement>("btn-pause");
  const btnResume = element<HTMLButtonElement>("btn-resume");
  const btnPauseSave = element<HTMLButtonElement>("btn-pause-save");
  const btnPauseLoad = element<HTMLButtonElement>("btn-pause-load");
  const btnPauseHelp = element<HTMLButtonElement>("btn-pause-help");
  const btnPauseHotkeys = element<HTMLButtonElement>("btn-pause-hotkeys");
  const btnPauseQuit = element<HTMLButtonElement>("btn-pause-quit");
  const chkCheats = element<HTMLInputElement>("chk-cheats");
  const selQualityPause = element<HTMLSelectElement>("sel-quality-pause");
  const selQuality = element<HTMLSelectElement>("sel-quality");
  const btnHotkeys = element<HTMLButtonElement>("btn-hotkeys");
  const btnHelp = element<HTMLButtonElement>("btn-help");
  const scoreScreen = element("score-screen");
  const scoreRows = element("score-rows");
  const objectivesList = element("objectives-list");
  const btnCloseScore = element<HTMLButtonElement>("btn-close-score");
  const helpScreen = element("help-screen");
  const btnCloseHelp = element<HTMLButtonElement>("btn-close-help");
  const hotkeysScreen = element("hotkeys-screen");
  const hotkeyRows = element("hotkey-rows");
  const btnCloseHotkeys = element<HTMLButtonElement>("btn-close-hotkeys");
  const saveLoadScreen = element("save-load-screen");
  const saveLoadTitle = element("save-load-title");
  const saveList = element("save-list");
  const saveName = element<HTMLInputElement>("save-name");
  const btnDoSave = element<HTMLButtonElement>("btn-do-save");
  const btnCloseSaveLoad = element<HTMLButtonElement>("btn-close-save-load");
  const btnIdleWorker = element<HTMLButtonElement>("btn-idle-worker");
  const btnIdleSoldier = element<HTMLButtonElement>("btn-idle-soldier");

  let chatOpen = false;
  let pauseOpen = false;
  let scoreOpen = false;
  let helpOpen = false;
  let hotkeysOpen = false;
  let saveLoadOpen = false;
  let lastTopBar = "";
  let commandButtons: CommandButtonSlot[] = [];

  const api: Hud = {
    onEnter: null,
    onToggleMusic: null,
    onChatSubmit: null,
    onVolumeChange: null,

    setProgress(fraction, label) {
      // Reporting progress also brings the loading screen up, so starting a
      // match never looks like the menu button did nothing.
      loading.classList.remove("hidden");
      progressBar.style.width = `${Math.round(fraction * 100)}%`;
      progressLabel.textContent = label;
    },

    showLoading() {
      loading.classList.remove("hidden");
    },

    hideLoading() {
      loading.classList.add("hidden");
    },

    showTitle() {
      pandoraBox.classList.add("hidden");
      title.classList.remove("hidden");
      // The settings dropdown is a per-match panel; do not leave it open
      // behind the title screen to reappear at the next match.
      settingsPanel.classList.add("hidden");
      if (settingsPanel.contains(document.activeElement)) {
        (document.activeElement as HTMLElement).blur();
      }
    },

    hideTitle() {
      title.classList.add("hidden");
    },

    showGame() {
      hud.classList.remove("hidden");
    },

    hideGame() {
      hud.classList.add("hidden");
    },

    showError(message) {
      loading.classList.add("hidden");
      title.classList.add("hidden");
      error.classList.remove("hidden");
      errorMessage.textContent = message;
    },

    setFrameRate(framesPerSecond, slowestFrameMs) {
      fps.textContent = `${Math.round(framesPerSecond)} fps, slowest frame ${slowestFrameMs.toFixed(1)} ms`;
    },

    setMusicEnabled(enabled) {
      musicButton.textContent = `Music: ${enabled ? "on" : "off"}`;
      musicButton.setAttribute("aria-pressed", String(enabled));
    },

    setTopBar(state) {
      // Avoid touching the DOM when nothing changed.
      const key = `${state.food}|${state.wood}|${state.gold}|${state.favor}|${state.pop}|${state.popCap}|${state.age}`;
      if (key === lastTopBar) return;
      lastTopBar = key;
      resFood.textContent = String(Math.floor(state.food));
      resWood.textContent = String(Math.floor(state.wood));
      resGold.textContent = String(Math.floor(state.gold));
      resFavor.textContent = String(Math.floor(state.favor));
      resPop.textContent = `${state.pop}/${state.popCap}`;
      resAge.textContent = ageName(state.age);
    },

    renderCommandPanel(buttons) {
      if (buttons.length === 0) {
        commandButtons = [];
        commandPanel.textContent = "";
        commandPanel.classList.add("hidden");
        return;
      }
      commandPanel.classList.remove("hidden");
      // The panel is redrawn whenever the player's resources change, so most
      // redraws show the same commands. Those update the elements in place:
      // replacing a button under the pointer would swallow the click.
      const unchanged =
        buttons.length === commandButtons.length && buttons.every((button, i) => button.id === commandButtons[i]!.id);
      if (!unchanged) {
        commandPanel.textContent = "";
        commandButtons = buttons.map((command) => {
          const el = document.createElement("button");
          el.type = "button";
          el.className = "pc-button cmd-button";
          const label = document.createElement("span");
          label.className = "cmd-label";
          el.appendChild(label);
          const slot: CommandButtonSlot = { id: command.id, el, label, sub: null, command };
          el.addEventListener("click", (event) => {
            if (slot.command.enabled) slot.command.onClick(event.shiftKey);
          });
          commandPanel.appendChild(el);
          return slot;
        });
      }
      buttons.forEach((command, i) => {
        const slot = commandButtons[i]!;
        slot.command = command;
        slot.el.disabled = !command.enabled;
        if (slot.label.textContent !== command.label) slot.label.textContent = command.label;
        if (command.sub !== undefined && command.sub !== "") {
          if (!slot.sub) {
            slot.sub = document.createElement("span");
            slot.sub.className = "cmd-sub";
            slot.el.appendChild(slot.sub);
          }
          if (slot.sub.textContent !== command.sub) slot.sub.textContent = command.sub;
        } else if (slot.sub) {
          slot.sub.remove();
          slot.sub = null;
        }
      });
    },

    setSelectionPanel(lines) {
      selectionPanel.textContent = "";
      if (!lines || lines.length === 0) {
        selectionPanel.classList.add("hidden");
        return;
      }
      selectionPanel.classList.remove("hidden");
      lines.forEach((line, i) => {
        const div = document.createElement("div");
        div.className = i === 0 ? "sel-title" : "sel-line";
        div.textContent = line;
        selectionPanel.appendChild(div);
      });
    },

    setQueueInfo(text, progress) {
      if (text === null) {
        queueInfo.classList.add("hidden");
        queueInfo.textContent = "";
        return;
      }
      queueInfo.classList.remove("hidden");
      queueInfo.textContent = text;
      if (progress !== undefined) {
        const bar = document.createElement("div");
        bar.className = "queue-bar";
        const fill = document.createElement("div");
        fill.className = "queue-bar-fill";
        fill.style.width = `${Math.round(Math.max(0, Math.min(1, progress)) * 100)}%`;
        bar.appendChild(fill);
        queueInfo.appendChild(bar);
      }
    },

    showSelectBox(x0, y0, x1, y1) {
      selectBox.classList.remove("hidden");
      const left = Math.min(x0, x1);
      const top = Math.min(y0, y1);
      selectBox.style.left = `${left}px`;
      selectBox.style.top = `${top}px`;
      selectBox.style.width = `${Math.abs(x1 - x0)}px`;
      selectBox.style.height = `${Math.abs(y1 - y0)}px`;
    },

    hideSelectBox() {
      selectBox.classList.add("hidden");
    },

    pulseUnderAttack() {
      // Restart the animation even when blows land in quick succession.
      underAttack.classList.remove("flash");
      void underAttack.offsetWidth;
      underAttack.classList.add("flash");
    },

    openChat() {
      chatOpen = true;
      chatForm.classList.remove("hidden");
      chatInput.value = "";
      chatInput.focus();
    },

    closeChat() {
      chatOpen = false;
      chatForm.classList.add("hidden");
      chatInput.blur();
    },

    get isChatOpen() {
      return chatOpen;
    },

    showGodChoice(title, options, onPick) {
      godChoiceTitle.textContent = title;
      godChoiceOptions.textContent = "";
      for (const option of options) {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "god-card";
        const name = document.createElement("span");
        name.className = "god-name";
        name.textContent = option.name;
        const desc = document.createElement("span");
        desc.className = "god-desc";
        desc.textContent = option.description;
        const power = document.createElement("span");
        power.className = "god-power";
        power.textContent = `God power: ${option.power}`;
        card.appendChild(name);
        card.appendChild(desc);
        card.appendChild(power);
        card.addEventListener("click", () => {
          api.hideGodChoice();
          onPick(option.id);
        });
        godChoiceOptions.appendChild(card);
      }
      godChoice.classList.remove("hidden");
    },

    hideGodChoice() {
      godChoice.classList.add("hidden");
    },

    showEnd(win, message, onContinue) {
      endTitle.textContent = win ? "Victory" : "Defeat";
      endMessage.textContent = message;
      endScreen.classList.remove("hidden");
      btnContinue.onclick = () => onContinue();
    },

    hideEnd() {
      endScreen.classList.add("hidden");
    },

    renderPowerBar(powers, onClick) {
      powerBar.textContent = "";
      // Exactly four slots, as in the original: major god, then a minor-god
      // power for each age. Empty slots stay visible so the bar's shape is
      // stable and remaining powers are easy to see at a glance.
      for (let slot = 0; slot < 4; slot++) {
        const power = powers[slot];
        if (!power) {
          const empty = document.createElement("span");
          empty.className = "power-slot empty";
          empty.title = "Advance an age to earn a god power for this slot";
          empty.textContent = "·";
          powerBar.appendChild(empty);
          continue;
        }
        const el = document.createElement("button");
        el.type = "button";
        el.className = "power-button power-slot";
        el.textContent = power.name;
        el.disabled = !power.available;
        el.title = power.available
          ? power.instant
            ? "Click to cast now"
            : "Click, then click a target"
          : "Already used — DIVINE INTERVENTION restores it (cheats on)";
        if (power.targeting) el.classList.add("targeting");
        el.addEventListener("click", () => onClick(power.id));
        powerBar.appendChild(el);
      }
    },

    showPandoraBox(candidates, hint, onPick, onClose) {
      pandoraHint.textContent = hint;
      pandoraOptions.textContent = "";
      for (const candidate of candidates) {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "god-card pandora-card";
        const name = document.createElement("span");
        name.className = "god-name";
        name.textContent = candidate.name;
        const desc = document.createElement("span");
        desc.className = "god-power";
        desc.textContent = candidate.description;
        const kind = document.createElement("span");
        kind.className = "god-power";
        kind.textContent = candidate.targeting ? "Targeted — click, then click the world." : "Instant — click to cast.";
        card.appendChild(name);
        card.appendChild(desc);
        card.appendChild(kind);
        card.addEventListener("click", () => onPick(candidate.id));
        pandoraOptions.appendChild(card);
      }
      btnPandoraClose.onclick = () => onClose();
      pandoraBox.classList.remove("hidden");
    },

    hidePandoraBox() {
      pandoraBox.classList.add("hidden");
    },

    addChatMessage(text, kind = "player") {
      const line = document.createElement("div");
      line.className = `chat-line chat-${kind}`;
      line.textContent = text;
      chatLog.appendChild(line);
      // Keep only the last lines so the log does not grow forever.
      while (chatLog.childNodes.length > 8) chatLog.removeChild(chatLog.firstChild!);
      chatLog.scrollTop = chatLog.scrollHeight;
    },

    clearChat() {
      chatLog.textContent = "";
    },

    // ---- Pause menu ----
    onResume: null,
    onOpenPause: null,
    onSaveGame: null,
    onLoadGame: null,
    onOpenHelp: null,
    onOpenHotkeys: null,
    onQuitToTitle: null,
    onEndQuit: null,
    onQualityChange: null,
    onCheatsToggle: null,

    showPause(cheatsAllowed, quality) {
      pauseOpen = true;
      // Cheats are always on, in every mode; the checkbox only ever shows that.
      void cheatsAllowed;
      chkCheats.checked = true;
      selQualityPause.value = quality;
      selQuality.value = quality;
      pauseMenu.classList.remove("hidden");
    },

    hidePause() {
      pauseOpen = false;
      pauseMenu.classList.add("hidden");
      // A control left focused inside the hidden menu would keep eating
      // keyboard input during play (a focused select jumps options on
      // letter keys). Hand focus back to the body with the panel.
      if (document.activeElement === selQualityPause || document.activeElement === chkCheats) {
        (document.activeElement as HTMLElement).blur();
      }
    },

    get isPauseOpen() {
      return pauseOpen;
    },

    // ---- Score screen ----
    onCloseScore: null,

    showScore(rows, objectives) {
      scoreOpen = true;
      scoreRows.textContent = "";
      for (const row of rows) {
        const tr = document.createElement("tr");
        for (const cell of row) {
          const td = document.createElement("td");
          td.textContent = String(cell);
          tr.appendChild(td);
        }
        scoreRows.appendChild(tr);
      }
      objectivesList.textContent = "";
      for (const line of objectives) {
        const li = document.createElement("li");
        li.textContent = line;
        objectivesList.appendChild(li);
      }
      scoreScreen.classList.remove("hidden");
    },

    hideScore() {
      scoreOpen = false;
      scoreScreen.classList.add("hidden");
    },

    get isScoreOpen() {
      return scoreOpen;
    },

    // ---- Help ----
    onCloseHelp: null,
    onCloseHotkeys: null,

    showHelp() {
      helpOpen = true;
      helpScreen.classList.remove("hidden");
    },

    hideHelp() {
      helpOpen = false;
      helpScreen.classList.add("hidden");
    },

    get isHelpOpen() {
      return helpOpen;
    },

    // ---- Hotkeys ----
    onHotkeyChange: null,

    showHotkeys(rows) {
      hotkeysOpen = true;
      hotkeyRows.textContent = "";
      for (const row of rows) {
        const line = document.createElement("div");
        line.className = "hotkey-row";
        const label = document.createElement("span");
        label.textContent = row.label;
        const key = document.createElement("button");
        key.type = "button";
        key.className = "hotkey-key";
        key.textContent = row.key;
        key.title = "Click, then press the new key";
        key.addEventListener("click", () => {
          key.classList.add("listening");
          key.textContent = "press a key...";
          const onKey = (event: KeyboardEvent) => {
            event.preventDefault();
            event.stopPropagation();
            window.removeEventListener("keydown", onKey, true);
            key.classList.remove("listening");
            const newKey = event.key.length === 1 ? event.key : event.key;
            key.textContent = newKey;
            api.onHotkeyChange?.(row.action, newKey);
          };
          window.addEventListener("keydown", onKey, true);
        });
        line.appendChild(label);
        line.appendChild(key);
        hotkeyRows.appendChild(line);
      }
      hotkeysScreen.classList.remove("hidden");
    },

    hideHotkeys() {
      hotkeysOpen = false;
      hotkeysScreen.classList.add("hidden");
    },

    get isHotkeysOpen() {
      return hotkeysOpen;
    },

    // ---- Save / load ----
    onSaveNamed: null,
    onLoadPicked: null,
    onWatchReplay: null,
    onDeleteSave: null,
    onCloseSaveLoad: null,

    showSaveLoad(mode, saves) {
      saveLoadOpen = true;
      saveLoadTitle.textContent = mode === "save" ? "Save game" : "Load game";
      btnDoSave.classList.toggle("hidden", mode !== "save");
      saveName.classList.toggle("hidden", mode !== "save");
      saveList.textContent = "";
      if (saves.length === 0) {
        const empty = document.createElement("div");
        empty.className = "hint";
        empty.textContent = "No saved games yet.";
        saveList.appendChild(empty);
      }
      for (const save of saves) {
        const row = document.createElement("div");
        row.className = "save-row";
        const name = document.createElement("span");
        name.className = "save-name";
        name.textContent = save.name;
        const date = document.createElement("span");
        date.className = "save-date";
        date.textContent = save.date;
        row.appendChild(name);
        row.appendChild(date);
        if (mode === "load") {
          const load = document.createElement("button");
          load.type = "button";
          load.className = "pc-button small";
          load.textContent = "Load";
          load.addEventListener("click", () => api.onLoadPicked?.(save.id));
          row.appendChild(load);
          if (save.hasReplay) {
            const watch = document.createElement("button");
            watch.type = "button";
            watch.className = "pc-button small";
            watch.textContent = "Watch replay";
            watch.addEventListener("click", () => api.onWatchReplay?.(save.id));
            row.appendChild(watch);
          }
        }
        const del = document.createElement("button");
        del.type = "button";
        del.className = "pc-button small";
        del.textContent = "Delete";
        del.addEventListener("click", () => api.onDeleteSave?.(save.id));
        row.appendChild(del);
        saveList.appendChild(row);
      }
      saveLoadScreen.classList.remove("hidden");
    },

    hideSaveLoad() {
      saveLoadOpen = false;
      saveLoadScreen.classList.add("hidden");
    },

    get isSaveLoadOpen() {
      return saveLoadOpen;
    },

    onIdleWorker: null,
    onIdleSoldier: null,

    setQuality(level) {
      selQuality.value = level;
      selQualityPause.value = level;
    },

    setCheatsAllowed(allowed) {
      // Cheats can never be turned off; the checkbox always shows on.
      void allowed;
      chkCheats.checked = true;
    },
  };

  enterButton.addEventListener("click", () => api.onEnter?.());
  musicButton.addEventListener("click", () => api.onToggleMusic?.());
  settingsButton.addEventListener("click", () => {
    settingsPanel.classList.toggle("hidden");
    if (settingsPanel.classList.contains("hidden") && settingsPanel.contains(document.activeElement)) {
      (document.activeElement as HTMLElement).blur();
    }
  });

  // Pause menu and the other overlays.
  btnPause.addEventListener("click", () => api.onOpenPause?.());
  btnResume.addEventListener("click", () => api.onResume?.());
  btnPauseSave.addEventListener("click", () => api.onSaveGame?.());
  btnPauseLoad.addEventListener("click", () => api.onLoadGame?.());
  btnPauseHelp.addEventListener("click", () => api.onOpenHelp?.());
  btnPauseHotkeys.addEventListener("click", () => api.onOpenHotkeys?.());
  btnPauseQuit.addEventListener("click", () => api.onQuitToTitle?.());
  btnEndQuit.addEventListener("click", () => api.onEndQuit?.());
  btnCloseScore.addEventListener("click", () => api.onCloseScore?.());
  btnCloseHelp.addEventListener("click", () => api.onCloseHelp?.());
  btnCloseHotkeys.addEventListener("click", () => api.onCloseHotkeys?.());
  btnCloseSaveLoad.addEventListener("click", () => (api.onCloseSaveLoad ? api.onCloseSaveLoad() : api.hideSaveLoad()));
  btnHotkeys.addEventListener("click", () => api.onOpenHotkeys?.());
  btnHelp.addEventListener("click", () => api.onOpenHelp?.());
  btnIdleWorker.addEventListener("click", () => api.onIdleWorker?.());
  btnIdleSoldier.addEventListener("click", () => api.onIdleSoldier?.());
  chkCheats.addEventListener("change", () => api.onCheatsToggle?.(chkCheats.checked));
  const qualityChanged = () => api.onQualityChange?.(selQuality.value);
  selQuality.addEventListener("change", () => {
    selQualityPause.value = selQuality.value;
    qualityChanged();
    // Give the keyboard back to the game: a focused select would otherwise
    // jump options on the next letter key (h/l/m) and change the setting.
    selQuality.blur();
  });
  selQualityPause.addEventListener("change", () => {
    selQuality.value = selQualityPause.value;
    qualityChanged();
    selQualityPause.blur();
  });
  btnDoSave.addEventListener("click", () => {
    const name = saveName.value.trim();
    if (name.length > 0) api.onSaveNamed?.(name);
  });
  saveName.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      btnDoSave.click();
    }
  });

  // A button clicked with the mouse must not keep keyboard focus: pressing
  // Space during play would re-click it (House, Gather, Music, ...).
  // Keyboard-activated clicks have detail 0 and keep their focus.
  document.addEventListener("click", (event) => {
    if (event.detail === 0) return;
    const button = (event.target as HTMLElement | null)?.closest?.("button");
    if (button instanceof HTMLButtonElement) button.blur();
  });

  element<HTMLButtonElement>("btn-error-reload").addEventListener("click", () => window.location.reload());

  const volumes = (): void => {
    api.onVolumeChange?.(volMusic.valueAsNumber / 100, volSound.valueAsNumber / 100);
  };
  volMusic.addEventListener("input", volumes);
  volSound.addEventListener("input", volumes);

  // Restore saved volumes.
  const savedMusic = localStorage.getItem("pantheon-clash.vol-music");
  const savedSound = localStorage.getItem("pantheon-clash.vol-sound");
  if (savedMusic !== null) volMusic.value = savedMusic;
  if (savedSound !== null) volSound.value = savedSound;
  volMusic.addEventListener("change", () => {
    localStorage.setItem("pantheon-clash.vol-music", volMusic.value);
    volMusic.blur();
  });
  volSound.addEventListener("change", () => {
    localStorage.setItem("pantheon-clash.vol-sound", volSound.value);
    volSound.blur();
  });

  chatForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = chatInput.value.trim();
    if (text.length > 0) api.onChatSubmit?.(text);
    api.closeChat();
  });
  // Keys typed into the chat box must not steer the camera. Escape closes
  // the box (Enter submits it via the form).
  chatInput.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.key === "Escape") {
      event.preventDefault();
      api.closeChat();
    }
  });

  return api;
}

function element<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`The page is missing the element "${id}".`);
  return found as T;
}
