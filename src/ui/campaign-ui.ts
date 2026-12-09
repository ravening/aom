/**
 * The campaign screens: mission select (four acts, locked until earned), the
 * briefing card, the in-game dialogue box and the mission-end card.
 * main.ts wires the callbacks; this module only reads mission data.
 */
import { mapDef } from "../data/maps";
import { ACT_NAMES, MISSIONS, type Mission } from "../campaign/missions";

export interface CampaignUi {
  /** The player picked a mission in the briefing screen. */
  onStartMission: ((index: number) => void) | null;
  /** Back from the mission select: to the title screen. */
  onBackToTitle: (() => void) | null;
  /** Mission-end card: next mission / retry / back to select. */
  onNextMission: (() => void) | null;
  onRetry: (() => void) | null;
  onQuitToSelect: (() => void) | null;
  showSelect(progress: number): void;
  hideSelect(): void;
  showBriefing(index: number, progress: number): void;
  hideBriefing(): void;
  showLine(speaker: string, text: string, onNext: () => void): void;
  hideDialogue(): void;
  /** Plays closing cutscene lines: typed out, auto-advancing, then onDone. */
  showCutsceneLines(lines: readonly { speaker: string; text: string }[], onDone: () => void): void;
  /** Slides the cinematic letterbox bars in or out. */
  setCutscene(active: boolean): void;
  /** Updates the persistent in-game objectives panel (empty hides it). */
  setObjectives(lines: readonly string[]): void;
  showMissionEnd(won: boolean, mission: Mission, hasNext: boolean): void;
  hideMissionEnd(): void;
  hideAll(): void;
}

export function createCampaignUi(): CampaignUi {
  const selectScreen = document.getElementById("campaign-screen")!;
  const progressLabel = document.getElementById("campaign-progress")!;
  const actsDiv = document.getElementById("campaign-acts")!;
  const backButton = document.getElementById("btn-campaign-back") as HTMLButtonElement;

  const briefingScreen = document.getElementById("briefing-screen")!;
  const briefingTitle = document.getElementById("briefing-title")!;
  const briefingMap = document.getElementById("briefing-map")!;
  const briefingObjectives = document.getElementById("briefing-objectives")!;
  const briefingStart = document.getElementById("btn-briefing-start") as HTMLButtonElement;
  const briefingBack = document.getElementById("btn-briefing-back") as HTMLButtonElement;

  const dialogueBox = document.getElementById("dialogue-box")!;
  const dialogueSpeaker = document.getElementById("dialogue-speaker")!;
  const dialogueText = document.getElementById("dialogue-text")!;
  const dialogueNext = document.getElementById("btn-dialogue-next") as HTMLButtonElement;
  const letterboxTop = document.getElementById("letterbox-top");
  const letterboxBottom = document.getElementById("letterbox-bottom");
  const objectivesPanel = document.getElementById("campaign-objectives");
  const objectivesList = document.getElementById("campaign-objectives-list");

  const endScreen = document.getElementById("mission-end-screen")!;
  const endTitle = document.getElementById("mission-end-title")!;
  const endMessage = document.getElementById("mission-end-message")!;
  const endNext = document.getElementById("btn-mission-next") as HTMLButtonElement;
  const endRetry = document.getElementById("btn-mission-retry") as HTMLButtonElement;
  const endQuit = document.getElementById("btn-mission-quit") as HTMLButtonElement;

  let briefingIndex = -1;
  let nextLine: (() => void) | null = null;
  // Typewriter state for the line currently in the dialogue box.
  let typingTimer: ReturnType<typeof setInterval> | null = null;
  let autoTimer: ReturnType<typeof setTimeout> | null = null;
  let typingDone = true;
  let currentLineText = "";
  let currentAutoAdvance = false;

  function clearLineTimers(): void {
    if (typingTimer !== null) {
      clearInterval(typingTimer);
      typingTimer = null;
    }
    if (autoTimer !== null) {
      clearTimeout(autoTimer);
      autoTimer = null;
    }
  }

  /** Finishes the typewriter instantly (a click during typing completes the line). */
  function completeLineNow(): void {
    if (typingTimer !== null) {
      clearInterval(typingTimer);
      typingTimer = null;
    }
    dialogueText.textContent = currentLineText;
    typingDone = true;
    scheduleAutoAdvance();
  }

  /** Cutscene lines move on by themselves; briefing lines wait for the click. */
  function scheduleAutoAdvance(): void {
    if (!currentAutoAdvance || autoTimer !== null) return;
    autoTimer = setTimeout(() => {
      autoTimer = null;
      advanceLine();
    }, 1500);
  }

  function advanceLine(): void {
    clearLineTimers();
    const fn = nextLine;
    nextLine = null;
    fn?.();
  }

  /** Shows one line with a typewriter reveal; onAdvance fires on click/auto. */
  function playLine(speaker: string, text: string, autoAdvance: boolean, onAdvance: () => void): void {
    clearLineTimers();
    nextLine = onAdvance;
    currentLineText = text;
    currentAutoAdvance = autoAdvance;
    dialogueSpeaker.textContent = speaker;
    dialogueText.textContent = "";
    show(dialogueBox);
    dialogueNext.focus();
    typingDone = text.length === 0;
    if (typingDone) {
      scheduleAutoAdvance();
      return;
    }
    let shown = 0;
    typingTimer = setInterval(() => {
      shown += 1;
      dialogueText.textContent = text.slice(0, shown);
      if (shown >= text.length) completeLineNow();
    }, 18);
  }

  function show(el: HTMLElement): void {
    el.classList.remove("hidden");
  }
  function hide(el: HTMLElement): void {
    el.classList.add("hidden");
  }

  backButton.addEventListener("click", () => result.onBackToTitle?.());
  briefingStart.addEventListener("click", () => {
    if (briefingIndex >= 0) result.onStartMission?.(briefingIndex);
  });
  briefingBack.addEventListener("click", () => {
    hide(briefingScreen);
    result.showSelect(currentProgress);
  });
  dialogueNext.addEventListener("click", () => {
    if (!typingDone) {
      completeLineNow();
      return;
    }
    advanceLine();
  });
  endNext.addEventListener("click", () => result.onNextMission?.());
  endRetry.addEventListener("click", () => result.onRetry?.());
  endQuit.addEventListener("click", () => result.onQuitToSelect?.());

  let currentProgress = 0;

  const result: CampaignUi = {
    onStartMission: null,
    onBackToTitle: null,
    onNextMission: null,
    onRetry: null,
    onQuitToSelect: null,

    showSelect(progress) {
      currentProgress = progress;
      progressLabel.textContent = `${Math.min(progress + 1, MISSIONS.length)} of ${MISSIONS.length} missions unlocked. Win a mission to open the next one.`;
      actsDiv.textContent = "";
      for (let act = 1; act <= 4; act++) {
        const actDiv = document.createElement("div");
        actDiv.className = "campaign-act";
        const heading = document.createElement("h3");
        heading.textContent = ACT_NAMES[act - 1]!;
        actDiv.appendChild(heading);
        const list = document.createElement("div");
        list.className = "campaign-mission-list";
        MISSIONS.forEach((mission, index) => {
          if (mission.act !== act) return;
          const button = document.createElement("button");
          button.type = "button";
          button.className = "pc-button campaign-mission";
          if (index < progress) button.classList.add("done");
          const unlocked = index <= progress;
          button.disabled = !unlocked;
          const name = document.createElement("span");
          name.className = "mission-name";
          name.textContent = unlocked ? `${index + 1}. ${mission.title}` : `${index + 1}. ???`;
          const map = document.createElement("span");
          map.className = "mission-map";
          map.textContent = unlocked ? mapDef(mission.mapId).name : "locked";
          button.appendChild(name);
          button.appendChild(map);
          button.addEventListener("click", () => result.showBriefing(index, progress));
          list.appendChild(button);
        });
        actDiv.appendChild(list);
        actsDiv.appendChild(actDiv);
      }
      hide(briefingScreen);
      show(selectScreen);
    },

    hideSelect() {
      hide(selectScreen);
    },

    showBriefing(index, progress) {
      currentProgress = progress;
      briefingIndex = index;
      const mission = MISSIONS[index]!;
      const map = mapDef(mission.mapId);
      briefingTitle.textContent = `${ACT_NAMES[mission.act - 1]!}: ${mission.title}`;
      briefingMap.textContent = `${map.name} — ${map.description}`;
      briefingObjectives.textContent = "";
      for (const line of mission.objectives) {
        const li = document.createElement("li");
        li.textContent = line;
        briefingObjectives.appendChild(li);
      }
      hide(selectScreen);
      show(briefingScreen);
    },

    hideBriefing() {
      hide(briefingScreen);
    },

    showLine(speaker, text, onNext) {
      playLine(speaker, text, false, onNext);
    },

    hideDialogue() {
      clearLineTimers();
      nextLine = null;
      hide(dialogueBox);
    },

    showCutsceneLines(lines, onDone) {
      let index = 0;
      const step = (): void => {
        if (index >= lines.length) {
          clearLineTimers();
          hide(dialogueBox);
          onDone();
          return;
        }
        const line = lines[index++]!;
        playLine(line.speaker, line.text, true, step);
      };
      step();
    },

    setCutscene(active) {
      for (const bar of [letterboxTop, letterboxBottom]) {
        if (!bar) continue;
        bar.classList.toggle("on", active);
        bar.classList.toggle("hidden", !active);
      }
    },

    setObjectives(lines) {
      if (!objectivesPanel || !objectivesList) return;
      objectivesList.textContent = "";
      for (const line of lines) {
        const li = document.createElement("li");
        li.textContent = line;
        objectivesList.appendChild(li);
      }
      objectivesPanel.classList.toggle("hidden", lines.length === 0);
    },

    showMissionEnd(won, mission, hasNext) {
      clearLineTimers();
      endTitle.textContent = won ? "Mission complete" : "Mission failed";
      endMessage.textContent = won
        ? `"${mission.title}" is won. ${hasNext ? "The story continues." : "The campaign is complete — congratulations!"}`
        : `"${mission.title}" has fallen. Rally the band and try again.`;
      endNext.style.display = won && hasNext ? "" : "none";
      hide(dialogueBox);
      show(endScreen);
    },

    hideMissionEnd() {
      hide(endScreen);
    },

    hideAll() {
      clearLineTimers();
      hide(selectScreen);
      hide(briefingScreen);
      hide(dialogueBox);
      hide(endScreen);
      result.setCutscene(false);
      result.setObjectives([]);
      nextLine = null;
    },
  };

  return result;
}
