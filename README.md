# Pantheon Clash

A 3D real-time strategy game inspired by Age of Mythology, written in TypeScript and
rendered in the browser with [Three.js](https://threejs.org/) and Vite. Command
villagers, raise an army, advance through the ages, pick a major and minor god, and
call down god powers — in skirmishes against the AI, a 20-mission campaign, or
scenarios you build yourself.

## Requirements

- Node.js 20+ and npm
- A browser with WebGL (Chrome, Edge, Firefox, Safari)

## Run the game

```bash
npm ci
npm run dev
```

Open http://localhost:5173 in your browser.

To play a production build instead:

```bash
npm run build
npm run preview   # serves dist/ on http://localhost:4173
```

## How to play

From the title screen:

- **Enter the world** — jump straight into a skirmish.
- **Custom game** — pick map, map size, players, difficulty and your civilization
  (Greek, Egyptian, Norse, Atlantean), then start.
- **Campaign** — 20 story missions across the three civilizations; progress is saved
  in `localStorage`.
- **Scenario editor** — place units, buildings and resources, then play or export
  the scenario.
- **Load game** — continue a saved game.

Default hotkeys (rebindable in the Hotkeys screen, persisted in `localStorage`):

| Key | Action |
| --- | --- |
| Left click / drag | Select / box-select |
| Right click | Move / attack / gather / build |
| Shift + click a unit button | Queue five of that unit at once |
| Ctrl + right click | Attack-move: walk there, fight what you meet |
| Right click your own foundation | Workers finish it (before garrisoning) |
| `H` | Next idle worker |
| `.` | Next idle soldier |
| `Enter` | Chat and cheat codes (enable cheats in the pause menu) |
| `Esc` | Pause menu (save / load / quit) |
| `Tab` | Score and objectives |
| `Delete` | Delete selection |
| `Ctrl` + `1-9` | Assign control group |
| `1-9` | Recall control group |

URL parameters: add `?debug` to expose a `window.__pantheonClash` handle for
automation, and `&seed=N` to fix the random seed of a skirmish.

Losing your Town Center does not end the match — you are beaten only when you have
no buildings and no units left, as in AoM. The settlement spot is freed when your
town falls, and the Town Center is the first entry in every worker's build menu, so
a razed town can always rise again on a free spot. Right-clicking your own
half-built foundation sends workers to finish it rather than garrisoning them
inside it.

A fight reads without squinting: soldiers wind up and lunge, a blade sweeps where
the blow lands, archers loose arrows that fly the gap, the unit that takes a hit
flashes, a health bar appears over anything hurt or selected, and the dead fall
over. The pointer becomes a sword over anything your soldiers can attack, a
crossed sword when nothing selected can reach it, a hammer over a half-built
site and a pick over a resource.

Select a Barracks, Tower, Storehouse, Granary, Town Center, Temple or Market to
research its technologies. The lines run in order, and each button says what it is
waiting for: the armory line (copper → bronze → iron, weapons and armour), the
economy lines (food, wood, gold, carrying capacity), the tower line (Guard Tower →
Ballista Tower), the town line (stronger buildings, more population) and favor at
the temple. Myth units are not just bigger soldiers: a Minotaur gores and knocks
its target back, a Cyclops hurls a man across the field, a Medusa turns him to
stone for a few seconds, and the selected unit's panel shows the trick and its
cooldown. Myth units train at the Temple and are unlocked by the minor god that
owns them. `FEATURES.md` lists what is in the game and what is still missing next
to the original *Age of Mythology*.

## Development

```bash
npm test          # unit and simulation tests (vitest)
npm run typecheck # tsc --noEmit
npm run build     # typecheck + production bundle
```

The `scripts/check-*.mjs` files are end-to-end browser checks (Playwright) that run
the real game: gameplay matrix, cultures, gods, units, economy, combat, cheats,
editor, replay, AI, campaign, and a graphics/performance pass. They expect a server
on port 4173 and use an already-installed Playwright Chromium:

```bash
npm run build
npx vite preview --port 4173 &
node scripts/check-gameplay.mjs          # screenshots land in check-output/
GPU=1 node scripts/check-graphics.mjs    # real GPU; measures fps in a 300-unit battle
```

Each script takes an optional address and output folder:
`node scripts/check-combat.mjs http://localhost:4173/?debug&seed=7 my-output`.

## Project layout

```
src/
  core/      game loop, input, hotkeys, match setup
  sim/       deterministic simulation: units, combat, economy, gods, victory, save/replay
  render/    Three.js views: terrain, water, sky, units, buildings, effects
  ui/        HUD, minimap, lobby, campaign and editor screens
  ai/        skirmish AI
  campaign/  20 missions and the campaign runner
  editor/    scenario editor model
  data/      civilizations, units, buildings, gods, powers, maps, cheats
scripts/     Playwright end-to-end checks
```
