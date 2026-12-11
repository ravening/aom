/**
 * Starts the game: the title screen and menus first, then the world is built
 * behind the loading screen when a match starts, and the game loop runs.
 */
import { AudioEngine } from "./audio/AudioEngine";
import { Game } from "./core/Game";
import { HotkeyMap } from "./core/hotkeys";
import { Input } from "./core/input";
import { buildMatch, deleteSave, listSaves, loadGame, replayMatch, saveGame, type BuiltMatch } from "./core/match";
import { applyAction } from "./sim/replay";
import { BuildingsView } from "./render/BuildingsView";
import { EffectsView } from "./render/EffectsView";
import { UnitsView } from "./render/UnitsView";
import { WorldView } from "./render/WorldView";
import { heightAt } from "./sim/terrain";
import { ComputerPlayer } from "./ai/ai";
import { Campaign, type CampaignCallbacks } from "./campaign/campaign";
import { CAMPAIGNS } from "./campaign/campaigns";
import { defaultSetup } from "./data/setup";
import { createHud } from "./ui/hud";
import { createLobby } from "./ui/lobby";
import { createCampaignUi } from "./ui/campaign-ui";
import { createEditor } from "./ui/editor";
import { buildScenarioMatch } from "./editor/scenario";
import { Minimap } from "./ui/minimap";
import "./ui/style.css";

const MUSIC_SETTING_KEY = "pantheon-clash.music";
const QUALITY_KEY = "pantheon-clash.quality";

interface Session {
  match: BuiltMatch;
  view: WorldView;
  unitsView: UnitsView;
  buildingsView: BuildingsView;
  effectsView: EffectsView;
  game: Game;
  input: Input;
  minimap: Minimap;
}

let session: Session | null = null;
let hud: ReturnType<typeof createHud>;
let audio: AudioEngine;
let hotkeys: HotkeyMap;
let lobby: ReturnType<typeof createLobby>;
let campaignUi: ReturnType<typeof createCampaignUi>;
let editor: ReturnType<typeof createEditor>;
let campaign: Campaign;
let campaignMissionIndex = -1;
let musicEnabled = true;

let sessionStarting = false;

/**
 * Starts a session, ignoring duplicate requests while one is already being
 * built (a double-clicked menu button used to build two matches at once and
 * stack their hint messages, audio and input handlers).
 */
async function startSession(match: BuiltMatch, options: { replay?: boolean } = {}): Promise<void> {
  if (sessionStarting) return;
  sessionStarting = true;
  try {
    await buildSession(match, options);
  } catch (error) {
    // A failed start (no WebGL, a broken save, ...) must say so on screen.
    // Leaving the menu button looking dead is the worst possible answer.
    console.error(error);
    reportStartError(error);
  } finally {
    sessionStarting = false;
  }
}

/** Tells the player why a match could not be built or loaded. */
function reportStartError(error: unknown): void {
  const raw = error instanceof Error ? error.message : String(error);
  const detail = raw.includes("WebGL context")
    ? "Your browser could not create a WebGL context, which the game needs to draw the world."
    : raw;
  if (session) {
    hud.addChatMessage(`That did not work: ${detail}`, "system");
    session.game.showPauseMenu();
  } else {
    hud.showError(`${detail}\nTry reloading the page. If your browser has WebGL disabled, enable it and try again.`);
  }
}

/** Runs a match builder, reporting instead of throwing past the click handler. */
function tryBuild(build: () => BuiltMatch, options: { replay?: boolean } = {}): void {
  let match: BuiltMatch;
  try {
    match = build();
  } catch (error) {
    console.error(error);
    reportStartError(error);
    return;
  }
  void startSession(match, options);
}

/** Builds the world for a match behind the loading screen, then runs it. */
async function buildSession(match: BuiltMatch, options: { replay?: boolean } = {}): Promise<void> {
  disposeSession();
  hud.setProgress(0.05, "Shaping the land");
  await nextFrame();
  hud.setProgress(0.4, "Raising the armies");
  await nextFrame();
  const canvas = document.getElementById("scene") as HTMLCanvasElement;
  const view = new WorldView(canvas, match.terrain, match.props, match.seed);
  const quality = localStorage.getItem(QUALITY_KEY) ?? "high";
  view.setQuality(quality as "low" | "medium" | "high");

  hud.setProgress(0.65, "Dressing the units and buildings");
  await nextFrame();
  const unitsView = new UnitsView(view.scene, match.world);
  const buildingsView = new BuildingsView(view.scene, match.world);
  const effectsView = new EffectsView(view.scene, match.terrain);
  const minimapCanvas = document.getElementById("minimap") as HTMLCanvasElement;
  const minimap = new Minimap(minimapCanvas, match.world);
  minimap.bakeTerrain();
  minimap.onJump = (x, z) => view.cameraRig.focusOn(x, z);

  hud.setProgress(0.85, "Preparing the picture");
  await nextFrame();
  view.render();

  const game = new Game(view, match.world, unitsView, buildingsView, effectsView, hud, audio, match.setup, match.victory, hotkeys);
  game.match = match;
  game.setMinimap(minimap);
  // Scenario triggers speak through the same dialogue box and objectives
  // panel the campaign uses (paused while a line is up, like briefings).
  game.onTriggerDialogue = (speaker, text) => {
    game.paused = true;
    campaignUi.setCutscene(true);
    advanceCutsceneCamera();
    campaignUi.showLine(speaker, text, () => {
      campaignUi.hideDialogue();
      campaignUi.setCutscene(false);
      restoreCamera();
      game.paused = false;
    });
  };
  game.onTriggerObjective = (text) => campaignUi.setObjectives([text]);
  // In a replay the recorded actions drive the computer players too, so no live AI runs.
  if (!options.replay) {
    const ais = match.setup.players
      .filter((p) => p.isComputer)
      .map((p) => new ComputerPlayer(p.slot, p.difficulty));
    game.setAI(ais);
  }
  game.start();

  const input = new Input(view.cameraRig, match.world, hud, game, hotkeys);
  game.inputRef = input;

  session = { match, view, unitsView, buildingsView, effectsView, game, input, minimap };

  hud.setProgress(1, "Ready");
  hud.hideLoading();
  hud.hideTitle();
  hud.showGame();
  view.cameraRig.autoOrbit = false;
  view.cameraRig.attach();
  const start = match.startSpots[0] ?? { x: 0, z: 0 };
  view.cameraRig.focusOn(start.x, start.z);

  // A handle for automated checks, available only when the page address contains "?debug".
  if (new URLSearchParams(window.location.search).has("debug")) {
    (window as unknown as Record<string, unknown>).__pantheonClash = {
      world: view,
      terrain: match.terrain,
      props: match.props,
      sim: match.world,
      game,
      input,
      unitsView,
      buildingsView,
      effectsView,
      start,
      aiStart: match.startSpots[1] ?? start,
      match,
      campaign,
      groundY: (x: number, z: number) => heightAt(match.terrain, x, z),
    };
  }

  audio.unlock();
  audio.setMusicEnabled(musicEnabled);
  audio.startMusic("calm");
  audio.playClick();
}

/** Tears down the running match, if any. */
function disposeSession(): void {
  if (!session) return;
  session.game.stop();
  session.input.detach();
  session.view.dispose();
  session.unitsView.dispose();
  session.buildingsView.dispose();
  session.effectsView.dispose();
  session = null;
  // The debug handle points at the torn-down match; drop it with the session.
  delete (window as unknown as Record<string, unknown>).__pantheonClash;
}

/** Rebuilds a save from its start and plays the recorded action log back. */
function startReplay(saveId: string): void {
  const save = listSaves().find((s) => s.id === saveId);
  if (!save) return;
  let rebuilt: ReturnType<typeof replayMatch>;
  try {
    rebuilt = replayMatch(save);
  } catch (error) {
    console.error(error);
    reportStartError(error);
    return;
  }
  const { match, actions } = rebuilt;
  void startSession(match, { replay: true }).then(() => {
    if (!session) return;
    const game = session.game;
    game.replayMode = true;
    session.input.enabled = false;
    hud.addChatMessage(`Watching the replay of "${save.name}" — orders are disabled.`, "system");
    let index = 0;
    game.preTickHooks.push(() => {
      const tick = game.world.currentTick;
      while (index < actions.length && actions[index]!.tick <= tick) {
        const entry = actions[index++]!;
        if (entry.op === "chat") game.onChatSubmit(String(entry.args[0]));
        else applyAction(game.world, entry);
      }
    });
  });
}

/** Which stop of the cutscene camera track the next dialogue line is on. */
let cutsceneStep = 0;

/** The camera track for a cutscene: town, heroes, enemy town, home again. */
function advanceCutsceneCamera(step?: number, distance = 34): void {
  const rig = session?.view.cameraRig;
  const world = session?.match.world;
  if (!rig || !world) return;
  const points: { x: number; z: number }[] = [];
  const mine = world.townCenterOf(0);
  if (mine) points.push(mine);
  for (const unit of world.units) {
    if (unit.owner === 0 && unit.alive && unit.def.role === "hero") points.push(unit);
    if (points.length >= 3) break;
  }
  const theirs = world.townCenterOf(1);
  if (theirs) points.push(theirs);
  if (mine) points.push(mine);
  if (points.length === 0) return;
  const index = step !== undefined ? step : cutsceneStep++;
  const point = points[index % points.length]!;
  rig.autoOrbit = true;
  rig.setShot(distance, 0.72);
  rig.focusOn(point.x, point.z);
}

/** Hands the camera back to the player (keeping the current ground point). */
function restoreCamera(): void {
  const rig = session?.view.cameraRig;
  if (!rig) return;
  rig.autoOrbit = false;
  rig.setShot(62, 0.86);
  cutsceneStep = 0;
}

/**
 * The campaign's dialogue and mission-end callbacks, wired to the UI.
 * Dialogue plays over a paused world with a slow orbiting camera and
 * letterbox bars — the enemy must not get free moves while you read.
 */
const campaignCallbacks: CampaignCallbacks = {
  showLine: (speaker, text, onNext) => {
    if (session) session.game.paused = true;
    campaignUi.setCutscene(true);
    advanceCutsceneCamera();
    campaignUi.showLine(speaker, text, onNext);
  },
  hideDialogue: () => {
    campaignUi.hideDialogue();
    campaignUi.setCutscene(false);
    restoreCamera();
    if (session) session.game.paused = false;
  },
  showCutsceneLines: (lines, onDone) => {
    if (session) session.game.paused = true;
    campaignUi.setCutscene(true);
    advanceCutsceneCamera(0, 44);
    campaignUi.showCutsceneLines(
      lines,
      () => {
        campaignUi.setCutscene(false);
        restoreCamera();
        if (session) session.game.paused = false;
        onDone();
      },
      (lineIndex) => advanceCutsceneCamera(lineIndex + 1, 44),
    );
  },
  onMissionEnd: (won, mission, hasNext) => {
    if (session) session.game.paused = true;
    campaignUi.showMissionEnd(won, mission, hasNext);
  },
  setObjectives: (lines) => campaignUi.setObjectives(lines),
};

/** Builds and runs a campaign mission, wiring the campaign runner into the game loop. */
function completedNoteFor(id: string): string | undefined {
  const done = campaign.completedDifficulties(id);
  if (done.length === 0) return undefined;
  const labels = { easy: "Easy", moderate: "Moderate", hard: "Hard", titan: "Titan", ludicrous: "Ludicrous" } as const;
  return `Completed on ${done.map((d) => labels[d]).join("/")}`;
}

function startCampaignMission(index: number): void {
  campaignMissionIndex = index;
  let match: BuiltMatch;
  try {
    match = campaign.prepareMission(index);
  } catch (error) {
    console.error(error);
    reportStartError(error);
    return;
  }
  campaignUi.hideSelect();
  campaignUi.hideBriefing();
  campaignUi.hideMissionEnd();
  campaignUi.setCutscene(false); // a skip may have interrupted a cutscene
  void startSession(match).then(() => {
    if (!session) return;
    const game = session.game;
    game.campaignMode = true;
    game.tickHooks.push(() => {
      const result = campaign.tick(game.world);
      const title = campaign.currentMission?.title ?? "the mission";
      if (result === "won") game.endMatch(true, `You completed ${title}.`);
      else if (result === "lost") game.endMatch(false, `${title} has fallen. Rally and try again.`);
    });
    game.onGameEnd = (won) => {
      campaign.onVictory(won);
      return true; // the campaign shows its own mission-end card
    };
    game.onChannelSurfing = () => {
      const next = campaign.skipToNext();
      if (next >= 0 && next !== campaignMissionIndex) startCampaignMission(next);
    };
    campaign.beginMission(campaignCallbacks);
  });
}

/** Shows the title screen (after quitting a match). */
function showTitle(): void {
  disposeSession();
  hud.hideLoading();
  hud.hidePause();
  hud.hideScore();
  hud.hideHelp();
  hud.hideHotkeys();
  hud.hideSaveLoad();
  hud.hideEnd();
  campaignUi.hideAll();
  editor.hide();
  // A finished campaign gilds the title card too (menu prestige unlock).
  const anyCompleted = CAMPAIGNS.some((c) => campaign.completedDifficulties(c.id).length > 0);
  document.getElementById("title-screen")?.classList.toggle("prestige-title", anyCompleted);
  hud.showTitle();
  hud.hideGame();
  // Rebuild a fresh default match for the orbiting background next time.
}

async function boot(): Promise<void> {
  hud = createHud();
  hotkeys = new HotkeyMap();
  audio = new AudioEngine();
  lobby = createLobby();
  campaign = new Campaign();
  campaignUi = createCampaignUi();
  editor = createEditor();
  musicEnabled = localStorage.getItem(MUSIC_SETTING_KEY) !== "off";
  hud.setMusicEnabled(musicEnabled);

  // Title screen buttons.
  const btnEnter = document.getElementById("btn-enter") as HTMLButtonElement;
  const btnCustom = document.getElementById("btn-custom") as HTMLButtonElement;
  const btnCampaign = document.getElementById("btn-campaign") as HTMLButtonElement;
  const btnLoad = document.getElementById("btn-load") as HTMLButtonElement;
  const btnEditor = document.getElementById("btn-editor") as HTMLButtonElement;

  btnEnter.addEventListener("click", () => {
    // ?seed=123 pins the quick-game map, for reproducible automated checks.
    const seedParam = Number(new URLSearchParams(window.location.search).get("seed")) || 0;
    tryBuild(() => buildMatch({ ...defaultSetup(), seed: seedParam }));
  });
  btnCustom.addEventListener("click", () => {
    hud.hideTitle();
    lobby.show(defaultSetup());
  });
  btnCampaign.addEventListener("click", () => {
    hud.hideTitle();
    campaignUi.showSelect(campaign.progress, campaign.campaignDifficulty, campaign.activeCampaignIdValue, completedNoteFor(campaign.activeCampaignIdValue));
  });
  btnEditor.addEventListener("click", () => {
    hud.hideTitle();
    editor.show();
  });
  editor.onPlay = (scenario) => {
    editor.hide();
    tryBuild(() => buildScenarioMatch(scenario));
  };
  editor.onBack = () => {
    editor.hide();
    hud.showTitle();
  };
  let saveLoadFromTitle = false;
  btnLoad.addEventListener("click", () => {
    saveLoadFromTitle = true;
    hud.hideTitle();
    hud.showSaveLoad("load", listSaves().map((s) => ({ id: s.id, name: s.name, date: s.date, hasReplay: (s.match.actions?.length ?? 0) > 0 })));
  });
  const closeSaveLoad = () => {
    hud.hideSaveLoad();
    if (saveLoadFromTitle) {
      saveLoadFromTitle = false;
      hud.showTitle();
    }
  };

  lobby.onStart = (setup) => {
    lobby.hide();
    tryBuild(() => buildMatch(setup));
  };
  lobby.onBack = () => {
    lobby.hide();
    hud.showTitle();
  };

  // Campaign screen callbacks.
  campaignUi.onBackToTitle = () => {
    campaignUi.hideSelect();
    hud.showTitle();
  };
  campaignUi.onStartMission = (index) => startCampaignMission(index);
  campaignUi.onDifficultyChange = (difficulty) => campaign.setDifficulty(difficulty);
  campaignUi.onCampaignChange = (id) => {
    campaign.setActiveCampaign(id);
    campaignUi.showSelect(campaign.progress, campaign.campaignDifficulty, id, completedNoteFor(id));
  };
  campaignUi.onNextMission = () => {
    const next = campaignMissionIndex + 1;
    if (next < campaign.missions.length) startCampaignMission(next);
  };
  campaignUi.onRetry = () => {
    if (campaignMissionIndex >= 0) startCampaignMission(campaignMissionIndex);
  };
  campaignUi.onQuitToSelect = () => {
    showTitle();
    campaignUi.showSelect(campaign.progress, campaign.campaignDifficulty, campaign.activeCampaignIdValue, completedNoteFor(campaign.activeCampaignIdValue));
  };

  // HUD callbacks (wire once; they act on the current session).
  hud.onChatSubmit = (text) => session?.game.onChatSubmit(text);
  hud.onToggleMusic = () => {
    musicEnabled = !musicEnabled;
    audio.setMusicEnabled(musicEnabled);
    audio.playClick();
    hud.setMusicEnabled(musicEnabled);
    localStorage.setItem(MUSIC_SETTING_KEY, musicEnabled ? "on" : "off");
  };
  hud.onVolumeChange = (music, sound) => {
    audio.setMusicVolume(music);
    audio.setSoundVolume(sound);
  };
  hud.onOpenPause = () => session?.game.togglePause();
  hud.onResume = () => session?.game.togglePause();
  hud.onSaveGame = () => {
    submenuFromPause = hud.isPauseOpen;
    hud.hidePause();
    hud.showSaveLoad("save", listSaves().map((s) => ({ id: s.id, name: s.name, date: s.date, hasReplay: (s.match.actions?.length ?? 0) > 0 })));
  };
  hud.onLoadGame = () => {
    submenuFromPause = hud.isPauseOpen;
    hud.hidePause();
    hud.showSaveLoad("load", listSaves().map((s) => ({ id: s.id, name: s.name, date: s.date, hasReplay: (s.match.actions?.length ?? 0) > 0 })));
  };
  // Sub-screens opened from the pause menu return to it when closed.
  let submenuFromPause = false;
  hud.onOpenHelp = () => {
    submenuFromPause = hud.isPauseOpen;
    hud.hidePause();
    hud.showHelp();
  };
  hud.onOpenHotkeys = () => {
    submenuFromPause = hud.isPauseOpen;
    hud.hidePause();
    hud.showHotkeys(hotkeys.rows());
  };
  hud.onCloseScore = () => hud.hideScore();
  hud.onCloseHelp = () => {
    hud.hideHelp();
    if (submenuFromPause) {
      submenuFromPause = false;
      session?.game.showPauseMenu();
    }
  };
  hud.onCloseHotkeys = () => {
    hud.hideHotkeys();
    if (submenuFromPause) {
      submenuFromPause = false;
      session?.game.showPauseMenu();
    }
  };
  hud.onHotkeyChange = (action, key) => hotkeys.set(action as never, key);
  hud.onQuitToTitle = () => showTitle();
  hud.onEndQuit = () => showTitle();
  hud.onQualityChange = (level) => {
    session?.view.setQuality(level as "low" | "medium" | "high");
    localStorage.setItem(QUALITY_KEY, level);
  };
  hud.onCheatsToggle = () => {
    if (!session) return;
    // Cheats are always on; the pause-menu toggle can never turn them off.
    session.match.world.player(0).cheatsAllowed = true;
    hud.setCheatsAllowed(true);
    hud.addChatMessage("Cheat codes are always on.", "system");
  };
  hud.onSaveNamed = (name) => {
    if (!session) return;
    try {
      saveGame(name, session.match);
    } catch (error) {
      // Storage full or unavailable: say so and keep the save screen open.
      console.error(error);
      hud.addChatMessage("The game could not be saved (browser storage is full or unavailable).", "system");
      return;
    }
    hud.hideSaveLoad();
    hud.addChatMessage(`Game saved as "${name}".`, "system");
    session.game.paused = false;
    hud.hidePause();
  };
  hud.onLoadPicked = (id) => {
    closeSaveLoad();
    tryBuild(() => loadGame(id));
  };
  hud.onWatchReplay = (id) => {
    closeSaveLoad();
    startReplay(id);
  };
  hud.onDeleteSave = (id) => {
    deleteSave(id);
    hud.showSaveLoad("load", listSaves().map((s) => ({ id: s.id, name: s.name, date: s.date, hasReplay: (s.match.actions?.length ?? 0) > 0 })));
  };
  hud.onCloseSaveLoad = () => {
    closeSaveLoad();
    if (submenuFromPause) {
      submenuFromPause = false;
      session?.game.showPauseMenu();
    }
  };
  hud.onIdleWorker = () => session?.game.nextIdleWorker();
  hud.onIdleSoldier = () => session?.game.nextIdleSoldier();

  // Persisted volumes.
  const volMusic = localStorage.getItem("pantheon-clash.vol-music");
  const volSound = localStorage.getItem("pantheon-clash.vol-sound");
  if (volMusic !== null) audio.setMusicVolume(Number(volMusic) / 100);
  if (volSound !== null) audio.setSoundVolume(Number(volSound) / 100);

  // Opt-in voice narration for campaign dialogue (browser speech synthesis).
  const volVoice = document.getElementById("vol-voice") as HTMLInputElement | null;
  if (volVoice) {
    volVoice.checked = localStorage.getItem("pantheon-clash.voice") === "on";
    campaignUi.setVoiceEnabled(volVoice.checked);
    volVoice.addEventListener("change", () => {
      campaignUi.setVoiceEnabled(volVoice.checked);
      localStorage.setItem("pantheon-clash.voice", volVoice.checked ? "on" : "off");
    });
  }

  // Show the title screen immediately; the world is built when a game starts.
  hud.hideLoading();
  hud.showTitle();

  window.addEventListener("resize", () => session?.view.resize());
}

/** Waits until the browser has drawn the page, so the loading bar can move between steps. */
function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

void boot().catch((error: unknown) => {
  // Boot failed before the HUD could report it (missing element, blocked
  // storage, ...). Write straight into the error screen so the player sees
  // a message instead of a loading card that never finishes.
  console.error(error);
  const detail = error instanceof Error ? error.message : String(error);
  const screen = document.getElementById("error-screen");
  const message = document.getElementById("error-message");
  document.getElementById("loading-screen")?.classList.add("hidden");
  document.getElementById("title-screen")?.classList.add("hidden");
  if (message) message.textContent = `${detail}\nTry reloading the page.`;
  screen?.classList.remove("hidden");
});
