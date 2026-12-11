/**
 * The campaign screens, modelled on the original game's menu: a painted
 * chart, a scroll of acts, a winding path of mission nodes, a parchment
 * detail card, and a difficulty choice — plus the briefing card, the
 * in-game dialogue box (with speaker portraits) and the mission-end card.
 * main.ts wires the callbacks; this module only reads mission data.
 */
import { mapDef } from "../data/maps";
import type { Mission } from "../campaign/missions";
import { CAMPAIGNS, campaignById } from "../campaign/campaigns";
import { CAMPAIGN_DIFFICULTIES, type CampaignDifficulty } from "../campaign/campaign";
import { culture } from "../data/cultures";
import { majorGod } from "../data/gods";
import { unitDef } from "../data/units";

export interface CampaignUi {
  /** The player picked a mission in the briefing screen. */
  onStartMission: ((index: number) => void) | null;
  /** Back from the mission select: to the title screen. */
  onBackToTitle: (() => void) | null;
  /** The player changed the campaign difficulty on the select screen. */
  onDifficultyChange: ((difficulty: CampaignDifficulty) => void) | null;
  /** The player picked a different campaign on the shelf. */
  onCampaignChange: ((campaignId: string) => void) | null;
  /** Mission-end card: next mission / retry / back to select. */
  onNextMission: (() => void) | null;
  onRetry: (() => void) | null;
  onQuitToSelect: (() => void) | null;
  showSelect(progress: number, difficulty: CampaignDifficulty, campaignId?: string, completedNote?: string): void;
  hideSelect(): void;
  showBriefing(index: number, progress: number): void;
  hideBriefing(): void;
  showLine(speaker: string, text: string, onNext: () => void): void;
  hideDialogue(): void;
  /** Plays closing cutscene lines: typed out, auto-advancing, then onDone. */
  showCutsceneLines(
    lines: readonly { speaker: string; text: string }[],
    onDone: () => void,
    onLine?: (index: number, total: number) => void,
  ): void;
  /** Opt-in browser voice narration for dialogue lines. */
  setVoiceEnabled(enabled: boolean): void;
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
  const campaignTitle = document.getElementById("campaign-title")!;
  const campaignSubtitle = document.getElementById("campaign-subtitle")!;
  const campaignPicker = document.getElementById("campaign-picker") as HTMLSelectElement;
  const progressLabel = document.getElementById("campaign-progress")!;
  const actsDiv = document.getElementById("campaign-acts")!;
  const backButton = document.getElementById("btn-campaign-back") as HTMLButtonElement;
  const continueButton = document.getElementById("btn-campaign-continue") as HTMLButtonElement;
  const compendiumButton = document.getElementById("btn-compendium") as HTMLButtonElement;
  const compendiumScreen = document.getElementById("compendium-screen")!;
  const compendiumTitle = document.getElementById("compendium-title")!;
  const compendiumEntries = document.getElementById("compendium-entries")!;
  const compendiumClose = document.getElementById("btn-compendium-close") as HTMLButtonElement;
  const actTitle = document.getElementById("campaign-act-title")!;
  const pathDiv = document.getElementById("campaign-path")!;
  const routeTodo = document.getElementById("campaign-route-todo")!;
  const routeDone = document.getElementById("campaign-route-done")!;
  const detailDiv = document.getElementById("campaign-detail")!;
  const difficultyBox = document.getElementById("campaign-difficulty")!;
  const difficultyDesc = document.getElementById("campaign-difficulty-desc")!;

  const briefingScreen = document.getElementById("briefing-screen")!;
  const briefingTitle = document.getElementById("briefing-title")!;
  const briefingMap = document.getElementById("briefing-map")!;
  const briefingMeta = document.getElementById("briefing-meta")!;
  const briefingHeroes = document.getElementById("briefing-heroes")!;
  const briefingObjectives = document.getElementById("briefing-objectives")!;
  const briefingStart = document.getElementById("btn-briefing-start") as HTMLButtonElement;
  const briefingBack = document.getElementById("btn-briefing-back") as HTMLButtonElement;

  const dialogueBox = document.getElementById("dialogue-box")!;
  const dialoguePortrait = document.getElementById("dialogue-portrait")!;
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
  /** Opt-in browser TTS narration (settings checkbox; off by default). */
  let voiceEnabled = false;

  function cancelSpeech(): void {
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // Speech is decorative: never let it break dialogue.
    }
  }

  /** Speaks one line in a per-speaker synthetic voice when narration is on. */
  function speakLine(speaker: string, text: string): void {
    if (!voiceEnabled) return;
    try {
      const synth = window.speechSynthesis;
      if (!synth || typeof SpeechSynthesisUtterance === "undefined") return;
      synth.cancel();
      let hash = 0;
      for (const ch of speaker) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
      const utterance = new SpeechSynthesisUtterance(`${speaker}: ${text}`);
      utterance.pitch = 0.7 + (hash % 5) * 0.18;
      utterance.rate = 0.95 + (hash % 3) * 0.08;
      synth.speak(utterance);
    } catch {
      // Speech is decorative: never let it break dialogue.
    }
  }

  function clearLineTimers(): void {
    cancelSpeech();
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
    speakLine(speaker, text);
    nextLine = onAdvance;
    currentLineText = text;
    currentAutoAdvance = autoAdvance;
    dialogueSpeaker.textContent = speaker;
    // A roundel portrait with the speaker's initials, tinted per speaker —
    // the original game's dialogue casts each face beside its lines.
    dialoguePortrait.textContent = speaker
      .split(/\s+/)
      .map((word) => word[0] ?? "")
      .slice(0, 2)
      .join("")
      .toUpperCase();
    let portraitHash = 0;
    for (const ch of speaker) portraitHash = (portraitHash * 31 + ch.charCodeAt(0)) >>> 0;
    dialoguePortrait.className = `dialogue-portrait tint-${portraitHash % 6}`;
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
  continueButton.addEventListener("click", () => {
    result.showBriefing(Math.min(currentProgress, currentMissions().length - 1), currentProgress);
  });

  function buildCompendium(): void {
    const def = currentDef();
    compendiumTitle.textContent = `${def.title} — Compendium`;
    compendiumEntries.textContent = "";
    const missions = currentMissions();
    const loreMissions = missions.filter((m) => m.companion);
    if (loreMissions.length === 0) {
      const p = document.createElement("p");
      p.textContent = "No lore entries yet for this campaign.";
      compendiumEntries.appendChild(p);
    }
    for (const mission of loreMissions) {
      const heading = document.createElement("h4");
      const index = missions.indexOf(mission);
      heading.textContent = `Mission ${index + 1}: ${mission.title}`;
      const body = document.createElement("p");
      body.textContent = mission.companion!;
      compendiumEntries.append(heading, body);
    }
    const cultures = [...new Set(missions.map((m) => m.culture))];
    for (const cultureId of cultures) {
      const cult = culture(cultureId);
      const heading = document.createElement("h4");
      heading.textContent = `Pantheon: ${cult.name}`;
      compendiumEntries.appendChild(heading);
      for (const godId of cult.majorGods) {
        const god = majorGod(godId);
        const p = document.createElement("p");
        p.textContent = `${god.name} — ${god.description}`;
        compendiumEntries.appendChild(p);
      }
    }
  }

  compendiumButton.addEventListener("click", () => {
    buildCompendium();
    show(compendiumScreen);
  });
  compendiumClose.addEventListener("click", () => hide(compendiumScreen));
  for (const button of Array.from(difficultyBox.querySelectorAll<HTMLButtonElement>("button[data-difficulty]"))) {
    button.addEventListener("click", () => {
      const difficulty = button.dataset.difficulty as CampaignDifficulty;
      currentDifficulty = difficulty;
      renderDifficulty();
      result.onDifficultyChange?.(difficulty);
    });
  }
  briefingStart.addEventListener("click", () => {
    if (briefingIndex >= 0) result.onStartMission?.(briefingIndex);
  });
  briefingBack.addEventListener("click", () => {
    hide(briefingScreen);
    result.showSelect(currentProgress, currentDifficulty);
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
  let currentDifficulty: CampaignDifficulty = "moderate";
  let currentCampaignId = "claw-gate";
  let selectedAct = 1;
  let selectedMission = 0;

  function currentDef() {
    return campaignById(currentCampaignId);
  }
  function currentMissions(): readonly Mission[] {
    return currentDef().missions;
  }
  function actName(act: number): string {
    return currentDef().actNames[act - 1] ?? `Part ${act}`;
  }

  // Fill the campaign picker once.
  for (const camp of CAMPAIGNS) {
    const option = document.createElement("option");
    option.value = camp.id;
    option.textContent = `${camp.title} (${camp.missions.length})`;
    campaignPicker.appendChild(option);
  }
  campaignPicker.value = currentCampaignId;
  campaignPicker.addEventListener("change", () => {
    currentCampaignId = campaignPicker.value;
    result.onCampaignChange?.(currentCampaignId);
  });

  function nodePosition(act: number, slot: number, count = 5): { x: number; y: number } {
    // Stretch the route left-to-right however many missions the act holds,
    // with a gentle winding drift so long acts do not overlap their nodes.
    if (count <= 1) return { x: 50, y: 55 };
    const x = 8 + (slot / (count - 1)) * 84;
    const y = 52 + Math.sin(slot * 1.7 + act * 0.9) * 16;
    return { x, y: Math.min(82, Math.max(22, y)) };
  }

  function missionTypeLabel(mission: Mission): string {
    switch (mission.type) {
      case "escort":
        return "Escort";
      case "wonder":
        return "Wonder victory";
      case "survive":
        return "Survive";
      case "roleplay":
        return "Hero party";
      default:
        return "Conquest";
    }
  }

  function renderDifficulty(): void {
    for (const button of Array.from(difficultyBox.querySelectorAll<HTMLButtonElement>("button[data-difficulty]"))) {
      const active = button.dataset.difficulty === currentDifficulty;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    }
    difficultyDesc.textContent = CAMPAIGN_DIFFICULTIES[currentDifficulty].description;
  }

  function renderActs(): void {
    actsDiv.textContent = "";
    const missions = currentMissions();
    const acts = [...new Set(missions.map((m) => m.act))].sort((a, b) => a - b);
    for (const act of acts) {
      const inAct = missions.map((m, i) => ({ m, i })).filter(({ m }) => m.act === act);
      const locked = inAct.every(({ i }) => i > currentProgress);
      const done = inAct.filter(({ i }) => i < currentProgress).length;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "campaign-act-tab" + (act === selectedAct ? " active" : "") + (locked ? " locked" : "");
      button.setAttribute("role", "tab");
      button.setAttribute("aria-selected", String(act === selectedAct));
      button.disabled = locked;
      const label = document.createElement("span");
      label.className = "act-name";
      label.textContent = actName(act);
      const count = document.createElement("span");
      count.className = "act-count";
      count.textContent = locked ? "Locked" : done === inAct.length ? "Complete ✓" : `${done}/${inAct.length}`;
      button.appendChild(label);
      button.appendChild(count);
      button.addEventListener("click", () => {
        selectedAct = act;
        const first = inAct.find(({ i }) => i <= currentProgress) ?? inAct[0]!;
        selectedMission = first.i;
        renderActs();
        renderPath();
        renderDetail();
      });
      actsDiv.appendChild(button);
    }
  }

  function renderPath(): void {
    actTitle.textContent = actName(selectedAct);
    const missions = currentMissions();
    for (const old of Array.from(pathDiv.querySelectorAll(".campaign-mission"))) old.remove();
    const inAct = missions.map((m, i) => ({ m, i })).filter(({ m }) => m.act === selectedAct);
    const points = inAct.map((_, slot) => nodePosition(selectedAct, slot, inAct.length));
    const asPath = (pts: readonly { x: number; y: number }[]): string =>
      pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ");
    routeTodo.setAttribute("d", asPath(points));
    const donePoints = points.filter((_, slot) => inAct[slot]!.i < currentProgress);
    if (donePoints.length >= 2) routeDone.setAttribute("d", asPath(donePoints));
    else routeDone.setAttribute("d", "");

    // Every mission node stays in the DOM (off-act ones hidden), so the full
    // journey is present for assistive tech and checks alike.
    const slotByAct = new Map<number, number>();
    const countByAct = new Map<number, number>();
    for (const m of missions) countByAct.set(m.act, (countByAct.get(m.act) ?? 0) + 1);
    missions.forEach((m, i) => {
      const slot = slotByAct.get(m.act) ?? 0;
      slotByAct.set(m.act, slot + 1);
      const pos = nodePosition(m.act, slot, countByAct.get(m.act) ?? 1);
      const unlocked = i <= currentProgress;
      const button = document.createElement("button");
      button.type = "button";
      button.className =
        "campaign-mission node" +
        (i < currentProgress ? " done" : "") +
        (i === currentProgress ? " current" : "") +
        (i === selectedMission ? " selected" : "") +
        (unlocked ? "" : " locked") +
        (m.act === selectedAct ? "" : " hidden");
      button.disabled = !unlocked;
      button.style.left = `${pos.x}%`;
      button.style.top = `${pos.y}%`;
      button.setAttribute(
        "aria-label",
        unlocked ? `Mission ${i + 1}: ${m.title}` : `Mission ${i + 1}: locked`,
      );
      const num = document.createElement("span");
      num.className = "node-num";
      num.textContent = i < currentProgress ? "✓" : String(i + 1);
      const name = document.createElement("span");
      name.className = "mission-name";
      name.textContent = unlocked ? m.title : "???";
      const map = document.createElement("span");
      map.className = "mission-map";
      map.textContent = unlocked ? mapDef(m.mapId).name : "locked";
      button.appendChild(num);
      button.appendChild(name);
      button.appendChild(map);
      button.addEventListener("mouseenter", () => selectMission(i));
      button.addEventListener("focus", () => selectMission(i));
      button.addEventListener("click", () => result.showBriefing(i, currentProgress));
      pathDiv.appendChild(button);
    });
  }

  function selectMission(index: number): void {
    if (index === selectedMission) return;
    selectedMission = index;
    for (const node of Array.from(pathDiv.querySelectorAll<HTMLElement>(".campaign-mission"))) {
      node.classList.toggle("selected", node.getAttribute("aria-label")?.startsWith(`Mission ${index + 1}:`) ?? false);
    }
    renderDetail();
  }

  function renderDetail(): void {
    const mission = currentMissions()[selectedMission]!;
    const index = selectedMission;
    const locked = index > currentProgress;
    const done = index < currentProgress;
    const map = mapDef(mission.mapId);
    detailDiv.textContent = "";

    const heading = document.createElement("h3");
    heading.className = "detail-title";
    heading.textContent = locked ? `Mission ${index + 1} — ???` : `${index + 1}. ${mission.title}`;
    detailDiv.appendChild(heading);

    const status = document.createElement("p");
    status.className = "detail-status";
    status.textContent = locked
      ? "Win the mission before it to open this one."
      : done
        ? "Completed — replay it any time."
        : "The next battle in the story.";
    detailDiv.appendChild(status);

    if (!locked) {
      const meta = document.createElement("p");
      meta.className = "detail-meta";
      meta.textContent = `${actName(mission.act)} · ${map.name} · ${missionTypeLabel(mission)}`;
      detailDiv.appendChild(meta);

      const sides = document.createElement("p");
      sides.className = "detail-meta";
      sides.textContent = `You play the ${culture(mission.culture).name} of ${majorGod(mission.majorGod).name}.`;
      detailDiv.appendChild(sides);

      const objectives = document.createElement("ul");
      objectives.className = "detail-objectives";
      for (const line of mission.objectives) {
        const li = document.createElement("li");
        li.textContent = line;
        objectives.appendChild(li);
      }
      detailDiv.appendChild(objectives);

      if (mission.startHeroes && mission.startHeroes.length > 0) {
        const heroes = document.createElement("p");
        heroes.className = "detail-meta";
        heroes.textContent = `Heroes: ${mission.startHeroes.map((id) => unitDef(id).name).join(", ")}`;
        detailDiv.appendChild(heroes);
      }

      if (mission.companion) {
        const lore = document.createElement("p");
        lore.className = "detail-meta";
        lore.textContent = mission.companion;
        detailDiv.appendChild(lore);
      }
    }

    const begin = document.createElement("button");
    begin.type = "button";
    begin.className = "pc-button large detail-begin";
    begin.textContent = done ? "Replay Mission" : "Begin Mission";
    begin.disabled = locked;
    begin.addEventListener("click", () => result.showBriefing(index, currentProgress));
    detailDiv.appendChild(begin);
  }

  const result: CampaignUi = {
    onStartMission: null,
    onBackToTitle: null,
    onDifficultyChange: null,
    onCampaignChange: null,
    onNextMission: null,
    onRetry: null,
    onQuitToSelect: null,

    showSelect(progress, difficulty, campaignId, completedNote) {
      currentProgress = progress;
      currentDifficulty = difficulty;
      if (campaignId) currentCampaignId = campaignById(campaignId).id;
      campaignPicker.value = currentCampaignId;
      const def = currentDef();
      campaignTitle.textContent = def.title;
      campaignSubtitle.textContent = def.subtitle;
      const missions = currentMissions();
      const next = Math.min(progress, missions.length - 1);
      selectedMission = next;
      selectedAct = missions[next]!.act;
      progressLabel.textContent =
        `${Math.min(progress + 1, missions.length)} of ${missions.length} missions unlocked` +
        (completedNote ? ` · ${completedNote}` : "");
      // A finished campaign gilds the chart behind the select screen.
      selectScreen.classList.toggle("campaign-screen-prestige", Boolean(completedNote));
      continueButton.textContent = "Continue";
      renderDifficulty();
      renderActs();
      renderPath();
      renderDetail();
      hide(briefingScreen);
      show(selectScreen);
    },

    hideSelect() {
      hide(selectScreen);
    },

    showBriefing(index, progress) {
      currentProgress = progress;
      briefingIndex = index;
      const mission = currentMissions()[index]!;
      const map = mapDef(mission.mapId);
      briefingTitle.textContent = `${actName(mission.act)}: ${mission.title}`;
      briefingMap.textContent = `${map.name} — ${map.description}`;
      briefingMeta.textContent =
        `${culture(mission.culture).name} of ${majorGod(mission.majorGod).name} · ${missionTypeLabel(mission)} · ` +
        `${CAMPAIGN_DIFFICULTIES[currentDifficulty].label} difficulty`;
      briefingHeroes.textContent =
        mission.startHeroes && mission.startHeroes.length > 0
          ? `Heroes: ${mission.startHeroes.map((id) => unitDef(id).name).join(", ")}`
          : "";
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

    showCutsceneLines(lines, onDone, onLine) {
      let index = 0;
      const step = (): void => {
        if (index >= lines.length) {
          clearLineTimers();
          hide(dialogueBox);
          onDone();
          return;
        }
        const lineIndex = index;
        const line = lines[index++]!;
        onLine?.(lineIndex, lines.length);
        playLine(line.speaker, line.text, true, step);
      };
      step();
    },

    setVoiceEnabled(enabled) {
      voiceEnabled = enabled;
      if (!enabled) cancelSpeech();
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
      hide(compendiumScreen);
      hide(dialogueBox);
      hide(endScreen);
      result.setCutscene(false);
      result.setObjectives([]);
      nextLine = null;
    },
  };

  return result;
}
