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
import { MISSIONS } from "./campaign/missions";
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
  } finally {
    sessionStarting = false;
  }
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
}

/** Rebuilds a save from its start and plays the recorded action log back. */
function startReplay(saveId: string): void {
  const save = listSaves().find((s) => s.id === saveId);
  if (!save) return;
  const { match, actions } = replayMatch(save);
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

/** Slow cinematic orbit for briefings/cutscenes: letterbox in, camera drifts. */
function cutsceneCamera(focus: { x: number; z: number } | undefined, distance: number): void {
  const rig = session?.view.cameraRig;
  if (!rig || !focus) return;
  rig.autoOrbit = true;
  rig.setShot(distance, 0.72);
  rig.focusOn(focus.x, focus.z);
}

/** Hands the camera back to the player (keeping the current ground point). */
function restoreCamera(): void {
  const rig = session?.view.cameraRig;
  if (!rig) return;
  rig.autoOrbit = false;
  rig.setShot(62, 0.86);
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
    const world = session?.match.world;
    cutsceneCamera(world?.townCenterOf(0) ?? session?.match.startSpots[0], 30);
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
    const world = session?.match.world;
    cutsceneCamera(world?.townCenterOf(0) ?? session?.match.startSpots[0], 44);
    campaignUi.showCutsceneLines(lines, () => {
      campaignUi.setCutscene(false);
      restoreCamera();
      if (session) session.game.paused = false;
      onDone();
    });
  },
  onMissionEnd: (won, mission, hasNext) => {
    if (session) session.game.paused = true;
    campaignUi.showMissionEnd(won, mission, hasNext);
  },
  setObjectives: (lines) => campaignUi.setObjectives(lines),
};

/** Builds and runs a campaign mission, wiring the campaign runner into the game loop. */
function startCampaignMission(index: number): void {
  campaignMissionIndex = index;
  const match = campaign.prepareMission(index);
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
      if (result === "won") game.endMatch(true, "You held out until the very end.");
      else if (result === "lost") game.endMatch(false, "The mission's hero has fallen.");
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
    void startSession(buildMatch({ ...defaultSetup(), seed: seedParam }));
  });
  btnCustom.addEventListener("click", () => {
    hud.hideTitle();
    lobby.show(defaultSetup());
  });
  btnCampaign.addEventListener("click", () => {
    hud.hideTitle();
    campaignUi.showSelect(campaign.progress);
  });
  btnEditor.addEventListener("click", () => {
    hud.hideTitle();
    editor.show();
  });
  editor.onPlay = (scenario) => {
    editor.hide();
    void startSession(buildScenarioMatch(scenario));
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
    void startSession(buildMatch(setup));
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
  campaignUi.onNextMission = () => {
    const next = campaignMissionIndex + 1;
    if (next < MISSIONS.length) startCampaignMission(next);
  };
  campaignUi.onRetry = () => {
    if (campaignMissionIndex >= 0) startCampaignMission(campaignMissionIndex);
  };
  campaignUi.onQuitToSelect = () => {
    showTitle();
    campaignUi.showSelect(campaign.progress);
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
  hud.onCheatsToggle = (allowed) => {
    if (!session) return;
    if (session.game.campaignMode) {
      // The campaign is cheat-free by design (CHANNEL SURFING excepted); the
      // pause-menu toggle must not quietly re-enable them mid-mission.
      session.match.world.player(0).cheatsAllowed = false;
      hud.addChatMessage("Cheat codes stay off during the campaign. (CHANNEL SURFING still works.)", "system");
      return;
    }
    session.match.world.player(0).cheatsAllowed = allowed;
    hud.addChatMessage(`Cheat codes ${allowed ? "allowed" : "disabled"} for this game.`, "system");
  };
  hud.onSaveNamed = (name) => {
    if (!session) return;
    saveGame(name, session.match);
    hud.hideSaveLoad();
    hud.addChatMessage(`Game saved as "${name}".`, "system");
    session.game.paused = false;
    hud.hidePause();
  };
  hud.onLoadPicked = (id) => {
    closeSaveLoad();
    const match = loadGame(id);
    void startSession(match);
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

  // Show the title screen immediately; the world is built when a game starts.
  hud.hideLoading();
  hud.showTitle();

  window.addEventListener("resize", () => session?.view.resize());
}

/** Waits until the browser has drawn the page, so the loading bar can move between steps. */
function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

void boot();
